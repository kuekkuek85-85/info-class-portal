import { deviceKey, fail, guard, ok, rateLimit, readJson } from "@/lib/api";
import { bestAppLink, resolveShortLinkKind } from "@/lib/app-links";
import {
  appLinksOf,
  ensureArtifact,
  getArtifact,
  getSession,
  isSessionClosed,
  recordWorkProgress,
  roughSize,
  updateArtifact,
  writeStrokes,
} from "@/lib/db";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  MAX_POINTS_PER_STROKE,
  SIZE_REJECT_BYTES,
  SIZE_WARN_BYTES,
  isValidColorIndex,
  isValidWidthIndex,
  quantize,
} from "@/lib/drawing";
import { BAD_WORD_MESSAGE, findBadWord } from "@/lib/bad-words";
import { activityIdForSlot } from "@/lib/gallery";
import { readStudentSession } from "@/lib/session";
import { isTrait, type Stroke, type TextItem } from "@/lib/types";
import { normalizeUrl, URL_ANSWER_KEYS } from "@/lib/url";

/**
 * 그림·활동지 저장과 조회.
 *
 * **활동 ID 는 클라이언트가 정하지 않는다.** 세션 스냅샷에 적힌 값을 서버가 읽어 쓴다.
 * 학생이 값을 골라 보낼 수 있으면 다른 활동의 문서를 열거나 덮어쓸 수 있다.
 *
 * 그림이 sessionId 가 아니라 activityId 에 묶이는 것이 이 기능의 핵심이다. 그래서 2차시에
 * 그리던 그림이 3차시에 그대로 열리고, 태블릿이 죽어도 폰으로 로그인해 이어 그릴 수 있다.
 */

/** 저장 방식. append 는 새로 그은 획만, replace 는 통째로 (지우개·되돌리기 뒤) */
type SaveMode = "append" | "replace";

/** 직접 적는 장소 이름의 길이 상한. 갤러리 카드 제목에 그대로 들어간다 */
const MAX_PLACE_LENGTH = 12;

/**
 * 지난 차시에 쓴 답을 가져온다 (읽기 전용).
 *
 * 5차시가 "내 희망 직업" 에서 출발하는데 그 답은 이미 4차시에 있다. 다시 쓰라고 하면
 * 진로가 없어서가 아니라 지난주에 겨우 정한 것을 또 떠올려야 해서 막히는 학생이 나온다.
 *
 * **리허설은 리허설 쪽만 본다.** 여기서 진짜 기록을 읽어 오면, 교사가 리허설로 걸어 볼 때
 * 그 학번의 실제 답이 화면에 뜬다 (gallery.ts 의 activityIdFor 와 같은 원칙).
 */
async function carryOverOf(
  session: Awaited<ReturnType<typeof getSession>>,
  studentId: string,
): Promise<{ heading: string; rows: { label: string; value: string }[] } | null> {
  const config = session?.activity?.carryOver;
  if (!config?.activityId || config.fields.length === 0) return null;

  const activityId = session?.rehearsal ? `${config.activityId}__rehearsal` : config.activityId;
  const previous = await getArtifact(activityId, studentId);
  if (!previous) return null;

  const rows = config.fields
    .map((field) => ({
      label: field.label,
      value: String(previous.answers?.[field.key] ?? "").trim(),
    }))
    // 안 적은 칸은 이름표만 남아 빈 줄이 된다
    .filter((row) => row.value);

  // 한 칸도 없으면 상자째 뺀다 — 빈 상자가 붙어 있으면 무엇이 들어올 자리인지 알 수 없다
  return rows.length > 0 ? { heading: config.heading, rows } : null;
}

