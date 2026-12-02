import { test } from "node:test";
import assert from "node:assert/strict";

import { canEdit, cleanFeedback, FEEDBACK_MAX, GAMES, GAME_IDS } from "./game-feedback.ts";

test("게임 id 는 겹치지 않는다", () => {
  assert.equal(GAME_IDS.size, GAMES.length);
});

test("빈 글은 거부한다", () => {
  assert.ok("error" in cleanFeedback("   "));
  assert.ok("error" in cleanFeedback(undefined));
});

test("앞뒤 공백을 떼고 빈 줄을 줄인다", () => {
  assert.deepEqual(cleanFeedback("  좋아요\r\n\r\n\r\n\r\n점수판이 있으면  "), { text: "좋아요\n\n점수판이 있으면" });
});

test("글자 수 상한", () => {
  assert.ok("text" in cleanFeedback("가".repeat(FEEDBACK_MAX)));
  assert.ok("error" in cleanFeedback("가".repeat(FEEDBACK_MAX + 1)));
});

test("자기 댓글만 고칠 수 있다", () => {
  assert.equal(canEdit({ studentId: "10101" }, { studentId: "10101" }), true);
  assert.equal(canEdit({ studentId: "10101" }, { studentId: "10102" }), false);
  assert.equal(canEdit({ studentId: "10101" }, { studentId: null }), false);
});
