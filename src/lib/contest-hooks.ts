/**
 * 반대항전 대표 게임 교사 편집 (2026-12-16 교사 지시).
 *  1) "각 반의 대표게임에 내가 직접 점수 전송 기록 기능을 일괄적으로"
 *  2) "휴대폰으로도 해야 합니다" - 화면 폭 맞추기, 키보드 전용 게임에 터치 버튼
 *
 * 학생 원본(artifact.answers.gu36_html)은 고치지 않는다. 포털이 대표 게임을 내보낼 때(갤러리 카드)
 * 게임 끝에 교사 스크립트를 덧붙인 사본을 싣는다. 학생 코드는 sandbox iframe 그대로 돈다.
 *
 * 점수(score):
 *  · watch  - 게임의 전역 변수(게임 오버 상태, 점수)를 0.3초마다 읽어, 게임 오버가 되는 순간 한 번
 *             window.parent.postMessage({ type: "game-score", score }, "*") 를 보낸다. 다시 시작하면 다음 판에 또.
 *  · native - 학생 게임이 이미 게임 오버 때 점수를 보낸다. 감시는 덧붙이지 않는다(두 번 보내지 않게).
 * 휴대폰(mobile):
 *  · fit        - 캔버스를 화면 폭에 맞게 줄인다(비율 유지).
 *  · pointerFix - 캔버스를 줄였을 때 터치·클릭 좌표를 캔버스 좌표로 바로잡는다(좌표를 직접 계산하는 게임만).
 *  · buttons    - 터치 화면(pointer: coarse 또는 hover: none, 또는 터치만 있고 마우스 없음)에서만 아래쪽에 키 버튼을 띄운다.
 *                 PC(마우스)에서는 안 보인다. 버튼이 많으면 두 줄로 접힌다. 누르는 동안 keydown, 떼면 keyup.
 */
export type ContestScore =
  | {
      kind: "watch";
      over: string;
      score: string;
      /** 게임 오버 순간 점수를 0 으로 지우는 게임: 판 도중 본 가장 큰 점수를 보낸다 (0 이면 안 보냄) */
      track?: boolean;
    }
  | { kind: "native" };

/** [버튼 글자, key, code]. 여러 키를 함께 누르는 버튼은 + 로 잇는다 (예: "Shift+d+w", "ShiftLeft+KeyD+KeyW", 누를 때 차례로 keydown, 뗄 때 거꾸로 keyup) */
export type TouchKey = readonly [label: string, key: string, code: string];

export interface ContestHook {
  title: string;
  score: ContestScore;
  /** css: 터치 화면에서만 덧붙이는 이 게임 전용 화면 맞춤 (12/16 휴대폰 점검) */
  mobile: { fit?: boolean; pointerFix?: boolean; buttons?: readonly TouchKey[]; css?: string };
  /** 휴대폰 플레이 판단 (보고용) */
  phone: string;
}

/** 반대항전 게임 코드가 들어 있는 칸 (36~38차 game-upgrade) */
export const CONTEST_HTML_KEY = "gu36_html";

const LEFT: TouchKey = ["◀", "ArrowLeft", "ArrowLeft"];
const RIGHT: TouchKey = ["▶", "ArrowRight", "ArrowRight"];
const UP: TouchKey = ["▲", "ArrowUp", "ArrowUp"];
const DOWN: TouchKey = ["▼", "ArrowDown", "ArrowDown"];
const SPACE: TouchKey = ["스페이스", " ", "Space"];

