"use client";

import { usePolled } from "@/lib/use-polled";

/**
 * 반대항전 시상 패널 (39차, 교사 전용). 게임별 TOP3(동점 함께, 만든 학생·선생님 제외) + 학급 총합(1등 반 강조), CSV.
 */
type Winner = { rank: number; tied: boolean; studentId: string; name: string; classNo: number; score: number; at: number; plays: number };
type Game = { game: string; winners: Winner[] };
type ClassRow = { classNo: number; points: number; firsts: number; players: number };
type Data = { places: number; classRule: string; games: Game[]; winnerCount: number; repeatWinners: number; classes: ClassRow[] };

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
function timeOf(at: number): string {
  if (!at) return "";
  return new Date(at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function TeacherContestAwards() {
  const { data, error } = usePolled<Data>("/api/teacher/contest-awards", 30_000);
  // 한 번 실패해도 이전 표는 그대로 두고 뒤에서 다시 묻는다
  if (error && !data) return <p className="t-body-sm">시상 순위를 읽지 못했어요.</p>;
  if (!data) return null;
  const top = data.classes[0];
  const winners = data.classes.filter((c) => top && c.points === top.points && c.points > 0);

  function download() {
    if (!data) return;
    const lines = [
      ["구분", "게임", "순위", "동점", "반", "학번", "이름", "최고 기록", "기록 시각", "판수"].join(","),
      ...data.games.flatMap((g) =>
        g.winners.map((w) =>
          ["게임별", g.game, w.rank, w.tied ? "동점" : "", `1-${w.classNo}`, w.studentId, w.name, w.score, timeOf(w.at), w.plays || ""].map(csvCell).join(","),
        ),
      ),
      ...data.classes.map((c) =>
        ["학급 총합", "", data.classes.filter((x) => x.points > c.points).length + 1, "", `1-${c.classNo}`, "", "", c.points, ""]
          .map(csvCell)
          .join(","),
      ),
    ];
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `반대항전-시상-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="card flex flex-col gap-3 border-2 border-ink">
      <div className="flex flex-wrap items-center gap-2">
        <p className="t-card-title">🏆 시상</p>
        <span className="t-body-sm font-semibold">
          게임별 {data.places}등까지 · 입상 학생 {data.winnerCount}명 · 중복 입상 {data.repeatWinners}명
        </span>
        <button type="button" className="pill pill-primary ml-auto" onClick={download}>
          CSV(엑셀) 내려받기
        </button>
      </div>

      <div className="flex flex-col gap-1">
        <p className="t-body font-bold">학급 총합</p>
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {data.classes.map((c) => {
            const win = winners.some((w) => w.classNo === c.classNo);
            return (
              <li key={c.classNo} className={`rounded-lg border-2 px-2 py-1 text-center ${win ? "border-ink bg-lime" : "border-line"}`}>
                <p className="t-body font-bold">
                  {win ? "🏆 " : ""}1-{c.classNo}
                </p>
                <p className="t-body-sm">{c.points}점</p>
              </li>
            );
          })}
        </ol>
        <p className="t-caption">{data.classRule}</p>
      </div>

      <div className="flex flex-col gap-2">
        <p className="t-body font-bold">게임별 TOP{data.places} (만든 학생·선생님 제외)</p>
        <p className="t-caption">순위 기준: 최고 점수 → 같으면 그 점수를 먼저 낸 사람 → 같으면 판수가 적은 사람(판수는 오늘 중간부터 셈) → 그래도 같으면 공동 순위</p>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {data.games.map((g) => (
            <div key={g.game} className="rounded-lg border border-line px-2 py-1">
              <p className="t-body-sm font-bold">{g.game}</p>
              {g.winners.length === 0 ? (
                <p className="t-caption text-muted">아직 기록 없음</p>
              ) : (
                <ul className="t-body-sm">
                  {g.winners.map((w) => (
                    <li key={w.studentId}>
                      <b>{w.rank}등{w.tied ? "(동점)" : ""}</b> 1-{w.classNo} {w.studentId} {w.name} · {w.score.toLocaleString()}점
                      <span className="t-caption"> {timeOf(w.at)}{w.plays ? ` · ${w.plays}판` : ""}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
