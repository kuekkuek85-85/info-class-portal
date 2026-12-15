// 반대항전 반별 순위 계산 (순수 함수, node:test 에서 바로 읽는다)

/**
 * 반대항전 반별 순위 (12/16 교사: "오늘부터 정보 수업은 반대항전").
 * 대표 게임마다 반별 최고 기록을 견줘 1위 반 4점, 2위 3점, 3위 2점, 4위 1점 (기록 없는 반 0점), 게임마다 더한다.
 * 점수 크기가 게임마다 달라서(골 수 4점 vs 2만 점) 기록을 그대로 더하지 않고 게임 안 순위로 바꾼다.
 * 기록에서 빼는 사람은 게임별 순위표와 같다(만든 학생, 교사·테스트 좌석, 임시 학생). 동점 반은 같은 점수.
 */
export interface ClassRankRow {
  classNo: number;
  points: number;
  /** 이 반이 1위인 게임 수 */
  firsts: number;
  /** 이 반 학생이 기록을 낸 게임 수 */
  games: number;
}
export function rankClasses(
  games: { artifactId: string; ownerId: string }[],
  records: { artifactId: string; authorId: string; score: number; classNo: number }[],
  classNos: readonly number[] = [1, 2, 3, 4],
): ClassRankRow[] {
  const table = new Map<number, ClassRankRow>(classNos.map((c) => [c, { classNo: c, points: 0, firsts: 0, games: 0 }]));
  for (const game of games) {
    const best = new Map<number, number>();
    for (const r of records) {
      if (r.artifactId !== game.artifactId || r.authorId === game.ownerId || !table.has(r.classNo)) continue;
      best.set(r.classNo, Math.max(best.get(r.classNo) ?? -1, r.score));
    }
    const scores = [...new Set(best.values())].sort((a, b) => b - a);
    for (const [classNo, score] of best) {
      const place = scores.indexOf(score); // 동점은 같은 자리
      const row = table.get(classNo)!;
      row.points += Math.max(0, 4 - place);
      row.games += 1;
      if (place === 0) row.firsts += 1;
    }
  }
  return [...table.values()].sort((a, b) => b.points - a.points || b.firsts - a.firsts || a.classNo - b.classNo);
}

/** 30번 = 교사 임시 좌석 (10130·10230·10330·10430). 12/16 교사 결정으로 순위에 넣고 「선생님」으로 보인다 */
export function isTeacherSeat(studentId: string): boolean {
  return /^1\d\d30$/.test(studentId);
}
/** 학번 10430 → 4반 */
export function seatClass(studentId: string): number {
  return Number(studentId.slice(1, 3));
}
