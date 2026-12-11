import { deviceKey, fail, guard, ok, rateLimit, readJson } from "@/lib/api";
import {
  getArtifact,
  getSession,
  isSessionClosed,
  listSessionArtifacts,
  listFeedbacksFor,
  replyToFeedback,
  upsertFeedback,
  markPlayed,
  recordPracticeBest,
  voteClassKey,
} from "@/lib/db";
import { candidatesOfClasses, otherClassKeys } from "@/lib/cross-class-candidates";
import { activityIdFor, findByPublicId, isVisible, publicIdOf } from "@/lib/gallery";
import { readStudentSession } from "@/lib/session";
import { BAD_WORD_MESSAGE, findBadWord } from "@/lib/bad-words";
import { isReaction } from "@/lib/types";

/**
 * 작품 피드백.
 *
 * **자유 댓글이 아니다.** 칸이 두 개뿐이고 둘 다 무엇을 쓸지 정해져 있다 —
 * "그림에서 찾은 기술 하나", "궁금한 점 하나". 자유 입력이면 장난 글과 저격이 반드시
 * 들어오고, 그걸 관리하려면 신고·삭제·차단을 만들어야 한다. 9월에 사이버 폭력을 가르치는
 * 수업에서 플랫폼이 그 사고를 만들면 곤란하다 (PRD 3.5, 9장).
 *
 * 작품당 한 명이 한 장. 문서 ID 가 `작품ID__작성자학번` 이라 여러 장이 쌓이지 않는다.
 */

// 38차 피드백 8(12/11): 글상자 하나로 바꾸며 넉넉하게 (예전 200)
const MAX_LENGTH = 500;