interface SaveBody {
  mode?: SaveMode;
  strokes?: unknown;
  texts?: unknown;
  /** 저장 순번. 이보다 낮은 번호로 늦게 도착한 요청은 서버가 버린다 */
  rev?: number;
  place?: string;
  year?: number;
  answers?: Record<string, string>;
  /** 앱 링크 팝업(link-prompt-modal)이 보낸 저장. build_url·app_confirm 을 이때만 받는다 */
  linkPrompt?: boolean;
  traits?: string[];
  sources?: { site?: string; ai?: string };
  /** 뇌구조 AI 이미지(8회기). 클라이언트가 작게 줄인 JPEG data URL. 전용 필드로 저장한다 */
  brainImage?: string;
}

/** 뇌구조 이미지 data URL 저장 상한. Firestore 문서 1MB 한도에 여유를 두고 자른다 */
const BRAIN_IMAGE_LIMIT = 900_000;

export async function GET(request: Request) {
  return guard(async () => {
    const me = await readStudentSession();
    if (!me) return fail("session_expired");

    const session = await getSession(me.sessionId);
    if (!session) return fail("session_expired");

    const activity = session.activity;
    if (!activity?.activityId) return fail("not_found", "이 차시에는 그리기 활동이 없어요.");

    // 두 번째 그림판(인생 그래프) 슬롯. 서버가 화이트리스트로 검사한 꼬리표만 붙는다.
    const slot = new URL(request.url).searchParams.get("slot");

    const artifact = await ensureArtifact({
      activityId: activityIdForSlot(session, slot),
      studentId: me.studentId,
      classNo: session.classNo,
      year: activity.year ?? 2040,
    });

    /*
     * 지난 차시에 쓴 답 (읽기 전용). 슬롯(두 번째 그림판)에는 붙이지 않는다 —
     * carryOver 는 기본 활동 하나를 전제한다.
     *
     * 읽기 한 번이 늘지만 폴링이 아니라 활동지에 들어올 때 한 번뿐이다 (PRD 10장 D2).
     * 아무것도 안 적었으면 통째로 빼고 보낸다 — 빈 상자가 활동지 위에 붙어 있으면
     * 무엇이 들어올 자리인지 알 수 없다.
     */
    const carried = slot ? null : await carryOverOf(session, me.studentId);

    /*
     * 「인간과 인공지능」 내 앱 링크 (12/15): 학생이 링크를 다른 칸에 냈어도 기록 전체에서
     * 가장 최신 앱 링크를 찾아 「내 발표 자료」의 build_url 자리에 보여 준다(화면 표시용,
     * 저장값은 안 바꾼다). 앱 링크 팝업도 이 값이 있으면 안 뜬다.
     */
    let answers = artifact.answers ?? {};
    let appLink: { url: string; kind: string } | null = null;
    if (!slot && activity.activityId.startsWith("hai-")) {
      const best = bestAppLink(
        await appLinksOf(activity.activityId, me.studentId, answers, session.groupKey),
      );
      if (best) {
        appLink = { url: best.url, kind: best.kind };
        // 오늘 활동지에 build_url 입력칸이 있으면 학생이 쓴 값을 그대로 둔다(자동 저장으로
        // 덮어쓰지 않게). 입력칸 없이 보여 주기만 하는 차시(발표)에서만 바꿔 보인다.
        const editable = (activity.worksheet ?? []).some((q) => q.key === "build_url");
        if (!editable && normalizeUrl(String(answers.build_url ?? "")) !== best.url) {
          answers = { ...answers, build_url: best.url };
        }
      }
    }

    // 교사가 "안 열리는 링크"로 표시한 학생(12/16): 새 링크(app_confirm=new)를 낼 때까지 팝업이 새 링크 칸으로 뜬다
    const appLinkRecheck =
      (session.appLinkRecheckIds ?? []).includes(me.studentId) && String(answers.app_confirm ?? "") !== "new";

    return ok({
      carried,
      appLink,
      appLinkRecheck,
      artifact: {
        id: artifact.id,
        place: artifact.place,
        year: artifact.year,
        strokes: artifact.strokes ?? [],
        texts: artifact.texts ?? [],
        answers,
        traits: artifact.traits ?? [],
        sources: artifact.sources ?? { site: "", ai: "" },
        // 뇌구조 AI 이미지(마음 톡톡 8회기). 없으면 null — 화면이 '아직 안 만듦'으로 뜬다.
        brainImage: artifact.brainImage ?? null,
        status: artifact.status,
        // 클라이언트는 이 번호 다음부터 세어 올린다. 0부터 다시 세면 새로고침한 학생의
        // 저장이 전부 "옛 요청"으로 버려진다.
        saveRev: artifact.saveRev ?? 0,
      },
      size: roughSize(artifact.strokes ?? []),
      warnBytes: SIZE_WARN_BYTES,
    });
  });
}

