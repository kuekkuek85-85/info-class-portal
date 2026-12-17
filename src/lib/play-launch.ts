import { asGameScore, isPlayReady, PLAY_HTML, PLAY_PATH, PLAY_SCORE, PLAY_WINDOW_NAME, popupFeatures } from "./play-window.ts";

/**
 * /play 새 창을 열고, 준비 신호(READY)가 오면 HTML 을 postMessage 로 건넨다 (브라우저 전용).
 *
 * 보안 약속은 lib/play-window.ts 그대로다: blob:/data:/document.write 없이, 포털의 /play 안의
 * 잠긴 iframe(sandbox allow-scripts 만)에서만 돈다. 받는 쪽 출처와 보낸 창을 모두 확인한다.
 *
 * 창은 **누른 그 순간** 같은 호출 안에서 연다(늦게 열면 팝업 차단에 걸린다). 그래서 HTML 은
 * 나중에 와도 되게 Promise 로 받는다 - 교사 대시보드는 누른 뒤에야 작품을 불러온다.
 *
 * onScore (37차): /play 가 게임 점수를 받으면 PLAY_SCORE 로 넘겨준다. 게임은 오래 하므로
 * 창이 닫힐 때까지 귀를 열어 둔다(2초마다 닫혔는지 본다, 길어도 1시간).
 *
 * 돌려주는 값: 창이 막혔으면 null, 열렸으면 귀를 닫는 함수.
 */
/**
 * 아이폰·아이패드인가 (브라우저 종류와 상관없이 모두 같은 엔진).
 * 여기서는 새 탭이 앞으로 오면 수업 탭이 멈춰 게임 코드를 건네지 못한다(12/17 1-4 수업).
 * 그래서 새 탭을 열지 않고 수업 화면 위에서 바로 실행한다. 아이패드는 맥으로 보여 터치로 가린다.
 */
export function isAppleTouch(nav: { userAgent?: string; maxTouchPoints?: number } | undefined = globalThis.navigator): boolean {
  const ua = nav?.userAgent ?? "";
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav?.maxTouchPoints ?? 0) > 1);
}

/** 새 탭(같은 이름 하나)에 지금 연결된 게임의 귀 닫기 */
let activeTabStop: (() => void) | null = null;

export function launchPlayWindow(
  payload: { html: string; title: string } | Promise<{ html: string; title: string }>,
  options?: { onScore?: (score: number) => void; tab?: boolean },
): (() => void) | null {
  if (isAppleTouch()) return null;
  /*
   * tab (38차 교사 요청 "친구 게임 할 때는 새 탭으로"): 창 크기 지정 없이 열면 새 탭이 된다.
   * 이름을 하나로 고정해 누를 때마다 탭이 쌓이지 않고 같은 탭에서 새 게임이 열린다.
   * noopener 를 주지 않아 /play 탭이 점수를 이 수업 탭(opener)으로 보낼 수 있다.
   */
  // 같은 탭을 다시 쓰므로, 앞서 연 게임의 귀는 먼저 닫는다 (안 그러면 READY 에 옛 게임도 답한다)
  if (options?.tab) activeTabStop?.();
  const popup = options?.tab
    ? window.open(PLAY_PATH, `${PLAY_WINDOW_NAME}-tab`)
    : window.open(PLAY_PATH, PLAY_WINDOW_NAME, popupFeatures(window.screen.availWidth, window.screen.availHeight));
  if (!popup) return null;
  if (options?.tab) activeTabStop = stop;
  const origin = window.location.origin;
  const onMessage = (event: MessageEvent) => {
    if (event.origin !== origin || event.source !== popup) return;
    if (isPlayReady(event.data)) {
      void Promise.resolve(payload).then(
        ({ html, title }) => popup.postMessage({ type: PLAY_HTML, html, title }, origin),
        () => undefined,
      );
      return;
    }
    const score = asGameScore(event.data, PLAY_SCORE);
    if (score !== null) options?.onScore?.(score);
  };
  window.addEventListener("message", onMessage);
  const startedAt = Date.now();
  const watch = window.setInterval(() => {
    if (popup.closed || Date.now() - startedAt > 3_600_000) stop();
  }, 2000);
  function stop() {
    window.removeEventListener("message", onMessage);
    window.clearInterval(watch);
    if (activeTabStop === stop) activeTabStop = null;
  }
  popup.focus();
  return stop;
}
