import { fail, guard, ok, readJson } from "@/lib/api";
import {
  findPollQuestion,
  getPoll,
  pollItemsOf,
  resetPoll,
  setPollState,
  setReasonHidden,
} from "@/lib/class-poll-store";
import { rankAwards } from "@/lib/class-poll";
import { buildPollView } from "@/lib/class-poll-view";
import { getSession, studentNameMap } from "@/lib/db";
import { displayName } from "@/lib/gallery";
import { isTeacher, requireTeacher } from "@/lib/teacher-guard";

/**
 * 반 전체 밸런스 투표(class_poll) - 교사. GET 진행 상태 + 공개 전 이유 검토 목록, POST 진행 단추.
 *  start  - 1번 문제 1차 선택 열기(이미 했으면 그 문제 표는 남기고 단계만 처음으로)
 *  reveal - 1차 마감, 분포·이유 공개, 최종 선택 열기
 *  result - 최종 마감, 1차 vs 최종 결과 공개
 *  next   - 다음 문제 1차 선택 열기
 *  hide   - 이유 하나 숨기기/보이기 (ref = 학번_first|final)
 *  reset  - 이 게임 기록을 모두 지우기
 *  awards - 시상 3명 계산(정답 있는 문제만, 교사·테스트 좌석 제외). 저장·학생 공개 없이 교사 응답으로만
 * 검토 목록에는 이름을 싣지 않는다(대시보드를 화면에 띄워도 안전하게). 위기 신호는 글 없이
 * "걸렸다"는 사실과 학생 이름만 교사에게 알린다.
 */

export async function GET(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;
    const params = new URL(request.url).searchParams;
    const sessionId = (params.get("sessionId") ?? "").trim();
    const key = (params.get("key") ?? "").trim();
    const session = sessionId ? await getSession(sessionId) : null;
    if (!session) return fail("not_found");
    const items = pollItemsOf(findPollQuestion(session, key));
    if (items.length === 0) return fail("not_found");

    const poll = await getPoll(session.id, key);
    if (!poll || poll.index < 0 || poll.index >= items.length) {
      return ok({ started: false, count: items.length });
    }
    const votes = poll.votes[String(poll.index)] ?? {};
    const hidden = poll.hidden[String(poll.index)] ?? {};
    const view = buildPollView({
      items,
      index: poll.index,
      stage: poll.stage,
      votes,
      hidden,
      seed: `${session.id}:${key}:${poll.index}`,
    });

    // 교사 검토용: 1차·최종 이유 전부(숨김 여부 포함). 이름 없이 ref 만.
    const reviews: { ref: string; round: "first" | "final"; choice: number; text: string; hidden: boolean }[] = [];
    for (const [sid, v] of Object.entries(votes)) {
      if (v.crisis) continue;
      if (typeof v.first === "number" && v.firstReason) {
        reviews.push({ ref: `${sid}_first`, round: "first", choice: v.first, text: v.firstReason, hidden: !!hidden[`${sid}_first`] });
      }
      if (typeof v.final === "number" && v.finalReason) {
        reviews.push({ ref: `${sid}_final`, round: "final", choice: v.final, text: v.finalReason, hidden: !!hidden[`${sid}_final`] });
      }
    }
    reviews.sort((a, b) => a.round.localeCompare(b.round) || a.choice - b.choice || a.text.localeCompare(b.text));

    const crisisIds = Object.entries(votes)
      .filter(([, v]) => v.crisis)
      .map(([sid]) => sid);
    const names = crisisIds.length > 0 ? await studentNameMap(crisisIds) : new Map();
    const crisis = crisisIds.map((sid) => displayName(names.get(sid)));

    // 교사는 공개 전에도 실시간 분포를 볼 수 있게(화면에 띄울 땐 접어 둔 칸에서만)
    const liveFirst = items[poll.index].choices.map(
      (_, i) => Object.values(votes).filter((v) => v.first === i).length,
    );
    const liveFinal = items[poll.index].choices.map(
      (_, i) => Object.values(votes).filter((v) => v.final === i).length,
    );

    return ok({ ...view, reviews, crisis, liveFirst, liveFinal });
  });
}

export async function POST(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;
    const body = await readJson<{ sessionId?: string; key?: string; action?: string; ref?: string; hidden?: boolean }>(request);
    const sessionId = (body?.sessionId ?? "").trim();
    const key = (body?.key ?? "").trim();
    const session = sessionId ? await getSession(sessionId) : null;
    if (!session) return fail("not_found");
    const items = pollItemsOf(findPollQuestion(session, key));
    if (items.length === 0) return fail("not_found");
    const poll = await getPoll(session.id, key);
    const index = poll && poll.index >= 0 ? poll.index : -1;

    switch (body?.action) {
      case "start":
        await setPollState(session.id, key, 0, "first");
        return ok({ index: 0, stage: "first" });
      case "reveal":
        if (index < 0) return fail("invalid_input", "먼저 시작해 주세요.");
        await setPollState(session.id, key, index, "shown");
        return ok({ index, stage: "shown" });
      case "result":
        if (index < 0) return fail("invalid_input", "먼저 시작해 주세요.");
        await setPollState(session.id, key, index, "result");
        return ok({ index, stage: "result" });
      case "next":
        if (index < 0) return fail("invalid_input", "먼저 시작해 주세요.");
        if (index + 1 >= items.length) return fail("invalid_input", "마지막 문제예요.");
        await setPollState(session.id, key, index + 1, "first");
        return ok({ index: index + 1, stage: "first" });
      case "hide": {
        const ref = (body?.ref ?? "").trim();
        if (index < 0 || !/^\d{5}_(first|final)$/.test(ref)) return fail("invalid_input");
        await setReasonHidden(session.id, key, index, ref, body?.hidden === true);
        return ok({ hidden: body?.hidden === true });
      }
      case "awards": {
        const isTest = (sid: string) => {
          const n = Number(sid.slice(-2));
          return sid === "10590" || n === 30 || n >= 90;
        };
        const rows = rankAwards(items, poll?.votes ?? {}, isTest);
        const top = rows.slice(0, 3);
        const names = top.length > 0 ? await studentNameMap(top.map((r) => r.studentId)) : new Map();
        return ok({
          candidates: rows.length,
          quizItems: items.filter((i) => typeof i.answer === "number").length,
          winners: top.map((r) => ({ ...r, name: displayName(names.get(r.studentId)) })),
        });
      }      case "reset":
        await resetPoll(session.id, key);
        return ok({ started: false });
      default:
        return fail("invalid_input", "모르는 동작입니다.");
    }
  });
}
