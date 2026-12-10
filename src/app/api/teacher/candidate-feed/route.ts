import { fail, guard, ok, readJson } from "@/lib/api";
import { listFeedbacksFor, moderateFeedback, studentNameMap } from "@/lib/db";
import { CANDIDATE_CLASSES, candidatesOfClasses } from "@/lib/cross-class-candidates";
import { displayName } from "@/lib/gallery";
import { isTeacher, requireTeacher } from "@/lib/teacher-guard";
import { TEACHER_AUTHOR_ID } from "@/lib/types";

/**
 * 대표 후보 게임 피드백 승인 피드 (38차, 교사, 12/11 교사 결정).
 *
 * 수업 세션과 상관없이 1~3반 후보 게임에 달린 피드백을 한 줄로 모은다. 다른 반 게임에 온 것도
 * 같이 - 1-3 수업 중에도 다른 반 피드백을 승인할 수 있게. 교사는 「승인」 「거절(숨김)」만 누른다.
 *
 * GET  - 승인 대기 피드백(오래된 것부터)과 대기 수
 * POST { feedbackId, action: "approve" | "reject" }
 */

const ACTIVITY_ID = "game-upgrade";

async function loadAll() {
  const candidates = await candidatesOfClasses(ACTIVITY_ID, CANDIDATE_CLASSES);
  const byId = new Map(candidates.map((row) => [row.artifact.id, row]));
  const feedbacks = (await listFeedbacksFor([...byId.keys()])).filter(
    (row) => row.foundTech?.trim() || row.question?.trim() || row.good?.trim(),
  );
  return { byId, feedbacks };
}

export async function GET() {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const { byId, feedbacks } = await loadAll();
    const pending = feedbacks
      .filter((row) => !row.hiddenByTeacher && !row.approvedByTeacher)
      .sort((a, b) => a.updatedAt - b.updatedAt);
    const names = await studentNameMap([
      ...pending.map((row) => row.authorId).filter((id) => id !== TEACHER_AUTHOR_ID),
      ...pending.map((row) => byId.get(row.artifactId)?.artifact.studentId ?? ""),
    ].filter(Boolean));

    return ok({
      pendingCount: pending.length,
      approvedCount: feedbacks.filter((row) => row.approvedByTeacher && !row.hiddenByTeacher).length,
      rejectedCount: feedbacks.filter((row) => row.hiddenByTeacher).length,
      pending: pending.map((row) => {
        const game = byId.get(row.artifactId);
        const ownerId = game?.artifact.studentId ?? "";
        return {
          id: row.id,
          game: `1-${game?.classKey ?? "?"} · ${game?.title ?? "게임"}`,
          owner: `${ownerId} ${displayName(names.get(ownerId))}`,
          from: row.authorId === TEACHER_AUTHOR_ID ? "선생님" : `${row.authorId} ${displayName(names.get(row.authorId))}`,
          good: row.good ?? "",
          found: row.foundTech ?? "",
          idea: row.question ?? "",
          practiceBest: typeof row.practiceBest === "number" ? row.practiceBest : null,
          at: row.updatedAt,
        };
      }),
    });
  });
}

export async function POST(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const body = await readJson<{ feedbackId?: string; action?: "approve" | "reject" | "approveAll"; ids?: string[] }>(
      request,
    );
    const { feedbacks } = await loadAll();
    // 화면에 보이던 대기 건만 한 번에 승인한다 (누르는 사이 새로 온 것은 건드리지 않는다)
    if (body?.action === "approveAll" && Array.isArray(body.ids)) {
      const wanted = new Set(body.ids);
      const targets = feedbacks.filter((row) => wanted.has(row.id) && !row.hiddenByTeacher && !row.approvedByTeacher);
      for (const row of targets) await moderateFeedback(row.id, { approvedByTeacher: true });
      return ok({ approved: targets.length });
    }
    if (!body?.feedbackId || (body.action !== "approve" && body.action !== "reject")) return fail("invalid_input");
    // 후보 게임에 달린 피드백만 손댄다
    if (!feedbacks.some((row) => row.id === body.feedbackId)) return fail("not_found", "그 피드백을 찾을 수 없어요.");
    await moderateFeedback(
      body.feedbackId,
      body.action === "approve"
        ? { approvedByTeacher: true, hiddenByTeacher: false }
        : { hiddenByTeacher: true, approvedByTeacher: false },
    );
    return ok();
  });
}
