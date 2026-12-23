import assert from "node:assert/strict";
import { test } from "node:test";

import { PLAN_43, SECTIONS_43, UNIT_NAMES_43, WORKSHEET_43 } from "../../scripts/lesson43-plan.ts";
import { MOOD_SECTIONS_44, PLAN_44, WORKSHEET_44 } from "../../scripts/lesson44-plan.ts";

test("44차 계획: 마음 → 후기 (활동 설문 없음), 표준 지킴, 1년 표현 없음", () => {
  assert.deepEqual(PLAN_44.phaseOrder, ["waiting", "mooddiary", "reflection"]);
  assert.equal(PLAN_44.game.url, "");
  assert.equal(PLAN_44.freeNavigation, false);
  assert.equal(PLAN_44.reflectionQuestions.length, 1);
  assert.equal(PLAN_44.rewardGame, undefined);
  assert.equal(PLAN_44.activity?.moodReport, true);
  assert.equal(PLAN_44.activity?.portfolioScope, "regular");
  for (const q of WORKSHEET_44) {
    assert.ok(PLAN_44.phaseOrder?.includes(q.phase as never), q.key);
    assert.ok(String(q.hint ?? "").split("\n").length <= 3, q.key);
  }
  assert.ok(WORKSHEET_44.some((q) => q.key === "wr43_mood"));
  assert.ok(!WORKSHEET_44.some((q) => q.key.startsWith("sv43_") || q.key === "wr43_overall"));
  assert.ok(MOOD_SECTIONS_44.some((s) => s.activityId === PLAN_43.activity?.activityId));
  assert.ok(!MOOD_SECTIONS_44.some((s) => s.activityId === PLAN_44.activity?.activityId));
  for (const plan of [PLAN_43, PLAN_44]) {
    const json = JSON.stringify(plan);
    assert.ok(!json.includes("1년"));
    assert.ok(!/[\u2013\u2014]/.test(json));
  }
});

test("43차 계획: 교사 표준 (대기는 체크인만, 되돌아가기 off, 돌아보기만, 긴 대쉬 없음)", () => {
  assert.equal(PLAN_43.game.url, "");
  assert.equal(PLAN_43.freeNavigation, false);
  assert.equal(PLAN_43.moodCheckEnabled, true);
  assert.equal(PLAN_43.rewardGame, undefined);
  assert.equal(PLAN_43.phaseOrder?.[0], "waiting");
  assert.equal(PLAN_43.phaseOrder?.[1], "wrapmap");
  assert.equal(PLAN_43.phaseOrder?.at(-1), "build");
  assert.ok(!/[\u2013\u2014]/.test(JSON.stringify(PLAN_43)));
});

test("43차 계획: 돌아보기는 묶음마다 한 단계, 단계 이름은 묶음 이름, 쓰는 칸은 설문만", () => {
  const steps = PLAN_43.activity?.portfolioSteps ?? {};
  assert.deepEqual(Object.values(steps), UNIT_NAMES_43);
  for (const [phase, heading] of Object.entries(steps)) {
    assert.ok(PLAN_43.phaseOrder?.includes(phase as never), phase);
    assert.equal(PLAN_43.phaseLabels?.[phase as never], heading);
  }
  assert.equal(PLAN_43.phaseOrder?.length, UNIT_NAMES_43.length + 2);
  assert.ok(WORKSHEET_43.every((q) => q.phase === "build"));
  assert.ok(!WORKSHEET_43.some((q) => q.key === "wr43_best3"));
});

test("43차 계획: 묶음마다 요약 카드(언제·목적·배운 것), 짧게", () => {
  for (const heading of UNIT_NAMES_43) {
    const s = PLAN_43.activity?.portfolioSections?.find((x) => x.heading === heading)?.summary;
    assert.ok(s?.when && s.purpose && s.learned, heading);
    for (const line of [s.when, s.purpose, s.learned]) assert.ok(line.length <= 70, `${heading}: ${line}`);
  }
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
