import { fail, guard, ok } from "@/lib/api";
import { getArtifact, getSession, listSessionArtifacts } from "@/lib/db";
import { candidatesOfClasses, CANDIDATE_CLASSES } from "@/lib/cross-class-candidates";
import { activityIdFor, findByPublicId, isVisible } from "@/lib/gallery";
import { contestStandings, practiceLeaderboard } from "@/lib/practice-leaderboard";
import { readStudentSession } from "@/lib/session";

/**
 * 38차 게임별 연습 순위표 (피드백 17). 대표 게임 차시에서만.
 *
 * GET ?artifactId=<작품 번호> - 그 대표 게임의 순위 (친구 게임 보기 창)
 * GET ?mine=1                 - 내 게임의 순위 (대표 학생 「내 게임 고치기」)
 *
 * 상위 5명의 「1-반 이름」·점수와 내 순위만 돌려준다. 볼 수 있는 대표 게임(1~3반) 안에서만 찾는다.
 */
export async function GET(request: Request) {
  return guard(async () => {
    const me = await readStudentSession();
    if (!me) return fail("session_expired");
    const session = await getSession(me.sessionId);
    if (!session) return fail("session_expired");
    if (!session.activity?.galleryVoteCandidates) return fail("not_found", "이 수업에는 순위표가 없어요.");
    const activityId = activityIdFor(session);
    if (!activityId) return fail("not_found");

    const params = new URL(request.url).searchParams;
    // 반대항전(12/16): 네 반 대표 게임 전체로 반별 순위 (반 번호·점수만 나간다)
    if (params.get("classes") === "1") {
      const games = (await candidatesOfClasses(activityId, CANDIDATE_CLASSES)).map((row) => ({
        artifactId: row.artifact.id,
        ownerId: row.artifact.studentId,
      }));
      // 12/16 기본안: 반 순위 = 학급 총합, 내 개인점수와 전체 순위(선생님 제외)만 함께
      const { classes, personal } = await contestStandings(games);
      const mine = personal.find((row) => row.authorId === me.studentId);
      return ok({
        classes,
        games: games.length,
        me: mine ? { points: mine.points, place: mine.place, of: personal.length } : null,
      });
    }
    if (params.get("mine") === "1") {
      const mine = await getArtifact(activityId, me.studentId);
      if (!mine) return ok({ top: [], me: null, total: 0 });
      return ok({ ...(await practiceLeaderboard(mine.id, me.studentId, null)) });
    }

    const publicId = params.get("artifactId") ?? "";
    if (!publicId) return fail("invalid_input");
    // 우리 반 작품 + 1~3반 대표 게임 안에서만 찾는다 (작품 번호는 되돌릴 수 없는 익명 번호)
    const cross = (await candidatesOfClasses(activityId, CANDIDATE_CLASSES)).map((row) => row.artifact);
    const pool = [...(await listSessionArtifacts(session, activityId)), ...cross].filter(isVisible);
    const target = findByPublicId(pool, publicId);
    if (!target) return fail("not_found", "그 게임은 지금 볼 수 없어요.");
    return ok({ ...(await practiceLeaderboard(target.id, target.studentId, me.studentId)) });
  });
}
