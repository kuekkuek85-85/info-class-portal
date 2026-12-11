import { fail, guard, ok } from "@/lib/api";
import { getGameVoteResult, getSession, voteClassKey } from "@/lib/db";
import { activityIdFor } from "@/lib/gallery";
import { readStudentSession } from "@/lib/session";

/**
 * 38차 역할별 단계: 내가 우리 반 대표 후보인가 (37차 투표 결과).
 * 내 것 한 가지만 돌려준다 - 누가 후보인지 목록은 내보내지 않는다.
 */
export async function GET() {
  return guard(async () => {
    const me = await readStudentSession();
    if (!me) return fail("session_expired");
    const session = await getSession(me.sessionId);
    if (!session) return fail("session_expired");
    const activityId = activityIdFor(session);
    if (!activityId || !session.activity?.galleryVoteCandidates) return ok({ candidate: false });
    const result = await getGameVoteResult(activityId, voteClassKey(session));
    // 피드백 19(12/11): 목록에서 뺀(excluded) 대표 게임의 제작자는 대표 학생이 아니다 (게임 테스터)
    return ok({ candidate: (result?.selected ?? []).some((row) => row.studentId === me.studentId && !row.excluded) });
  });
}
