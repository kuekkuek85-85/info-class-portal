import { fail, guard, ok, readJson } from "@/lib/api";
import {
  closeExpiredSessions,
  createSession,
  deleteSession,
  getLessonPlan,
  getSession,
  invalidateSessionCache,
  listAllSessions,
  getArtifact,
  listAttendance,
  listQuizAnswers,
  listRoster,
  listSessionsByDate,
  reserveCode,
  setSessionPhase,
  setSessionStatus,
  snapshotOf,
  updateSession,
} from "@/lib/db";
import { isDateKey, todayKST } from "@/lib/datetime";
import { isTeacher, requireTeacher } from "@/lib/teacher-guard";
import {
  LESSON_PHASES,
  quizAnswersOf,
  type ClassNo,
  type ClassSession,
  type LessonPhase,
  type SessionStatus,
} from "@/lib/types";

/**
 * 세션(class_sessions) 관리.
 *
 * 생성 시점에 차시 계획의 내용을 세션으로 복사(스냅샷)한다.
 * 이렇게 해야 "1반은 어떤 질문에 답한 것인가"가 나중에도 정확히 남는다 (PRD 5.1).
 */

/**
 * 리허설 수업이 쓰는 교시.
 *
 * 시각표(1~7교시)에 없는 번호라 **시각으로는** 만료되지 않는다. 방과 후에 걸어보는 것이
 * 목적이므로 "지금은 수업 시간이 아니라서 코드가 만료됨"이 되면 안 된다.
 *
 * 대신 날짜가 넘어가면 닫힌다 (isSessionClosed). 안 그러면 사흘 전 리허설이 코드를
 * 계속 붙잡고 있다.
 */
const REHEARSAL_PERIOD = 9;

/**
 * 지난 수업 정리를 이 간격보다 자주 하지 않는다.
 *
 * 이 목록은 **전자칠판이 주기적으로 부른다.** 부를 때마다 훑으면 진행 중인 수업 문서를
 * 폴링마다 다시 읽게 되고, 정작 닫을 것은 하루에 몇 개도 안 된다 (PRD 10장 D2).
 *
 * 서버가 여러 개면 각자 한 번씩 돌 수 있는데, 그래도 몇 번이지 매번은 아니다.
 * 같은 수업을 두 번 닫아도 결과는 같으므로 정확히 한 번일 필요가 없다.
 */
const SWEEP_INTERVAL_MS = 5 * 60_000;
let lastSweptAt = 0;

async function sweepOccasionally(): Promise<void> {
  const now = Date.now();
  if (now - lastSweptAt < SWEEP_INTERVAL_MS) return;
  lastSweptAt = now;
  await closeExpiredSessions();
}

export async function GET(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const params = new URL(request.url).searchParams;
    const date = params.get("date");
    const all = params.get("all") === "1";

    await sweepOccasionally();

    const sessions = all
      ? await listAllSessions()
      : await listSessionsByDate(isDateKey(date) ? date : todayKST());

    return ok({ sessions });
  });
}

