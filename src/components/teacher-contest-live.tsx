"use client";

import { useEffect, useRef, useState } from "react";

import { POPUP_BLOCKED_NOTICE } from "@/components/html-player";
import { launchPlayWindow } from "@/lib/play-launch";

import { usePolled } from "@/lib/use-polled";

/**
 * 반대항전 실시간 플레이 현황 (39차, 교사 전용). 30초마다 다시 읽는다.
 * 학생별(이 반 출석 전원) · 게임별(1~4반 대표 게임) · 반별(반대항 점수·참여 수).
 */
type Student = {
  studentId: string;
  name: string;
  now: string;
  game: string;
  plays: number;
  lastScore: number | null;
  best: number | null;
  lastAt: number;
  gamesTried: number;
  totalPlays: number;
};
type Game = { artifactId: string; hasHtml: boolean; hidden?: boolean; title: string; playingNow: number; players: number; plays: number; best: number | null; bestBy: string };
type ClassRow = { classNo: number; points: number; firsts: number; players: number; playingNow: number };
type Data = { students: Student[]; games: Game[]; classes: ClassRow[]; liveMinutes: number };

function clock(at: number): string {
  if (!at) return "";
  return new Date(at).toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
const n = (v: number | null) => (v === null ? "-" : v.toLocaleString());

export function TeacherContestLive({ sessionId }: { sessionId: string }) {
  const { data, error } = usePolled<Data>(`/api/teacher/contest-live?sessionId=${sessionId}`, 30_000);
  const [tab, setTab] = useState<"students" | "games" | "classes">("students");
  const [notice, setNotice] = useState("");
  const stopPlay = useRef<(() => void) | null>(null);
  useEffect(() => () => stopPlay.current?.(), []);
  // 12/16 교사: 반 대표 게임 패널 대신 여기서 1~4반 대표 게임을 바로 열어 본다 (새 탭, 학생 코드는 잠긴 iframe)
  function play(game: Game) {
    const loaded = fetch(`/api/teacher/artifacts?sessionId=${sessionId}&id=${encodeURIComponent(game.artifactId)}`)
      .then((response) => response.json())
      .then((result) => ({ html: String(result?.card?.answers?.gu36_html ?? ""), title: game.title }));
    stopPlay.current?.();
    stopPlay.current = launchPlayWindow(loaded);
    setNotice(stopPlay.current ? "" : POPUP_BLOCKED_NOTICE);
  }
  // 한 번 실패해도 이전 표는 그대로 두고 뒤에서 다시 묻는다
  if (error && !data) return <p className="t-body-sm">실시간 현황을 읽지 못했어요.</p>;
  if (!data) return <p className="t-body-sm">실시간 현황 불러오는 중…</p>;
  const playing = data.students.filter((s) => s.now).length;

  return (
    <section className="card flex flex-col gap-3 border-2 border-ink">
      <div className="flex flex-wrap items-center gap-2">
        <p className="t-card-title">🎮 실시간 플레이 현황</p>
        <span className="t-body-sm">
          지금 하는 학생 {playing} / {data.students.length}명 (최근 {data.liveMinutes}분)
        </span>
        <div className="ml-auto flex gap-1">
          {(
            [
              ["students", "학생별"],
              ["games", "게임별"],
              ["classes", "반별"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`pill t-body-sm ${tab === key ? "pill-primary" : "pill-secondary"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {notice && <p className="rounded bg-coral px-2 py-1 t-caption">{notice}</p>}
      <div className="max-h-[420px] overflow-auto">
        {tab === "students" && (
          <table className="w-full t-body-sm">
            <thead className="sticky top-0 bg-surface text-left">
              <tr>
                <th className="px-1">학번</th>
                <th className="px-1">이름</th>
                <th className="px-1">지금 / 마지막 게임</th>
                <th className="px-1 text-right">판수</th>
                <th className="px-1 text-right">최근</th>
                <th className="px-1 text-right">최고</th>
                <th className="px-1">마지막</th>
                <th className="px-1 text-right">해본 게임</th>
              </tr>
            </thead>
            <tbody>
              {data.students.map((s) => (
                <tr key={s.studentId} className={`border-t border-line ${s.now ? "bg-mint" : ""}`}>
                  <td className="px-1">{s.studentId}</td>
                  <td className="px-1">{s.name}</td>
                  <td className="px-1">{s.now ? <b>▶ {s.now}</b> : s.game || <span className="text-muted">아직 안 함</span>}</td>
                  <td className="px-1 text-right">{s.plays || "-"}</td>
                  <td className="px-1 text-right">{n(s.lastScore)}</td>
                  <td className="px-1 text-right font-bold">{n(s.best)}</td>
                  <td className="px-1">{clock(s.lastAt)}</td>
                  <td className="px-1 text-right">
                    {s.gamesTried}개 · {s.totalPlays}판
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {tab === "games" && (
          <table className="w-full t-body-sm">
            <thead className="sticky top-0 bg-surface text-left">
              <tr>
                <th className="px-1">게임</th>
                <th className="px-1 text-right">지금</th>
                <th className="px-1 text-right">해본 학생</th>
                <th className="px-1 text-right">총 판수</th>
                <th className="px-1 text-right">최고 기록</th>
                <th className="px-1">기록자</th>
                <th className="px-1"></th>
              </tr>
            </thead>
            <tbody>
              {data.games.map((g) => (
                <tr key={g.title} className={`border-t border-line ${g.playingNow ? "bg-mint" : ""}`}>
                  <td className="px-1">
                    {g.title}
                    {/* 숨긴 작품은 학생 게임 목록에 안 뜬다 (12/16 할리갈리) */}
                    {g.hidden && <span className="ml-1 rounded-full bg-coral px-1.5 text-xs font-bold">숨김 · 학생 화면에 없음</span>}
                  </td>
                  <td className="px-1 text-right">{g.playingNow}명</td>
                  <td className="px-1 text-right">{g.players}명</td>
                  <td className="px-1 text-right">{g.plays}</td>
                  <td className="px-1 text-right font-bold">{n(g.best)}</td>
                  <td className="px-1">{g.bestBy}</td>
                  <td className="px-1">
                    <button type="button" className="pill pill-primary t-caption" disabled={!g.hasHtml} onClick={() => play(g)}>
                      ▶ 실행
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {tab === "classes" && (
          <table className="w-full t-body-sm">
            <thead className="sticky top-0 bg-surface text-left">
              <tr>
                <th className="px-1">반</th>
                <th className="px-1 text-right">학급 총합</th>
                <th className="px-1 text-right">1등 게임</th>
                <th className="px-1 text-right">참여 학생</th>
                <th className="px-1 text-right">지금 하는 학생</th>
              </tr>
            </thead>
            <tbody>
              {data.classes.map((c) => (
                <tr key={c.classNo} className="border-t border-line">
                  <td className="px-1 font-bold">1-{c.classNo}</td>
                  <td className="px-1 text-right font-bold">{c.points}점</td>
                  <td className="px-1 text-right">{c.firsts}개</td>
                  <td className="px-1 text-right">{c.players}명</td>
                  <td className="px-1 text-right">{c.playingNow}명</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
