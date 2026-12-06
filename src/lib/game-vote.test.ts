import { test } from "node:test";
import assert from "node:assert/strict";

import { checkPicks, gameLabel, gameNumbers, orderFor, rankGames, rankLabel, tally } from "./game-vote.ts";

test("번호는 누구에게나 같고, 이름이 없으면 「게임 N」", () => {
  const numbers = gameNumbers(["c", "a", "b"]);
  assert.equal(numbers.get("a"), 1);
  assert.equal(numbers.get("c"), 3);
  assert.equal(gameLabel("  ", 2), "게임 2");
  assert.equal(gameLabel("뱀 게임", 2), "뱀 게임");
});

test("차례는 학생마다 다르지만 같은 학생에게는 늘 같다", () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ id: `g${i}` }));
  const a1 = orderFor(items, "10301").map((x) => x.id);
  const a2 = orderFor(items, "10301").map((x) => x.id);
  const b = orderFor(items, "10302").map((x) => x.id);
  assert.deepEqual(a1, a2);
  assert.notDeepEqual(a1, b);
  assert.equal(new Set(a1).size, 12);
});

test("표 검사: 중복·초과·내 게임·반 밖 게임을 막는다", () => {
  const options = { allowed: new Set(["a", "b", "c", "d"]), mine: "d", max: 3 };
  assert.equal(checkPicks(["a", "a"], options).ok, false);
  assert.equal(checkPicks(["a", "b", "c", "d"], options).ok, false);
  assert.equal(checkPicks(["d"], options).ok, false);
  assert.equal(checkPicks(["z"], options).ok, false);
  assert.equal(checkPicks("a", options).ok, false);
  assert.deepEqual(checkPicks(["a", "c"], options), { ok: true, picks: ["a", "c"] });
  assert.deepEqual(checkPicks([], options), { ok: true, picks: [] });
  assert.equal(checkPicks(["d"], { ...options, allowSelf: true }).ok, true);
});

test("집계는 목록 밖 게임 표를 세지 않는다", () => {
  const counts = tally([{ picks: ["a", "b"] }, { picks: ["a", "x"] }], ["a", "b", "c"]);
  assert.deepEqual([...counts.entries()], [["a", 2], ["b", 1], ["c", 0]]);
});

test("같은 표는 같은 등수, 5등 동점은 모두 공동 5등으로 대표, 0표는 제외", () => {
  const counts = new Map([
    ["a", 9], ["b", 7], ["c", 7], ["d", 5], ["e", 4], ["f", 4], ["g", 3], ["h", 0],
  ]);
  const ranked = rankGames(counts, 5);
  assert.deepEqual(ranked.map((r) => r.rank), [1, 2, 2, 4, 5, 5, 7, 8]);
  assert.deepEqual(ranked.filter((r) => r.selected).map((r) => r.id), ["a", "b", "c", "d", "e", "f"]);
  assert.equal(ranked.find((r) => r.id === "e")?.joint, true);
  assert.equal(ranked.find((r) => r.id === "a")?.joint, false);
  assert.equal(rankLabel(5, true), "공동 5등");
  assert.equal(rankLabel(1, false), "1등");

  const few = rankGames(new Map([["a", 2], ["b", 0], ["c", 0]]), 5);
  assert.deepEqual(few.map((r) => r.selected), [true, false, false]);
});
