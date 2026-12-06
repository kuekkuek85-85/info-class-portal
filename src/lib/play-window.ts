/**
 * 학생 HTML 게임을 새 창(/play)에서 크게 돌리기 위한 약속 (36차, 2026-12-04 교사 요청).
 *
 * 보안 설계:
 *  - 학생 HTML 을 blob:/data: 주소나 document.write 로 새 창에 직접 넣지 않는다.
 *    blob: 은 포털 출처를 물려받아 쿠키·저장소에 닿을 수 있기 때문이다.
 *  - 대신 포털의 플레이 페이지(/play)를 연다. 그 페이지는 지금 칸과 똑같은 잠긴 iframe
 *    (sandbox="allow-scripts" 만, srcdoc + CSP meta) 안에서만 학생 코드를 돌린다.
 *  - 코드는 postMessage 로 건넨다. 두 쪽 모두 보낸 쪽 출처(origin)가 포털과 같은지,
 *    그리고 보낸 창이 짝(opener 또는 연 창)인지 확인한다.
 *
 * 순서: 수업 화면이 /play 를 연다 → /play 가 준비되면 opener 에 READY → 수업 화면이 HTML 을 보낸다.
 */

export const PLAY_PATH = "/play";
export const PLAY_WINDOW_NAME = "portal-html-play";
export const PLAY_READY = "portal-play-ready";
export const PLAY_HTML = "portal-play-html";

export type PlayHtmlMessage = { type: typeof PLAY_HTML; html: string; title: string };

export function isPlayReady(data: unknown): boolean {
  return typeof data === "object" && data !== null && (data as { type?: unknown }).type === PLAY_READY;
}

export function asPlayHtml(data: unknown): PlayHtmlMessage | null {
  if (typeof data !== "object" || data === null) return null;
  const value = data as { type?: unknown; html?: unknown; title?: unknown };
  if (value.type !== PLAY_HTML || typeof value.html !== "string") return null;
  return { type: PLAY_HTML, html: value.html, title: typeof value.title === "string" ? value.title.slice(0, 80) : "게임" };
}

/** 화면 크기만 한 팝업 창 옵션. 크롬북·태블릿은 옵션을 무시하고 새 탭으로 열 수도 있다(그래도 동작한다) */
export function popupFeatures(screenWidth: number, screenHeight: number): string {
  const width = Math.max(320, Math.floor(screenWidth || 1024));
  const height = Math.max(320, Math.floor(screenHeight || 768));
  return `popup=yes,width=${width},height=${height},left=0,top=0`;
}

/*
 * 게임 점수 신호 (37차, 38차 반대항 기록 경쟁 준비).
 *
 * 학생 게임은 끝날 때 한 줄로 점수를 부모 창에 보낸다:
 *   window.parent.postMessage({ type: "game-score", score: 120 }, "*")
 * 잠긴 칸(sandbox allow-scripts 만)은 출처가 "null" 이라 출처로는 못 거른다. 받는 쪽은
 * **보낸 창(event.source)이 내가 띄운 iframe 인지**로 거르고, 점수는 숫자인지 다시 본다.
 * /play 새 창은 받은 점수를 PLAY_SCORE 로 opener(수업 화면)에 넘긴다(포털 출처끼리).
 */
export const GAME_SCORE = "game-score";
export const PLAY_SCORE = "portal-play-score";
export const GAME_SCORE_PROMPT =
  "게임 화면에 점수를 늘 보여 줘. 점수는 클수록 잘한 것인 0 이상의 정수 하나야. " +
  "버틴 시간을 재는 게임은 버틴 초 x 10 처럼, 빨리 끝낼수록 좋은 게임은 남은 시간이나 1000 - 걸린 초 x 10 (0보다 작으면 0) 처럼 클수록 좋은 정수로 바꿔 줘. " +
  '게임이 끝나면(게임 오버나 클리어) 바로 다음 한 줄로 최종 점수만 보내 줘: window.parent.postMessage({ type: "game-score", score: 최종점수 }, "*") ' +
  "(score 는 정수, 이름이나 학번 같은 다른 정보는 보내지 마).";

/**
 * 점수 신호면 점수, 아니면 null. 규약(교사 승인 12/7): 클수록 잘한 것인 **0 이상 정수 하나**.
 * 숫자형 정수만 통과한다(문자열·소수·음수·10억 초과는 버린다). 게임이 보낸 다른 칸은 읽지 않는다.
 */
export function asGameScore(data: unknown, type: string = GAME_SCORE): number | null {
  if (typeof data !== "object" || data === null) return null;
  const value = data as { type?: unknown; score?: unknown };
  if (value.type !== type) return null;
  const score = value.score;
  if (typeof score !== "number" || !Number.isSafeInteger(score) || score < 0 || score > 1_000_000_000) return null;
  return score;
}

/** 코드 지문 (FNV-1a 32비트 + 길이). 점수 전송을 확인한 코드가 지금 코드와 같은지만 본다. 보안 용도가 아니다 */
export function htmlHash(html: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < html.length; i += 1) {
    h ^= html.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${(h >>> 0).toString(16)}-${html.length}`;
}