export async function POST(request: Request) {
  return guard(async () => {
    const me = await readStudentSession();
    if (!me) return fail("session_expired");

    // 자동저장이 4초마다 도는 화면이라 넉넉히. 30분이면 정상 사용도 450회쯤 된다.
    if (!rateLimit(await deviceKey("artifact"), 400, 60_000)) {
      return fail("too_many_attempts");
    }

    const session = await getSession(me.sessionId);
    if (!session) return fail("session_expired");
    if (isSessionClosed(session)) {
      return fail("session_expired", "수업이 끝나서 저장할 수 없어요.");
    }

    const activity = session.activity;
    if (!activity?.activityId) return fail("not_found", "이 차시에는 그리기 활동이 없어요.");

    // 두 번째 그림판(인생 그래프) 슬롯. 화이트리스트로 검사한 꼬리표만 붙는다.
    const slot = new URL(request.url).searchParams.get("slot");

    const body = await readJson<SaveBody>(request);
    if (!body) return fail("invalid_input");

    const artifact = await ensureArtifact({
      activityId: activityIdForSlot(session, slot),
      studentId: me.studentId,
      classNo: session.classNo,
      year: activity.year ?? 2040,
    });

    // ---------------------------------------------------------- 그림 외 항목

    const patch: Record<string, unknown> = {};
    // 금칙어로 저장을 막은 칸 (게임 이름 칸만 검사한다 - 아래 answers 처리)
    let blocked: { key: string; message: string } | null = null;
    const sharedTitleKeys = new Set(
      // 이름 칸 + 친구 카드에 뜨는 글 칸(소개 등, galleryAnswerKeys). 코드 칸(html_play)은 아래에서 뺀다
      [activity.galleryNumberKey, activity.gameVote?.titleKey, "gu36_title", "gu36_howto", ...(activity.galleryVoteCandidates ? activity.galleryAnswerKeys ?? [] : [])].filter(
        (key): key is string => !!key,
      ),
    );

    if (typeof body.place === "string") {
      /*
       * 목록에 없는 장소도 받는다 — 학생이 직접 적을 수 있어야 상상이 열 곳에 갇히지 않는다.
       *
       * 다만 이 값은 갤러리에 "2040년의 ○○○"으로 그대로 뜬다. 자유 입력은 아무 말이나
       * 적어 넣을 자리가 되므로, 길이를 짧게 자르고 줄바꿈을 막는다. 그래도 남는 위험은
       * 실명 표시와 교사 숨김으로 관리한다 (PRD 3.5).
       */
      const place = body.place.replace(/\s+/g, " ").trim().slice(0, MAX_PLACE_LENGTH);
      patch.place = place;
    }

    if (typeof body.year === "number" && Number.isFinite(body.year)) {
      patch.year = Math.max(2026, Math.min(2200, Math.trunc(body.year)));
    }

    if (body.answers && typeof body.answers === "object") {
      const allowed = new Map((activity.worksheet ?? []).map((q) => [q.key, q]));
      /*
       * 서버가 직접 쓰는 AI 칸은 클라이언트 자동저장 경로에서 통째로 뺀다. 이 값들은 전용
       * 라우트(comfort-bot·emotion·ai-feedback)가 answers[key] 에 큰 JSON 으로 통째로 쓴다.
       *  ① maxLength 가 0 이라 아래에서 500자로 잘리면 대화·결과 JSON 이 깨진다 —
       *     감정 위로/감정 대화 챗봇의 멀티턴 대화가 둘째 턴에서 리셋되던 원인이 이것이다.
       *  ② 병합 저장(merge)에 클라이언트의 옛 값을 실으면, 그 사이 라우트가 새로 쓴 턴을 덮어쓴다.
       * 그래서 쓰기 맵에서 아예 지운다 — merge 저장이 서버의 현재 값을 그대로 보존한다.
       */
      /*
       * vibe_code 도 서버 전용이다(api/student/vibe-code 가 기록 JSON 을 쓴다). 빠져 있던 동안 학생 화면의
       * 자동저장이 이 칸을 maxLength 0 → 500자로 잘라 덮어써서 기록 JSON 이 깨졌다(2026-11-19 확인: 22·25·26·31차
       * 기록 대부분이 정확히 500자로 잘림). 33~34차 수행평가는 이 기록이 채점 근거라 반드시 막는다.
       */
      const serverOwned = (kind?: string) =>
        kind === "comfort_bot" || kind === "emotion_lens" || kind === "ai_feedback" || kind === "vibe_code";
      const answers: Record<string, string> = { ...(artifact.answers ?? {}) };
      for (const q of activity.worksheet ?? []) {
        if (serverOwned(q.kind)) delete answers[q.key];
      }
      for (const [key, value] of Object.entries(body.answers)) {
        // confirmLock 동반 키(<질문키>__locked): 활동지 문항 목록엔 없지만, 이 값이
        // 저장돼야 새로고침 뒤에도 「확정」 잠금이 유지된다(worksheet-view 의 locked 판정).
        // 활동지에 그 문항이 있고 confirmLock 일 때만, "1"/"" 로만 받는다.
        if (key.endsWith("__locked")) {
          const base = allowed.get(key.slice(0, -"__locked".length));
          if (base?.confirmLock) answers[key] = String(value ?? "") === "1" ? "1" : "";
          continue;
        }
        /*
         * 라이브 발표 진행의 동료평가(pe_<발표자학번>)는 활동지에 미리 적힌 문항이 아니라
         * 발표자마다 화면에서 만들어지는 동적 키다. 그래서 allowed 에 없다 — 발표 단계인
         * 세션에서, 그 세션의 발표자 목록에 있는 학번일 때만 받는다(임의 키 쌓임은 여전히 차단).
         * 값은 rows JSON(점수 둘 + 피드백)이라 넉넉히 2000자로 받는다.
         */
        if (key.startsWith("pe_") && session.presentationPhase) {
          const isPresenter = (session.presenters ?? []).some((p) => `pe_${p.studentId}` === key);
          if (isPresenter) answers[key] = String(value ?? "").slice(0, 2000);
          continue;
        }
        /*
         * 앱 게시 링크 팝업(linkPromptStudentIds)이 내는 build_url. 오늘 활동지에 그 칸이
         * 없어도(발표 차시는 echo 로만 보여 준다) 팝업 대상 학생의 것은 받는다.
         */
        // 팝업이 보낸 요청(linkPrompt: true)일 때만 받는다. 활동지 자동 저장이 보내는 옛 값이
        // 팝업으로 막 낸 새 링크를 덮지 않게 하려는 것이다.
        const popupAllowed =
          body.linkPrompt === true &&
          (session.appLinkConfirm === true ||
            (session.linkPromptStudentIds ?? []).includes(me.studentId) ||
            (session.appLinkRecheckIds ?? []).includes(me.studentId));
        if (key === "build_url" && !allowed.has(key) && popupAllowed) {
          const link = normalizeUrl(String(value ?? "")).slice(0, 1000);
          // canva.link 짧은 주소가 편집 화면으로 가면 친구·선생님이 못 연다. 게시 링크를 다시 받는다
          if (link && (await resolveShortLinkKind(link)) === "editor") {
            return fail(
              "invalid_input",
              "이 링크는 캔바 편집 화면으로 열려서 친구들이 못 봐요. 캔바에서 [게시]를 눌러 나온 링크를 넣어 주세요.",
            );
          }
          answers[key] = link;
          continue;
        }
        if (key === "app_confirm" && popupAllowed) {
          const v = String(value ?? "");
          if (v === "ok" || v === "new") answers[key] = v;
          continue;
        }
        const question = allowed.get(key);
        // 활동지에 없는 키는 버린다 — 문서에 임의의 필드가 쌓이는 것을 막는다
        if (!question || question.kind === "traits") continue;
        // 서버가 직접 쓰는 AI 칸은 클라이언트가 못 덮는다 (위 설명 — 잘림·덮어쓰기 방지)
        if (serverOwned(question.kind)) continue;
        // 주소 칸(build_url·song_url 등, URL_ANSWER_KEYS)은 스킴이 빠지면 눌러도 안 열린다 —
        // 저장할 때 https:// 를 채운다
        const cleaned = URL_ANSWER_KEYS.has(key) ? normalizeUrl(String(value ?? "")) : String(value ?? "");
        /*
         * 친구들 목록에 그대로 뜨는 게임 이름 칸은 금칙어를 거른다(38차, 피드백 칸과 같은 필터).
         * 걸리면 그 칸만 새 값을 안 쓰고(옛 값 유지) 나머지 칸은 저장한다 - 코드 고친 것까지
         * 날아가면 안 되므로. 화면은 blocked 를 받아 그 칸 아래에 안내를 띄운다.
         */
        if (sharedTitleKeys.has(key) && (question.kind === "text" || question.kind === "long") && findBadWord(cleaned)) {
          blocked = { key, message: BAD_WORD_MESSAGE };
          continue;
        }
        answers[key] = cleaned.slice(0, question.maxLength || 500);
      }
      patch.answers = answers;
    }

    if (Array.isArray(body.traits)) {
      patch.traits = body.traits.filter((trait) => typeof trait === "string" && isTrait(trait));
    }

    if (body.sources && typeof body.sources === "object") {
      patch.sources = {
        site: String(body.sources.site ?? "").slice(0, 300),
        ai: String(body.sources.ai ?? "").slice(0, 300),
      };
    }

    /*
     * 뇌구조 AI 이미지(8회기) — brainImage 가 켜진 활동에서만, data URL 하나를 전용 필드에 저장한다.
     * 재생성하면 교체된다. 문서 1MB 한도를 넘는 값(클라이언트가 덜 줄였거나 조작)은 조용히 버린다 —
     * 통째로 쓰면 Firestore 가 문서를 거부해 다른 저장까지 함께 깨진다. 슬롯(두 번째 그림판)엔 안 붙인다.
     */
    let brainSaved = false;
    if (!slot && typeof body.brainImage === "string" && activity.brainImage) {
      const dataUrl = body.brainImage;
      if (dataUrl.startsWith("data:image/") && dataUrl.length <= BRAIN_IMAGE_LIMIT) {
        patch.brainImage = { dataUrl, at: Date.now() };
        brainSaved = true;
      }
    }

    const hasStrokes = Array.isArray(body.strokes);
    const texts = Array.isArray(body.texts) ? normalizeTexts(body.texts) : undefined;

    // 획과 함께 온 텍스트는 아래 트랜잭션에서 같이 쓴다 — 두 번 쓰면 서로 다른 시점의
    // 상태가 섞인다. 활동지처럼 텍스트만 보내온 경우에만 여기서 처리한다.
    if (texts && !hasStrokes) patch.texts = texts;

    if (Object.keys(patch).length > 0) {
      await updateArtifact(artifact.id, patch);
    }

    /*
     * 진도를 출석 문서에 적는다 — 교사 대시보드의 신호등이 이것으로 돈다.
     *
     * 방금 저장한 값으로 센다. artifact 는 저장 전에 읽은 것이라 patch 를 안 보면
     * 늘 한 박자 뒤처진다 — 마지막으로 쓴 칸이 진도에 안 들어간다.
     *
     * 밑줄로 시작하는 열쇠는 안내문이라 답할 것이 없다. 세면 아무도 100% 가 못 된다.
     */
    const savedAnswers = (patch.answers as Record<string, string> | undefined) ?? artifact.answers ?? {};
    const answeredKeys = Object.entries(savedAnswers)
      .filter(([key, value]) => !key.startsWith("_") && !key.endsWith("__locked") && String(value ?? "").trim())
      .map(([key]) => key);

    // -------------------------------------------------------------- 그림

    if (!hasStrokes) {
      // 슬롯(두 번째 그림판)은 진도 기록을 건드리지 않는다 — 출석 문서의 strokeCount·
      // answeredKeys 는 기본 활동(뇌구조) 신호등이라, 그래프 저장이 그걸 덮으면 안 된다.
      if (!slot) await recordWorkProgress(me.sessionId, me.studentId, { answeredKeys });
      return ok({ size: roughSize(artifact.strokes ?? []), warn: false, rejected: false, brainSaved, blocked });
    }

    const rev = Number(body.rev);
    if (!Number.isFinite(rev) || rev <= 0) {
      return fail("invalid_input", "저장 순번이 없습니다.");
    }

    const result = await writeStrokes(
      artifact.id,
      {
        mode: body.mode === "replace" ? "replace" : "append",
        strokes: normalizeStrokes(body.strokes as unknown[]),
        texts,
        rev,
      },
      { warn: SIZE_WARN_BYTES, reject: SIZE_REJECT_BYTES },
    );

    // 슬롯(두 번째 그림판)은 기본 활동 진도 신호등을 건드리지 않는다 (위 설명)
    if (!slot) {
      await recordWorkProgress(me.sessionId, me.studentId, {
        answeredKeys,
        strokeCount: result.total,
      });
    }

    return ok({
      size: result.size,
      warn: result.size > SIZE_WARN_BYTES,
      rejected: result.rejected,
      stale: result.stale,
      serverRev: result.serverRev,
      strokeCount: result.total,
      blocked,
    });
  });
}

