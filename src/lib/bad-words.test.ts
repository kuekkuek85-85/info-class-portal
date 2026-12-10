import assert from "node:assert/strict";
import { test } from "node:test";

import { findBadWord } from "./bad-words.ts";

test("흔한 욕과 우회 표기를 잡는다", () => {
  for (const text of ["시발 이게 뭐야", "시 1 발", "씨.발", "ㅅㅂ", "ㅅ ㅂ", "ㅂ ㅅ 게임", "ㅄ", "병 신", "존나 어려워", "ㅗㅗ", "개새끼", "ㅈㄴ 별로"]) {
    assert.notEqual(findBadWord(text), null, text);
  }
});

test("평범한 오류 설명은 통과한다", () => {
  for (const text of [
    "스페이스를 두 번 눌렀더니 → 캐릭터가 사라졌어요",
    "벽에 부딪혔더니 화면이 꺼져요",
    "점수 전송 확인이 안 떠요",
    "시발점에서 다시 시작돼요",
    "쓰레기 줍기 게임이 재미있어요",
    "처음에 조작 방법이 보이면 좋겠어요",
    "음식을 씹는 소리가 좋아요",
  ]) {
    assert.equal(findBadWord(text), null, text);
  }
});
