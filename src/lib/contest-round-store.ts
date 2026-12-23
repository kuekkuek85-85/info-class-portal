import "server-only";

import { COLLECTIONS, listStudents } from "./db";
import { type ContestRecord } from "./class-rank";
import { type RoundScore, roundStandings, toRecords } from "./contest-round";
import { withRoundHook } from "./contest-round-hooks";
import { type ExploreGame, exploreGames } from "./explore-vote-store";
import { db } from "./firebase-admin";
import { cached } from "./ttl-cache";
import type { ClassSession, ContestRoundConfig } from "./types";

/**
 * 2차 반대항전 저장소 (42차).
 *
 * **이 파일이 쓰는 컬렉션은 contestRoundScores 하나뿐이다.** 1차 반대항전 기록(artifactFeedbacks),
 * 37차·41차 투표, 학생 작품(artifacts)은 읽기만 한다 (contest-round.test.ts 가 쓰기 대상을 검사한다).
 */

export function roundConfigOf(session: ClassSession): ContestRoundConfig | null {
  const config = session.activity?.contestRound;
  return config?.roundId && config.sourceActivityId && config.gameIds?.length ? config : null;
}

/** 리허설 기록은 따로 모아 실제 순위와 섞이지 않게 한다 */
export function roundOf(session: ClassSession, config: ContestRoundConfig): string {
  return session.rehearsal ? `${config.roundId}__rehearsal` : config.roundId;
}

export type RoundGame = ExploreGame & { ownerId: string };

/** 겨루는 게임 (교사 편집 사본, 만든 학생 이름·학번은 41차처럼 가린 사본). 정한 차례대로 */
export async function roundGames(config: ContestRoundConfig): Promise<RoundGame[]> {
  const all = await exploreGames({
    sourceActivityId: config.sourceActivityId,
    htmlKey: config.htmlKey,
    titleKey: config.titleKey,
    introKey: config.introKey,
    vibeKey: config.vibeKey,
    classes: config.classes,
    minHtmlLength: config.minHtmlLength,
    replaceText: config.replaceText,
    showOwnerName: config.showOwnerName,
  });
  const byId = new Map(all.map((g) => [g.artifactId, g]));
  return config.gameIds.flatMap((id) => {
    const game = byId.get(id);
    return game ? [{ ...game, ownerId: game.studentId, html: withRoundHook(id, game.html) }] : [];
  });
}

function scoreRef(roundId: string, artifactId: string, studentId: string) {
  return db().collection(COLLECTIONS.contestRoundScores).doc(`${roundId}__${artifactId}__${studentId}`);
}

/** 판마다 한 번. 최고 기록은 더 클 때만 바꾸고 그때 시각을 남긴다(동점이면 먼저 낸 사람이 앞) */
export async function recordRoundScore(
  input: Pick<RoundScore, "roundId" | "artifactId" | "studentId" | "classNo" | "sessionId">,
  score: number,
): Promise<number> {
  const ref = scoreRef(input.roundId, input.artifactId, input.studentId);
  return db().runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    const data = doc.data() as RoundScore | undefined;
    const now = Date.now();
    const prev = data?.best ?? 0;
    const next: RoundScore = {
      ...input,
      best: Math.max(prev, score),
      at: score > prev ? now : (data?.at ?? now),
      plays: (data?.plays ?? 0) + 1,
      lastScore: score,
      lastAt: now,
    };
    tx.set(ref, next);
    return next.best;
  });
}

export async function listRoundScores(roundId: string): Promise<RoundScore[]> {
  const snap = await db().collection(COLLECTIONS.contestRoundScores).where("roundId", "==", roundId).get();
  return snap.docs.map((doc) => doc.data() as RoundScore);
}

/**
 * 순위 계산. 임시 학생 기록은 뺀다(30번·90번 이상은 contest-round.ts 가 거른다).
 * 학생 화면 여럿이 10초마다 읽어 15초 동안 함께 쓴다.
 */
export function roundResults(roundId: string, games: RoundGame[]) {
  return cached(`round:${roundId}`, 15_000, async () => {
    const [rows, students] = await Promise.all([listRoundScores(roundId), listStudents()]);
    const roster = new Map(students.map((s) => [s.studentId, s]));
    const kept = rows.filter((row) => !roster.get(row.studentId)?.temporary);
    const records: ContestRecord[] = toRecords(kept);
    const standings = roundStandings(
      games.map((g) => ({ artifactId: g.artifactId, ownerId: g.ownerId })),
      records,
    );
    return { rows: kept, standings, roster };
  });
}
