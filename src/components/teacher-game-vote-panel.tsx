"use client";

import { useEffect, useRef, useState } from "react";

import { InlinePlayFrame, POPUP_BLOCKED_NOTICE } from "@/components/html-player";
import { launchPlayWindow } from "@/lib/play-launch";
import { usePolled } from "@/lib/use-polled";

/**
 * 우리 반 대표 게임 투표 - 교사 패널 (37차).
 *
 * 교사 화면은 만든 사람·투표한 사람이 다 보인다(학생 화면은 익명).
 * 동점 규칙: 득표순. 대표 마지막 자리에 동점이 걸리면 그 게임들을 「동점 후보」로 띄우고
 * 교사가 남은 자리만큼 고른다(재투표·가위바위보 등은 교실에서). 0표 게임은 대표가 되지 않는다.
 * 「대표 확정」을 누르면 반별로 저장되고(38차 대회 때 다시 읽는다) 학생 투표가 닫힌다.
 * 「발표 화면」은 순위와 실행 단추를 크게 띄운다. 대표 게임은 만든 사람을 축하하며 공개한다.
 */

type GameRow = {
  artifactId: string;
  studentId: string;
  author: string;
  title: string;
  number: number;
  votes: number;
  rank: number;
  status: "selected" | "tied" | "out";
  /** 지금 코드로 점수 전송을 확인했는가 */
  scoreOk: boolean;
  voters: string[];
};

type Data = {
  config: { criterion: string; votesPerStudent: number; topN: number; htmlKey: string };
  voterCount: number;
  openSeats: number;
  games: GameRow[];
  result: {
    savedAt: number;
    selected: { artifactId: string; studentId: string; title: string; votes: number; rank: number; author: string }[];
  } | null;
};