/** artifactId → 교사 편집. 여기 없는 게임은 원본 그대로 나간다 */
export const CONTEST_HOOKS: Record<string, ContestHook> = {
  // ---------------------------------------------------------------- 1-4
  "game-upgrade__10423": {
    title: "장평특공대",
    score: { kind: "native" },
    mobile: { fit: true, pointerFix: true, buttons: [LEFT, UP, DOWN, RIGHT, SPACE] },
    phone: "터치 버튼 추가(이동·스페이스), 조준은 화면 터치",
  },
  "game-upgrade__10409": {
    title: "아이스크림 쌓기",
    score: { kind: "watch", over: "gameState === 'GAMEOVER'", score: "score" },
    mobile: { fit: true, pointerFix: true, buttons: [LEFT, RIGHT] },
    phone: "원래 터치 조작 있음 + 좌우 버튼 추가",
  },
  "game-upgrade__10413": {
    title: "제목없는 농구게임",
    score: { kind: "watch", over: 'gameState === "GAMEOVER"', score: "score" },
    mobile: { fit: true, pointerFix: true, buttons: [UP, DOWN, ["점프", " ", "Space"], ["슛", "Enter", "Enter"]] },
    phone: "터치 버튼 추가(힘 위·아래, 점프, 슛), 화면 터치도 됨",
  },
  "game-upgrade__10416": {
    title: "똥피하기 업그레이드",
    score: { kind: "watch", over: "isGameOver === true", score: "score" },
    mobile: { fit: true },
    phone: "원래 화면 좌우 버튼 있음",
  },
  "game-upgrade__10420": {
    title: "우노게임",
    score: { kind: "native" },
    mobile: { fit: true },
    phone: "카드 터치로 플레이",
  },
  // ---------------------------------------------------------------- 1-2
  "game-upgrade__10201": {
    title: "블럭",
    // 게임 코드가 함수 안에 갇혀 있어(전역 변수 없음) 게임 오버 창과 그 창의 최종 점수 글자를 읽는다
    score: {
      kind: "watch",
      over: "!document.getElementById('gameOverOverlay').classList.contains('hidden')",
      score: "document.getElementById('finalScore').textContent.replace(/[^0-9]/g, '')",
    },
    mobile: {
      fit: true,
      buttons: [["점프", " ", "Space"], ["웅크리기", "Shift", "ShiftLeft"]],
      // 12/16 휴대폰 점검: 좁은 화면에서 시작·끝 안내가 게임 칸보다 커서 시작 단추가 가려졌다
      css:
        "body{padding:8px!important}h1{font-size:1.3rem!important}.controls-hint{display:none}.overlay{padding:6px!important}" +
        ".overlay h2{font-size:1.05rem!important;margin-bottom:2px!important}.overlay p{font-size:.7rem!important;line-height:1.3!important;margin-bottom:6px!important}" +
        ".stats-box{padding:4px 8px!important;gap:8px!important;margin-bottom:6px!important}.stat-item strong{font-size:.95rem!important}.stat-item span{font-size:.65rem!important}" +
        "button.btn-primary{padding:7px 14px!important;font-size:.85rem!important}",
    },
    phone: "터치 버튼 추가(점프·웅크리기), 다시 하기는 화면 단추, 좁은 화면 안내 줄임",
  },
  /*
   * 체스는 점수가 없다. AI 대전이 끝나면(체크메이트·스테일메이트·50수·무승부 수락) 점수를 만든다:
   * 체크메이트로 이기면 1000점 + (내 기물 - AI 기물 + 39) × 10. 기물 값 퀸9 룩5 비숍3 나이트3 폰1.
   * 체크메이트로 지면 (내 기물 - AI 기물 + 39) × 10. 무승부(스테일메이트·50수·무승부 수락)는 0점이라 보내지 않는다(12/17 교사 지시).
   * 친구와 두기(pvp)는 기록하지 않는다.
   */
  "game-upgrade__10211": {
    title: "체스",
    score: {
      kind: "watch",
      // 체크메이트로 끝난 판만 보낸다. 무승부는 0점이라 아예 보내지 않는다(0점 기록도 순위 점수를 받기 때문)
      over:
        "gameOver === true && gameMode === 'ai' && (function(){var k=findKing(turn,board);" +
        "return !hasLegalMoves(turn,board)&&!!k&&isSquareAttacked(k,turn==='w'?'b':'w',board);})()",
      score:
        "(function(){var v={K:0,Q:9,R:5,B:3,N:3,P:1},m=0,a=0;for(var r=0;r<8;r++)for(var c=0;c<8;c++){var p=board[r][c];" +
        "if(!p)continue;if(p[0]==='w')m+=v[p[1]];else a+=v[p[1]];}var k=findKing('b',board);" +
        "var win=turn==='b'&&!hasLegalMoves('b',board)&&k&&isSquareAttacked(k,'w',board);" +
        "var wk=findKing('w',board);var lose=turn==='w'&&!hasLegalMoves('w',board)&&wk&&isSquareAttacked(wk,'b',board);" +
        "if(!win&&!lose)return 0;" +
        "return (win?1000:0)+Math.max(0,m-a+39)*10;})()",
    },
    mobile: { fit: true },
    phone: "말 터치로 플레이",
  },
  // ---------------------------------------------------------------- 1-3
  "game-upgrade__10308": {
    title: "똥피하기 업그레이드, 오리 사이 통과 게임",
    score: { kind: "watch", over: 'gameState === "GAMEOVER"', score: "score" },
    // 12/17 휴대폰 실제 플레이: 작은 화면(375x667)에서 세로 캔버스 아래쪽이 터치 버튼 줄에 가려졌다 → 화면 높이에 맞춰 줄임
    mobile: {
      fit: true,
      buttons: [SPACE],
      css: "body{padding:4px!important}h2{margin:4px 0!important;font-size:1.1rem!important}canvas{max-height:calc(100vh - 130px)!important;width:auto!important}",
    },
    phone: "터치 버튼 추가(스페이스), 화면 터치도 됨, 작은 화면 높이 맞춤",
  },
  "game-upgrade__10310": {
    title: "테트리스 (해적판)",
    score: { kind: "watch", over: "isGameOver === true", score: "score" },
    mobile: {
      fit: true,
      buttons: [LEFT, RIGHT, DOWN, ["회전", "x", "KeyX"], ["바로", " ", "Space"]],
    },
    phone: "터치 버튼 추가(좌우·내리기·회전·바로 내리기)",
  },
  // ---------------------------------------------------------------- 1-1
  "game-upgrade__10121": {
    title: "페널티킥게임",
    score: {
      kind: "watch",
      over: "gameState === 'START' && document.getElementById('overlay').style.display === 'flex'",
      score: "score",
      track: true,
    },
    mobile: { fit: true },
    phone: "화면 터치(좌표 보정이 원래 있음)",
  },
  "game-upgrade__10118": {
    title: "수능냥이 찾기",
    score: { kind: "watch", over: "gameState === 'GAMEOVER'", score: "score" },
    // 12/16 휴대폰 점검: 시작 안내 상자가 최소 480px 라 좁은 화면에서 양옆 글자가 잘렸다
    // 12/17 실제 플레이: 위쪽 정보 글자가 줄어든 게임 화면을 덮고 아래는 빈 검은 칸 → 정보 줄을 게임 화면 위로 빼고 상자 높이를 맞춤
    mobile: {
      fit: true,
      pointerFix: true,
      css:
        "#center-message{min-width:0!important;width:94%!important;padding:12px!important;gap:8px!important}" +
        "#game-container{display:flex!important;flex-direction:column!important;height:auto!important;min-height:350px}" +
        "#ui-overlay{position:static!important;order:-1;font-size:12px!important;padding:6px 8px;gap:6px}",
    },
    phone: "화면 터치, 좁은 화면 안내 상자·정보 줄 맞춤",
  },
  "game-upgrade__10106": {
    title: "2^64",
    score: { kind: "watch", over: "gameOverBox.style.display === 'flex'", score: "score" },
    mobile: { fit: true, buttons: [LEFT, UP, DOWN, RIGHT] },
    phone: "터치 버튼 추가(방향)",
  },
  "game-upgrade__10113": {
    title: "농구게임",
    score: { kind: "watch", over: "gameOver === true", score: "score" },
    mobile: { fit: true, buttons: [LEFT, RIGHT, ["슛", " ", "Space"], ["막기", "e", "KeyE"]] },
    phone: "원래 슛 버튼 있음 + 좌우·슛·막기 버튼 추가",
  },
  // ---------------------------------------------------------------- 점수를 원래 보내는 게임 (휴대폰 맞춤만)
  "game-upgrade__10104": {
    title: "똥싸는게임",
    score: { kind: "native" },
    mobile: { fit: true, buttons: [LEFT, RIGHT, ["똥", "d", "KeyD"], ["시작", " ", "Space"]] },
    phone: "터치 버튼 추가(좌우·똥·시작)",
  },
  "game-upgrade__10103": {
    title: "할리갈리 게임",
    score: { kind: "native" },
    mobile: {
      fit: true,
      buttons: [["종 치기", " ", "Space"]],
      // 12/16 휴대폰 점검: 게임 설정 창의 칸들이 한 줄에 안 들어가 옆으로 밀렸다
      css:
        "#game-container{padding:6px!important}.modal{padding:6px!important}.modal-content{width:100%!important;padding:8px!important}" +
        ".modal-content .row{display:flex!important;flex-wrap:wrap!important;justify-content:center!important;gap:6px!important}" +
        ".modal-content input,.modal-content select{max-width:46%!important;font-size:14px!important}.modal-content button{font-size:13px!important}",
    },
    phone: "터치 버튼 추가(종 치기), 설정 창 좁은 화면 맞춤",
  },
  "game-upgrade__10119": {
    title: "농구 게이",
    score: { kind: "native" },
    mobile: {
      fit: true,
      buttons: [
        ["시작", "Enter", "Enter"],
        ["◀", "a", "KeyA"],
        ["▶", "d", "KeyD"],
        ["점프", "w", "KeyW"],
        ["드리블", "s", "KeyS"],
        ["슛", "f", "KeyF"],
        ["체력", "Shift", "ShiftLeft"],
        // 덩크 = 덩크 존에서 Shift+D 를 누른 채 W. 한 번에 눌러 주는 버튼 (12/16)
        ["덩크", "Shift+d+w", "ShiftLeft+KeyD+KeyW"],
      ],
    },
    phone: "터치 버튼 추가(8개), 덩크 존에서 「덩크」 한 번으로 덩크",
  },
  "game-upgrade__10208": {
    title: "kdo야구게임",
    score: { kind: "native" },
    mobile: { fit: true, buttons: [["스윙", " ", "Space"]] },
    phone: "터치 버튼 추가(스윙), 화면 터치(좌표 보정 원래 있음)",
  },
  "game-upgrade__10221": {
    title: "스네이크2",
    score: { kind: "native" },
    mobile: { fit: true, buttons: [LEFT, UP, DOWN, RIGHT] },
    phone: "터치 버튼 추가(방향)",
  },
  "game-upgrade__10226": {
    title: "CYBER SLASH",
    score: { kind: "native" },
    mobile: {
      fit: true,
      pointerFix: true,
      // 12/16 휴대폰 점검: 레벨 카드(1~8)를 손가락으로 누르면 바로 시작된다 (좌표 보정). 「레벨1」 버튼은 1단계만 고르게 해서 뺐다
      buttons: [["시작", " ", "Space"], LEFT, RIGHT, ["점프", "ArrowUp", "ArrowUp"], ["대시", "e", "KeyE"], ["베기", "j", "KeyJ"]],
    },
    phone: "터치 버튼 추가(시작·좌우·점프·대시·베기), 레벨 1~8 은 카드를 눌러 고른다",
  },
  "game-upgrade__10312": {
    title: "친구들과함께하는 UNO",
    score: { kind: "native" },
    mobile: { fit: true },
    phone: "카드 터치로 플레이",
  },
  "game-upgrade__10326": {
    title: "계단",
    score: { kind: "native" },
    // 12/17 실제 플레이: 게임 키는 ←=방향 바꿔 오르기, →=오르기, ↑=엘리베이터인데 버튼이 ◀ ▶ ▲ 라
    // ▲(오르기로 보임)를 눌러도 안 올라갔다 → 게임 화면 단추와 같은 이름으로 바꿈
    mobile: {
      fit: true,
      buttons: [["방향 전환", "ArrowLeft", "ArrowLeft"], ["오르기", "ArrowRight", "ArrowRight"], ["엘리베이터", "ArrowUp", "ArrowUp"]],
    },
    phone: "터치 버튼 추가(방향 전환·오르기·엘리베이터)",
  },
  "game-upgrade__10327": {
    title: "안보이는 계단",
    score: { kind: "native" },
    mobile: { fit: true, buttons: [["오르기", "a", "KeyA"], ["방향 바꾸기", "d", "KeyD"], ["엘리베이터", "e", "KeyE"]] },
    phone: "터치 버튼 추가(오르기·방향 바꾸기·엘리베이터)",
  },
};
/** 감시 스크립트. 식은 try 안에서만 돌고, 점수는 0 이상 정수로 맞춘다 */
export function watchScript(over: string, score: string, track = false): string {
  return (
    "<script>/* 반대항전 점수 전송 (교사 추가) */(function(){var sent=false,best=0;" +
    "function num(v){v=Number(v);return isFinite(v)&&v>0?Math.min(Math.floor(v),1000000000):0;}" +
    "setInterval(function(){var o=false,s=0;" +
    `try{o=Boolean(${over});}catch(e){return;}` +
    `try{s=num(${score});}catch(e){s=0;}` +
    (track
      ? "if(!o){sent=false;if(s>best)best=s;return;}if(sent)return;sent=true;if(best<=0)return;s=best;best=0;"
      : "if(!o){sent=false;return;}if(sent)return;sent=true;") +
    'window.parent.postMessage({type:"game-score",score:s},"*");},300);})();</script>'
  );
}

