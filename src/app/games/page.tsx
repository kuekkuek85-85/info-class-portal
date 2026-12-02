import Link from "next/link";

import { GameBoard } from "@/components/game-board";

/**
 * 게임 모음 - 수업에서 할 일을 다 끝낸 학생의 자유시간용 (2026-12-01 교사 요청).
 *
 * 수업 때 보상 게임으로 쓰던 선생님 게임 사이트만 새 탭으로 연다(목록은 lib/game-feedback.ts GAMES).
 * 포털 안 게임(STREAMS 개인전, 죄수의 딜레마, 타자 게임)은 교사 요청으로 뺐다(12/2).
 * 게임마다 피드백 댓글을 단다(12/2): 보기는 누구나, 쓰기·고치기·지우기는 수업 코드로 들어온 학생만
 * 자기 것만. 댓글에는 학번만 보인다. 교사는 아무 댓글이나 지울 수 있다.
 */
export default function GamesPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="t-headline">게임 모음</h1>
          <p className="t-body-sm text-muted">오늘 할 일을 다 끝냈다면 자유롭게 골라요. 선생님이 부르면 수업 화면으로 돌아가요.</p>
          <p className="t-body-sm text-muted">해 본 게임에는 「피드백」을 눌러 고칠 점이나 아이디어를 남겨요.</p>
        </div>
        <Link href="/lesson" className="pill pill-secondary t-body-sm">
          수업 화면으로
        </Link>
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="t-subhead">게임 이름을 누르면 새 탭으로 열려요</h2>
        <GameBoard />
      </section>
    </main>
  );
}
