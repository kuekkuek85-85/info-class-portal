import { deviceKey, fail, guard, ok, rateLimit, readJson } from "@/lib/api";
import { getSession, isSessionClosed } from "@/lib/db";
import { cleanScore, orderForStudent } from "@/lib/contest-round";
import { recordRoundScore, roundConfigOf, roundGames, roundOf, roundResults } from "@/lib/contest-round-store";
import { readStudentSession } from "@/lib/session";

/**
 * 2차 반대항전 (42차, 학생).
 *
 * 만든 사람은 응답에 싣지 않는다(게임은 공개 번호·41차와 같은 순서 번호·이름·소개만). 내 게임은 오지 않는다.
 * 게임별 순위는 1차처럼 「1-반 이름」과 점수만, 반 순위는 반 번호와 총점만 나간다. 학번은 나가지 않는다.
 *
 * GET                         - 게임 목록(안 해 본 게임 먼저), 내 최고 기록과 등수, 게임별 상위 5명, 반 순위, 내 점수
 * POST {play: 번호}           - 게임 코드 한 편 (교사 편집 사본)
 * POST {game: 번호, score: n} - 게임이 끝나며 보낸 점수. 내 최고보다 크면 바꾼다
 */

const TOP = 5;

async function context() {
  const me = await readStudentSession();
  if (!me) return { error: fail("session_expired") } as const;
  const session = await getSession(me.sessionId);
  if (!session) return { error: fail("session_expired") } as const;
  const config = roundConfigOf(session);
  if (!config) return { error: fail("not_found", "이 수업에는 반대항전이 없어요.") } as const;
  const games = await roundGames(config);
  return { me, session, roundId: roundOf(session, config), games } as const;
}

export async function GET() {
  return guard(async () => {
    const ctx = await context();
    if (ctx.error) return ctx.error;
    const { me, session, roundId, games } = ctx;
    const { rows, standings, roster } = await roundResults(roundId, games);

    const mineRows = new Map(rows.filter((r) => r.studentId === me.studentId).map((r) => [r.artifactId, r]));
    const label = (studentId: string) => {
      if (/^1\d\d30$/.test(studentId)) return `1-${studentId.slice(2, 3)} 선생님`;
      const student = roster.get(studentId);
      return student ? `1-${student.classNo} ${student.name}` : "";
    };
    const byGame = new Map(standings.games.map((g) => [g.artifactId, g.ranked]));
    const mineGames = games.filter((g) => g.ownerId !== me.studentId);
    const mePersonal = standings.personal.find((p) => p.authorId === me.studentId);

    return ok({
      closed: isSessionClosed(session),
      games: orderForStudent(mineGames, me.studentId, new Set(mineRows.keys())).map((game) => {
        const ranked = byGame.get(game.artifactId) ?? [];
        const mine = ranked.find((x) => x.record.authorId === me.studentId);
        return {
          id: game.publicId,
          number: game.number,
          title: game.title,
          intro: game.intro,
          myBest: mineRows.get(game.artifactId)?.best ?? null,
          myRank: mine?.rank ?? null,
          myPoints: mine?.points ?? 0,
          players: ranked.length,
          top: ranked.slice(0, TOP).map((x) => ({ rank: x.rank, label: label(x.record.authorId), score: x.record.score })),
        };
      }),
      classes: standings.classes.map((c) => ({ classNo: c.classNo, points: c.points, players: c.players })),
      me: { classNo: Number(session.classNo), points: mePersonal?.points ?? 0, place: mePersonal?.place ?? null },
    });
  });
}

export async function POST(request: Request) {
  return guard(async () => {
    const ctx = await context();
    if (ctx.error) return ctx.error;
    const { me, session, roundId, games } = ctx;

    if (!rateLimit(await deviceKey("contest-round"), 60, 60_000)) return fail("too_many_attempts");
    if (isSessionClosed(session)) return fail("session_expired", "수업이 끝났어요.");
    const body = await readJson<{ play?: unknown; game?: unknown; score?: unknown }>(request);
    if (!body) return fail("invalid_input");

    const id = typeof body.play === "string" ? body.play : typeof body.game === "string" ? body.game : "";
    const game = games.find((g) => g.publicId === id && g.ownerId !== me.studentId);
    if (!game) return fail("not_found", "게임을 찾지 못했어요.");

    if (typeof body.play === "string") {
      return ok({ html: game.html, title: game.title ? `${game.number}번 · ${game.title}` : `${game.number}번 게임` });
    }

    const score = cleanScore(body.score);
    if (score === null) return ok({ saved: false });
    const best = await recordRoundScore(
      { roundId, artifactId: game.artifactId, studentId: me.studentId, classNo: Number(session.classNo), sessionId: session.id },
      score,
    );
    return ok({ saved: true, best });
  });
}
