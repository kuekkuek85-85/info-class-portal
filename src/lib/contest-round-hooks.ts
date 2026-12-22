/**
 * 2차 반대항전 게임 교사 편집 (42차, 12/22 교사: "뽑힌 게임마다 휴대폰에서 되게, 학생 원본은 건드리지 말고 사본으로").
 *
 * 1차(contest-hooks.ts)와 같은 방법이다. 저장된 학생 코드는 그대로 두고, 포털이 게임을 내보낼 때만
 * 끝에 교사 스크립트를 덧붙인 사본을 싣는다. 점수 감시·화면 맞춤·터치 버튼 스크립트도 1차 것을 그대로 쓴다.
 * 1차 대표 게임과 따로 둔다 - 1차 목록(CONTEST_HOOKS)에 넣으면 1차 차시의 같은 게임 화면까지 바뀌기 때문이다.
 *
 * 점수는 게임이 끝날 때 화면에 보여 주는 최종 점수를 그대로 보낸다(학생이 본 숫자와 기록이 같게).
 */

import { type ContestHook, contestScripts, type TouchKey } from "./contest-hooks.ts";

const LEFT: TouchKey = ["◀", "ArrowLeft", "ArrowLeft"];
const RIGHT: TouchKey = ["▶", "ArrowRight", "ArrowRight"];
const UP: TouchKey = ["▲", "ArrowUp", "ArrowUp"];
const DOWN: TouchKey = ["▼", "ArrowDown", "ArrowDown"];
const START: TouchKey = ["시작", " ", "Space"];
/** 12/22 휴대폰 점검: 가운데 놓인 판이 화면보다 조금 넓어 양옆 몇 px 이 잘렸다 */
const NARROW = "canvas{max-width:calc(100vw - 12px)!important}";

