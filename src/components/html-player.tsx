"use client";

import { useEffect, useRef, useState } from "react";

import { buildSandboxDoc } from "@/lib/html-sandbox";
import { isPlayReady, PLAY_HTML, PLAY_PATH, PLAY_WINDOW_NAME, popupFeatures } from "@/lib/play-window";

/**
 * 학생 HTML 게임 실행 칸 (36차 미리보기·감상).
 *
 * 저절로 켜지지 않는다 - 「실행」을 눌러야 돈다. 감상 목록에 게임이 여럿 떠도 동시에 돌지 않게,
 * 그리고 이상한 코드가 있어도 누르기 전에는 아무것도 하지 않게.
 * sandbox 는 allow-scripts 만 준다(allow-same-origin 금지). 이유는 lib/html-sandbox.ts.
 *
 * 「새 창에서 실행」(12/4 교사 요청): 포털의 /play 페이지를 화면 크기 창으로 열고, 준비 신호(READY)가
 * 오면 postMessage 로 HTML 을 건넨다. 학생 코드는 /play 안의 같은 잠긴 iframe 에서만 돈다
 * (blob:/data:/document.write 로 새 창에 넣지 않는다. lib/play-window.ts). 팝업이 막히면 이 칸에서 실행한다.
 * 「이 화면에서 실행」 단추는 두지 않는다(12/4 교사 요청) - 새 창 실행만, 막혔을 때만 자동으로 이 칸.
 */
export function HtmlPlayer({ html, title = "게임" }: { html: string; title?: string }) {
  const [run, setRun] = useState(0);
  const [notice, setNotice] = useState("");
  const stopListening = useRef<(() => void) | null>(null);
  const playing = run > 0;
  const empty = !html.trim();

  useEffect(() => () => stopListening.current?.(), []);

  const openWindow = () => {
    stopListening.current?.();
    const popup = window.open(PLAY_PATH, PLAY_WINDOW_NAME, popupFeatures(window.screen.availWidth, window.screen.availHeight));
    if (!popup) {
      setNotice("새 창이 막혀서 이 화면에서 실행해요. 주소창의 팝업 차단을 풀면 새 창으로 열려요.");
      setRun((n) => n + 1);
      return;
    }
    setNotice("");
    setRun(0);
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== popup || !isPlayReady(event.data)) return;
      popup.postMessage({ type: PLAY_HTML, html, title }, window.location.origin);
    };
    window.addEventListener("message", onMessage);
    // 새 창이 다시 불러와져도(↻) 받을 수 있게 잠시 귀를 열어 둔다
    const timer = window.setTimeout(() => stopListening.current?.(), 120000);
    stopListening.current = () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timer);
      stopListening.current = null;
    };
    popup.focus();
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={openWindow}
          disabled={empty}
          className="pill pill-primary t-body-sm disabled:opacity-50"
        >
          ▶ 새 창에서 실행하기
        </button>
        {/* 「이 화면에서 실행」은 숨긴다(12/4 교사 요청). 팝업이 막혀 이 화면에서 돌 때만 다시 실행·멈추기를 띄운다 */}
        {playing && (
          <button type="button" onClick={() => setRun((n) => n + 1)} className="pill pill-secondary t-body-sm">
            ↻ 다시 실행
          </button>
        )}
        {playing && (
          <button type="button" onClick={() => setRun(0)} className="pill pill-secondary t-body-sm">
            ■ 멈추기
          </button>
        )}
        {empty && <span className="t-caption text-muted">코드가 아직 없어요.</span>}
      </div>
      {notice && <p className="t-caption text-coral">{notice}</p>}
      {playing && (
        <iframe
          key={run}
          title={title}
          sandbox="allow-scripts"
          srcDoc={buildSandboxDoc(html)}
          referrerPolicy="no-referrer"
          allow=""
          className="h-[560px] w-full rounded-lg border-2 border-ink bg-white"
        />
      )}
      {playing && (
        <p className="t-caption text-muted">
          키보드로 하는 게임은 게임 화면을 한 번 눌러야 움직여요. 화면이 멈추면 「멈추기」를 눌러요.
        </p>
      )}
    </div>
  );
}
