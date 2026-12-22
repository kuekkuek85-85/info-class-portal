"use client";

import { useEffect, useRef, useState } from "react";

import { InlinePlayFrame, POPUP_BLOCKED_NOTICE } from "@/components/html-player";
import { launchPlayWindow } from "@/lib/play-launch";
import { usePolled } from "@/lib/use-polled";

/**
 * 2차 반대항전 - 교사 패널 (42차). 학번·이름·만든 학생은 여기서만 보인다.
 * 네 반 기록이 한 순위로 모인다(같은 회차). 반 순위, 개인 순위, 게임별로 누가 몇 점을 냈는지.
 * 순위 점수를 받지 않는 기록(만든 학생, 30번 선생님)도 표에 보이되 「만든 학생」「선생님」으로 표시한다.
 */

type Record = {
  studentId: string;
  name: string;
  classNo: number;
  best: number;
  plays: number;
  at: number;
  rank: number | null;
  points: number;
  note: string;
};
type Data = {
  roundId: string;
  classes: { classNo: number; points: number; firsts: number; players: number }[];
  personal: { place: number; studentId: string; name: string; classNo: number; points: number; games: number }[];
  games: { artifactId: string; number: number; title: string; classNo: number; ownerId: string; owner: string; records: Record[] }[];
};

const time = (at: number) => new Date(at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });

export function TeacherContestRoundPanel({ sessionId }: { sessionId: string }) {
  const { data, error } = usePolled<Data>(`/api/teacher/contest-round?sessionId=${sessionId}`, 15_000);
  const [open, setOpen] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [inline, setInline] = useState<{ id: string; html: string; title: string } | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  if (!data) return <p className="t-body-sm text-muted">{error || "2차 반대항전 불러오는 중…"}</p>;

  function play(game: Data["games"][number]) {
    const title = `${game.number}번 ${game.title}`;
    const loading = fetch(`/api/teacher/contest-round?sessionId=${sessionId}&play=${encodeURIComponent(game.artifactId)}`)
      .then((response) => response.json())
      .then((result) => ({ html: String(result?.html ?? ""), title }));
    stop.current?.();
    setInline(null);
    stop.current = launchPlayWindow(loading, { tab: true });
    if (stop.current) return;
    setMessage(POPUP_BLOCKED_NOTICE);
    void loading.then(
      (loaded) => setInline({ id: game.artifactId, ...loaded }),
      () => setMessage("게임을 불러오지 못했어요."),
    );
  }

  const total = data.games.reduce((sum, g) => sum + g.records.length, 0);

  return (
    <section className="card flex flex-col gap-3 border-2 border-ink">
      <div>
        <h3 className="t-subhead">2차 반대항전 ({data.roundId})</h3>
        <p className="t-caption text-muted">
          게임 {data.games.length}편 · 기록 {total}개. 게임마다 네 반 전체 1~10등에 10~1점, 만든 학생과 30번은 빠져요. 15초마다 새로 읽어요.
        </p>
      </div>
      {message && <p className="rounded bg-coral px-2 py-1 t-caption">{message}</p>}

      <div className="flex flex-wrap gap-2">
        {data.classes.map((c, index) => (
          <div key={c.classNo} className="rounded-lg border-2 border-ink px-3 py-2">
            <p className="t-body font-semibold">
              {index + 1}위 1-{c.classNo} · {c.points}점
            </p>
            <p className="t-caption">
              점수 받은 학생 {c.players}명 · 게임 1등 {c.firsts}개
            </p>
          </div>
        ))}
      </div>

      <details>
        <summary className="t-body font-semibold">개인 순위 (상위 30)</summary>
        <ol className="mt-2 flex flex-col gap-1">
          {data.personal.map((p) => (
            <li key={p.studentId} className="t-body-sm">
              {p.place}등 · {p.studentId} {p.name} (1-{p.classNo}) · {p.points}점 · 점수 받은 게임 {p.games}개
            </li>
          ))}
        </ol>
      </details>

      <div className="flex flex-col gap-2">
        <p className="t-body font-semibold">게임별 기록</p>
        {data.games.map((game) => (
          <div key={game.artifactId} className="rounded-lg border-2 border-line p-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="t-body-sm min-w-0 flex-1 break-words font-semibold">
                {game.number}번 {game.title || "(이름 없음)"} · 만든 학생 {game.ownerId} {game.owner} · 기록 {game.records.length}명
              </span>
              <button type="button" onClick={() => play(game)} className="pill pill-secondary t-caption">
                ▶ 실행
              </button>
              <button
                type="button"
                onClick={() => setOpen(open === game.artifactId ? null : game.artifactId)}
                className="pill pill-secondary t-caption"
              >
                {open === game.artifactId ? "접기" : "누가 냈나"}
              </button>
            </div>
            {open === game.artifactId && (
              <table className="mt-2 w-full t-caption">
                <thead>
                  <tr className="text-left">
                    <th>등수</th>
                    <th>학번</th>
                    <th>이름</th>
                    <th>최고</th>
                    <th>점수</th>
                    <th>판</th>
                    <th>시각</th>
                  </tr>
                </thead>
                <tbody>
                  {game.records.map((r) => (
                    <tr key={r.studentId}>
                      <td>{r.rank ?? r.note}</td>
                      <td>{r.studentId}</td>
                      <td>{r.name}</td>
                      <td>{r.best.toLocaleString()}</td>
                      <td>{r.points}</td>
                      <td>{r.plays}</td>
                      <td>{time(r.at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {inline?.id === game.artifactId && (
              <div className="mt-2 flex flex-col gap-2">
                <button type="button" onClick={() => setInline(null)} className="pill pill-secondary t-caption self-start">
                  닫기
                </button>
                <InlinePlayFrame html={inline.html} title={inline.title} />
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
