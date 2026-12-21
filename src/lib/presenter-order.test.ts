import { test } from "node:test";
import assert from "node:assert/strict";

import { arrangePresenters } from "./presenter-order.ts";

const ids = ["a", "b", "c", "d", "e", "f"];

test("drawAll: 맨 앞, 가운데, 맨 끝 순서로 전원", () => {
  const out = arrangePresenters(ids, { firstIds: ["c"], lastIds: ["a", "e"], drawAll: true });
  assert.deepEqual(out, ["c", "b", "d", "f", "a", "e"]);
});

test("맨 끝 학생은 섞인 순서 그대로 끝에 붙는다", () => {
  const out = arrangePresenters(["e", "b", "a"], { lastIds: ["a", "e"], drawAll: true });
  assert.deepEqual(out, ["b", "e", "a"]);
});

test("접속하지 않은 맨 앞·끝 학생은 넣지 않는다", () => {
  const out = arrangePresenters(["b", "d"], { firstIds: ["x"], lastIds: ["y"], drawAll: true });
  assert.deepEqual(out, ["b", "d"]);
});

test("맞아요 학생이 가운데 묶음에서 먼저", () => {
  const out = arrangePresenters(ids, { lastIds: ["f"], confirmed: new Set(["d"]), drawAll: true });
  assert.deepEqual(out, ["d", "a", "b", "c", "e", "f"]);
});

test("절반 모드: 앞·끝 학생 포함 절반", () => {
  const out = arrangePresenters(ids, { firstIds: ["c"], lastIds: ["f"] });
  assert.deepEqual(out, ["c", "a", "f"]);
});

test("앞과 끝에 같이 있으면 앞이 이긴다", () => {
  const out = arrangePresenters(["a", "b"], { firstIds: ["a"], lastIds: ["a"], drawAll: true });
  assert.deepEqual(out, ["a", "b"]);
});
