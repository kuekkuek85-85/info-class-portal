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
