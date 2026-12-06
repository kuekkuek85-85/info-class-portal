import { test } from "node:test";
import assert from "node:assert/strict";

import { asPlayHtml, isPlayReady, PLAY_HTML, PLAY_READY, popupFeatures } from "./play-window.ts";

test("READY 신호만 READY 로 본다", () => {
  assert.equal(isPlayReady({ type: PLAY_READY }), true);
  assert.equal(isPlayReady({ type: "other" }), false);
  assert.equal(isPlayReady("portal-play-ready"), false);
  assert.equal(isPlayReady(null), false);
});

test("HTML 메시지는 모양이 맞을 때만 받는다", () => {
  assert.deepEqual(asPlayHtml({ type: PLAY_HTML, html: "<p>x</p>", title: "똥피하기" }), {
    type: PLAY_HTML,
    html: "<p>x</p>",
    title: "똥피하기",
  });
  assert.equal(asPlayHtml({ type: PLAY_HTML, html: 3 }), null);
  assert.equal(asPlayHtml({ type: PLAY_READY, html: "<p>x</p>" }), null);
  assert.equal(asPlayHtml(undefined), null);
  assert.equal(asPlayHtml({ type: PLAY_HTML, html: "" })?.title, "게임");
});

test("팝업은 화면 크기로, 너무 작으면 최소 크기로", () => {
  assert.equal(popupFeatures(1366, 728), "popup=yes,width=1366,height=728,left=0,top=0");
  assert.equal(popupFeatures(0, 0), "popup=yes,width=1024,height=768,left=0,top=0");
  assert.equal(popupFeatures(200, 100), "popup=yes,width=320,height=320,left=0,top=0");
});

test("점수 신호: 0 이상 정수만", async () => {
  const { asGameScore, htmlHash, GAME_SCORE } = await import("./play-window.ts");
  assert.equal(asGameScore({ type: GAME_SCORE, score: 120 }), 120);
  assert.equal(asGameScore({ type: GAME_SCORE, score: 0 }), 0);
  assert.equal(asGameScore({ type: GAME_SCORE, score: "35" }), null);
  assert.equal(asGameScore({ type: GAME_SCORE, score: 12.6 }), null);
  assert.equal(asGameScore({ type: GAME_SCORE, score: 2_000_000_000 }), null);
  assert.equal(asGameScore({ type: GAME_SCORE, score: -1 }), null);
  assert.equal(asGameScore({ type: GAME_SCORE, score: Infinity }), null);
  assert.equal(asGameScore({ type: GAME_SCORE, score: "" }), null);
  assert.equal(asGameScore({ type: "other", score: 1 }), null);
  assert.equal(asGameScore(null), null);
  assert.equal(htmlHash("abc"), htmlHash("abc"));
  assert.notEqual(htmlHash("abc"), htmlHash("abd"));
});
