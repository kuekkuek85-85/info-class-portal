"use client";

import { usePolled } from "@/lib/use-polled";

/**
 * 반대항전 시상 패널 (39차, 교사 전용). 개인 TOP10(30번 선생님 제외) + 학급 총합 순위(1등 반 강조), CSV 내려받기.
 */
type Rank = { game: string; rank: number; score: number; points: number };
type Person = { place: number; studentId: string; name: string; classNo: number; points: number; ranks: Rank[] };
type ClassRow = { classNo: number; points: number; firsts: number; players: number };
type Data = { rule: string; topN: number; personal: Person[]; classes: ClassRow[]; games: number };

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function TeacherContestAwards() {
  const { data, error } = usePolled<Data>("/api/teacher/contest-awards", 15_000);
  if (error) return <p className="t-body-sm">시상 순위를 읽지 못했어요.</p>;
  if (!data) return null;
  const topClass = data.classes[0];
  const winners = data.classes.filter((c) => topClass && c.points === topClass.points && c.points > 0);

  function download() {
    if (!data) return;
    const lines = [
      ["구분", "순위", "반", "학번", "이름", "점수", "게임별 순위"].join(","),
      ...data.personal.map((p) =>
        ["개인", p.place, `1-${p.classNo}`, p.studentId, p.name, p.points, p.ranks.map((r) => `${r.game} ${r.rank}등(${r.score})`).join(" / ")]
          .map(csvCell)
          .join(","),
      ),
      ...data.classes.map((c) =>
        ["학급", data.classes.filter((x) => x.points > c.points).length + 1, `1-${c.classNo}`, "", "", c.points, `1등 게임 ${c.firsts}개 · 점수 받은 ${c.players}명`]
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
        <span className="t-caption">기본안 · {data.rule}</span>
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
                <p className="t-caption">1등 게임 {c.firsts}개 · {c.players}명</p>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="flex flex-col gap-1">
        <p className="t-body font-bold">개인 TOP{data.topN} (선생님 제외, 동점은 같은 순위)</p>
        {data.personal.length === 0 ? (
          <p className="t-body-sm">아직 점수를 받은 학생이 없어요.</p>
        ) : (
          <table className="w-full t-body-sm">
            <thead className="text-left">
              <tr>
                <th className="px-1">순위</th>
                <th className="px-1">반</th>
                <th className="px-1">학번</th>
                <th className="px-1">이름</th>
                <th className="px-1 text-right">개인점수</th>
                <th className="px-1">주요 게임 순위</th>
              </tr>
            </thead>
            <tbody>
              {data.personal.map((p) => (
                <tr key={p.studentId} className="border-t border-line">
                  <td className="px-1 font-bold">{p.place}등</td>
                  <td className="px-1">1-{p.classNo}</td>
                  <td className="px-1">{p.studentId}</td>
                  <td className="px-1">{p.name}</td>
                  <td className="px-1 text-right font-bold">{p.points}</td>
                  <td className="px-1">
                    {p.ranks
                      .slice(0, 3)
                      .map((r) => `${r.game} ${r.rank}등`)
                      .join(" · ")}
                    {p.ranks.length > 3 ? ` 외 ${p.ranks.length - 3}개` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