/** 캔버스를 화면 폭에 맞춘다 (비율 유지). 터치 기기에서만 - PC 화면은 원래 그대로 */
export const FIT_STYLE =
  "<style>/* 반대항전 휴대폰 (교사 추가) - 터치 기기에서만 */@media (pointer: coarse), (hover: none){html,body{max-width:100%;overflow-x:hidden}" +
  "div,section,main,header,footer{max-width:100vw!important;box-sizing:border-box}" +
  "canvas{max-width:100%!important;max-width:min(100%,100vw)!important;height:auto!important;touch-action:none}}</style>";

/**
 * 줄어든 캔버스의 터치·클릭 좌표 보정. 캔버스에서 일어난 진짜 이벤트를 붙잡아, 좌표를 캔버스 크기 비율로
 * 늘린 가짜 이벤트를 다시 보낸다(학생 코드는 화면 좌표를 그대로 캔버스 좌표로 쓴다). 줄지 않았으면 손대지 않는다.
 */
export const POINTER_FIX_SCRIPT =
  "<script>/* 반대항전 터치 좌표 보정 (교사 추가) */(function(){" +
  "var T=['mousedown','mousemove','mouseup','click','pointerdown','pointermove','pointerup','touchstart','touchmove','touchend'];" +
  "function k(c){var r=c.getBoundingClientRect();return{r:r,sx:r.width?c.width/r.width:1,sy:r.height?c.height/r.height:1};}" +
  "function X(q,v){return q.r.left+(v-q.r.left)*q.sx;}function Y(q,v){return q.r.top+(v-q.r.top)*q.sy;}" +
  "T.forEach(function(t){window.addEventListener(t,function(e){var c=e.target;" +
  "if(!e.isTrusted||!(c instanceof HTMLCanvasElement))return;var q=k(c);" +
  "if(Math.abs(q.sx-1)<0.02&&Math.abs(q.sy-1)<0.02)return;e.stopImmediatePropagation();var ev;" +
  "if(t.indexOf('touch')===0){var m=function(l){return Array.prototype.map.call(l,function(p){var x=X(q,p.clientX),y=Y(q,p.clientY);" +
  "return new Touch({identifier:p.identifier,target:p.target,clientX:x,clientY:y,pageX:x+window.scrollX,pageY:y+window.scrollY,screenX:p.screenX,screenY:p.screenY});});};" +
  "ev=new TouchEvent(t,{bubbles:true,cancelable:true,touches:m(e.touches),targetTouches:m(e.targetTouches),changedTouches:m(e.changedTouches)});}" +
  "else{var C=t.indexOf('pointer')===0?PointerEvent:MouseEvent;ev=new C(t,{bubbles:true,cancelable:true,clientX:X(q,e.clientX),clientY:Y(q,e.clientY)," +
  "screenX:e.screenX,screenY:e.screenY,button:e.button,buttons:e.buttons,pointerId:e.pointerId,pointerType:e.pointerType,isPrimary:e.isPrimary});}" +
  "c.dispatchEvent(ev);if(ev.defaultPrevented)e.preventDefault();},true);});})();</script>";

