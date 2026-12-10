"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { buildSandboxDoc } from "@/lib/html-sandbox";
import { asGameScore, asPlayHtml, PLAY_READY, PLAY_SCORE } from "@/lib/play-window";

/**
 * 학생 HTML 게임 큰 창 (36차 ③ 미리보기·⑤ 감상의 「새 창에서 실행」, 2026-12-04 교사 요청).
 *
 * 수업 화면이 이 페이지를 window.open 으로 연다. 이 페이지는 준비되면 opener 에 READY 를 보내고,
 * opener 가 postMessage 로 건넨 HTML 을 잠긴 iframe(sandbox="allow-scripts" 만, srcdoc + CSP meta)
 * 안에서만 돌린다. 학생 코드는 이 페이지(포털 출처) 자체에는 절대 들어오지 않는다(lib/play-window.ts).
 * 포털 CSP 헤더도 그대로 받으므로 수업 화면 속 잠긴 칸과 같은 조건이다.
 *
 * 진짜 전체화면은 사용자 동작이 있어야 하므로 위에 작은 「전체화면」 단추를 둔다(Esc 로 나가기).
 */
export default function PlayPage() {
  const [game, setGame] = useState<{ html: string; title: string } | null>(null);
  const [run, setRun] = useState(1);
  const [waitedLong, setWaitedLong] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  // 아이패드 사파리처럼 전체화면 API 가 없는 곳에서는 단추를 숨긴다 (서버 렌더에서는 false)
  const canFullscreen = useSyncExternalStore(
    () => () => undefined,
    () => Boolean(document.fullscreenEnabled),
    () => false,
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      /*
       * 게임 점수 신호(37차): 잠긴 칸은 출처가 "null" 이라 보낸 창이 내 iframe 인지로 거른다.
       * 저장하지 않고 화면에 확인만 띄우고, 수업 화면(opener)에 포털 출처로 넘긴다.
       */
      if (frameRef.current && event.source === frameRef.current.contentWindow) {
        const score = asGameScore(event.data);
        if (score === null) return;
        setScore(score);
        if (window.opener) window.opener.postMessage({ type: PLAY_SCORE, score }, window.location.origin);
        return;
      }
      if (event.origin !== window.location.origin) return;
      if (!window.opener || event.source !== window.opener) return;
      const message = asPlayHtml(event.data);
      if (!message) return;
      setGame({ html: message.html, title: message.title });
      setRun((n) => n + 1);
      document.title = `${message.title} - 게임 실행`;
    };
    window.addEventListener("message", onMessage);
    if (window.opener) window.opener.postMessage({ type: PLAY_READY }, window.location.origin);
    const timer = window.setTimeout(() => setWaitedLong(true), 4000);

    const onFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      window.removeEventListener("message", onMessage);
      document.removeEventListener("fullscreenchange", onFullscreen);
      window.clearTimeout(timer);
    };
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void document.documentElement.requestFullscreen().catch(() => undefined);
    frameRef.current?.focus();
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-inverse-canvas">
      <div className="flex h-11 shrink-0 items-center gap-2 bg-canvas px-3">
        <span className="t-body-sm min-w-0 flex-1 truncate font-semibold">{game?.title ?? "게임 실행"}</span>
        {score !== null && (
          <span className="t-caption shrink-0 rounded-full bg-lilac px-3 py-1 font-semibold" role="status">
            점수 전송 확인: {score.toLocaleString()}점
          </span>
        )}
        {game && (
          <button type="button" onClick={() => setRun((n) => n + 1)} className="pill pill-secondary t-caption">
            ↻ 다시 시작
          </button>
        )}
        {canFullscreen && (
          <button type="button" onClick={toggleFullscreen} className="pill pill-primary t-caption">
            {isFullscreen ? "전체화면 끄기" : "⛶ 전체화면"}
          </button>
        )}
        <button type="button" onClick={() => window.close()} className="pill pill-secondary t-caption">
          닫고 수업으로
        </button>
      </div>
      {game ? (
        <iframe
          ref={frameRef}
          key={run}
          title={game.title}
          sandbox="allow-scripts"
          srcDoc={buildSandboxDoc(game.html)}
          referrerPolicy="no-referrer"
          allow=""
          onLoad={() => frameRef.current?.focus()}
          className="min-h-0 w-full flex-1 border-0 bg-white"
        />
      ) : (
        <div className="flex flex-1 items-center justify-center p-6 text-center">
          <p className="t-body text-inverse-ink">
            {waitedLong
              ? "게임을 받지 못했어요. 이 탭을 닫고 수업 화면에서 게임하기 단추를 다시 눌러요."
              : "게임을 불러오는 중이에요…"}
          </p>
        </div>
      )}
    </div>
  );
}
