import { fail, guard, ok } from "@/lib/api";
import { getSession } from "@/lib/db";
import { roundConfigOf, roundGames, roundOf, roundResults } from "@/lib/contest-round-store";
import { isTeacher, requireTeacher } from "@/lib/teacher-guard";

/**
 * 2차 반대항전 (42차, 교사). 교사 화면에서만 학번·이름·만든 학생이 보인다.
 *
 * GET ?sessionId         - 반 순위, 개인 순위, 게임별 기록 전체(누가 몇 점, 몇 판, 언제)
 * GET ?sessionId&play=ID - 게임 코드 한 편 (교사 편집 사본)
 */
export async function GET(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;
    const params = new URL(request.url).searchParams;
    const sessionId = params.get("sessionId");
    if (!sessionId) return fail("invalid_input");
    const session = await getSession(sessionId);
    if (!session) return fail("not_found");
    const config = roundConfigOf(session);
    if (!config) return fail("not_found", "이 수업에는 반대항전이 없어요.");
    const games = await roundGames(config);

    const play = params.get("play");
    if (play) {
      const game = games.find((g) => g.artifactId === play);
      return game ? ok({ html: game.html }) : fail("not_found", "게임을 찾지 못했어요.");
    }

    const roundId = roundOf(session, config);
    const { rows, standings, roster } = await roundResults(roundId, games);
    const nameOf = (id: string) => (/^1\d\d30$/.test(id) ? "선생님" : (roster.get(id)?.name ?? ""));
    const byGame = new Map(standings.games.map((g) => [g.artifactId, g.ranked]));

    return ok({
      roundId,
      classes: standings.classes,
      personal: standings.personal.slice(0, 30).map((p) => ({
        place: p.place,
        studentId: p.authorId,
        name: nameOf(p.authorId),
        classNo: p.classNo,
        points: p.points,
        games: p.ranks.filter((r) => r.points > 0).length,
      })),
      games: games.map((game) => {
        const ranked = new Map((byGame.get(game.artifactId) ?? []).map((x) => [x.record.authorId, x]));
        const records = rows
          .filter((r) => r.artifactId === game.artifactId)
          .map((r) => {
            const place = ranked.get(r.studentId);
            return {
              studentId: r.studentId,
              name: nameOf(r.studentId),
              classNo: r.classNo,
              best: r.best,
              plays: r.plays,
              at: r.at,
              rank: place?.rank ?? null,
              points: place?.points ?? 0,
              // 만든 학생·30번은 순위에서 빠진다
              note: r.studentId === game.ownerId ? "만든 학생" : /^1\d\d30$/.test(r.studentId) ? "선생님" : "",
            };
          })
          .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || b.best - a.best);
        return {
          artifactId: game.artifactId,
          number: game.number,
          title: game.title,
          classNo: game.classNo,
          ownerId: game.ownerId,
          owner: game.author,
          records,
        };
      }),
    });
  });
}
