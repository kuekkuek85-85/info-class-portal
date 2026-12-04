import { isPlayReady, PLAY_HTML, PLAY_PATH, PLAY_WINDOW_NAME, popupFeatures } from "./play-window.ts";

/**
 * /play 새 창을 열고, 준비 신호(READY)가 오면 HTML 을 postMessage 로 건넨다 (브라우저 전용).
 *
 * 보안 약속은 lib/play-window.ts 그대로다: blob:/data:/document.write 없이, 포털의 /play 안의
 * 잠긴 iframe(sandbox allow-scripts 만)에서만 돈다. 받는 쪽 출처와 보낸 창을 모두 확인한다.
 *
 * 창은 **누른 그 순간** 같은 호출 안에서 연다(늦게 열면 팝업 차단에 걸린다). 그래서 HTML 은
 * 나중에 와도 되게 Promise 로 받는다 - 교사 대시보드는 누른 뒤에야 작품을 불러온다.
 *
 * 돌려주는 값: 창이 막혔으면 null, 열렸으면 귀를 닫는 함수.
 */
export function launchPlayWindow(
  payload: { html: string; title: string } | Promise<{ html: string; title: string }>,
): (() => void) | null {
  const popup = window.open(PLAY_PATH, PLAY_WINDOW_NAME, popupFeatures(window.screen.availWidth, window.screen.availHeight));
  if (!popup) return null;
  const origin = window.location.origin;
  const onMessage = (event: MessageEvent) => {
    if (event.origin !== origin || event.source !== popup || !isPlayReady(event.data)) return;
    void Promise.resolve(payload).then(
      ({ html, title }) => popup.postMessage({ type: PLAY_HTML, html, title }, origin),
      () => undefined,
    );
  };
  window.addEventListener("message", onMessage);
  // 새 창이 다시 불러와져도(↻) 받을 수 있게 잠시 귀를 열어 둔다
  const timer = window.setTimeout(() => stop(), 120000);
  function stop() {
    window.removeEventListener("message", onMessage);
    window.clearTimeout(timer);
  }
  popup.focus();
  return stop;
}
