import { deviceKey, fail, guard, ok, rateLimit, readJson } from "@/lib/api";
import { getArtifact, getSession, isSessionClosed, updateArtifact } from "@/lib/db";
import { activityIdFor } from "@/lib/gallery";
import { voteConfigOf } from "@/lib/game-vote-server";
import { htmlHash } from "@/lib/play-window";
import { readStudentSession } from "@/lib/session";

/**
 * 내 게임 점수 전송 확인 (37차). 학생 화면이 내 게임에서 점수 신호를 받으면 그때 돌린 코드의 지문만 보낸다.
 * 저장된 게임 코드와 지문이 같을 때만 artifact.scoreCheck 에 남긴다. **점수는 받지도 저장하지도 않는다**
 * (38차 기록 경쟁에서 따로 만든다). 투표 설정이 없는 차시는 아무것도 안 한다.
 */
export async function POST(request: Request) {
  return guard(async () => {
    const me = await readStudentSession();
    if (!me) return fail("session_expired");
    if (!rateLimit(await deviceKey("score-check"), 20, 60_000)) return fail("too_many_attempts");

    const session = await getSession(me.sessionId);
    if (!session) return fail("session_expired");
    if (isSessionClosed(session)) return ok({ matched: false });
    const activityId = activityIdFor(session);
    const config = voteConfigOf(session);
    if (!activityId || !config) return ok({ matched: false });

    const body = await readJson<{ hash?: unknown }>(request);
    if (!body || typeof body.hash !== "string" || body.hash.length > 40) return fail("invalid_input");

    const mine = await getArtifact(activityId, me.studentId);
    const html = mine?.answers?.[config.htmlKey] ?? "";
    if (!mine || !html.trim() || htmlHash(html) !== body.hash) return ok({ matched: false });
    if (mine.scoreCheck?.hash !== body.hash) {
      await updateArtifact(mine.id, { scoreCheck: { hash: body.hash, at: Date.now() } });
    }
    return ok({ matched: true });
  });
}
