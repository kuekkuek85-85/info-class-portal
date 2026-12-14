import { test } from "node:test";
import assert from "node:assert/strict";

import { cleanReason, correctRate, pollMoves, publicReasons, tallyPoll, winwinScore, type PollVote } from "./class-poll.ts";

const votes: Record<string, PollVote> = {
  a: { first: 0, firstReason: "다 같이 좋으니까", final: 0, finalReason: "그대로" },
  b: { first: 1, firstReason: "내가 이득", final: 0, finalReason: "친구 말 보고 바꿈" },
  c: { first: 1, firstReason: "숨길 말", final: 1 },
  d: { first: 0, crisis: true },
};

test("보기별 표 수와 바꾼 수", () => {
  assert.deepEqual(tallyPoll(votes, "first", 2), [2, 2]);
  assert.deepEqual(tallyPoll(votes, "final", 2), [2, 1]);
  assert.deepEqual(pollMoves(votes), { changed: 1, kept: 2 });
});

test("정답률", () => {
  assert.equal(correctRate([2, 2], 0), 50);
  assert.equal(correctRate([0, 0], 0), 0);
});

test("윈윈 점수: 모두 협력하면 반 전체 최대", () => {
  assert.deepEqual(winwinScore([4, 0], 0), { total: 4, coopCount: 4, classScore: 8, classMax: 8, coopEach: 2, competeEach: 3 });
  const mixed = winwinScore([2, 2], 0);
  assert.equal(mixed.classScore, 6);
  assert.equal(mixed.competeEach - mixed.coopEach, 1);
});

test("공개 이유: 숨김·위기 신호·빈 칸은 빠지고 이름(학번)은 없다", () => {
  const groups = publicReasons(votes, "first", 2, { c_first: true }, "s1");
  assert.deepEqual(groups[0], ["다 같이 좋으니까"]);
  assert.deepEqual(groups[1], ["내가 이득"]);
  // 같은 seed 면 순서가 같다(폴링마다 안 뒤섞임)
  assert.deepEqual(publicReasons(votes, "first", 2, {}, "s1"), publicReasons(votes, "first", 2, {}, "s1"));
});

test("이유 정리: 한 줄·60자", () => {
  assert.equal(cleanReason("  가\n\n나  "), "가 나");
  assert.equal(Array.from(cleanReason("가".repeat(100))).length, 60);
  assert.equal(cleanReason(3), "");
});
