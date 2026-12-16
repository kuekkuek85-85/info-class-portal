import { listFeedbacksFor, studentNameMap } from "@/lib/db";
import {
  AWARD_PLACES,
  isTeacherSeat,
  personalPoints,
  placeRecords,
  rankInGame,
  rankClasses,
  seatClass,
  withPlaces,
  type ClassRankRow,
  type ContestGame,
  type ContestRecord,
} from "@/lib/class-rank";
import { TEACHER_AUTHOR_ID } from "@/lib/types";
import { cached } from "@/lib/ttl-cache";

/**
 * 38차 게임별 연습 순위표 (피드백 17, 12/11 교사 결정: 실명).
 *
 * 학생 게임 안의 순위 저장은 sandbox(opaque origin)라 새로고침하면 사라진다. 그래서 포털이 저장한
 * artifactFeedbacks.practiceBest 를 모아 게임 하나 단위로 순위를 낸다. 1~3반 플레이어 전체가 한 순위.
 *
 * 빼는 사람: 게임 제작자 본인, 교사 임시 좌석(번호 30), 테스트 좌석(번호 90 이상), 임시 학생.
 * 동점 가르기는 class-rank 의 compareRecords (점수 > 먼저 낸 사람 > 판수 적은 사람), 그래도 같으면 같은 순위.
 * 학생에게는 상위 5명의 반·이름·점수와 내 순위만 돌려준다 (학번·다른 필드는 안 나간다).
 */
export interface LeaderRow {
  rank: number;
  label: string;
  score: number;
}

export interface Leaderboard {
  top: LeaderRow[];
  me: { rank: number; score: number } | null;
  total: number;
}

function seatNumber(studentId: string): number {
  return Number(studentId.slice(-2));
}

/** 1~4반 대표 게임의 점수 기록 (교사 본 좌석·테스트 좌석·임시 학생 제외, 30번은 그 반으로) */
function contestRecords(games: ContestGame[]) {
  // 12/16 부하 대응: 학생 반대항 순위판·교사 시상·점수표가 같이 쓰는 기록 모음, 15초 공유
  return cached(`contest:${games.map((g) => g.artifactId).join(",")}`, 15_000, () => loadContestRecords(games));
}

async function loadContestRecords(games: ContestGame[]) {
  const rows = (await listFeedbacksFor(games.map((g) => g.artifactId))).filter(
    (row) =>
      typeof row.practiceBest === "number" &&
      row.authorId !== TEACHER_AUTHOR_ID &&
      seatNumber(row.authorId) < 90,
  );
  const names = await studentNameMap(rows.map((row) => row.authorId));
  const records: ContestRecord[] = rows.flatMap((row) => {
    // 30번(교사 임시 좌석) 기록도 모은다. 개인점수·학급 총합은 class-rank 에서 빼고(12/16 교사 "합산 X"), 시상은 gameAwards 에서 뺀다
    if (isTeacherSeat(row.authorId)) {
      return [{ artifactId: row.artifactId, authorId: row.authorId, score: row.practiceBest ?? 0, classNo: seatClass(row.authorId), at: row.practiceAt ?? 0, plays: row.plays }];
    }
    const student = names.get(row.authorId);
    return student && !student.temporary
      ? [{ artifactId: row.artifactId, authorId: row.authorId, score: row.practiceBest ?? 0, classNo: Number(student.classNo), at: row.practiceAt ?? 0, plays: row.plays }]
      : [];
  });
  return { records, names };
}

/** 반대항 순위판 = 학급 총합(그 반 개인점수의 합) */
export async function classLeaderboard(games: ContestGame[]): Promise<ClassRankRow[]> {
  const { records } = await contestRecords(games);
  return rankClasses(games, records);
}

/**
 * 반대항전 전체 순위 (시상·학생 내 점수). personal 은 30번(선생님)을 뺀 개인 순위(동점 같은 순위, place).
 */
export async function contestStandings(games: ContestGame[]) {
  const { records, names } = await contestRecords(games);
  const personal = withPlaces(
    personalPoints(games, records)
      .filter((row) => !isTeacherSeat(row.authorId))
      .map((row) => ({ ...row, name: displayNameOf(names.get(row.authorId)) })),
  );
  return { classes: rankClasses(games, records), personal };
}

/**
 * 개인 시상 (12/16 교사 결정: "게임별 3등까지"). 게임마다 순위 AWARD_PLACES 등 안(동점이면 함께).
 * 만든 학생 본인·30번 선생님·90번 이상 테스트 좌석·임시 학생은 뺀다. 학급 총합 규칙과는 따로다.
 */
export async function gameAwards(games: ContestGame[], places = AWARD_PLACES) {
  const { records, names } = await contestRecords(games);
  const students = records.filter((r) => !isTeacherSeat(r.authorId));
  return games.map((game) => {
    const ranked = rankInGame(game, students);
    return {
      artifactId: game.artifactId,
      winners: ranked
        .filter((x) => x.rank <= places)
        .map((x) => ({
          rank: x.rank,
          tied: ranked.filter((y) => y.rank === x.rank).length > 1,
          studentId: x.record.authorId,
          name: displayNameOf(names.get(x.record.authorId)),
          classNo: x.record.classNo,
          score: x.record.score,
          at: x.record.at ?? 0,
          plays: x.record.plays ?? 0,
        })),
    };
  });
}

function displayNameOf(student: { name?: string } | undefined): string {
  return student?.name ?? "";
}
export async function practiceLeaderboard(
  artifactId: string,
  ownerId: string,
  meId: string | null,
  topN = 5,
): Promise<Leaderboard> {
  // 12/16 부하 대응: 게임 창마다 12초쯤 다시 읽어도 같은 게임 기록은 10초 동안 한 번만 읽는다
  const all = await cached(`board:${artifactId}`, 10_000, () => listFeedbacksFor([artifactId]));
  const rows = all.filter(
    (row) =>
      row.artifactId === artifactId &&
      typeof row.practiceBest === "number" &&
      row.authorId !== ownerId &&
      row.authorId !== TEACHER_AUTHOR_ID &&
      seatNumber(row.authorId) < 90,
  );
  const names = await cached(`board-names:${artifactId}:${rows.length}`, 60_000, () => studentNameMap(rows.map((row) => row.authorId)));
  const ranked = placeRecords(
    rows
      .filter((row) => {
        if (isTeacherSeat(row.authorId)) return true;
        const student = names.get(row.authorId);
        return student && !student.temporary;
      })
      .map((row) => ({ row, score: row.practiceBest ?? 0, at: row.practiceAt ?? 0, plays: row.plays })),
  );
  const top = ranked.slice(0, topN).map(({ record: { row }, rank }) => {
    if (isTeacherSeat(row.authorId)) {
      return { rank, label: `1-${seatClass(row.authorId)} 선생님`, score: row.practiceBest ?? 0 };
    }
    const student = names.get(row.authorId)!;
    return { rank, label: `1-${student.classNo} ${student.name}`, score: row.practiceBest ?? 0 };
  });
  const mine = meId ? ranked.find(({ record }) => record.row.authorId === meId) : undefined;
  return {
    top,
    me: mine ? { rank: mine.rank, score: mine.record.score } : null,
    total: ranked.length,
  };
}
