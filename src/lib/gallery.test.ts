import assert from "node:assert/strict";
import { test } from "node:test";

process.env.SESSION_SECRET ??= "test-only";
const { toCard, withoutDrawing } = await import("./gallery.ts");

test("비공개 손그림이 있는 차시의 감상 카드에는 캘리그래피 그림만 남는다", () => {
  const artifact = {
    id: "mt-2026-8__10490",
    studentId: "10490",
    place: "요즘",
    year: 2026,
    strokes: [{ points: [1, 2] }],
    texts: [{ text: "비공개 글자" }],
    answers: { a4_calli_image: "data:image/jpeg;base64,x", a4_virtue: "비공개 이유", brain_emotions: "비공개 감정" },
  };
  const card = withoutDrawing(toCard(artifact as never, "", ["a4_calli_image"]));
  assert.deepEqual(card.strokes, []);
  assert.deepEqual(card.texts, []);
  assert.deepEqual(Object.keys(card.answers), ["a4_calli_image"]);
  assert.ok(!JSON.stringify(card).includes("비공개"));
});