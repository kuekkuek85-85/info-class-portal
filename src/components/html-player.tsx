"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { buildSandboxDoc } from "@/lib/html-sandbox";
import { isAppleTouch, launchPlayWindow } from "@/lib/play-launch";
import { asGameScore } from "@/lib/play-window";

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
/*
 * onScore (37차): 게임이 점수 신호(game-score)를 보내면 「점수 전송 확인: N점」을 띄우고 알려 준다.
 * 새 창(/play)이든 막혀서 이 칸에서 돌든 같다. 점수는 저장하지 않는다.
 */
/*
 * 12/16 반대항전(교사: "피드백을 안 남겨도 점수는 저장"): 새 탭 게임의 점수 듣기는 게임 보기 창을 닫아도
 * 이어진다(창이 닫히면 저장이 끊기던 것). 대신 어느 칸에서든 새 탭 게임을 다시 열면 앞의 듣기를 끈다
 * - 새 탭은 이름이 같은 창 하나를 다시 쓰므로, 앞 게임 점수가 다른 게임으로 잘못 가지 않게.
 */
let tabListenerStop: (() => void) | null = null;

export function HtmlPlayer({
  html,
  title = "게임",
  onScore,
  afterNote,
  onLaunch,
}: {
  html: string;
  title?: string;
  onScore?: (score: number) => void;
  /** 38차 「해봄」: ▶ 를 누른 순간 알려 준다 (새 탭이든 막혀서 이 칸이든) */
  onLaunch?: () => void;
  /** 단추 아래 한 줄 (38차 "게임 후 이 탭으로 돌아와 피드백 쓰기") */
  afterNote?: string;
}) {
  const [run, setRun] = useState(0);
  const [notice, setNotice] = useState("");
  /** 아이폰·아이패드: 새 탭 대신 이 화면 위에 크게 띄운다 */
  const [overlay, setOverlay] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const scoreRef = useRef(onScore);
  useEffect(() => {
    scoreRef.current = onScore;
  }, [onScore]);
  const gotScore = (value: number) => {
    setScore(value);
    scoreRef.current?.(value);
  };
  const stopListening = useRef<(() => void) | null>(null);
  const playing = run > 0;
  const empty = !html.trim();

  // 새 탭 게임 듣기(tabListenerStop)는 닫혀도 남긴다. 그 밖의 듣기만 끈다
  useEffect(() => () => {
    if (stopListening.current !== tabListenerStop) stopListening.current?.();
  }, []);

  const openWindow = () => {
    onLaunch?.();
    if (isAppleTouch()) {
      setNotice("");
      setScore(null);
      setOverlay(true);
      setRun((n) => n + 1);
      return;
    }
    stopListening.current?.();
    tabListenerStop?.();
    // 38차 교사 요청: 학생 게임은 새 탭으로 연다 (점수는 /play 탭이 이 탭으로 넘겨준다)
    const stop = launchPlayWindow({ html, title }, { onScore: gotScore, tab: true });
    if (!stop) {
      setNotice(POPUP_BLOCKED_NOTICE);
      setRun((n) => n + 1);
      return;
    }
    setNotice("");
    setRun(0);
    const stopThis = () => {
      stop();
      if (stopListening.current === stopThis) stopListening.current = null;
      if (tabListenerStop === stopThis) tabListenerStop = null;
    };
    stopListening.current = stopThis;
    tabListenerStop = stopThis;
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
          ▶ 게임하기
        </button>
        {/* 「이 화면에서 실행」은 숨긴다(12/4 교사 요청). 팝업이 막혀 이 화면에서 돌 때만 다시 실행·멈추기를 띄운다 */}
        {playing && !overlay && (
          <button type="button" onClick={() => setRun((n) => n + 1)} className="pill pill-secondary t-body-sm">
            ↻ 다시 실행
          </button>
        )}
        {playing && !overlay && (
          <button type="button" onClick={() => setRun(0)} className="pill pill-secondary t-body-sm">
            ■ 멈추기
          </button>
        )}
        {empty && <span className="t-caption text-muted">코드가 아직 없어요.</span>}
      </div>
      {afterNote && !empty && <p className="t-caption font-semibold">{afterNote}</p>}
      {notice && <p className="rounded bg-coral px-2 py-1 t-caption">{notice}</p>}
      {score !== null && (
        <p className="t-body-sm font-semibold" role="status">
          점수 전송 확인: {score.toLocaleString()}점
        </p>
      )}
      {playing && !overlay && <InlinePlayFrame key={run} html={html} title={title} onScore={gotScore} />}
      {playing && !overlay && (
        <p className="t-caption text-muted">
          키보드로 하는 게임은 게임 화면을 한 번 눌러야 움직여요. 화면이 멈추면 「멈추기」를 눌러요.
        </p>
      )}
      {playing &&
        overlay &&
        createPortal(
          // 포털 안의 누름이 바깥 게임 보기 창(바탕 누르면 닫힘)으로 번지지 않게 막는다
          <div
            className="fixed inset-0 z-[100] flex flex-col bg-inverse-canvas"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex h-11 shrink-0 items-center gap-2 bg-canvas px-3">
              <span className="t-body-sm min-w-0 flex-1 truncate font-semibold">{title}</span>
              {score !== null && (
                <span className="t-caption shrink-0 rounded-full bg-lilac px-2 py-1 font-semibold" role="status">
                  {score.toLocaleString()}점
                </span>
              )}
              <button type="button" onClick={() => setRun((n) => n + 1)} className="pill pill-secondary t-caption shrink-0">
                ↻ 다시
              </button>
              <button type="button" onClick={() => setRun(0)} className="pill pill-primary t-caption shrink-0">
                닫기
              </button>
            </div>
            <InlinePlayFrame
              key={run}
              html={html}
              title={title}
              onScore={gotScore}
              className="min-h-0 w-full flex-1 border-0 bg-white"
            />
          </div>,
          document.body,
        )}
    </div>
  );
}

export const POPUP_BLOCKED_NOTICE = "새 탭(창)이 막혀서 이 화면에서 실행해요. 주소창의 팝업 차단을 풀면 새로 열려요.";

/**
 * 팝업이 막혔을 때 쓰는 같은 잠긴 칸 (sandbox allow-scripts 만, srcdoc). 교사 대시보드도 쓴다.
 * 점수 신호는 출처가 "null" 이라 보낸 창이 이 iframe 인지로 거른다 (lib/play-window.ts).
 */
export function InlinePlayFrame({
  html,
  title,
  onScore,
  className = "h-[560px] w-full rounded-lg border-2 border-ink bg-white",
}: {
  html: string;
  title: string;
  onScore?: (score: number) => void;
  className?: string;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const scoreRef = useRef(onScore);
  useEffect(() => {
    scoreRef.current = onScore;
  }, [onScore]);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!ref.current || event.source !== ref.current.contentWindow) return;
      const score = asGameScore(event.data);
      if (score !== null) scoreRef.current?.(score);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  return (
    <iframe
      ref={ref}
      title={title}
      sandbox="allow-scripts"
      srcDoc={buildSandboxDoc(html)}
      referrerPolicy="no-referrer"
      allow=""
      className={className}
    />
  );
}