/**
 * 들어온 획을 규격에 맞춘다.
 *
 * 좌표를 정수로 깎는 것이 용량에 가장 크게 듣는다. 클라이언트가 이미 단순화해서 보내지만,
 * 요청을 직접 만들어 보내면 소수점 수천 개짜리 배열이 들어올 수 있다. 서버가 다시 깎는다.
 */
function normalizeStrokes(raw: unknown[]): Stroke[] {
  const out: Stroke[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const stroke = item as { c?: unknown; w?: unknown; p?: unknown };

    if (!isValidColorIndex(stroke.c) || !isValidWidthIndex(stroke.w)) continue;
    if (!Array.isArray(stroke.p) || stroke.p.length < 2) continue;

    const points: number[] = [];
    const limit = Math.min(stroke.p.length, MAX_POINTS_PER_STROKE * 2);

    for (let i = 0; i + 1 < limit; i += 2) {
      const x = Number(stroke.p[i]);
      const y = Number(stroke.p[i + 1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      points.push(quantize(x, CANVAS_WIDTH), quantize(y, CANVAS_HEIGHT));
    }

    if (points.length >= 2) {
      out.push({ c: stroke.c as number, w: stroke.w as number, p: points });
    }
  }

  return out;
}

function normalizeTexts(raw: unknown[]): TextItem[] {
  const out: TextItem[] = [];

  // 텍스트가 수백 개 붙는 그림은 그림이 아니다. 상한을 둔다.
  for (const item of raw.slice(0, 40)) {
    if (!item || typeof item !== "object") continue;
    const text = item as { x?: unknown; y?: unknown; size?: unknown; content?: unknown };

    const content = String(text.content ?? "").trim().slice(0, 60);
    if (!content) continue;

    out.push({
      x: quantize(Number(text.x) || 0, CANVAS_WIDTH),
      y: quantize(Number(text.y) || 0, CANVAS_HEIGHT),
      size: Math.max(12, Math.min(160, Math.round(Number(text.size) || 48))),
      content,
    });
  }

  return out;
}
