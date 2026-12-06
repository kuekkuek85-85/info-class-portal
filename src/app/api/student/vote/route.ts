import { deviceKey, fail, guard, ok, rateLimit, readJson } from "@/lib/api";
import {
  getGameVote,
  getGameVoteResult,
  getSession,
  isSessionClosed,
  setGameVote,
  studentNameMap,
  voteClassKey,
} from "@/lib/db";
import { activityIdFor, displayName, publicIdOf } from "@/lib/gallery";
import { checkPicks, orderFor } from "@/lib/game-vote";
import { classGames, voteConfigOf } from "@/lib/game-vote-server";
import { readStudentSession } from "@/lib/session";

/**
 * 우리 반 대표 후보 투표 (37차, 학생).
 *
 * 익명 원칙(교사 결정): 학생에게는 만든 사람도, 누가 누구에게 투표했는지도 내보내지 않는다.
 * 게임은 공개 번호(publicIdOf)와 이름(없으면 「게임 N」)으로만 나가고, 차례는 학생마다 섞는다.
 * 대표 후보로 뽑힌 게임만 발표(결과)에서 만든 사람을 축하하며 공개한다.
 *
 * GET            - 기준·표 수·게임 목록·내 표·결과(교사가 후보를 정했으면)
 * GET ?play=번호 - 그 게임 코드 한 편 (실행 단추가 누를 때만 받는다. 목록에 28편 코드를 싣지 않는다)
 * POST {picks}   - 표 저장(덮어쓰기). 교사가 후보를 정하면 닫힌다.
 */

async function context() {
  const me = await readStudentSession();
  if (!me) return { error: fail("session_expired") } as const;
  const session = await getSession(me.sessionId);
  if (!session) return { error: fail("session_expired") } as const;
  const activityId = activityIdFor(session);
  const config = voteConfigOf(session);
  if (!activityId || !config) return { error: fail("not_found", "이 수업에는 투표가 없어요.") } as const;
  return { me, session, activityId, config, classKey: voteClassKey(session) } as const;
}

export async function GET(request: Request) {
  return guard(async () => {
    const ctx = await context();
    if (ctx.error) return ctx.error;
    const { me, session, activityId, config, classKey } = ctx;

    const games = await classGames(session, activityId, config);

    const play = new URL(request.url).searchParams.get("play");
    if (play) {
      const game = games.find((row) => row.publicId === play);
      if (!game) return fail("not_found", "게임을 찾지 못했어요.");
      return ok({ html: game.artifact.answers?.[config.htmlKey] ?? "", title: game.title });
    }

    const [myVote, result] = await Promise.all([
      getGameVote(activityId, classKey, me.studentId),
      getGameVoteResult(activityId, classKey),
    ]);
    const byArtifact = new Map(games.map((row) => [row.artifact.id, row]));
    const names = result ? await studentNameMap(result.selected.map((row) => row.studentId)) : null;

    return ok({
      criterion: config.criterion,
      votesPerStudent: config.votesPerStudent,
      topN: config.topN,
      allowSelf: config.allowSelf === true,
      games: orderFor(
        games.map((row) => ({ id: row.publicId, title: row.title, mine: row.artifact.studentId === me.studentId })),
        me.studentId,
      ),
      myPicks: (myVote?.picks ?? []).map((id) => byArtifact.get(id)?.publicId).filter(Boolean),
      closed: Boolean(result),
      result: result
        ? result.selected.map((row) => ({
            id: publicIdOf(row.artifactId),
            rank: row.rank,
            // 「공동 5등」 표시용 (같은 등수가 둘 이상)
            joint: row.joint ?? result.selected.filter((other) => other.rank === row.rank).length > 1,
            votes: row.votes,
            title: byArtifact.get(row.artifactId)?.title ?? row.title,
            // 대표 후보만 만든 사람을 공개한다 (교사 결정: 축하하며 이름을 보여 준다)
            author: names ? displayName(names.get(row.studentId)) : "",
            playable: byArtifact.has(row.artifactId),
          }))
        : null,
    });
  });
}

export async function POST(request: Request) {
  return guard(async () => {
    const ctx = await context();
    if (ctx.error) return ctx.error;
    const { me, session, activityId, config, classKey } = ctx;

    if (!rateLimit(await deviceKey("vote"), 30, 60_000)) return fail("too_many_attempts");
    if (isSessionClosed(session)) return fail("session_expired", "수업이 끝나서 투표할 수 없어요.");
    if (await getGameVoteResult(activityId, classKey)) {
      return fail("invalid_input", "투표가 끝났어요. 선생님이 결과를 발표했어요.");
    }

    const body = await readJson<{ picks?: unknown }>(request);
    if (!body) return fail("invalid_input");

    const games = await classGames(session, activityId, config);
    const mine = games.find((row) => row.artifact.studentId === me.studentId) ?? null;
    const checked = checkPicks(body.picks, {
      allowed: new Set(games.map((row) => row.publicId)),
      mine: mine?.publicId ?? null,
      max: config.votesPerStudent,
      allowSelf: config.allowSelf,
    });
    if (!checked.ok) return fail("invalid_input", checked.reason);

    const byPublic = new Map(games.map((row) => [row.publicId, row.artifact.id]));
    await setGameVote({
      activityId,
      classKey,
      studentId: me.studentId,
      sessionId: session.id,
      picks: checked.picks.map((id) => byPublic.get(id) ?? "").filter(Boolean),
      updatedAt: Date.now(),
    });
    return ok({ saved: checked.picks.length });
  });
}