const KEY_CODES: Record<string, number> = {
  ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Space: 32, Enter: 13, Escape: 27, ShiftLeft: 16, ShiftRight: 16,
};
function keyCodeOf(code: string): number {
  if (KEY_CODES[code]) return KEY_CODES[code];
  const m = code.match(/^(?:Key([A-Z])|Digit(\d))$/);
  return m ? (m[1] ?? m[2]).charCodeAt(0) : 0;
}

/** 손가락 화면에서만 아래쪽에 키 버튼 줄을 띄운다. 누르는 동안 keydown, 떼면 keyup (document 로 보낸다) */
export function buttonsScript(buttons: readonly TouchKey[]): string {
  const data = JSON.stringify(
    buttons.map(([label, key, code]) => {
      const codes = code.split("+");
      return [label, key.split("+").map((k, i) => [k, codes[i], keyCodeOf(codes[i])])];
    }),
  );
  return (
    "<script>/* 반대항전 터치 버튼 (교사 추가) */(function(){" +
    "var mm=function(q){return !!(window.matchMedia&&matchMedia(q).matches);};if(!(mm('(pointer: coarse)')||mm('(hover: none)')||(navigator.maxTouchPoints>0&&!mm('(pointer: fine)'))))return;" +
    `var B=${data};function go(){var bar=document.createElement('div');` +
    "bar.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:2147483647;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;padding:6px;background:rgba(0,0,0,.35);touch-action:none;user-select:none;-webkit-user-select:none';" +
    "B.forEach(function(b){var el=document.createElement('button');el.type='button';el.textContent=b[0];" +
    "el.style.cssText='min-width:52px;height:52px;padding:0 10px;font-size:18px;font-weight:700;border-radius:12px;border:none;background:rgba(255,255,255,.92);color:#111';" +
    "var down=false;function send(t){(t==='keydown'?b[1]:b[1].slice().reverse()).forEach(function(k){var ev=new KeyboardEvent(t,{key:k[0],code:k[1],bubbles:true,cancelable:true});" +
    "try{Object.defineProperty(ev,'keyCode',{get:function(){return k[2];}});Object.defineProperty(ev,'which',{get:function(){return k[2];}});}catch(e){}" +
    "document.dispatchEvent(ev);});}" +
    "el.addEventListener('pointerdown',function(e){e.preventDefault();down=true;send('keydown');});" +
    "['pointerup','pointercancel','pointerleave'].forEach(function(t){el.addEventListener(t,function(e){e.preventDefault();if(down){down=false;send('keyup');}});});" +
    "bar.appendChild(el);});document.body.appendChild(bar);document.body.style.paddingBottom=(bar.offsetHeight+8)+'px';}" +
    "if(document.body)go();else document.addEventListener('DOMContentLoaded',go);})();</script>"
  );
}

