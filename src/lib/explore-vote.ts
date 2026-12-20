/**
 * 모든 게임 해 보기와 투표 (41차, 12/21 교사 구상) - 서버·화면·테스트가 같이 쓰는 순수 계산.
 *
 * 37차 대표 게임 투표(game-vote.ts)와 규칙은 비슷하지만 저장소가 다르다(explore-vote-store.ts).
 *  - 대표 게임을 뺀 1~4반 게임 전부를 익명으로 해 보고, 해 본 게임에만 투표한다.
 *  - 1-2 와 1-3 의 표를 한 묶음(bundleId)으로 합쳐 만든 반별 상위 N편을 뽑는다.
 *  - 뽑는 수·묶는 방법·정렬은 설정값이라 계획이나 교사 패널에서 바꾼다.
 */

import type { ExploreVoteConfig, ExploreVoteSettings } from "./types.ts";

export const DEFAULT_EXPLORE_SETTINGS: ExploreVoteSettings = {
  groupBy: "class",
  topPerClass: 5,
  topTotal: 20,
  sortBy: "votes",
  excludedIds: [],
};

/** 정규 반 실제 학생 학번인가. 30번(교사 임시 자리)과 명단에 없는 번호는 뺀다 */
export function isRealSeat(studentId: string): boolean {
  if (!/^10[1-4]\d\d$/.test(studentId)) return false;
  const seat = Number(studentId.slice(-2));
  return seat >= 1 && seat < 30;
}

export type SourceGame = { artifactId: string; studentId: string; classNo: number; html: string; hidden: boolean };

/** 후보 자격: 만든 반, 대표 게임 아님, 실제 학생 자리, 숨기지 않음, 실행할 만한 길이의 코드 */
export function isCandidate(
  game: SourceGame,
  config: Pick<ExploreVoteConfig, "classes" | "minHtmlLength">,
  representativeIds: Set<string>,
): boolean {
  return (
    config.classes.includes(game.classNo) &&
    isRealSeat(game.studentId) &&
    !game.hidden &&
    !representativeIds.has(game.artifactId) &&
    game.html.trim().length >= config.minHtmlLength
  );
}

/**
 * 만든 학생의 이름·학번을 가린 사본 (학생에게 내보내는 제목·소개·코드). 저장된 원본은 그대로다.
 * 이름은 앞뒤를 안 보고 바꾸고, 학번은 숫자·글자에 붙어 있지 않을 때만 바꾼다(색 코드 #10203c 같은 것 보호).
 */
export function maskOwner(text: string, owner: { studentId: string; name: string }): string {
  let out = String(text ?? "");
  const name = owner.name.trim();
  if (name.length >= 2) out = out.split(name).join("○○○");
  if (/^\d{5}$/.test(owner.studentId)) {
    out = out.replace(new RegExp(`(?<![0-9A-Za-z#.])${owner.studentId}(?![0-9A-Za-z.])`, "g"), "10000");
  }
  return out;
}

/** 게임 이름. 글자나 숫자가 하나도 없으면(예: ".") 이름이 없는 것으로 본다 */
export function cleanTitle(title: string): string {
  const text = title.replace(/\s+/g, " ").trim().slice(0, 40);
  return /[\p{L}\p{N}]/u.test(text) ? text : "";
}

