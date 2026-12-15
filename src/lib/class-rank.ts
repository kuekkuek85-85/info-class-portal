// 반대항전 개인점수·학급 총합 계산 (순수 함수, node:test 에서 바로 읽는다)

/**
 * 반대항전 점수 (12/16 교사 기본안: "개인 상품은 1~4반 개인점수 10등까지, 학급은 총합 1등 학급 1개 반").
 * 점수 크기가 게임마다 달라서(골 수 4점 vs 2만 점) 기록을 그대로 더하지 않고 게임 안 순위로 바꾼다.
 *  · 개인점수: 게임마다 1~4반 전체(만든 학생 본인 제외) 최고 기록 순위로 1등 10점, 2등 9점 ... 10등 1점, 11등부터 0점.
 *    동점은 같은 순위(1,1,3 ...). 모든 대표 게임을 더한 것이 개인점수.
 *  · 학급 총합: 그 반 사람들 개인점수의 합. 반대항 순위판이 이것을 쓴다.
 * 기본안이라 배점은 아래 상수로 바꾼다.
 */
export const POINTS_BY_RANK = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
/** 개인 시상: 게임마다 이 등수까지 (12/16 교사 결정 "게임별 3등까지", 동점이면 함께) */
export const AWARD_PLACES = 3;

export type ContestRecord = { artifactId: string; authorId: string; score: number; classNo: number; at?: number };
export type ContestGame = { artifactId: string; ownerId: string };

export interface PersonalRow {
  authorId: string;
  classNo: number;
  points: number;
  /** 게임별 순위 (점수를 받은 게임만, 순위 순) */
  ranks: { artifactId: string; rank: number; score: number; points: number }[];
}

/** 게임 하나 안의 순위 (만든 학생 제외, 동점 같은 순위) */
export function rankInGame(game: ContestGame, records: ContestRecord[]): { record: ContestRecord; rank: number }[] {
  const mine = records.filter((r) => r.artifactId === game.artifactId && r.authorId !== game.ownerId);
  const sorted = [...mine].sort((a, b) => b.score - a.score);
  return sorted.map((record) => ({ record, rank: 1 + sorted.filter((r) => r.score > record.score).length }));
}

export function personalPoints(games: ContestGame[], records: ContestRecord[]): PersonalRow[] {
  const table = new Map<string, PersonalRow>();
  for (const game of games) {
    for (const { record, rank } of rankInGame(game, records)) {
      const row = table.get(record.authorId) ?? { authorId: record.authorId, classNo: record.classNo, points: 0, ranks: [] };
      const points = POINTS_BY_RANK[rank - 1] ?? 0;
      row.points += points;
      row.ranks.push({ artifactId: game.artifactId, rank, score: record.score, points });
      table.set(record.authorId, row);
    }
  }
  for (const row of table.values()) row.ranks.sort((a, b) => a.rank - b.rank || b.score - a.score);
  return [...table.values()].sort((a, b) => b.points - a.points || a.authorId.localeCompare(b.authorId));
}

/** 동점 같은 순위로 매긴 개인 순위 */
export function withPlaces<T extends { points: number }>(rows: T[]): (T & { place: number })[] {
  return rows.map((row) => ({ ...row, place: 1 + rows.filter((r) => r.points > row.points).length }));
}

export interface ClassRankRow {
  classNo: number;
  /** 학급 총합 = 그 반 개인점수의 합 */
  points: number;
  /** 이 반 사람이 1등인 게임 수 */
  firsts: number;
  /** 점수를 받은 이 반 사람 수 */
  players: number;
}
export function rankClasses(
  games: ContestGame[],
  records: ContestRecord[],
  classNos: readonly number[] = [1, 2, 3, 4],
): ClassRankRow[] {
  const table = new Map<number, ClassRankRow>(classNos.map((c) => [c, { classNo: c, points: 0, firsts: 0, players: 0 }]));
  for (const row of personalPoints(games, records)) {
    const cls = table.get(row.classNo);
    if (!cls) continue;
    cls.points += row.points;
    if (row.points > 0) cls.players += 1;
  }
  for (const game of games) {
    const firstClasses = new Set(rankInGame(game, records).filter((x) => x.rank === 1).map((x) => x.record.classNo));
    for (const c of firstClasses) {
      const cls = table.get(c);
      if (cls) cls.firsts += 1;
    }
  }
  return [...table.values()].sort((a, b) => b.points - a.points || b.firsts - a.firsts || a.classNo - b.classNo);
}

/** 30번 = 교사 임시 좌석 (10130·10230·10330·10430). 순위표·학급 총합에는 넣고 「선생님」으로 보이며, 개인 시상에서는 뺀다 */
export function isTeacherSeat(studentId: string): boolean {
  return /^1\d\d30$/.test(studentId);
}
/** 학번 10430 → 4반 */
export function seatClass(studentId: string): number {
  return Number(studentId.slice(1, 3));
}
