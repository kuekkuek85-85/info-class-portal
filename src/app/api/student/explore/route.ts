import { deviceKey, fail, guard, ok, rateLimit, readJson } from "@/lib/api";
import { getSession, isSessionClosed } from "@/lib/db";
import { checkExplorePicks } from "@/lib/explore-vote";
import {
  bundleOf,
  ensureExploreVote,
  exploreConfigOf,
  exploreGames,
  exploreSettings,
  getExploreVote,
  giveMoreGames,
  markExplorePlayed,
  orderAllGames,
  saveExplorePicks,
} from "@/lib/explore-vote-store";
import { readStudentSession } from "@/lib/session";

/**
 * 모든 게임 해 보기와 투표 (41차, 학생).
 *
 * 익명: 만든 사람의 이름·학번은 응답 어디에도 싣지 않는다. 게임은 공개 번호(서버 열쇠로 서명한 값),
 * 순서 번호, 만든 반(12/21 교사 요청: 반별 탭), 이름·소개(만든 사람 이름·학번은 가린 사본)로만 나간다.
 * 내 게임은 아예 오지 않는다.
 *
 * GET                    - 후보 게임 전부(학생마다 시작점이 다른 차례), 해 봤는지, 내 표
 * POST {play: 번호}      - 게임 코드 한 편을 주고 「해 봄」으로 적는다
 * POST {more: true}      - 받은 게임을 다 해 봤으면 몇 편 더 받는다
 * POST {picks: [{id, reason}]} - 표 저장(덮어쓰기). 해 본 게임만
 */

async function context() {
  const me = await readStudentSession();
  if (!me) return { error: fail("session_expired") } as const;
  const session = await getSession(me.sessionId);
  if (!session) return { error: fail("session_expired") } as const;
  const config = exploreConfigOf(session);
  if (!config) return { error: fail("not_found", "이 수업에는 게임 투표가 없어요.") } as const;
  const bundleId = bundleOf(session, config);
  const [all, settings] = await Promise.all([exploreGames(config), exploreSettings(bundleId, config)]);
  const games = all.filter((g) => !settings.excludedIds.includes(g.artifactId));
  return { me, session, config, bundleId, games } as const;
}

export async function GET() {
  return guard(async () => {
    const ctx = await context();
    if (ctx.error) return ctx.error;
    const { me, session, config, bundleId, games } = ctx;

    const closed = isSessionClosed(session);
    const mine = closed
      ? await getExploreVote(bundleId, me.studentId)
      : await ensureExploreVote(
          { bundleId, studentId: me.studentId, classNo: Number(session.classNo), sessionId: session.id },
          games,
          config,
        );
    const byId = new Map(games.map((g) => [g.artifactId, g]));
    const played = new Set(mine?.played ?? []);

    return ok({
      votesPerStudent: config.votesPerStudent,
      reasonMaxLength: config.reasonMaxLength,
      closed,
      // 12/21 교사: 대표 게임이 아닌 게임 전부를 만든 반 탭으로 나눠 보인다 (내 게임 제외)
      games: orderAllGames(games, me.studentId, config).map((game) => ({
        id: game.publicId,
        number: game.number,
        title: game.title,
        intro: game.intro,
        classNo: game.classNo,
        played: played.has(game.artifactId),
      })),
      hasMore: false,
      picks: (mine?.picks ?? []).flatMap((p) => {
        const game = byId.get(p.id);
        return game ? [{ id: game.publicId, reason: p.reason }] : [];
      }),
    });
  });
}

export async function POST(request: Request) {
  return guard(async () => {
    const ctx = await context();
    if (ctx.error) return ctx.error;
    const { me, session, config, bundleId, games } = ctx;

    if (!rateLimit(await deviceKey("explore"), 60, 60_000)) return fail("too_many_attempts");
    if (isSessionClosed(session)) return fail("session_expired", "수업이 끝났어요.");
    const body = await readJson<{ play?: unknown; more?: unknown; picks?: unknown }>(request);
    if (!body) return fail("invalid_input");

    if (typeof body.play === "string") {
      const game = games.find((g) => g.publicId === body.play && g.studentId !== me.studentId);
      if (!game || !(await markExplorePlayed(bundleId, me.studentId, game.artifactId))) {
        return fail("not_found", "게임을 찾지 못했어요.");
      }
      return ok({ html: game.html, title: game.title || `게임 ${game.number}` });
    }

    if (body.more === true) {
      const given = await giveMoreGames(bundleId, me.studentId, games, config);
      return given > 0 ? ok({ given }) : fail("invalid_input", "받은 게임을 먼저 다 해 봐요.");
    }

    const mine = await getExploreVote(bundleId, me.studentId);
    if (!mine) return fail("invalid_input", "게임을 먼저 해 봐요.");
    const byPublic = new Map(games.map((g) => [g.publicId, g]));
    const checked = checkExplorePicks(body.picks, {
      playedIds: new Set(games.filter((g) => mine.played.includes(g.artifactId)).map((g) => g.publicId)),
      mine: games.find((g) => g.studentId === me.studentId)?.publicId ?? null,
      max: config.votesPerStudent,
      reasonMax: config.reasonMaxLength,
    });
    if (!checked.ok) return fail("invalid_input", checked.reason);
    await saveExplorePicks(
      bundleId,
      me.studentId,
      checked.picks.map((p) => ({ id: byPublic.get(p.id)!.artifactId, reason: p.reason })),
    );
    return ok({ saved: checked.picks.length });
  });
}
