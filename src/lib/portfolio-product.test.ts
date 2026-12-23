import assert from "node:assert/strict";
import { test } from "node:test";

import { buildProduct, listOf } from "./portfolio-product.ts";

test("디지털 시민 리포트: 기사 칸으로 지면을 짠다", () => {
  const p = buildProduct("career-plan", { news_title: "2036년 로봇 간호사", news_scene: "병원에서", news_template: "인터뷰 크게", job: "간호사" });
  assert.equal(p?.kind, "news");
  if (p?.kind === "news") {
    assert.equal(p.title, "2036년 로봇 간호사");
    assert.equal(p.template, "인터뷰 크게");
  }
  assert.equal(buildProduct("career-plan", { job: "간호사" }), null);
});

test("프로젝트 카드: 목록 칸을 풀고 링크만 싣고, 코드는 뺀다", () => {
  const p = buildProduct("microbit-makecode", {
    mb33_what: "물 주기를 잊는다",
    mb33_in: '["빛 센서","버튼 A"]',
    mb33_func: '["흙이 마르면 알림"]',
    mb34_link: "https://makecode.microbit.org/_abc",
    mb34_impl: "basic.forever(function () {})",
    mb34_vibe: "<html>",
  });
  assert.equal(p?.kind, "project");
  if (p?.kind === "project") {
    assert.deepEqual(p.inputs, ["빛 센서", "버튼 A"]);
    assert.equal(p.link, "https://makecode.microbit.org/_abc");
    assert.equal(p.done, "");
  }
});

test("게임 카드: 제목·소개만, HTML 은 싣지 않는다", () => {
  const p = buildProduct("game-upgrade", { gu36_title: "똥피하기 2", gu36_howto: "방향키", gu36_html: "<!doctype html>" });
  assert.deepEqual(p, { kind: "game", title: "똥피하기 2", base: "", howto: "방향키", idea: "" });
  assert.ok(!JSON.stringify(p).includes("doctype"));
});

test("모르는 활동은 null, 목록 풀기", () => {
  assert.equal(buildProduct("python-dodge-game", { dg22_share: "x" }), null);
  assert.deepEqual(listOf("가, 나\n다"), ["가", "나", "다"]);
  assert.deepEqual(listOf(""), []);
});