export function TeacherGameVotePanel({ sessionId }: { sessionId: string }) {
  const [open, setOpen] = useState(false);
  const { data, error, reload } = usePolled<Data>(open ? `/api/teacher/vote?sessionId=${sessionId}` : null, 15_000);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [stage, setStage] = useState(false);
  const [inline, setInline] = useState<{ id: string; html: string; title: string } | null>(null);
  const [notice, setNotice] = useState("");
  const stopPlay = useRef<(() => void) | null>(null);
  useEffect(() => () => stopPlay.current?.(), []);

  const defaults = data ? data.games.filter((g) => g.status === "selected").map((g) => g.artifactId) : [];
  const chosen = picked ?? (data?.result ? data.result.selected.map((s) => s.artifactId) : defaults);

  function play(artifactId: string, title: string) {
    if (!data) return;
    const key = data.config.htmlKey;
    const game = fetch(`/api/teacher/artifacts?sessionId=${sessionId}&id=${artifactId}`)
      .then((response) => response.json())
      .then((result) => ({ html: String(result?.card?.answers?.[key] ?? ""), title }));
    stopPlay.current?.();
    stopPlay.current = launchPlayWindow(game);
    setInline(null);
    if (stopPlay.current) {
      setNotice("");
      return;
    }
    setNotice(POPUP_BLOCKED_NOTICE);
    void game.then(
      (loaded) => (loaded.html.trim() ? setInline({ id: artifactId, ...loaded }) : setNotice("게임 코드를 불러오지 못했어요.")),
      () => setNotice("게임 코드를 불러오지 못했어요."),
    );
  }

  async function confirm() {
    setBusy(true);
    setMessage("");
    const response = await fetch("/api/teacher/vote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, selected: chosen }),
    });
    const result = await response.json();
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message ?? "저장하지 못했어요.");
      return;
    }
    setPicked(null);
    setMessage(`대표 ${result.saved}개를 확정했어요. 학생 투표는 닫혔어요.`);
    reload();
  }

  async function reopen() {
    setBusy(true);
    await fetch(`/api/teacher/vote?sessionId=${sessionId}`, { method: "DELETE" });
    setBusy(false);
    setMessage("확정을 취소했어요. 학생들이 다시 투표할 수 있어요.");
    reload();
  }

  const frame = (id: string) =>
    inline?.id === id ? (
      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => setInline(null)} className="pill pill-secondary t-body-sm self-start">
          닫기
        </button>
        <InlinePlayFrame html={inline.html} title={inline.title} />
      </div>
    ) : null;

  const tiedCount = data?.games.filter((g) => g.status === "tied").length ?? 0;

  return (
    <section className="card flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="t-body font-bold">
          대표 게임 투표 {data ? `· 투표 ${data.voterCount}명 · 게임 ${data.games.length}개` : ""}
          {data?.result ? " · 확정됨" : ""}
        </h2>
        <div className="flex gap-2">
          <button type="button" onClick={() => setOpen((v) => !v)} className="pill pill-secondary t-body-sm">
            {open ? "접기" : "펼치기"}
          </button>
          {open && (
            <button type="button" onClick={reload} className="pill pill-secondary t-body-sm">
              새로고침
            </button>
          )}
        </div>
      </div>

      {open && !data && <p className="t-body-sm">{error || "불러오는 중…"}</p>}

      {open && data && (
        <>
          <p className="t-caption">
            기준: {data.config.criterion} · 1인 {data.config.votesPerStudent}표 · 대표 {data.config.topN}개 · 내 게임·중복 투표 불가
            <br />
            동점 규칙: 득표순. 대표 마지막 자리가 동점이면 「동점 후보」 중 남은 자리만큼 선생님이 골라요. 0표는 대표가 되지 않아요.
          </p>
          {tiedCount > 0 && !data.result && (
            <p className="t-body-sm font-semibold text-coral">
              동점 후보 {tiedCount}개 중 {data.openSeats}개를 골라 주세요 (지금 {chosen.length} / {data.config.topN}개 골랐어요).
            </p>
          )}
          {notice && <p className="t-caption text-coral">{notice}</p>}

          <ul className="flex flex-col gap-1">
            {data.games.map((g) => (
              <li key={g.artifactId} className="flex flex-col gap-2 rounded-lg border border-line px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex min-w-0 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={chosen.includes(g.artifactId)}
                      disabled={Boolean(data.result)}
                      onChange={() =>
                        setPicked(
                          chosen.includes(g.artifactId) ? chosen.filter((x) => x !== g.artifactId) : [...chosen, g.artifactId],
                        )
                      }
                    />
                    <span className="t-body-sm">
                      <b>
                        {g.rank}위 · {g.votes}표
                      </b>{" "}
                      {g.title} <span className="t-caption">({g.author})</span>
                      {g.status === "tied" && <span className="t-caption font-semibold text-coral"> 동점 후보</span>}
                      <span className={`t-caption font-semibold ${g.scoreOk ? "" : "text-coral"}`}>
                        {g.scoreOk ? " · 점수 전송 됨" : " · 점수 전송 확인 안 됨"}
                      </span>
                    </span>
                  </label>
                  <button type="button" onClick={() => play(g.artifactId, `${g.studentId} ${g.title}`)} className="pill pill-secondary t-body-sm">
                    ▶ 실행
                  </button>
                </div>
                {g.voters.length > 0 && <p className="t-caption">투표: {g.voters.join(", ")}</p>}
                {frame(g.artifactId)}
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-2">
            {data.result ? (
              <button type="button" onClick={() => void reopen()} disabled={busy} className="pill pill-secondary t-body-sm">
                확정 취소 (투표 다시 열기)
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void confirm()}
                disabled={busy || chosen.length === 0}
                className="pill pill-primary t-body-sm disabled:opacity-50"
              >
                대표 {chosen.length}개 확정
              </button>
            )}
            {data.result && (
              <button type="button" onClick={() => setStage(true)} className="pill pill-primary t-body-sm">
                발표 화면
              </button>
            )}
            {message && <span className="t-caption">{message}</span>}
          </div>
        </>
      )}

      {stage && data?.result && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-canvas p-6" role="dialog" aria-modal="true">
          <div className="mx-auto flex max-w-4xl flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="t-headline">🎉 우리 반 대표 게임</h2>
              <button type="button" onClick={() => setStage(false)} className="pill pill-secondary t-body-sm">
                닫기
              </button>
            </div>
            <p className="t-body">반대항 게임대회에 나갈 게임이에요. 만든 친구들에게 박수!</p>
            {notice && <p className="t-caption text-coral">{notice}</p>}
            <ol className="flex flex-col gap-3">
              {data.result.selected.map((row) => (
                <li key={row.artifactId} className="card flex flex-col gap-2 border-2 border-ink">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="t-headline">
                        {row.rank === 1 ? "🏆" : "🏅"} {row.rank}위 · {row.title}
                      </p>
                      <p className="t-subhead">만든 사람: {row.author} · {row.votes}표</p>
                    </div>
                    <button type="button" onClick={() => play(row.artifactId, `${row.studentId} ${row.title}`)} className="pill pill-primary t-body">
                      ▶ 실행
                    </button>
                  </div>
                  {frame(row.artifactId)}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </section>
  );
}
