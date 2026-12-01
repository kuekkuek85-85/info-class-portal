import { test } from "node:test";
import assert from "node:assert/strict";

import {
  RELAY_HARD_GRACE_MS,
  freshPresentIds,
  isTurnExpired,
  planAutoAdvance,
  planLateJoins,
  turnDeadlineOf,
  turnStartOf,
} from "./relay.ts";

const base = {
  members: ["a", "b", "c", "d"],
  turnIndex: 0,
  status: "drawing" as const,
  updatedAt: 1_000,
  turnStartedAt: 1_000,
  drawerSeenAt: 0,
};

test("turnStartedAt 이 없으면 updatedAt 으로 대신한다", () => {
  assert.equal(turnStartOf({ updatedAt: 500 }), 500);
  assert.equal(turnStartOf({ updatedAt: 500, turnStartedAt: 700 }), 700);
  assert.equal(turnDeadlineOf({ updatedAt: 500 }, 20), 20_500);
  assert.equal(turnDeadlineOf({ updatedAt: 500 }, 0), null);
});

test("턴 시간 안이면 넘기지 않는다", () => {
  assert.equal(isTurnExpired(base, 1_000 + 20_000, 20), false);
});

test("하트비트가 끊긴 결석자는 턴 시간 뒤 넘긴다", () => {
  assert.equal(isTurnExpired(base, 1_000 + 20_001, 20), true);
});

test("하트비트가 살아 있으면 유예 안에서는 보호한다", () => {
  const now = 1_000 + 25_000;
  assert.equal(isTurnExpired({ ...base, drawerSeenAt: now - 2_000 }, now, 20), false);
});

test("하트비트가 있어도 하드 유예가 지나면 무조건 넘긴다", () => {
  const now = 1_000 + 20_000 + RELAY_HARD_GRACE_MS + 1;
  assert.equal(isTurnExpired({ ...base, drawerSeenAt: now - 1_000 }, now, 20), true);
});

test("시간 제한이 없거나 완료면 넘기지 않는다", () => {
  assert.equal(isTurnExpired(base, 10_000_000, 0), false);
  assert.equal(isTurnExpired({ ...base, status: "done" }, 10_000_000, 20), false);
});

test("다음 사람이 릴레이 화면에 없으면 연속으로 넘긴다", () => {
  const now = 1_000 + 20_001;
  const plan = planAutoAdvance(base, now, 20, new Set(["d"]));
  assert.deepEqual(plan, { steps: 3, turnIndex: 3, status: "drawing" });
});

test("다음 사람이 있으면 한 턴만 넘긴다", () => {
  const plan = planAutoAdvance(base, 1_000 + 20_001, 20, new Set(["b", "c"]));
  assert.deepEqual(plan, { steps: 1, turnIndex: 1, status: "drawing" });
});

test("접속 정보가 없으면 연속 처리 없이 한 턴만", () => {
  const plan = planAutoAdvance(base, 1_000 + 20_001, 20, new Set());
  assert.deepEqual(plan, { steps: 1, turnIndex: 1, status: "drawing" });
});

test("남은 사람이 모두 없으면 완료가 된다", () => {
  const plan = planAutoAdvance(base, 1_000 + 20_001, 20, new Set(["x"]));
  assert.deepEqual(plan, { steps: 4, turnIndex: 4, status: "done" });
});

test("연속 처리는 최대 횟수까지만", () => {
  const plan = planAutoAdvance(base, 1_000 + 20_001, 20, new Set(["x"]), 2);
  assert.deepEqual(plan, { steps: 2, turnIndex: 2, status: "drawing" });
});

test("만료 전이면 아무것도 바꾸지 않는다", () => {
  const plan = planAutoAdvance(base, 1_000 + 5_000, 20, new Set());
  assert.equal(plan.steps, 0);
});

test("늦은 학생은 그리는 중인 가장 작은 모둠 뒤에 붙는다", () => {
  const plan = planLateJoins(
    [
      { groupNo: 1, size: 3, done: false },
      { groupNo: 2, size: 2, done: true },
      { groupNo: 3, size: 3, done: false },
    ],
    ["x", "y", "z"],
  );
  assert.deepEqual(plan.get(1), ["x", "z"]);
  assert.deepEqual(plan.get(3), ["y"]);
  assert.equal(plan.has(2), false);
});

test("모든 모둠이 끝났으면 가장 작은 완료 모둠에 붙인다", () => {
  const plan = planLateJoins(
    [
      { groupNo: 1, size: 4, done: true },
      { groupNo: 2, size: 3, done: true },
    ],
    ["x"],
  );
  assert.deepEqual(plan.get(2), ["x"]);
});

test("모둠이 없으면 빈 계획", () => {
  assert.equal(planLateJoins([], ["x"]).size, 0);
});

test("최근 접속한 학생만 고른다", () => {
  const set = freshPresentIds(
    [
      { studentId: "a", seenAt: 100_000 },
      { studentId: "b", seenAt: 60_000 },
    ],
    110_000,
  );
  assert.deepEqual([...set], ["a"]);
});

test("12명 모둠도 결석자를 한 번에 끝까지 넘긴다", () => {
  const members = Array.from({ length: 12 }, (_, i) => `s${i}`);
  const plan = planAutoAdvance({ ...base, members }, 1_000 + 20_001, 20, new Set(["x"]));
  assert.deepEqual(plan, { steps: 12, turnIndex: 12, status: "done" });
});