export async function POST(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const body = await readJson<{
      lessonPlanId?: string;
      classNo?: number;
      /** 분반으로 여는 차시(선택과목)에서 반 대신 온다 */
      groupKey?: string;
      date?: string;
      period?: number;
      rehearsal?: boolean;
      demo?: boolean;
    }>(request);

    const rehearsal = body?.rehearsal === true;
    /** 분반으로 여는 수업이면 반 대신 이 값이 온다 (선택과목) */
    const groupKey = String(body?.groupKey ?? "").trim();
    // 리허설은 오늘, 시각표에 없는 교시로 고정한다. 진짜 수업과 시간이 겹칠 일이 없고,
    // 목록에서도 한눈에 구분된다.
    const period = rehearsal ? REHEARSAL_PERIOD : Number(body?.period);
    const date = rehearsal ? todayKST() : (body?.date ?? "");

    if (!body?.lessonPlanId) return fail("invalid_input", "차시를 선택해 주세요.");
    if (!isDateKey(date)) return fail("invalid_input", "날짜 형식은 2026-08-11 입니다.");
    // 리허설 교시(9)는 리허설로 만들 때만 쓸 수 있다. 진짜 수업에 열어 두면 시각 만료가
    // 면제되지 않는 9교시 수업이 생겨 코드가 하교 후까지 살아 있게 된다.
    if (!Number.isFinite(period) || period < 1 || period > (rehearsal ? 9 : 8)) {
      return fail("invalid_input", "교시는 1~8 사이입니다.");
    }

    const plan = await getLessonPlan(body.lessonPlanId);
    if (!plan) return fail("not_found", "차시 계획을 찾을 수 없습니다.");

    /*
     * 반이냐 분반이냐는 **차시가 정한다.**
     *
     * 선택과목은 분반(화요일 1기 …)으로 열고, 그 분반이 쓸 데이터 통 번호를 차시 계획이
     * 들고 있다. 화면이 보내 온 반 번호를 그대로 믿으면, 분반 넷이 같은 통을 쓰게 되어
     * 화요일 1기가 목요일 2기 작품을 보게 된다.
     */
    const group = plan.groups?.find((g) => g.key === groupKey) ?? null;
    if (plan.groups?.length && !group) {
      return fail("invalid_input", "분반을 선택해 주세요.");
    }
    const classNo = (group ? group.classNo : Number(body?.classNo)) as ClassNo;
    if (!group && ![1, 2, 3, 4].includes(classNo)) {
      return fail("invalid_input", "반은 1~4 중 하나입니다.");
    }

    /*
     * 코드를 뽑기 전에 반드시 한 번 훑는다 (간격을 두지 않는다).
     *
     * reserveCode 는 아직 끝나지 않은 수업의 코드를 피한다. 종료를 깜빡한 수업이 쌓여
     * 있으면 그 코드가 계속 묶여 있고, 2자리 코드는 90개뿐이다. 여기가 정리가 실제로
     * 값을 하는 자리라 아끼지 않는다 — 수업을 만드는 것은 하루에 몇 번뿐이다.
     */
    await closeExpiredSessions();

    const code = await reserveCode(date);
    const session = await createSession({
      lessonPlanId: plan.id,
      classNo,
      // 이 값이 있으면 학생 로그인에서 반 검사를 건너뛴다 (여러 반이 섞여 앉는다)
      groupKey: group?.key,
      groupLabel: group?.label,
      date,
      period,
      code,
      /*
        ↓ 여기서 복사한 값이 그 반이 실제로 본 내용으로 고정된다.
        분반을 함께 넘긴다 — 캔바 초대 주소가 분반마다 달라서, 여기서 그 분반 것 하나만
        남기고 나머지는 지운다. 안 지우면 학생 화면에 남의 분반 초대 토큰이 실려 간다.
      */
      ...snapshotOf(plan, group?.key),
      status: "scheduled",
      phase: "waiting",
      rehearsal,
      // 시연용은 반드시 리허설이어야 한다 — 진짜 학생 기록과 섞이면 안 된다
      demo: rehearsal && body?.demo === true,
      teacherNote: "",
      startedAt: null,
      endedAt: null,
    });

    // 문서 ID가 (날짜, 교시, 반)이라 중복은 Firestore가 거부한다
    if (!session) {
      return fail(
        "invalid_input",
        rehearsal
          ? `${classNo}반 리허설 수업이 이미 있습니다. 아래 목록에서 지우고 다시 만드세요.`
          : `${date} ${period}교시 ${classNo}반 수업이 이미 있습니다.`,
      );
    }

    return ok({ session });
  });
}