/** 교사 스크립트 묶음 (점수 + 휴대폰). 없으면 "" */
export function contestScripts(hook: ContestHook): string {
  return [
    hook.mobile.fit ? FIT_STYLE : "",
    hook.mobile.css ? `<style>/* 반대항전 휴대폰 화면 맞춤 (교사 추가) */@media (pointer: coarse), (hover: none){${hook.mobile.css}}</style>` : "",
    hook.mobile.pointerFix ? POINTER_FIX_SCRIPT : "",
    hook.mobile.buttons?.length ? buttonsScript(hook.mobile.buttons) : "",
    hook.score.kind === "watch" ? watchScript(hook.score.over, hook.score.score, hook.score.track) : "",
  ].join("");
}

/** 게임 코드에 교사 스크립트를 붙인다 (마지막 </body> 앞, 없으면 맨 끝). 편집이 없는 게임은 그대로 */
export function withContestHook(artifactId: string, html: string): string {
  const hook = CONTEST_HOOKS[artifactId];
  if (!hook || !html.trim()) return html;
  const extra = contestScripts(hook);
  if (!extra) return html;
  const at = html.toLowerCase().lastIndexOf("</body>");
  return at >= 0 ? html.slice(0, at) + extra + html.slice(at) : html + extra;
}

/** 카드 답 칸에 적용 (게임 칸만 바꾼다) */
export function contestAnswers<T extends Record<string, string>>(artifactId: string, answers: T): T {
  const html = answers[CONTEST_HTML_KEY];
  if (typeof html !== "string") return answers;
  const hooked = withContestHook(artifactId, html);
  return hooked === html ? answers : { ...answers, [CONTEST_HTML_KEY]: hooked };
}
