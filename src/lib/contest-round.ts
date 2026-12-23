/**
 * 2차 반대항전 (42차, 12/22 교사 확정) - 서버·화면·테스트가 같이 쓰는 순수 계산.
 *
 * 점수 매기기는 1차 반대항전과 똑같다(class-rank.ts 를 그대로 쓴다):
 *  게임마다 네 반 전체 순위 1~10등에 10~1점, 만든 학생 본인과 30번(교사 자리)은 빼고, 학급 총합 = 그 반 개인점수의 합.
 * 다른 점은 기록이 어디 있느냐뿐이다. 1차는 artifactFeedbacks.practiceBest, 2차는 contestRoundScores.
 */

import { type ContestGame, type ContestRecord, isTeacherSeat, personalPoints, POINTS_BY_RANK, rankClasses, rankInGame, withPlaces } from "./class-rank.ts";

/** 기록 한 줄 (contestRoundScores 문서) */
export interface RoundScore {
  roundId: string;
  artifactId: string;
  studentId: string;
  classNo: number;
  /** 최고 점수와 그 점수에 처음 닿은 시각 (동점이면 먼저 낸 사람이 앞) */
  best: number;
  at: number;
  plays: number;
  lastScore: number;
  lastAt: number;
  sessionId: string;
}

export const MAX_SCORE = 1_000_000_000;

/**
 * 게임이 보낸 점수를 받을지. 0 이하·숫자 아님은 받지 않는다.
 * 0점 기록도 순위에 들면 점수를 받기 때문이다 (12/17 교사: 체스 무승부 0점은 기록하지 않음).
 */
export function cleanScore(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  const score = Math.min(Math.floor(raw), MAX_SCORE);
  return score > 0 ? score : null;
}

/** 순위에 넣는 자리인가: 1~4반 1~29번과 30번(교사 자리, 점수 합산에서는 class-rank 가 뺀다). 90번 이상 시험 자리는 뺀다 */
export function isRankedSeat(studentId: string): boolean {
  if (!/^10[1-4]\d\d$/.test(studentId)) return false;
  const seat = Number(studentId.slice(-2));
  return seat >= 1 && seat <= 30;
}

export function toRecords(rows: Pick<RoundScore, "artifactId" | "studentId" | "classNo" | "best" | "at" | "plays">[]): ContestRecord[] {
  return rows
    .filter((row) => isRankedSeat(row.studentId) && row.best > 0)
    .map((row) => ({ artifactId: row.artifactId, authorId: row.studentId, score: row.best, classNo: row.classNo, at: row.at, plays: row.plays }));
}

export interface RoundStandings {
  classes: ReturnType<typeof rankClasses>;
  personal: (ReturnType<typeof personalPoints>[number] & { place: number })[];
  games: { artifactId: string; ranked: { record: ContestRecord; rank: number; points: number }[] }[];
}

/**
 * 만점이 있는 게임 (12/23 교사): 만점을 내면 인원과 관계없이 모두 공동 1등 10점.
 * 2차 반대항전에만 쓴다 (1차 결과는 그대로).
 */
export const SCORE_CAPS: Record<string, number> = { "game-upgrade__10319": 100 };

/** 반 순위·개인 순위(30번 제외)·게임별 순위(만든 학생 제외)를 한 번에 */
export function roundStandings(input: ContestGame[], records: ContestRecord[]): RoundStandings {
  const games = input.map((g) => ({ ...g, cap: g.cap ?? SCORE_CAPS[g.artifactId] }));
  const students = records.filter((r) => !isTeacherSeat(r.authorId));
  return {
    classes: rankClasses(games, records),
    personal: withPlaces(personalPoints(games, records).filter((row) => !isTeacherSeat(row.authorId))),
    games: games.map((game) => ({
      artifactId: game.artifactId,
      ranked: rankInGame(game, students).map((x) => ({ ...x, points: POINTS_BY_RANK[x.rank - 1] ?? 0 })),
    })),
  };
}

function hash(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

/** 학생마다 고정된 무작위 차례, 안 해 본 게임이 위 (40차와 같은 방식) */
export function orderForStudent<T extends { artifactId: string }>(games: T[], studentId: string, played: Set<string>): T[] {
  return [...games].sort(
    (a, b) =>
      Number(played.has(a.artifactId)) - Number(played.has(b.artifactId)) ||
      hash(`${studentId}|${a.artifactId}`) - hash(`${studentId}|${b.artifactId}`) ||
      a.artifactId.localeCompare(b.artifactId),
  );
}
