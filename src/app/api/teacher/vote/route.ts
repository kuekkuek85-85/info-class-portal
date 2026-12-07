import { fail, guard, ok, readJson } from "@/lib/api";
import {
  deleteGameVoteResult,
  getGameVoteResult,
  getSession,
  listAttendance,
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
 * 우리 반 대표 후보 투표 (37차, 교사). 교사 화면에서는 만든 사람·투표한 사람이 다 보인다.
 *
 * GET    ?sessionId - 게임별 득표·등수·동점 후보·투표자, 정한 후보
 * POST   {sessionId, selected: 작품ID[]} - 후보 정하기(반별 저장, 38차 대회 때 다시 읽는다). 정하면 투표가 닫힌다
 * DELETE ?sessionId - 후보 취소(투표 다시 열기)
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
    const { session, activityId, config, classKey, games, votes, counts } = ctx;

    const ranked = rankGames(counts, config.topN);
    // 출석한 학생마다 투표 상태 (12/7 교사 요청: 누가 아직 안 했는지 보고 독려). 누구에게 냈는지는 싣지 않는다
    const attendance = await listAttendance(session.id);
    const names = await studentNameMap([
      ...games.map((row) => row.artifact.studentId),
      ...votes.map((row) => row.studentId),
      ...attendance.map((row) => row.studentId),
    ]);
    const picksBy = new Map(votes.map((row) => [row.studentId, row.picks.length]));
    const roster = [...new Set(attendance.map((row) => row.studentId))]
      .sort((a, b) => a.localeCompare(b))
      .map((studentId) => ({
        studentId,
        name: displayName(names.get(studentId)),
        picks: picksBy.get(studentId) ?? 0,
      }));
    const byId = new Map(games.map((row) => [row.artifact.id, row]));
    const result = await getGameVoteResult(activityId, classKey);

    return ok({
      config,
      voterCount: votes.filter((row) => row.picks.length > 0).length,
      roster,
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
          joint: row.joint,
          selected: row.selected,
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

    const body = await readJson<{ sessionId?: string }>(request);
    if (!body) return fail("invalid_input");
    const ctx = await load(body.sessionId ?? null);
    if (ctx.error) return ctx.error;
    const { session, activityId, config, classKey, games, votes, counts } = ctx;

    /*
     * 교사가 고르지 않는다(12/7 교사 결정): 등수가 topN 이내인 게임은 모두 후보다.
     * 5등이 동점이면 동점 게임 모두 공동 5등으로 들어가 후보가 topN 개보다 많을 수 있다. 0표는 제외.
     */
    const byId = new Map(games.map((row) => [row.artifact.id, row]));
    const selected = rankGames(counts, config.topN)
      .filter((row) => row.selected && byId.has(row.id))
      .map((row) => {
        const game = byId.get(row.id)!;
        return {
          artifactId: row.id,
          studentId: game.artifact.studentId,
          title: game.title,
          votes: row.votes,
          rank: row.rank,
          joint: row.joint,
        };
      });
    if (selected.length === 0) return fail("invalid_input", "아직 표를 받은 게임이 없어요.");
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