function hash(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // FNV 는 끝 글자만 다른 짧은 글에서 위쪽 비트가 덜 섞인다. 차례를 정하는 값이라 한 번 더 섞는다
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

/**
 * 처음 배정. 모든 게임을 고정된 무작위 원으로 놓고, 학생이 자리 차례대로 count 편씩 이어서 가져간다.
 * 서로 겹쳐 세지 않아도 모든 게임이 거의 같은 횟수로 나간다(결석이 있으면 그 학생 몫만 한 번씩 빈다).
 * 내 게임은 건너뛰고 원의 다음 게임으로 채운다.
 */
export function assignGames(options: {
  gameIds: string[];
  mine: string | null;
  studentId: string;
  voterClasses: number[];
  count: number;
  seed: string;
  /** 가져갈 편수. 안 주면 count. 전부(gameIds.length)를 주면 시작점만 학생마다 다른 전체 목록이 된다 */
  take?: number;
}): string[] {
  const { gameIds, mine, studentId, voterClasses, count, seed } = options;
  const take = options.take ?? count;
  const ring = [...gameIds].sort((a, b) => hash(`${seed}|${a}`) - hash(`${seed}|${b}`) || a.localeCompare(b));
  if (ring.length === 0) return [];
  const classIndex = voterClasses.indexOf(Number(studentId.slice(2, 3)));
  const seat = Number(studentId.slice(-2));
  const order = isRealSeat(studentId) && classIndex >= 0 ? classIndex * 28 + seat - 1 : hash(`${seed}|${studentId}`) % ring.length;
  const picked: string[] = [];
  for (let i = 0; i < ring.length && picked.length < take; i += 1) {
    const id = ring[(order * count + i) % ring.length];
    if (id !== mine) picked.push(id);
  }
  return picked;
}

/** 더 해 보기: 지금까지 가장 적게 해 본 게임부터 count 편 (이미 받은 게임·내 게임 제외) */
export function nextGames(options: {
  gameIds: string[];
  have: string[];
  mine: string | null;
  playCounts: Map<string, number>;
  studentId: string;
  count: number;
}): string[] {
  const { gameIds, have, mine, playCounts, studentId, count } = options;
  const taken = new Set(have);
  return gameIds
    .filter((id) => id !== mine && !taken.has(id))
    .sort(
      (a, b) =>
        (playCounts.get(a) ?? 0) - (playCounts.get(b) ?? 0) ||
        hash(`${studentId}|${a}`) - hash(`${studentId}|${b}`) ||
        a.localeCompare(b),
    )
    .slice(0, count);
}

export type ExplorePick = { id: string; reason: string };
export type ExplorePickCheck = { ok: true; picks: ExplorePick[] } | { ok: false; reason: string };

/** 낸 표 검사. 해 본 게임에만, 같은 게임 한 번, 내 게임 불가, 최대 max 표. 이유는 한 줄로 다듬는다 */
export function checkExplorePicks(
  input: unknown,
  options: { playedIds: Set<string>; mine: string | null; max: number; reasonMax: number },
): ExplorePickCheck {
  if (!Array.isArray(input)) return { ok: false, reason: "투표 내용을 읽지 못했어요." };
  const picks: ExplorePick[] = [];
  for (const row of input) {
    const value = row as { id?: unknown; reason?: unknown } | null;
    if (!value || typeof value !== "object" || typeof value.id !== "string") {
      return { ok: false, reason: "투표 내용을 읽지 못했어요." };
    }
    const reason = typeof value.reason === "string" ? value.reason.replace(/\s+/g, " ").trim().slice(0, options.reasonMax) : "";
    picks.push({ id: value.id, reason });
  }
  if (picks.length > options.max) return { ok: false, reason: `한 사람이 ${options.max}표까지 낼 수 있어요.` };
  if (new Set(picks.map((p) => p.id)).size !== picks.length) {
    return { ok: false, reason: "같은 게임에 두 번 투표할 수 없어요." };
  }
  if (options.mine && picks.some((p) => p.id === options.mine)) return { ok: false, reason: "내 게임에는 투표할 수 없어요." };
  if (picks.some((p) => !options.playedIds.has(p.id))) return { ok: false, reason: "해 본 게임에만 투표할 수 있어요." };
  return { ok: true, picks };
}

export type ExploreBallot = { studentId: string; classNo: number; played: string[]; picks: ExplorePick[] };

export type ExploreRow = {
  id: string;
  classNo: number;
  votes: number;
  /** 투표한 반별 표 수 ({"2": 3, "3": 1}) */
  votesByClass: Record<string, number>;
  /** 해 본 사람 수 */
  players: number;
  /** 해 본 사람 대비 득표율 (0~1). 해 본 사람이 없으면 0 */
  rate: number;
  /** 묶음(만든 반 또는 전체) 안의 등수 */
  rank: number;
  joint: boolean;
  selected: boolean;
  excluded: boolean;
};

/**
 * 두 반 표를 합쳐 줄 세운다.
 *  - sortBy "votes": 득표수가 먼저, 같으면 득표율. "rate": 득표율이 먼저, 같으면 득표수.
 *  - 둘 다 같으면 공동 등수. 등수가 뽑는 수 안이면 모두 뽑히므로(공동 포함) 정한 수보다 많을 수 있다.
 *  - 0표와 교사가 뺀 게임은 뽑지 않는다. 30번·임시 자리의 표와 기록은 세지 않는다.
 */
export function rankExplore(
  games: { id: string; classNo: number }[],
  ballots: ExploreBallot[],
  settings: ExploreVoteSettings,
): ExploreRow[] {
  const excluded = new Set(settings.excludedIds);
  const rows = new Map<string, ExploreRow>(
    games.map((g) => [
      g.id,
      { id: g.id, classNo: g.classNo, votes: 0, votesByClass: {}, players: 0, rate: 0, rank: 0, joint: false, selected: false, excluded: excluded.has(g.id) },
    ]),
  );
  for (const ballot of ballots) {
    if (!isRealSeat(ballot.studentId)) continue;
    const played = new Set([...ballot.played, ...ballot.picks.map((p) => p.id)]);
    for (const id of played) {
      const row = rows.get(id);
      if (row) row.players += 1;
    }
    for (const id of new Set(ballot.picks.map((p) => p.id))) {
      const row = rows.get(id);
      if (!row) continue;
      row.votes += 1;
      row.votesByClass[ballot.classNo] = (row.votesByClass[ballot.classNo] ?? 0) + 1;
    }
  }
  for (const row of rows.values()) row.rate = row.players > 0 ? row.votes / row.players : 0;

  const compare = (a: ExploreRow, b: ExploreRow) =>
    settings.sortBy === "rate" ? b.rate - a.rate || b.votes - a.votes : b.votes - a.votes || b.rate - a.rate;
  const top = settings.groupBy === "class" ? settings.topPerClass : settings.topTotal;
  const groups = new Map<string, ExploreRow[]>();
  for (const row of rows.values()) {
    const key = settings.groupBy === "class" ? String(row.classNo) : "all";
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const out: ExploreRow[] = [];
  for (const key of [...groups.keys()].sort()) {
    const all = groups.get(key)!;
    const live = all.filter((r) => !r.excluded).sort((a, b) => compare(a, b) || a.id.localeCompare(b.id));
    for (const row of live) {
      row.rank = live.filter((o) => compare(o, row) < 0).length + 1;
      row.joint = live.filter((o) => compare(o, row) === 0).length > 1;
      row.selected = row.votes > 0 && row.rank <= top;
    }
    out.push(...live, ...all.filter((r) => r.excluded).sort((a, b) => a.id.localeCompare(b.id)));
  }
  return out;
}

/** 교사 패널이 보낸 설정을 안전한 값으로 다듬는다. 안 보낸 칸은 지금 값을 그대로 둔다 */
export function cleanSettings(input: unknown, current: ExploreVoteSettings): ExploreVoteSettings {
  const value = (input ?? {}) as Partial<Record<keyof ExploreVoteSettings, unknown>>;
  const int = (v: unknown, fallback: number, max: number) =>
    typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= max ? v : fallback;
  return {
    groupBy: value.groupBy === "class" || value.groupBy === "all" ? value.groupBy : current.groupBy,
    sortBy: value.sortBy === "votes" || value.sortBy === "rate" ? value.sortBy : current.sortBy,
    topPerClass: int(value.topPerClass, current.topPerClass, 30),
    topTotal: int(value.topTotal, current.topTotal, 100),
    excludedIds:
      Array.isArray(value.excludedIds) && value.excludedIds.every((x) => typeof x === "string")
        ? [...new Set(value.excludedIds as string[])].slice(0, 200)
        : current.excludedIds,
  };
}
