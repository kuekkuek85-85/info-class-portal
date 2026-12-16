"use client";

import { useMemo, useState } from "react";

import { usePolled } from "@/lib/use-polled";

/**
 * 반대항전 점수표 (39차, 교사 전용). 학생(학번·이름)마다 어떤 게임을 몇 점(최고 기록) 냈는지.
 * 반·게임으로 거르고 CSV(엑셀) 로 내려받는다. 30초마다 다시 읽는다.
 */
type Row = {
  studentId: string;
  name: string;
  classNo: number;
  gameClass: number;
  game: string;
  owner: string;
  score: number;
  at: number;
  plays: number;
  rank: number;
  excluded: string;
};
type ClassRow = { classNo: number; points: number; firsts: number; players: number };
type Data = { records: Row[]; games: { classNo: number; title: string }[]; classes: ClassRow[] };

function timeOf(at: number): string {
  if (!at) return "";
  return new Date(at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function TeacherContestScores() {
  const { data, error } = usePolled<Data>("/api/teacher/contest-scores", 30_000);
  const [classNo, setClassNo] = useState(0);
  const [game, setGame] = useState("");
  const [open, setOpen] = useState(false);

  const gameKey = (row: { gameClass: number; game: string }) => `1-${row.gameClass} ${row.game}`;
  const rows = useMemo(
    () =>
      (data?.records ?? []).filter(
        (row) => (!classNo || row.classNo === classNo) && (!game || gameKey(row) === game),
      ),
    [data, classNo, game],
  );

  function download() {
    const head = ["학생 반", "학번", "이름", "게임(반)", "게임", "만든 학생", "게임 순위", "최고 기록", "기록 시각", "판수", "순위 제외"];
    const lines = rows.map((row) =>
      [`1-${row.classNo}`, row.studentId, row.name, `1-${row.gameClass}`, row.game, row.owner, row.rank || "", row.score, timeOf(row.at), row.plays || "", row.excluded]
        .map(csvCell)
        .join(","),
    );
    // 엑셀이 한글을 깨뜨리지 않게 BOM 을 붙인다
    const blob = new Blob(["﻿" + [head.join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `반대항전-점수-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // 한 번 실패해도 이전 표는 그대로 두고 뒤에서 다시 묻는다
  if (error && !data) return <p className="t-body-sm">반대항전 점수표를 읽지 못했어요.</p>;
  if (!data) return null;
  const gameOptions = [...new Set(data.records.map(gameKey))].sort();

  return (
    <section className="card flex flex-col gap-3 border-2 border-ink">
      <div className="flex flex-wrap items-center gap-2">
        <p className="t-card-title">🏁 반대항전 점수표</p>
        <span className="t-body-sm">
          {data.classes.map((row) => `1-${row.classNo} ${row.points}점`).join(" · ")}
        </span>
        <button type="button" className="pill pill-secondary ml-auto" onClick={() => setOpen((v) => !v)}>
          {open ? "접기" : `기록 ${data.records.length}건 보기`}
        </button>
      </div>
      {open && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <select className="rounded border-2 border-ink px-2 py-1" value={classNo} onChange={(e) => setClassNo(Number(e.target.value))}>
              <option value={0}>학생 반 전체</option>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  1-{n} 학생
                </option>
              ))}
            </select>
            <select className="rounded border-2 border-ink px-2 py-1" value={game} onChange={(e) => setGame(e.target.value)}>
              <option value="">게임 전체</option>
              {gameOptions.map((key) => (
                <option key={key} value={key}>
                  {key}
                </option>
              ))}
            </select>
            <span className="t-body-sm">{rows.length}건</span>
            <button type="button" className="pill pill-primary" onClick={download} disabled={rows.length === 0}>
              CSV(엑셀) 내려받기
            </button>
          </div>
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full t-body-sm">
              <thead className="sticky top-0 bg-surface">
                <tr className="text-left">
                  <th className="px-1">반</th>
                  <th className="px-1">학번</th>
                  <th className="px-1">이름</th>
                  <th className="px-1">게임</th>
                  <th className="px-1 text-right">순위</th>
                  <th className="px-1 text-right">최고 기록</th>
                  <th className="px-1">시각</th>
                  <th className="px-1 text-right">판수</th>
                  <th className="px-1">비고</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={`${row.studentId}-${gameKey(row)}`} className={`border-t border-line ${row.excluded ? "opacity-60" : ""}`}>
                    <td className="px-1">1-{row.classNo}</td>
                    <td className="px-1">{row.studentId}</td>
                    <td className="px-1">{row.name}</td>
                    <td className="px-1">{gameKey(row)}</td>
                    <td className="px-1 text-right">{row.rank ? `${row.rank}위` : ""}</td>
                    <td className="px-1 text-right font-bold">{row.score.toLocaleString()}</td>
                    <td className="px-1">{timeOf(row.at)}</td>
                    <td className="px-1 text-right">{row.plays || ""}</td>
                    <td className="px-1">{row.excluded && (row.excluded === "합산 제외" ? "합산 제외(선생님)" : `순위 제외(${row.excluded})`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
