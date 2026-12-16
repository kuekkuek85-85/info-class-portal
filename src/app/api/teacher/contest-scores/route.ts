import { guard, ok } from "@/lib/api";
import { listFeedbacksFor, studentNameMap } from "@/lib/db";
import { CANDIDATE_CLASSES, candidatesOfClasses } from "@/lib/cross-class-candidates";
import { displayName } from "@/lib/gallery";
import { compareRecords, isTeacherSeat, placeRecords } from "@/lib/class-rank";
import { classLeaderboard } from "@/lib/practice-leaderboard";
import { isTeacher, requireTeacher } from "@/lib/teacher-guard";
import { TEACHER_AUTHOR_ID } from "@/lib/types";

/**
 * 반대항전 점수표 (39차, 교사 전용, 12/16 교사: "누가 어떤 게임을 몇 점을 했는지는 최종 저도 알아야").
 * 1~4반 대표 게임에 남은 최고 기록(artifactFeedbacks.practiceBest)을 학생·게임 한 줄씩 모은다.
 * 순위판에서 빠지는 기록(만든 학생, 90번 이상 테스트 좌석)도 표에는 보이고 「순위 제외」로 표시한다.
 * 30번(교사 임시 좌석)은 이름 「선생님」, 개인점수·학급 총합에 넣지 않아 「합산 제외」(12/16 교사).
 */
const ACTIVITY_ID = "game-upgrade";

export async function GET() {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const candidates = await candidatesOfClasses(ACTIVITY_ID, CANDIDATE_CLASSES);
    const byId = new Map(candidates.map((row) => [row.artifact.id, row]));
    const rows = (await listFeedbacksFor([...byId.keys()])).filter((row) => typeof row.practiceBest === "number");
    const names = await studentNameMap([
      ...rows.map((row) => row.authorId).filter((id) => id !== TEACHER_AUTHOR_ID),
      ...candidates.map((row) => row.artifact.studentId),
    ]);

    const records = rows.map((row) => {
      const game = byId.get(row.artifactId);
      const ownerId = game?.artifact.studentId ?? "";
      const student = names.get(row.authorId);
      const seat = Number(row.authorId.slice(-2));
      const excluded =
        row.authorId === TEACHER_AUTHOR_ID
          ? "선생님"
          : row.authorId === ownerId
            ? "만든 학생"
            : isTeacherSeat(row.authorId)
              ? "합산 제외"
              : seat >= 90 || student?.temporary
              ? "테스트 좌석"
              : "";
      return {
        studentId: row.authorId,
        name: row.authorId === TEACHER_AUTHOR_ID || isTeacherSeat(row.authorId) ? "선생님" : displayName(student),
        classNo: student ? Number(student.classNo) : Number(row.authorId.slice(1, 3)) || 0,
        gameClass: Number(game?.classKey ?? 0),
        game: game?.title ?? "게임",
        owner: `${ownerId} ${displayName(names.get(ownerId))}`,
        score: row.practiceBest ?? 0,
        at: row.practiceAt ?? row.updatedAt ?? 0,
        plays: row.plays ?? 0,
        artifactId: row.artifactId,
        excluded,
        rank: 0,
      };
    });
    // 12/16 교사: 점수표도 게임별 순위 기준(점수 > 먼저 낸 사람 > 판수 적은 사람)으로. 순위 제외 기록은 순위 없이 그 게임 맨 뒤
    for (const artifactId of byId.keys()) {
      for (const { record, rank } of placeRecords(records.filter((r) => r.artifactId === artifactId && !r.excluded))) record.rank = rank;
    }
    records.sort(
      (a, b) =>
        a.gameClass - b.gameClass ||
        a.game.localeCompare(b.game) ||
        Number(Boolean(a.excluded)) - Number(Boolean(b.excluded)) ||
        compareRecords(a, b) ||
        a.studentId.localeCompare(b.studentId),
    );

    const games = candidates.map((row) => ({ artifactId: row.artifact.id, ownerId: row.artifact.studentId }));
    return ok({
      records,
      games: candidates.map((row) => ({ classNo: Number(row.classKey), title: row.title })),
      classes: await classLeaderboard(games),
    });
  });
}