/** 단계 전환, 교사 메모, 상태 전환(시작/종료), 성찰 공개 여부, 차시 재배정. */
export async function PATCH(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const body = await readJson<{
      id?: string;
      teacherNote?: string;
      status?: SessionStatus;
      reflectionPublic?: boolean;
      freeNavigation?: boolean;
      lessonPlanId?: string;
      phase?: LessonPhase;
      quizIndex?: number;
      quizRevealed?: boolean;
      // 라이브 발표 진행 제어
      drawPresenters?: boolean;
      /** 추가 추첨 인원 (지금 순서 뒤에 붙인다) */
      appendPresenters?: number;
      setPresenterIndex?: number;
      clearPresenters?: boolean;
    }>(request);

    if (!body?.id) return fail("invalid_input");
    const session = await getSession(body.id);
    if (!session) return fail("not_found");

    // 차시 배정(재배정)은 아직 시작하지 않은 세션에만 허용한다. 진행 중·종료된 세션의
    // 스냅샷을 바꾸면 학생이 실제로 답한 질문과 기록이 어긋난다 (PRD 5.1).
    if (body.lessonPlanId) {
      if (session.status !== "scheduled") {
        return fail("invalid_input", "이미 시작한 수업의 차시는 바꿀 수 없습니다.");
      }
      const plan = await getLessonPlan(body.lessonPlanId);
      if (!plan) return fail("not_found", "차시 계획을 찾을 수 없습니다.");

      // 이 수업이 어느 분반이었는지는 세션에 적혀 있다 — 분반별 주소를 다시 고를 때 쓴다
      await updateSession(body.id, {
        lessonPlanId: plan.id,
        ...snapshotOf(plan, session.groupKey),
      });
    }

    if (body.phase) {
      if (!LESSON_PHASES.includes(body.phase)) return fail("invalid_input");
      await setSessionPhase(body.id, body.phase);
      /*
       * 퀴즈가 여러 단계에 붙는 차시(문항별 group)에서는, 단계를 옮기면 그 단계의 첫
       * 문항으로 quizIndex 를 맞춘다. 안 그러면 quizIndex 가 이전 단계 문항을 가리켜
       * 새 단계에서 퀴즈가 안 뜬다. 공개(revealed)는 끄고 시작한다.
       */
      const qs = session.quiz?.questions ?? [];
      const firstIdx = qs.findIndex((q) => (q.group ?? "quiz") === body.phase);
      // 실제로 단계가 바뀔 때만 맞춘다 — 같은 단계를 다시 눌렀을 때 1번으로 튀지 않게.
      if (firstIdx >= 0 && session.phase !== body.phase) {
        await updateSession(body.id, { quizIndex: firstIdx, quizRevealed: false });
        invalidateSessionCache(body.id);
      }
    }

    /*
     * 퀴즈 제어. 문항을 옮기면 공개 상태는 항상 꺼진 채로 시작한다 —
     * 다음 문항이 정답 공개 상태로 열리면 학생이 문제를 보기 전에 답부터 본다.
     */
    if (typeof body.quizIndex === "number" || typeof body.quizRevealed === "boolean") {
      const questions = session.quiz?.questions ?? [];
      const total = questions.length;
      if (total === 0) return fail("invalid_input", "이 차시에는 퀴즈가 없습니다.");

      const patch: Partial<ClassSession> = {};

      if (typeof body.quizIndex === "number") {
        if (!Number.isInteger(body.quizIndex) || body.quizIndex < 0 || body.quizIndex >= total) {
          return fail("invalid_input", "그런 문항 번호는 없습니다.");
        }
        patch.quizIndex = body.quizIndex;
        patch.quizRevealed = false;
      }
      if (typeof body.quizRevealed === "boolean") {
        patch.quizRevealed = body.quizRevealed;
      }

      /*
       * 의견형 문항을 「분포 공개」하면, 그 순간까지 모인 응답 분포를 집계해 세션에 넣는다.
       * 학생 화면은 세션 폴링에서 이 값을 읽어 막대그래프를 그린다(별도 폴링 없음).
       * 집계는 글로벌 인덱스로 저장돼 있어(quiz-stats 와 같은 규칙) 단계와 무관하게 맞다.
       */
      const targetIdx = patch.quizIndex ?? session.quizIndex ?? 0;
      const target = questions[targetIdx];
      if (patch.quizRevealed === true && target?.opinion === true) {
        const rows = await listQuizAnswers(body.id);
        const counts = target.choices.map(() => 0);
        let answered = 0;
        for (const row of rows) {
          const choice = quizAnswersOf(row)[targetIdx];
          if (choice === undefined || choice < 0 || choice >= counts.length) continue;
          counts[choice] += 1;
          answered += 1;
        }
        patch.quizDist = { index: targetIdx, counts, answered };
      }

      await updateSession(body.id, patch);
      // 학생 화면은 세션 캐시를 읽는다. 비워 주지 않으면 최대 3초 늦게 반영된다.
      invalidateSessionCache(body.id);
    }

    /*
     * 라이브 발표 진행 — 교사만 쓰고 학생이 폴링으로 읽는다(quizIndex 패턴).
     *  · 추첨: 지금 접속(입장)한 학생을 무작위로 섞어 절반을 발표자로. 성명은 지금 명단으로
     *    조인해 박아 둔다(학생 폴링마다 명단을 다시 읽지 않게). presenterIndex=-1(순서만 먼저 보임).
     *  · 다음/이전/시작: presenterIndex 를 옮긴다. -1(순서 확인) ~ n(종료)로 가둔다.
     *  · 초기화: 발표자 목록을 비운다.
     */
    if (body.drawPresenters) {
      const [attendance, roster] = await Promise.all([
        listAttendance(body.id),
        listRoster(session),
      ]);
      const nameOf = new Map(roster.map((s) => [s.studentId, s.name]));
      // 교사가 다음 시간으로 미리 고정한 학생(presentExcludeIds)은 이번 추첨에서 뺀다 (12/15)
      const excluded = new Set(session.presentExcludeIds ?? []);
      const ids = attendance.map((a) => a.studentId).filter((sid) => !excluded.has(sid));
      if (ids.length === 0) {
        return fail("invalid_input", "아직 접속(입장)한 학생이 없습니다. 학생이 들어온 뒤 추첨하세요.");
      }
      // 매 추첨마다 새로 섞는다(Fisher–Yates). 결정적일 필요가 없다 — 결과는 세션에 한 번 저장된다.
      const shuffled = [...ids];
      for (let i = shuffled.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      // 오늘 절반(홀수면 올림), 나머지는 다음 시간. 마지막 수업(presentDrawAll)은 남은 학생 전원
      const half = session.presentDrawAll ? shuffled.length : Math.ceil(shuffled.length / 2);
      /*
       * 먼저 발표할 학생(presentFirstIds, 예: 지난 시간 다음으로 미룬 학생)은 접속해 있으면
       * 맨 앞에 세운다. 이들은 절반 수에 더하지 않고 앞에 붙는다(먼저 순서를 받게).
       */
      const first = shuffled.filter((sid) => (session.presentFirstIds ?? []).includes(sid));
      let rest = shuffled.filter((sid) => !first.includes(sid));
      /*
       * 「내 앱 최종 확인」을 켠 세션(appLinkConfirm)은 [맞아요](app_confirm=ok) 학생을 먼저,
       * 새 링크·미응답 학생을 뒤에 세운다(각 묶음 안은 위에서 섞인 순서 그대로). 12/15 교사 요청.
       */
      const actId = session.activity?.activityId;
      if (session.appLinkConfirm && actId) {
        const confirmed = new Set<string>();
        await Promise.all(
          rest.map(async (sid) => {
            const art = await getArtifact(actId, sid);
            if (String(art?.answers?.app_confirm ?? "") === "ok") confirmed.add(sid);
          }),
        );
        rest = [...rest.filter((sid) => confirmed.has(sid)), ...rest.filter((sid) => !confirmed.has(sid))];
      }
      const presenters = [...first, ...rest.slice(0, Math.max(0, half - first.length))]
        .map((sid) => ({ studentId: sid, name: nameOf.get(sid) ?? sid }));
      await updateSession(body.id, { presenters, presenterIndex: -1 });
      invalidateSessionCache(body.id);
    }
    /*
     * 추가 추첨 (12/15): 지금 순서는 그대로 두고, 아직 순서에 없는 접속 학생 중 N명을 맨 뒤에 붙인다.
     * 다음 시간 고정(presentExcludeIds) 제외, [맞아요] 먼저 규칙은 [추첨]과 같다. 중복 없음.
     */
    if (typeof body.appendPresenters === "number" && body.appendPresenters > 0) {
      const n = Math.min(Math.trunc(body.appendPresenters), 30);
      const [attendance, roster] = await Promise.all([listAttendance(body.id), listRoster(session)]);
      const nameOf = new Map(roster.map((s) => [s.studentId, s.name]));
      const excluded = new Set(session.presentExcludeIds ?? []);
      const current = session.presenters ?? [];
      const inList = new Set(current.map((p) => p.studentId));
      let pool = attendance
        .map((a) => a.studentId)
        .filter((sid) => !excluded.has(sid) && !inList.has(sid));
      for (let i = pool.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const actId = session.activity?.activityId;
      if (session.appLinkConfirm && actId) {
        const confirmed = new Set<string>();
        await Promise.all(
          pool.map(async (sid) => {
            const art = await getArtifact(actId, sid);
            if (String(art?.answers?.app_confirm ?? "") === "ok") confirmed.add(sid);
          }),
        );
        pool = [...pool.filter((sid) => confirmed.has(sid)), ...pool.filter((sid) => !confirmed.has(sid))];
      }
      if (pool.length === 0) return fail("invalid_input", "더 뽑을 학생이 없습니다.");
      const added = pool.slice(0, n).map((sid) => ({ studentId: sid, name: nameOf.get(sid) ?? sid }));
      await updateSession(body.id, { presenters: [...current, ...added] });
      invalidateSessionCache(body.id);
    }
    if (typeof body.setPresenterIndex === "number") {
      const list = session.presenters ?? [];
      const idx = Math.max(-1, Math.min(Math.trunc(body.setPresenterIndex), list.length));
      await updateSession(body.id, { presenterIndex: idx });
      invalidateSessionCache(body.id);
    }
    if (body.clearPresenters) {
      await updateSession(body.id, { presenters: [], presenterIndex: -1 });
      invalidateSessionCache(body.id);
    }

    if (typeof body.teacherNote === "string") {
      await updateSession(body.id, { teacherNote: body.teacherNote.slice(0, 2000) });
    }
    if (typeof body.freeNavigation === "boolean") {
      await updateSession(body.id, { freeNavigation: body.freeNavigation });
    }

    if (typeof body.reflectionPublic === "boolean") {
      await updateSession(body.id, { reflectionPublic: body.reflectionPublic });
    }
    if (body.status && ["scheduled", "active", "ended"].includes(body.status)) {
      await setSessionStatus(body.id, body.status);
      /*
       * part 보충 세션(리포트 ① + 2부)은 코드가 있는 세션을 종료하면 다른 part 도 같이 닫는다.
       * 다시 시작할 때는 다른 part 를 건드리지 않는다 - 학생이 part 단추로 넘어갈 때 저절로 열린다.
       */
      if (body.status === "ended") {
        const main = await getSession(body.id);
        for (const p of main?.partSessions ?? []) {
          if (p.sessionId === body.id) continue;
          const other = await getSession(p.sessionId);
          if (other && other.status !== "ended") await setSessionStatus(p.sessionId, "ended");
        }
      }
    }

    return ok();
  });
}

export async function DELETE(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const id = new URL(request.url).searchParams.get("id");
    if (!id) return fail("invalid_input");

    await deleteSession(id);
    return ok();
  });
}
