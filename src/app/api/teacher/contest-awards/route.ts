import { guard, ok } from "@/lib/api";
import { AWARD_PLACES, POINTS_BY_RANK } from "@/lib/class-rank";
import { CANDIDATE_CLASSES, candidatesOfClasses } from "@/lib/cross-class-candidates";
import { classLeaderboard, gameAwards } from "@/lib/practice-leaderboard";
import { isTeacher, requireTeacher } from "@/lib/teacher-guard";

/**
 * 반대항전 시상 (39차, 교사 전용).
 * 개인: 게임별 AWARD_PLACES 등까지 (12/16 교사 결정, 동점이면 함께, 만든 학생·30번 선생님·90번 이상 제외).
 * 학급: 총합 순위 (그 반 개인점수의 합, 기본안).
 */
const ACTIVITY_ID = "game-upgrade";

export async function GET() {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const candidates = await candidatesOfClasses(ACTIVITY_ID, CANDIDATE_CLASSES);
    const titleOf = new Map(candidates.map((row) => [row.artifact.id, `1-${row.classKey} ${row.title}`]));
    const games = candidates.map((row) => ({ artifactId: row.artifact.id, ownerId: row.artifact.studentId }));
    const [awards, classes] = await Promise.all([gameAwards(games), classLeaderboard(games)]);

    const perGame = awards.map((a) => ({ game: titleOf.get(a.artifactId) ?? "게임", winners: a.winners }));
    const count = new Map<string, number>();
    for (const g of perGame) for (const w of g.winners) count.set(w.studentId, (count.get(w.studentId) ?? 0) + 1);

    return ok({
      places: AWARD_PLACES,
      classRule: `학급 총합 = 게임마다 1~4반 전체 순위로 1등 ${POINTS_BY_RANK[0]}점 ~ ${POINTS_BY_RANK.length}등 ${POINTS_BY_RANK[POINTS_BY_RANK.length - 1]}점, 그 반 개인점수의 합 (기본안)`,
      games: perGame,
      winnerCount: count.size,
      repeatWinners: [...count.values()].filter((n) => n > 1).length,
      classes,
    });
  });
}
