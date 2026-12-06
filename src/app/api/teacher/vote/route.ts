import { fail, guard, ok, readJson } from "@/lib/api";
import {
  deleteGameVoteResult,
  getGameVoteResult,
  getSession,
  listGameVotes,
  setGameVoteResult,
  studentNameMap,
  voteClassKey,
} from "@/lib/db";
import { activityIdFor, displayName } from "@/lib/gallery";
import { rankGames, tally } from "@/lib/game-vote";
import { classGames, voteConfigOf } from "@/lib/game-vote-server";
import { htmlHash } from "@/lib/play-window";
import { isTeacher, requireTeacher } from "@/lib/teacher-guard";

/**
 * 우리 반 대표 게임 투표 (37차, 교사). 교사 화면에서는 만든 사람·투표한 사람이 다 보인다.
 *
 * GET    ?sessionId - 게임별 득표·등수·동점 후보·투표자, 확정 결과
 * POST   {sessionId, selected: 작품ID[]} - 대표 확정(반별 저장, 38차 대회 때 다시 읽는다). 확정하면 투표가 닫힌다
 * DELETE ?sessionId - 확정 취소(투표 다시 열기)
 */

async function load(sessionId: string | null) {
  if (!sessionId) return { error: fail("invalid_input") } as const;
  const session = await getSession(sessionId);
  if (!session) return { error: fail("not_found") } as const;
  const activityId = activityIdFor(session);
  const config = voteConfigOf(session);
  if (!activityId || !config) return { error: fail("not_found", "이 수업에는 투표가 없어요.") } as const;
  const classKey = voteClassKey(session);
  const [games, votes] = await Promise.all([
    classGames(session, activityId, config),
    listGameVotes(activityId, classKey),
  ]);
  const counts = tally(votes, games.map((row) => row.artifact.id));
  return { session, activityId, config, classKey, games, votes, counts } as const;
}

export async function GET(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const ctx = await load(new URL(request.url).searchParams.get("sessionId"));
    if (ctx.error) return ctx.error;
    const { activityId, config, classKey, games, votes, counts } = ctx;

    const { ranked, openSeats } = rankGames(counts, config.topN);
    const names = await studentNameMap([
      ...games.map((row) => row.artifact.studentId),
      ...votes.map((row) => row.studentId),
    ]);
    const byId = new Map(games.map((row) => [row.artifact.id, row]));
    const result = await getGameVoteResult(activityId, classKey);

    return ok({
      config,
      voterCount: votes.filter((row) => row.picks.length > 0).length,
      openSeats,
      games: ranked.map((row) => {
        const game = byId.get(row.id);
        return {
          artifactId: row.id,
          studentId: game?.artifact.studentId ?? "",
          author: displayName(names.get(game?.artifact.studentId ?? "")),
          title: game?.title ?? "",
          number: game?.number ?? 0,
          votes: row.votes,
          rank: row.rank,
          status: row.status,
          // 지금 코드로 점수 전송을 한 번이라도 확인했는가 (점수 자체는 저장하지 않는다)
          scoreOk: Boolean(
            game?.artifact.scoreCheck &&
              game.artifact.scoreCheck.hash === htmlHash(game.artifact.answers?.[config.htmlKey] ?? ""),
          ),
          voters: votes
            .filter((vote) => vote.picks.includes(row.id))
            .map((vote) => displayName(names.get(vote.studentId))),
        };
      }),
      result: result
        ? {
            savedAt: result.savedAt,
            selected: result.selected.map((row) => ({
              ...row,
              author: displayName(names.get(row.studentId)),
            })),
          }
        : null,
    });
  });
}

export async function POST(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const body = await readJson<{ sessionId?: string; selected?: unknown }>(request);
    if (!body || !Array.isArray(body.selected)) return fail("invalid_input");
    const ctx = await load(body.sessionId ?? null);
    if (ctx.error) return ctx.error;
    const { session, activityId, classKey, games, votes, counts } = ctx;

    const byId = new Map(games.map((row) => [row.artifact.id, row]));
    const picked = [...new Set(body.selected.filter((id): id is string => typeof id === "string" && byId.has(id)))];
    if (picked.length === 0) return fail("invalid_input", "대표 게임을 하나 이상 골라 주세요.");

    // 확정 순서 = 득표순. 등수는 같은 표면 같은 등수
    const ordered = picked
      .map((id) => ({ id, votes: counts.get(id) ?? 0 }))
      .sort((a, b) => b.votes - a.votes || a.id.localeCompare(b.id));
    const selected = ordered.map((row) => {
      const game = byId.get(row.id)!;
      return {
        artifactId: row.id,
        studentId: game.artifact.studentId,
        title: game.title,
        votes: row.votes,
        rank: ordered.filter((other) => other.votes > row.votes).length + 1,
      };
    });
    await setGameVoteResult({
      activityId,
      classKey,
      sessionId: session.id,
      selected,
      voterCount: votes.filter((row) => row.picks.length > 0).length,
      savedAt: Date.now(),
    });
    return ok({ saved: selected.length });
  });
}

export async function DELETE(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;
    const ctx = await load(new URL(request.url).searchParams.get("sessionId"));
    if (ctx.error) return ctx.error;
    await deleteGameVoteResult(ctx.activityId, ctx.classKey);
    return ok({ reopened: true });
  });
}
