import { fail, guard, ok, readJson } from "@/lib/api";
import {
  getGameVoteResult,
  getSession,
  listFeedbacksFor,
  moderateFeedback,
  studentNameMap,
  updateSession,
  voteClassKey,
} from "@/lib/db";
import { activityIdFor, displayName } from "@/lib/gallery";
import { classGames, voteConfigOf } from "@/lib/game-vote-server";
import { htmlHash } from "@/lib/play-window";
import { isTeacher, requireTeacher } from "@/lib/teacher-guard";
import { TEACHER_AUTHOR_ID, type ArtifactFeedback, type ClassSession } from "@/lib/types";
import { vibeCountSince } from "@/lib/vibe-fixed";

/**
 * 대표 후보 게임 시험하고 고치기 (38차, 교사).
 *
 * GET ?sessionId - 우리 반 대표 후보(37차 투표 결과)마다 받은 피드백(쓴 사람, 숨김·승인 상태),
 *   지금 코드로 점수 전송을 확인했는지, 이 수업 날 바이브 코딩으로 고친 횟수. 승인 대기 수.
 * POST - 악플 막기: 피드백 하나 숨기기/다시 보이기/승인, 대기 중 모두 승인, 승인 모드 켜고 끄기.
 */

const hasText = (row: ArtifactFeedback) => Boolean(row.foundTech?.trim() || row.question?.trim() || row.good?.trim());


/** 이 세션 반의 후보 결과와 그 후보들에 달린 (글 있는) 피드백 */
async function load(session: ClassSession) {
  const activityId = activityIdFor(session);
  const config = voteConfigOf(session);
  if (!activityId || !config) return null;
  const result = await getGameVoteResult(activityId, voteClassKey(session));
  // 38차: 목록에서 뺀(excluded) 대표 게임은 교사 패널에서도 안 보인다 (피드백 데이터는 그대로)
  const selected = (result?.selected ?? []).filter((row) => !row.excluded);
  const feedbacks = (await listFeedbacksFor(selected.map((row) => row.artifactId))).filter(hasText);
  return { activityId, config, selected, feedbacks };
}

export async function GET(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const sessionId = new URL(request.url).searchParams.get("sessionId");
    if (!sessionId) return fail("invalid_input");
    const session = await getSession(sessionId);
    if (!session) return fail("not_found");
    const loaded = await load(session);
    if (!loaded) return fail("not_found", "이 수업에는 대표 후보 게임이 없어요.");
    const { activityId, config, selected, feedbacks } = loaded;
    const approval = session.feedbackApproval === true;

    const games = new Map((await classGames(session, activityId, config)).map((game) => [game.artifact.id, game]));
    const names = await studentNameMap([
      ...selected.map((row) => row.studentId),
      ...feedbacks.map((row) => row.authorId).filter((id) => id !== TEACHER_AUTHOR_ID),
    ]);
    // 이 수업 날(한국 시각 0시)부터 고친 횟수
    const since = new Date(`${session.date}T00:00:00+09:00`).getTime();
    const pending = feedbacks.filter((row) => !row.hiddenByTeacher && !row.approvedByTeacher);

    return ok({
      htmlKey: config.htmlKey,
      approval,
      pendingCount: approval ? pending.length : 0,
      candidates: selected.map((row) => {
        const artifact = games.get(row.artifactId)?.artifact;
        const html = artifact?.answers?.[config.htmlKey] ?? "";
        return {
          artifactId: row.artifactId,
          studentId: row.studentId,
          author: displayName(names.get(row.studentId)),
          title: games.get(row.artifactId)?.title ?? row.title,
          rank: row.rank,
          joint: Boolean(row.joint),
          hasHtml: Boolean(html.trim()),
          scoreOk: Boolean(artifact?.scoreCheck && artifact.scoreCheck.hash === htmlHash(html)),
          fixesToday: vibeCountSince(artifact?.answers?.gu36_vibe, since),
          feedbacks: feedbacks
            .filter((fb) => fb.artifactId === row.artifactId)
            .map((fb) => ({
              id: fb.id,
              from: fb.authorId === TEACHER_AUTHOR_ID ? "선생님" : `${fb.authorId} ${displayName(names.get(fb.authorId))}`,
              good: fb.good ?? "",
              found: fb.foundTech ?? "",
              idea: fb.question ?? "",
              hidden: Boolean(fb.hiddenByTeacher),
              approved: Boolean(fb.approvedByTeacher),
              practiceBest: typeof fb.practiceBest === "number" ? fb.practiceBest : null,
              at: fb.updatedAt,
            })),
        };
      }),
    });
  });
}

export async function POST(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const body = await readJson<{
      sessionId?: string;
      action?: "hide" | "unhide" | "approve" | "approveAll" | "approval";
      feedbackId?: string;
      on?: boolean;
    }>(request);
    if (!body?.sessionId || !body.action) return fail("invalid_input");
    const session = await getSession(body.sessionId);
    if (!session) return fail("not_found");

    if (body.action === "approval") {
      await updateSession(session.id, { feedbackApproval: body.on === true });
      return ok();
    }

    const loaded = await load(session);
    if (!loaded) return fail("not_found");
    // 이 반 후보 게임에 달린 피드백만 손댈 수 있다
    const own = new Map(loaded.feedbacks.map((row) => [row.id, row]));

    if (body.action === "approveAll") {
      const targets = loaded.feedbacks.filter((row) => !row.hiddenByTeacher && !row.approvedByTeacher);
      for (const row of targets) await moderateFeedback(row.id, { approvedByTeacher: true });
      return ok({ approved: targets.length });
    }

    if (!body.feedbackId || !own.has(body.feedbackId)) return fail("not_found", "그 피드백을 찾을 수 없어요.");
    const patch =
      body.action === "hide"
        ? { hiddenByTeacher: true, approvedByTeacher: false }
        : body.action === "unhide"
          ? { hiddenByTeacher: false }
          : { approvedByTeacher: true, hiddenByTeacher: false };
    await moderateFeedback(body.feedbackId, patch);
    return ok();
  });
}