/** artifactId → 교사 편집. 여기 없는 게임은 원본 그대로 나간다 */
export const ROUND_HOOKS: Record<string, ContestHook> = {
  // ---------------------------------------------------------------- 1반 게임
  "game-upgrade__10109": {
    title: "끝없는 계단",
    score: { kind: "native" },
    mobile: { fit: true },
    phone: "원래 화면 버튼(방향 전환·오르기) 있음, 화면 폭 맞춤",
  },
  "game-upgrade__10116": {
    title: "스네이크 업그레이드",
    // 점수 대신 코인을 모은다. 게임 오버 창에 뜨는 코인 수를 보낸다
    score: { kind: "watch", over: "document.getElementById('game-over-screen').style.display === 'flex'", score: "totalCoins" },
    mobile: { fit: true },
    phone: "원래 화면 방향 버튼 있음, 화면 폭 맞춤",
  },
  "game-upgrade__10120": {
    title: "지뢰찾기",
    score: { kind: "native" },
    mobile: { fit: true },
    phone: "칸 터치로 플레이",
  },
  "game-upgrade__10125": {
    title: "UNO 업그레이드",
    // 점수가 없는 게임. 이기면 1000점 + 상대에게 남은 카드 1장마다 50점, 지면 0점이라 보내지 않는다
    score: {
      kind: "watch",
      over: "isGameOver === true && gameOverScreen.style.display === 'flex'",
      score:
        "(function(){var me=players.filter(function(p){return p.isHuman;})[0];if(!me||me.hand.length!==0)return 0;" +
        "var left=0;players.forEach(function(p){if(!p.isHuman)left+=p.hand.length;});return 1000+left*50;})()",
    },
    mobile: { fit: true },
    phone: "카드 터치로 플레이",
  },
  "game-upgrade__10111": {
    title: "우노",
    score: { kind: "native" },
    mobile: { fit: true },
    phone: "카드 터치로 플레이",
  },
  "game-upgrade__10115": {
    title: "똥똥똥",
    score: { kind: "watch", over: "isGameOver === true", score: "score" },
    mobile: { fit: true, css: NARROW, pointerFix: true },
    phone: "원래 화면 좌우 버튼 있음, 화면 폭 맞춤",
  },
  // ---------------------------------------------------------------- 2반 게임
  "game-upgrade__10223": {
    title: "끝없는계단 찐",
    score: { kind: "watch", over: "gameState === 'GAMEOVER'", score: "score" },
    mobile: { fit: true },
    phone: "원래 화면 버튼(방향 전환·올라가기) 있음",
  },
  "game-upgrade__10209": {
    title: "과일 성장",
    score: { kind: "watch", over: "gameState === 'GAMEOVER' || gameState === 'WIN'", score: "score" },
    // 좁은 화면에서 넓은 판이 잘렸다. 판을 줄이고 손가락 위치를 판 좌표로 바로잡는다
    mobile: { fit: true, pointerFix: true, buttons: [LEFT, RIGHT, ["떨어뜨리기", " ", "Space"]] },
    phone: "터치 버튼 추가(좌우 조준·떨어뜨리기), 판을 눌러도 떨어짐, 화면 폭 맞춤",
  },
  "game-upgrade__10217": {
    title: "강화하기",
    // 게임 오버가 없다(실패하면 +1강으로). 실패하거나 100강에 닿을 때마다 최고 강화 단계를 보낸다
    score: {
      kind: "watch",
      over:
        "(isPlaying && currentLevel === 1 && personalBest > 1) || !document.getElementById('victory-screen').classList.contains('hidden')",
      score: "personalBest",
    },
    mobile: { fit: true },
    phone: "원래 강화 버튼 있음",
  },
  "game-upgrade__10214": {
    title: "무한의 계단",
    score: { kind: "watch", over: "gameState === 'GAMEOVER'", score: "score" },
    mobile: { fit: true, css: NARROW },
    phone: "원래 화면 버튼(오르기·방향 전환) 있음",
  },
  "game-upgrade__10216": {
    title: "계단",
    score: { kind: "native" },
    mobile: { fit: true },
    phone: "원래 화면 버튼 있음",
  },
  // ---------------------------------------------------------------- 3반 게임
  "game-upgrade__10319": {
    title: "몰래 게임하기",
    score: { kind: "watch", over: "gameState === 'GAMEOVER' || gameState === 'CLEAR'", score: "Math.floor(score)" },
    mobile: { fit: true },
    phone: "원래 누르고 있기 버튼 있음",
  },
  "game-upgrade__10306": {
    title: "똥피하기",
    score: { kind: "watch", over: "!isPlaying && gameOverScreen.style.display === 'flex'", score: "score" },
    mobile: { fit: true, css: NARROW, buttons: [LEFT, RIGHT, START] },
    phone: "키보드 전용이라 터치 버튼 추가(좌우·시작)",
  },
  "game-upgrade__10307": {
    title: "스네이크",
    score: { kind: "watch", over: "!isRunning && overlayTitle.textContent === '게임 오버!'", score: "score" },
    mobile: { fit: true, css: NARROW, pointerFix: true, buttons: [LEFT, UP, DOWN, RIGHT] },
    phone: "키보드 전용이라 터치 버튼 추가(방향)",
  },
  "game-upgrade__10315": {
    title: "스네이크 2",
    score: { kind: "watch", over: "gameState === 'GAMEOVER'", score: "score" },
    mobile: { fit: true, css: NARROW, buttons: [LEFT, UP, DOWN, RIGHT, START] },
    phone: "키보드 전용이라 터치 버튼 추가(방향·시작)",
  },
  "game-upgrade__10305": {
    title: "끝없는 에스컬레이터",
    score: { kind: "watch", over: "gameState === 'GAMEOVER'", score: "score" },
    mobile: { fit: true },
    phone: "원래 화면 버튼(방향 전환·오르기) 있음",
  },
  // ---------------------------------------------------------------- 4반 게임
  "game-upgrade__10422": {
    title: "블록블라스트",
    score: { kind: "watch", over: "gameOver === true", score: "score" },
    mobile: {},
    phone: "블록을 끌어 놓기(터치 원래 됨)",
  },
  "game-upgrade__10425": {
    title: "사탕받기게임",
    score: { kind: "watch", over: "!isPlaying && !gameOverScreen.classList.contains('hidden')", score: "score" },
    mobile: { fit: true, buttons: [LEFT, RIGHT] },
    phone: "키보드 전용이라 터치 버튼 추가(좌우)",
  },
  "game-upgrade__10405": {
    title: "2048 2",
    score: { kind: "watch", over: "gameOverOverlay.classList.contains('active')", score: "score" },
    mobile: { fit: true, buttons: [LEFT, UP, DOWN, RIGHT] },
    phone: "밀기(스와이프) 원래 됨 + 방향 버튼 추가",
  },
  "game-upgrade__10403": {
    title: "2048",
    score: { kind: "native" },
    mobile: { fit: true },
    phone: "밀기 원래 됨, 「현재 점수로 완료하기」를 눌러야 점수가 올라감",
  },
  "game-upgrade__10402": {
    title: "2048 배틀",
    // 두 사람이 한 화면에서 겨루는 게임. 1P(왼쪽 판, W·A·S·D 버튼) 점수만 보낸다
    score: { kind: "watch", over: "over1 === true", score: "s1" },
    mobile: { fit: true },
    phone: "원래 화면 버튼 있음, 1P 판 점수만 기록",
  },
};

/** 게임 코드에 교사 스크립트를 붙인다 (마지막 </body> 앞, 없으면 맨 끝). 편집이 없는 게임은 그대로 */
export function withRoundHook(artifactId: string, html: string): string {
  const hook = ROUND_HOOKS[artifactId];
  if (!hook || !html.trim()) return html;
  const extra = contestScripts(hook);
  if (!extra) return html;
  const at = html.toLowerCase().lastIndexOf("</body>");
  return at >= 0 ? html.slice(0, at) + extra + html.slice(at) : html + extra;
}