export async function POST(request: Request) {
  return guard(async () => {
    const me = await readStudentSession();
    if (!me) return fail("session_expired");

    if (!rateLimit(await deviceKey("feedback"), 60, 60_000)) {
      return fail("too_many_attempts");
    }

    const session = await getSession(me.sessionId);
    if (!session) return fail("session_expired");
    if (isSessionClosed(session)) {
      return fail("session_expired", "수업이 끝나서 저장할 수 없어요.");
    }

    const activityId = activityIdFor(session);
    if (!activityId) return fail("not_found", "이 차시에는 그리기 활동이 없어요.");

    const body = await readJson<{
      artifactId?: string;
      foundTech?: string;
      question?: string;
      /** 38차 「좋았던 점」 */
      good?: string;
      /** 38차 연습 최고 기록 (게임이 보낸 점수) */
      practiceBest?: number;
      /** 38차 「해봄」: 게임을 열었다 */
      played?: boolean;
      /** 38차 점수만 저장 (practiceBest 와 함께) */
      practiceOnly?: boolean;
      /** 지금 눌러 둔 이모지 전부. 화면이 통째로 보내고 서버는 그대로 덮어쓴다 */
      reactions?: string[];
      /** 내가 받은 피드백에 다는 한 줄 답 */
      replyTo?: string;
      reply?: string;
    }>(request);
    if (!body) return fail("invalid_input");

    // 욕설·비하 거르기 (38차 교사 요청, 모든 차시 공통): 걸리면 저장하지 않는다
    for (const text of [body.foundTech, body.question, body.good, body.reply]) {
      if (typeof text === "string" && findBadWord(text)) return fail("invalid_input", BAD_WORD_MESSAGE);
    }

    // ---------------------------------------- 내가 받은 피드백에 답하기
    if (body.replyTo) {
      const mine = await getArtifact(activityId, me.studentId);
      if (!mine) return fail("not_found");

      // 내 작품에 달린 피드백인지 확인한다 — 남의 것에 답을 달 수 없게.
      // 화면이 보내오는 것은 익명화된 번호라, 내 작품의 피드백 안에서만 찾는다.
      const feedbacks = await listFeedbacksFor([mine.id]);
      const target = feedbacks.find((row) => publicIdOf(row.id) === body.replyTo);
      if (!target) return fail("not_found", "그 피드백을 찾을 수 없어요.");

      await replyToFeedback(target.id, String(body.reply ?? "").trim().slice(0, MAX_LENGTH));
      return ok();
    }

    // ------------------------------------------------ 친구 작품에 남기기
    if (!body.artifactId) return fail("invalid_input");

    // 감정을 쓰는 차시는 서로 주고받는 것 자체가 없다 (gallery 라우트와 같은 이유)
    if (session.activity?.galleryEnabled === false) {
      return fail("not_found", "이 수업에서는 서로 구경하기를 하지 않아요.");
    }

    /*
     * 학생이 보내오는 것은 진짜 문서 ID 가 아니라 되돌릴 수 없는 작품 번호다(익명화).
     * 그래서 같은 반의 볼 수 있는 작품만 모아 놓고 그 안에서 찾는다 —
     * 목록을 좁혀서 찾는 것 자체가 "볼 수 없는 작품에는 남길 수 없다"는 검사가 된다.
     */
    // 38차: 다른 반 대표 후보 게임에도 남길 수 있다 (② 「다른 반 게임 도전」, 후보 게임 차시만)
    const crossPool = session.activity?.galleryVoteCandidates
      ? (await candidatesOfClasses(activityId, otherClassKeys(voteClassKey(session)))).map((row) => row.artifact)
      : [];
    const visible = [...(await listSessionArtifacts(session, activityId)), ...crossPool].filter(isVisible);
    const target = findByPublicId(visible, body.artifactId);
    if (!target) return fail("not_found", "그 작품은 지금 볼 수 없어요.");

    if (target.studentId === me.studentId) {
      return fail("invalid_input", "내 작품에는 남길 수 없어요.");
    }

    // 38차 피드백 16: 점수 신호만 따로 저장 (피드백을 안 써도). 음이 아닌 정수, 상한, 더 클 때만
    if (body.practiceOnly === true) {
      if (!session.activity?.galleryVoteCandidates) return fail("invalid_input");
      const raw = body.practiceBest;
      if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) return fail("invalid_input");
      const score = Math.min(Math.round(raw), 1_000_000_000);
      const best = await recordPracticeBest(
        { artifactId: target.id, authorId: me.studentId, ownerId: target.studentId, classNo: session.classNo },
        score,
      );
      return ok({ practiceBest: best });
    }

    // 38차 피드백 13: 게임을 연 순간 「해봄」만 적는다 (글·승인은 그대로). 대표 게임 차시에서만
    if (body.played === true) {
      if (!session.activity?.galleryVoteCandidates) return fail("invalid_input");
      await markPlayed({ artifactId: target.id, authorId: me.studentId, ownerId: target.studentId, classNo: session.classNo });
      return ok();
    }

    /*
     * 보내온 칸만 고친다.
     *
     * 이모지 버튼과 글 입력은 서로 다른 요청으로 온다. 매번 전부 덮어쓰면 이모지를
     * 누르는 순간 이미 써 둔 글이 지워진다.
     */
    const patch: {
      foundTech?: string;
      question?: string;
      good?: string;
      practiceBest?: number;
      reactions?: string[];
    } = {};

    // 38차 연습 기록: 후보 게임 시험 차시에서만, 피드백 문서에 붙인다 (39차 대회 기록과 따로)
    if (
      session.activity?.galleryVoteCandidates &&
      typeof body.practiceBest === "number" &&
      Number.isFinite(body.practiceBest) &&
      body.practiceBest >= 0
    ) {
      patch.practiceBest = Math.min(Math.round(body.practiceBest), 1_000_000_000);
    }

    /*
     * 38차: 「좋았던 점」 칸이 있는 차시는 그 칸을 채워야 오류·개선점을 남길 수 있다.
     * 좋은 점을 먼저 찾게 해서 비난만 남는 글을 막는다 (교사 요청). 이모지만 누르는 것은 그대로 된다.
     */
    if (session.activity?.feedbackPrompts?.good) {
      const writing = typeof body.foundTech === "string" || typeof body.question === "string" || typeof body.good === "string";
      if (writing && !String(body.good ?? "").trim()) {
        return fail("invalid_input", "좋았던 점을 먼저 써 주세요.");
      }
      if (typeof body.good === "string") patch.good = body.good.trim().slice(0, MAX_LENGTH);
    }

    if (typeof body.foundTech === "string") {
      patch.foundTech = body.foundTech.trim().slice(0, MAX_LENGTH);
    }
    if (typeof body.question === "string") {
      patch.question = body.question.trim().slice(0, MAX_LENGTH);
    }
    if (Array.isArray(body.reactions)) {
      /*
       * 목록에 없는 이모지는 버린다. 자유 입력이면 이모지 칸이 또 하나의 댓글창이 된다.
       * 빈 배열은 "다 껐다" 는 뜻이라 그대로 통과시킨다.
       */
      patch.reactions = [...new Set(body.reactions.filter((r) => typeof r === "string" && isReaction(r)))];
    }

    // 38차(대표 게임): 글을 보낼 때는 빈칸이면 안 받는다 (글상자 하나, 12/11 교사)
    if (
      session.activity?.galleryVoteCandidates &&
      (typeof body.foundTech === "string" || typeof body.question === "string") &&
      !String(body.foundTech ?? "").trim() &&
      !String(body.question ?? "").trim() &&
      !String(body.good ?? "").trim()
    ) {
      return fail("invalid_input", "피드백을 적어 주세요.");
    }

    if (Object.keys(patch).length === 0) {
      return fail("invalid_input", "한 가지는 남겨 주세요.");
    }

    await upsertFeedback({
      artifactId: target.id,
      authorId: me.studentId,
      ownerId: target.studentId,
      classNo: session.classNo,
      ...patch,
    });

    // 문서 ID 는 돌려주지 않는다 — 학번이 들어 있고, 화면에서 쓰지도 않는다
    return ok();
  });
}
