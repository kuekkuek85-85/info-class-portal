import { fail, guard, ok, readJson } from "@/lib/api";
import { BAD_WORD_MESSAGE, findBadWord } from "@/lib/bad-words";
import { cleanReason } from "@/lib/class-poll";
import { findPollQuestion, getPoll, pollItemsOf, writeVote } from "@/lib/class-poll-store";
import { buildPollView } from "@/lib/class-poll-view";
import { getSession, isSessionClosed } from "@/lib/db";
import { checkCrisis } from "@/lib/emotion-lens";
import { readStudentSession } from "@/lib/session";

/**
 * 반 전체 밸런스 투표(class_poll) - 학생. GET ?key= 지금 문제·공개된 분포·이유, POST 내 선택+이유.
 *
 * ## 프라이버시
 * 학생 화면엔 이름·학번을 보내지 않는다(분포 숫자와 이유 글만, 순서는 고정 섞기). 교사가 숨긴
 * 이유와 위기 신호가 걸린 이유는 빠진다. 위기 신호 글은 저장하지 않고 표시만 남긴다(Gemini 미사용,
 * 로그에도 남기지 않는다). 이유는 한 줄 60자, 바른 말 필터를 거친다.
 */

export async function GET(request: Request) {
  return guard(async () => {
    const me = await readStudentSession();
    if (!me) return fail("session_expired");
    const session = await getSession(me.sessionId);
    if (!session) return fail("session_expired");
    const key = (new URL(request.url).searchParams.get("key") ?? "").trim();
    const items = pollItemsOf(findPollQuestion(session, key));
    if (items.length === 0) return fail("not_found");

    const poll = await getPoll(session.id, key);
    if (!poll || poll.index < 0 || poll.index >= items.length) return ok({ started: false });

    const votes = poll.votes[String(poll.index)] ?? {};
    const mine = votes[me.studentId] ?? {};
    const view = buildPollView({
      items,
      index: poll.index,
      stage: poll.stage,
      votes,
      hidden: poll.hidden[String(poll.index)] ?? {},
      seed: `${session.id}:${key}:${poll.index}`,
    });
    return ok({
      ...view,
      my: {
        first: mine.first ?? null,
        firstReason: mine.firstReason ?? "",
        final: mine.final ?? null,
        finalReason: mine.finalReason ?? "",
      },
    });
  });
}

export async function POST(request: Request) {
  return guard(async () => {
    const me = await readStudentSession();
    if (!me) return fail("session_expired");
    const session = await getSession(me.sessionId);
    if (!session) return fail("session_expired");
    if (isSessionClosed(session)) return fail("session_expired", "이 수업은 끝났어요.");

    const body = await readJson<{ key?: string; index?: number; round?: string; choice?: number; reason?: string }>(request);
    const key = (body?.key ?? "").trim();
    const items = pollItemsOf(findPollQuestion(session, key));
    const poll = await getPoll(session.id, key);
    if (!poll || poll.index < 0 || poll.index >= items.length) {
      return fail("invalid_input", "아직 시작하지 않았어요.");
    }
    if (body?.index !== poll.index) return fail("invalid_input", "문제가 바뀌었어요. 화면을 다시 볼게요.");

    const round = body?.round === "final" ? "final" : "first";
    if (round === "first" && poll.stage !== "first") return fail("invalid_input", "1차 선택은 마감됐어요.");
    if (round === "final" && poll.stage !== "shown") {
      return fail("invalid_input", poll.stage === "first" ? "선생님이 공개한 뒤에 최종 선택을 해요." : "최종 선택은 마감됐어요.");
    }

    const choice = Number(body?.choice);
    if (!Number.isInteger(choice) || choice < 0 || choice >= items[poll.index].choices.length) {
      return fail("invalid_input", "보기 하나를 골라 주세요.");
    }
    const reason = cleanReason(body?.reason);
    if (Array.from(reason).length < 2) return fail("invalid_input", "이유를 한 줄 써 주세요.");
    if (findBadWord(reason)) return fail("invalid_input", BAD_WORD_MESSAGE);

    await writeVote({
      sessionId: session.id,
      key,
      index: poll.index,
      studentId: me.studentId,
      round,
      choice,
      reason,
      crisis: checkCrisis(reason),
    });
    return ok({ saved: true });
  });
}
