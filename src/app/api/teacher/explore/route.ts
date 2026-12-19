import { fail, guard, ok, readJson } from "@/lib/api";
import { getSession, listAttendance, studentNameMap } from "@/lib/db";
import { cleanSettings, isRealSeat, rankExplore } from "@/lib/explore-vote";
import {
  ballotsOf,
  bundleOf,
  exploreConfigOf,
  exploreGames,
  exploreSettings,
  listExploreVotes,
  saveExploreSettings,
} from "@/lib/explore-vote-store";
import { isTeacher, requireTeacher } from "@/lib/teacher-guard";

/**
 * 모든 게임 해 보기와 투표 (41차, 교사). 교사 화면에서만 만든 사람과 이유가 보인다.
 *
 * GET  ?sessionId         - 두 반 합산 결과(득표수·해 본 사람·득표율), 만든 반별 상위, 오늘 출석 학생 진행
 * GET  ?sessionId&play=ID - 게임 코드 한 편
 * POST {sessionId, settings} - 뽑는 수·묶는 방법·정렬·뺀 게임 (바뀐 칸만 보내면 된다)
 */

async function load(sessionId: string | null | undefined) {
  if (!sessionId) return { error: fail("invalid_input") } as const;
  const session = await getSession(sessionId);
  if (!session) return { error: fail("not_found") } as const;
  const config = exploreConfigOf(session);
  if (!config) return { error: fail("not_found", "이 수업에는 게임 투표가 없어요.") } as const;
  const bundleId = bundleOf(session, config);
  const [games, settings] = await Promise.all([exploreGames(config), exploreSettings(bundleId, config)]);
  return { session, config, bundleId, games, settings } as const;
}

export async function GET(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;
    const params = new URL(request.url).searchParams;
    const ctx = await load(params.get("sessionId"));
    if (ctx.error) return ctx.error;
    const { session, config, bundleId, games, settings } = ctx;
    const byId = new Map(games.map((g) => [g.artifactId, g]));

    const play = params.get("play");
    if (play) {
      const game = byId.get(play);
      return game ? ok({ html: game.html }) : fail("not_found", "게임을 찾지 못했어요.");
    }

    const [docs, attendance] = await Promise.all([listExploreVotes(bundleId), listAttendance(session.id)]);
    const ballots = ballotsOf(docs);
    const reasons = new Map<string, string[]>();
    for (const b of ballots) {
      if (!isRealSeat(b.studentId)) continue;
      for (const p of b.picks) if (p.reason) reasons.set(p.id, [...(reasons.get(p.id) ?? []), p.reason]);
    }
    const names = await studentNameMap(attendance.map((a) => a.studentId));
    const mine = new Map(docs.map((d) => [d.studentId, d]));

    return ok({
      settings,
      voterClasses: config.voterClasses,
      votesPerStudent: config.votesPerStudent,
      voterCount: ballots.filter((b) => isRealSeat(b.studentId) && b.picks.length > 0).length,
      roster: [...new Set(attendance.map((a) => a.studentId))].sort().map((studentId) => ({
        studentId,
        name: names.get(studentId)?.name ?? "",
        played: mine.get(studentId)?.played?.length ?? 0,
        picks: mine.get(studentId)?.picks?.length ?? 0,
      })),
      games: rankExplore(games.map((g) => ({ id: g.artifactId, classNo: g.classNo })), ballots, settings).map((row) => {
        const game = byId.get(row.id)!;
        return {
          ...row,
          studentId: game.studentId,
          author: game.author,
          number: game.number,
          title: game.title,
          reasons: reasons.get(row.id) ?? [],
        };
      }),
    });
  });
}

export async function POST(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;
    const body = await readJson<{ sessionId?: string; settings?: unknown }>(request);
    const ctx = await load(body?.sessionId);
    if (ctx.error) return ctx.error;
    const settings = cleanSettings(body?.settings, ctx.settings);
    await saveExploreSettings(ctx.bundleId, settings);
    return ok({ settings });
  });
}
