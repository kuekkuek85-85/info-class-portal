/**
 * 우리 반 대표 게임 투표 (37차) - 화면·서버가 같이 쓰는 순수 계산.
 *
 * 교사 결정(2026-12-07):
 *  - 만든 사람과 투표 내역은 학생에게 익명. 게임 이름(없으면 「게임 N」)으로만 부른다.
 *  - 목록 차례는 학생마다 섞는다(인기 몰림·자리 추측 막기). 번호는 반 안에서 모두에게 같다.
 *  - 기본 1인 3표, 같은 게임 중복 불가, 내 게임 불가, 반 안에서만. 상위 5개.
 *  - 동점 규칙: 득표순으로 줄 세우고, 대표 마지막 자리에 동점이 걸리면 그 동점 게임들을
 *    「동점 후보」로 표시해 교사가 고른다(재투표·가위바위보 등 교실 판단). 자동으로 자르지 않는다.
 */

import type { GameVoteConfig } from "./types.ts";

export const DEFAULT_GAME_VOTE: Omit<GameVoteConfig, "htmlKey"> = {
  criterion: "재미있고, 다른 반과 겨루기 좋은 게임에 투표해요",
  votesPerStudent: 3,
  topN: 5,
  allowSelf: false,
};

/** 반 안에서 모두에게 같은 「게임 N」 번호. 공개 번호(서버 열쇠로 서명한 값) 차례라 학번과 무관하다 */
export function gameNumbers(publicIds: string[]): Map<string, number> {
  return new Map([...publicIds].sort().map((id, index) => [id, index + 1]));
}

/** 이름이 없으면 「게임 N」 */
export function gameLabel(title: string | undefined, number: number | undefined): string {
  const clean = (title ?? "").trim();
  return clean || `게임 ${number ?? "?"}`;
}

/** 학생마다 다른, 그러나 그 학생에게는 늘 같은 차례 (FNV-1a 로 섞기). 보안 용도가 아니다 */
export function orderFor<T extends { id: string }>(items: T[], viewer: string): T[] {
  const key = (id: string) => {
    let h = 0x811c9dc5;
    const input = `${viewer}|${id}`;
    for (let i = 0; i < input.length; i += 1) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  };
  return [...items].sort((a, b) => key(a.id) - key(b.id) || a.id.localeCompare(b.id));
}

export type PickCheck = { ok: true; picks: string[] } | { ok: false; reason: string };

/**
 * 낸 표를 검사한다. picks 는 게임 id(학생 화면은 공개 번호, 서버 저장은 작품 id - 같은 꼴이면 된다).
 * 0표(투표 취소)도 받는다. 표 수는 최대 votesPerStudent.
 */
export function checkPicks(
  picks: unknown,
  options: { allowed: Set<string>; mine: string | null; max: number; allowSelf?: boolean },
): PickCheck {
  if (!Array.isArray(picks) || picks.some((p) => typeof p !== "string")) {
    return { ok: false, reason: "투표 내용을 읽지 못했어요." };
  }
  const list = picks as string[];
  if (new Set(list).size !== list.length) return { ok: false, reason: "같은 게임에 두 번 투표할 수 없어요." };
  if (list.length > options.max) return { ok: false, reason: `한 사람이 ${options.max}표까지 낼 수 있어요.` };
  if (!options.allowSelf && options.mine && list.includes(options.mine)) {
    return { ok: false, reason: "내 게임에는 투표할 수 없어요." };
  }
  if (list.some((p) => !options.allowed.has(p))) return { ok: false, reason: "우리 반 게임에만 투표할 수 있어요." };
  return { ok: true, picks: list };
}

/** 게임별 득표 수. 투표 목록에 없는(지워진·숨긴) 게임 표는 세지 않는다 */
export function tally(votes: { picks: string[] }[], gameIds: string[]): Map<string, number> {
  const counts = new Map(gameIds.map((id) => [id, 0]));
  for (const vote of votes) {
    for (const pick of new Set(vote.picks)) {
      if (counts.has(pick)) counts.set(pick, (counts.get(pick) ?? 0) + 1);
    }
  }
  return counts;
}

export type RankedGame = { id: string; votes: number; rank: number; status: "selected" | "tied" | "out" };

/**
 * 득표순 줄 세우기 (같은 표는 같은 등수: 1, 2, 2, 4 ...).
 *  - selected: 동점 걱정 없이 대표 안에 드는 게임
 *  - tied: 대표 마지막 자리를 두고 동점인 게임들 - 교사가 남은 자리(openSeats)만큼 고른다
 *  - out: 대표 밖
 * 0표 게임은 대표가 되지 않는다(아무도 안 고른 게임을 자리 채우기로 넣지 않는다).
 */
export function rankGames(
  counts: Map<string, number>,
  topN: number,
): { ranked: RankedGame[]; openSeats: number } {
  const rows = [...counts.entries()]
    .map(([id, votes]) => ({ id, votes }))
    .sort((a, b) => b.votes - a.votes || a.id.localeCompare(b.id));
  const ranked: RankedGame[] = [];
  let taken = 0;
  let openSeats = 0;
  let index = 0;
  while (index < rows.length) {
    const votes = rows[index].votes;
    const group = rows.filter((row) => row.votes === votes);
    const rank = index + 1;
    let status: RankedGame["status"];
    if (votes === 0 || taken >= topN) status = "out";
    else if (taken + group.length <= topN) status = "selected";
    else {
      status = "tied";
      openSeats = topN - taken;
    }
    for (const row of group) ranked.push({ id: row.id, votes, rank, status });
    if (status === "selected") taken += group.length;
    if (status === "tied") taken = topN;
    index += group.length;
  }
  return { ranked, openSeats };
}
