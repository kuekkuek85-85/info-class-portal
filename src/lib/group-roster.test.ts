import { test } from "node:test";
import assert from "node:assert/strict";
import { groupKeyOf, groupLabelOf, groupRosterCsv, isGroupKey, prepareRoster } from "./group-roster.ts";

test("분반 열쇠: 만들기·검사·이름", () => {
  assert.equal(groupKeyOf("mt", "tue", 2), "mt-tue-2");
  assert.ok(isGroupKey("hai-thu-1"));
  assert.ok(!isGroupKey("pa1"));
  assert.ok(!isGroupKey("mt-tue-1; drop"));
  assert.equal(groupLabelOf("hai-thu-2"), "진로탐색 목요일 2기");
});

test("명단: 학번순, 30번·90번대는 기본 제외, 토글하면 포함", () => {
  const rows = [
    { studentId: "10322", name: "가", classNo: 3, number: 22 },
    { studentId: "10106", name: "나", classNo: 1, number: 6 },
    { studentId: "10130", name: "교사", classNo: 1, number: 30 },
    { studentId: "10590", name: "테스트", classNo: 5, number: 90 },
  ];
  assert.deepEqual(prepareRoster(rows).map((r) => r.studentId), ["10106", "10322"]);
  assert.equal(prepareRoster(rows, true).length, 4);
});

test("CSV: BOM·머리글·차례 번호, 쉼표 든 이름은 따옴표", () => {
  const csv = groupRosterCsv([
    { studentId: "10106", name: "김,철수", classNo: 1, number: 6 },
    { studentId: "10322", name: "이영희", classNo: 3, number: 22 },
  ]);
  assert.ok(csv.startsWith("﻿순,학번,반,번호,이름\r\n"));
  assert.ok(csv.includes('1,10106,1,6,"김,철수"'));
  assert.ok(csv.endsWith("2,10322,3,22,이영희"));
});
