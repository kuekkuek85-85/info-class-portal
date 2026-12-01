"use client";

import Link from "next/link";
import { useState } from "react";

import { DilemmaGame } from "@/components/dilemma-game";
import { StreamsSolo } from "@/components/streams-solo";
import { TypingGame } from "@/components/typing-game";

/**
 * 게임 모음 - 수업에서 할 일을 다 끝낸 학생의 자유시간용 (2026-12-01 교사 요청).
 *
 *  · 포털 안 게임: 혼자 할 수 있는 것만 이 화면에서 바로 한다. 기록은 남기지 않는다(점수는 이 화면에서만).
 *    교사 진행이 필요한 STREAMS 방송전·릴레이 그림 같은 것은 넣지 않는다.
 *  · 수업 때 쓰던 게임: 선생님이 만든 게임 사이트(보상 게임으로 쓰던 것)를 새 탭으로 연다.
 *
 * 로그인 없이도 열린다(서버에 아무것도 쓰지 않는다). STREAMS 순위 보기만 수업에 들어와 있을 때 보인다.
 */

type PortalGame = "streams" | "dilemma" | "typing";

const PORTAL_GAMES: { key: PortalGame; label: string; hint: string }[] = [
  { key: "streams", label: "STREAMS 개인전", hint: "숫자 타일을 놓아 오름차순 줄기를 만드는 보드게임" },
  { key: "dilemma", label: "반복 죄수의 딜레마", hint: "컴퓨터와 협력할지 배신할지 여러 번 겨뤄요" },
  { key: "typing", label: "파이썬 타자 게임", hint: "파이썬 키워드와 짧은 코드를 빨리 정확하게" },
];

const CLASS_GAMES: { label: string; url: string }[] = [
  { label: "UNO", url: "https://uno-game-gilt.vercel.app/" },
  { label: "똥피하기", url: "https://dodge-poop-game.vercel.app/" },
  { label: "테트리스", url: "https://tetris-game-seven-nu.vercel.app/" },
  { label: "2048", url: "https://2048-game-gilt-kappa.vercel.app/" },
  { label: "하노이탑", url: "https://hanoi-tower-game-rosy.vercel.app/" },
  { label: "지뢰찾기", url: "https://mine-sweeper-game-seven.vercel.app/home" },
  { label: "한붓그리기", url: "https://euler-path-game.vercel.app/" },
  { label: "4색 지도 칠하기", url: "https://four-color-map-game-two.vercel.app/" },
  { label: "끝없는 계단", url: "https://endless-stairs-game.vercel.app/" },
  { label: "스네이크", url: "https://snake-game-iota-puce.vercel.app/" },
  { label: "과일 상자", url: "https://fruit-box-game-delta.vercel.app/" },
  { label: "파이썬 타자 도우미", url: "https://python-typing-helper.vercel.app/" },
];

export default function GamesPage() {
  const [picked, setPicked] = useState<PortalGame | null>(null);
  // 이 화면 안에서만 쓰는 기록(새로고침하면 사라진다)
  const [raw, setRaw] = useState<Record<PortalGame, string>>({ streams: "", dilemma: "", typing: "" });
  const set = (key: PortalGame) => (next: string) => setRaw((r) => ({ ...r, [key]: next }));

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="t-headline">게임 모음</h1>
          <p className="t-body-sm text-muted">오늘 할 일을 다 끝냈다면 자유롭게 골라요. 선생님이 부르면 수업 화면으로 돌아가요.</p>
        </div>
        <Link href="/lesson" className="pill pill-secondary t-body-sm">
          수업 화면으로
        </Link>
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="t-subhead">포털 안 게임 (이 화면에서 바로)</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {PORTAL_GAMES.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => setPicked(g.key)}
              className={`flex flex-col gap-1 rounded-xl border-2 px-4 py-3 text-left ${
                picked === g.key ? "border-ink bg-lime" : "border-line bg-canvas"
              }`}
            >
              <span className="t-body font-bold">{g.label}</span>
              <span className="t-caption text-muted">{g.hint}</span>
            </button>
          ))}
        </div>
        {picked && (
          <div className="rounded-xl border-2 border-ink bg-canvas p-4">
            {picked === "streams" && <StreamsSolo questionKey="games_streams" raw={raw.streams} onChange={set("streams")} />}
            {picked === "dilemma" && <DilemmaGame questionKey="games_dilemma" raw={raw.dilemma} onChange={set("dilemma")} />}
            {picked === "typing" && <TypingGame value={raw.typing} onChange={set("typing")} />}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="t-subhead">수업 때 쓰던 게임 (새 탭)</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CLASS_GAMES.map((g) => (
            <a
              key={g.url}
              href={g.url}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border-2 border-line bg-canvas px-4 py-3 text-center t-body font-bold"
            >
              {g.label}
            </a>
          ))}
        </div>
      </section>
    </main>
  );
}
