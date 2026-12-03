"use client";

import { useState } from "react";

import { buildSandboxDoc } from "@/lib/html-sandbox";

/**
 * 학생 HTML 게임 실행 칸 (36차 미리보기·감상).
 *
 * 저절로 켜지지 않는다 - 「실행」을 눌러야 돈다. 감상 목록에 게임이 여럿 떠도 동시에 돌지 않게,
 * 그리고 이상한 코드가 있어도 누르기 전에는 아무것도 하지 않게.
 * sandbox 는 allow-scripts 만 준다(allow-same-origin 금지). 이유는 lib/html-sandbox.ts.
 */
export function HtmlPlayer({ html, title = "게임" }: { html: string; title?: string }) {
  const [run, setRun] = useState(0);
  const playing = run > 0;
  const empty = !html.trim();

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setRun((n) => n + 1)}
          disabled={empty}
          className="pill pill-primary t-body-sm disabled:opacity-50"
        >
          {playing ? "↻ 처음부터 다시 실행" : "▶ 실행하기"}
        </button>
        {playing && (
          <button type="button" onClick={() => setRun(0)} className="pill pill-secondary t-body-sm">
            ■ 멈추기
          </button>
        )}
        {empty && <span className="t-caption text-muted">코드가 아직 없어요.</span>}
      </div>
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
