import assert from "node:assert/strict";
import { test } from "node:test";

import { PLAN_43, SECTIONS_43, UNIT_NAMES_43, WORKSHEET_43 } from "../../scripts/lesson43-plan.ts";

test("43차 계획: 교사 표준 (대기는 체크인만, 되돌아가기 off, 성찰 보상 UNO, 긴 대쉬 없음)", () => {
  assert.equal(PLAN_43.game.url, "");
  assert.equal(PLAN_43.freeNavigation, false);
  assert.equal(PLAN_43.moodCheckEnabled, true);
  assert.ok(String(PLAN_43.rewardGame?.url ?? "").startsWith("https://"));
  assert.deepEqual(PLAN_43.phaseOrder, ["waiting", "wrapmap", "mooddiary", "build", "reflection"]);
  assert.ok(!/[\u2013\u2014]/.test(JSON.stringify(PLAN_43)));
});

test("43차 계획: 모든 칸이 흐름 안의 단계에 있고, 안내는 3줄 이내", () => {
  for (const q of WORKSHEET_43) {
    assert.ok(PLAN_43.phaseOrder?.includes(q.phase as never), q.key);
    assert.ok(String(q.hint ?? "").split("\n").length <= 3, q.key);
  }
  const keys = WORKSHEET_43.map((q) => q.key);
  assert.equal(new Set(keys).size, keys.length);
});

test("43차 계획: 돌아보기·마음일기는 정보 범위, 묶음 10개", () => {
  assert.equal(PLAN_43.activity?.portfolio, true);
  assert.equal(PLAN_43.activity?.moodReport, true);
  assert.equal(PLAN_43.activity?.portfolioScope, "regular");
  assert.equal(UNIT_NAMES_43.length, 10);
  assert.ok(!SECTIONS_43.some((s) => s.activityId === PLAN_43.activity?.activityId));
});
