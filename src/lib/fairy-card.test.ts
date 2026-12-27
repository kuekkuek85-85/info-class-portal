import assert from "node:assert/strict";
import { test } from "node:test";

import { checkCrisis } from "./crisis.ts";
import { cleanActivityValue, genericCase, propPhrase, randomCardId, validProps } from "./fairy-card.ts";

test("활동 값: 캐릭터·상표, 가족·친구 이름, 장난, 위기 표현은 뺀다", () => {
  const names = ["김하늘", "하늘"];
  assert.equal(cleanActivityValue("의사", checkCrisis, names), "의사");
  assert.equal(cleanActivityValue("스파이더맨", checkCrisis, names), null);
  assert.equal(cleanActivityValue("포켓몬을 ai로 만든 동물원", checkCrisis, names), null);
  assert.equal(cleanActivityValue("엄마의 숙제 의심 방지 알리미", checkCrisis, names), null);
  assert.equal(cleanActivityValue("하늘이랑 만든 게임", checkCrisis, names), null);
  assert.equal(cleanActivityValue("모루겠다", checkCrisis, names), null);
  assert.equal(cleanActivityValue("똥먹는거ㅗ", checkCrisis, names), null);
  assert.equal(cleanActivityValue("죽고 싶다", checkCrisis, names), null);
  assert.ok((cleanActivityValue("가".repeat(50), checkCrisis) ?? "").length <= 30);
});

test("선택형은 번호와 설명을 떼고, 상표는 일반 말로", () => {
  assert.equal(cleanActivityValue("③ 신상 유출 \u2014 내 사진이 퍼졌다", checkCrisis), "신상 유출");
  assert.equal(cleanActivityValue("끝없는 계단 - 방향을 바꿔 가며", checkCrisis), "끝없는 계단");
  assert.equal(genericCase("카카오톡 감옥"), "단체 대화방 예절");
  assert.equal(genericCase("데이터 셔틀"), "내 데이터 지키기");
});

test("소품 문구: 받침에 맞는 조사", () => {
  assert.equal(propPhrase(["청진기", "작은 전구"]), "청진기와 작은 전구를 든");
  assert.equal(propPhrase(["농구공", "나침반", "작은 빵"]), "농구공, 나침반과 작은 빵을 든");
  assert.equal(propPhrase(["연필"]), "연필을 든");
  assert.equal(propPhrase([]), "");
});

test("AI 가 준 소품도 다시 거르고, ID 는 학번과 무관한 무작위", () => {
  const ok = validProps([{ ko: "청진기", en: "a tiny stethoscope", basis: "희망 직업 의사" }, { ko: "피카츄 인형", en: "pikachu doll", basis: "" }], checkCrisis);
  assert.deepEqual(ok.map((p) => p.ko), ["청진기"]);
  const id = randomCardId();
  assert.match(id, /^[0-9a-f]{24}$/);
  assert.notEqual(id, randomCardId());
});
