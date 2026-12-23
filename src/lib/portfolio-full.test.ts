import assert from "node:assert/strict";
import { test } from "node:test";

import { fullRecordItems } from "./portfolio-full.ts";

const kinds: Record<string, string> = {
  mb33_what: "long",
  mb34_vibe: "vibe_code",
  _mb30_m1: "code_fill",
  mb33_ai1: "ai_review",
  mb24_led_anim: "led_animator",
  mb35_link: "text",
  gu36_html: "long",
};
const run = (answers: Record<string, string>) =>
  fullRecordItems(
    Object.keys(answers),
    answers,
    (k) => kinds[k],
    (k) => `L:${k}`,
    (_k, raw) => raw.trim(),
  );

test("긴 글은 자르지 않는다", () => {
  const long = "가".repeat(5000);
  const items = run({ mb33_what: long });
  assert.equal(items[0]?.value.length, 5000);
  assert.equal(items[0]?.code, false);
});

test("바이브 기록은 프롬프트 글과 접힌 코드로 나눈다", () => {
  const raw = JSON.stringify({ entries: [{ prompt: "약 알림", code: "def on_a():\n    basic.show_number(1)" }] });
  const items = run({ mb34_vibe: raw });
  assert.equal(items.length, 2);
  assert.equal(items[0]?.value, "약 알림");
  assert.equal(items[1]?.code, true);
});

test("코드 빈칸 답은 한 덩어리 코드로", () => {
  const items = run({ _mb30_m1: JSON.stringify({ a: "if x:", b: "    pass" }) });
  assert.deepEqual(items, [{ label: "L:_mb30_m1", value: "if x:\n    pass", link: false, code: true }]);
});

test("링크는 단추로, 함께 붙인 코드는 접어서", () => {
  const items = run({ mb35_link: "https://makecode.microbit.org/_abc\nbasic.show_icon(IconNames.HEART)" });
  assert.equal(items[0]?.link, true);
  assert.equal(items[0]?.value, "https://makecode.microbit.org/_abc");
  assert.equal(items[1]?.code, true);
});

test("AI 검토, 만들기 판 상태, 게임 HTML, 성찰 키는 뺀다", () => {
  const items = run({ mb33_ai1: "좋아요", mb24_led_anim: "{}", gu36_html: "<html></html>", mb34_reflect: "재밌" });
  assert.equal(items.length, 0);
});
