import Link from "next/link";

/**
 * 게임 모음 - 수업에서 할 일을 다 끝낸 학생의 자유시간용 (2026-12-01 교사 요청).
 *
 * 수업 때 보상 게임으로 쓰던 선생님 게임 사이트만 새 탭으로 연다.
 * 포털 안 게임(STREAMS 개인전, 죄수의 딜레마, 타자 게임)은 교사 요청으로 뺐다(12/2).
 * 로그인 없이도 열린다(서버에 아무것도 쓰지 않는다).
 */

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
        <h2 className="t-subhead">게임을 누르면 새 탭으로 열려요</h2>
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
