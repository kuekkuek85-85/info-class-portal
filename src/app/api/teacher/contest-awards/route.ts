import { guard, ok } from "@/lib/api";
import { AWARD_TOP_N, POINTS_BY_RANK } from "@/lib/class-rank";
import { CANDIDATE_CLASSES, candidatesOfClasses } from "@/lib/cross-class-candidates";
import { contestStandings } from "@/lib/practice-leaderboard";
import { isTeacher, requireTeacher } from "@/lib/teacher-guard";

/**
 * 반대항전 시상 (39차, 교사 전용, 12/16 교사 기본안).
 * 개인: 1~4반 개인점수 상위 AWARD_TOP_N 등까지(동점이면 함께, 30번 선생님 제외). 학급: 총합 순위(1등 반 1개).
 */
const ACTIVITY_ID = "game-upgrade";

export async function GET() {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const candidates = await candidatesOfClasses(ACTIVITY_ID, CANDIDATE_CLASSES);
    const titleOf = new Map(candidates.map((row) => [row.artifact.id, `1-${row.classKey} ${row.title}`]));
    const games = candidates.map((row) => ({ artifactId: row.artifact.id, ownerId: row.artifact.studentId }));
    const { classes, personal } = await contestStandings(games);

    return ok({
      rule: `게임마다 1~4반 전체 순위로 ${POINTS_BY_RANK.map((p, i) => `${i + 1}등 ${p}점`).slice(0, 3).join(", ")} ... ${POINTS_BY_RANK.length}등 ${POINTS_BY_RANK[POINTS_BY_RANK.length - 1]}점, 모든 대표 게임 합. 학급 총합 = 그 반 개인점수의 합 (기본안)`,
      topN: AWARD_TOP_N,
      personal: personal
        .filter((row) => row.place <= AWARD_TOP_N && row.points > 0)
        .map((row) => ({
          place: row.place,
          studentId: row.authorId,
          name: row.name,
          classNo: row.classNo,
          points: row.points,
          ranks: row.ranks
            .filter((r) => r.points > 0)
            .map((r) => ({ game: titleOf.get(r.artifactId) ?? "게임", rank: r.rank, score: r.score, points: r.points })),
        })),
      classes,
      games: games.length,
    });
  });
}
