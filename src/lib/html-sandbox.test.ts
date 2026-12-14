import { test } from "node:test";
import assert from "node:assert/strict";

import { buildPromptFrom, buildSandboxDoc, currentGameHtml, lastVibeCode, looksLikeHtml, SANDBOX_CSP } from "./html-sandbox.ts";

test("CSP 는 <head> 바로 뒤에 끼운다", () => {
  const doc = buildSandboxDoc('<!DOCTYPE html><html><head><title>t</title></head><body>x</body></html>');
  const meta = doc.indexOf("Content-Security-Policy");
  assert.ok(meta > doc.indexOf("<head>") && meta < doc.indexOf("<title>"));
  assert.ok(doc.includes(SANDBOX_CSP));
});

test("head 가 없으면 html 뒤에, 그것도 없으면 문서를 감싼다", () => {
  assert.match(buildSandboxDoc("<html><body>a</body></html>"), /^<html><head><meta http-equiv="Content-Security-Policy"/);
  const bare = buildSandboxDoc("<canvas id=c></canvas>");
  assert.ok(bare.startsWith("<!DOCTYPE html>") && bare.includes("<canvas id=c></canvas>"));
});

test("CSP 는 외부 연결을 막는다", () => {
  assert.match(SANDBOX_CSP, /connect-src 'none'/);
  assert.match(SANDBOX_CSP, /default-src 'none'/);
  assert.doesNotMatch(SANDBOX_CSP, /https?:/);
});

test("looksLikeHtml / lastVibeCode", () => {
  assert.equal(looksLikeHtml("<!DOCTYPE html><html>"), true);
  assert.equal(looksLikeHtml("점프를 두 번 할 수 있게"), false);
  const raw = JSON.stringify({ entries: [{ code: "<html>1</html>" }, { code: "" }], updatedAt: 1 });
  assert.equal(lastVibeCode(raw), "<html>1</html>");
  assert.equal(lastVibeCode("깨진 값"), "");
});

test("buildPromptFrom 은 빈 칸을 빼고 이름표를 붙인다", () => {
  const out = buildPromptFrom("만들어 줘", [{ key: "a", label: "게임" }, { key: "b", label: "기능" }], { a: "똥피하기", b: "" });
  assert.equal(out, "만들어 줘\n- 게임: 똥피하기");
});

test("currentGameHtml: 비었거나 예전 AI 코드면 마지막 AI 코드, 손으로 고친 코드는 그대로", () => {
  const log = JSON.stringify({ entries: [{ code: "<html>v1</html>" }, { code: "<html>v2</html>" }] });
  assert.equal(currentGameHtml("<html>v1</html>", log), "<html>v2</html>");
  assert.equal(currentGameHtml("", log), "<html>v2</html>");
  assert.equal(currentGameHtml("<html>v2</html>", log), "<html>v2</html>");
  assert.equal(currentGameHtml("<html>내가 고침</html>", log), "<html>내가 고침</html>");
  assert.equal(currentGameHtml("<html>x</html>", undefined), "<html>x</html>");
  assert.equal(currentGameHtml("<html>x</html>", "깨진 json"), "<html>x</html>");
});