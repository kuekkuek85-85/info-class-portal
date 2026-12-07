"use client";

import { useEffect, useRef, useState } from "react";

import { InlinePlayFrame, POPUP_BLOCKED_NOTICE } from "@/components/html-player";
import { rankLabel } from "@/lib/game-vote";
import { launchPlayWindow } from "@/lib/play-launch";
import { usePolled } from "@/lib/use-polled";

/**
 * 우리 반 대표 후보 투표 - 교사 패널 (37차).
 *
 * 교사 화면은 만든 사람·투표한 사람이 다 보인다(학생 화면은 익명).
 * 동점 규칙(12/7 교사 결정): 같은 표는 같은 등수(1,2,2,4,5,5). 등수 5 이내는 모두 후보라
 * 5등 동점이면 공동 5등으로 모두 들어가 후보가 5개보다 많을 수 있다. 교사가 고르지 않는다. 0표는 제외.
 * 「투표 마감하고 후보 N개 정하기」를 누르면 반별로 저장되고(38차 대회 때 다시 읽는다) 학생 투표가 닫힌다.
 * 「발표 화면」은 순위와 실행 단추를 크게 띄운다. 대표 후보는 만든 사람을 축하하며 공개한다.
 */

type GameRow = {
  artifactId: string;
  studentId: string;
  author: string;
  title: string;
  number: number;
  votes: number;
  rank: number;
  joint: boolean;
  /** 등수 topN 이내이고 1표 이상 - 마감하면 후보가 된다 */
  selected: boolean;
  /** 지금 코드로 점수 전송을 확인했는가 */
  scoreOk: boolean;
  voters: string[];
};

type Data = {
  config: { criterion: string; votesPerStudent: number; topN: number; htmlKey: string };
  voterCount: number;
  /** 출석한 학생마다 고른 표 수 (누구에게 냈는지는 오지 않는다) */
  roster: { studentId: string; name: string; picks: number }[];
  games: GameRow[];
  result: {
    savedAt: number;
    selected: { artifactId: string; studentId: string; title: string; votes: number; rank: number; joint?: boolean; author: string }[];
  } | null;
};

export function TeacherGameVotePanel({ sessionId }: { sessionId: string }) {
  // 투표 독려를 한눈에 보려고 처음부터 펼쳐 둔다 (12/7 교사 요청)
  const [open, setOpen] = useState(true);
  const { data, error, reload } = usePolled<Data>(open ? `/api/teacher/vote?sessionId=${sessionId}` : null, 15_000);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [stage, setStage] = useState(false);
  const [inline, setInline] = useState<{ id: string; html: string; title: string } | null>(null);
  const [notice, setNotice] = useState("");
  const stopPlay = useRef<(() => void) | null>(null);
  useEffect(() => () => stopPlay.current?.(), []);

  const selectedCount = data ? data.games.filter((g) => g.selected).length : 0;
  const jointLast = data ? data.games.some((g) => g.selected && g.joint && g.rank === data.config.topN) : false;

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
      body: JSON.stringify({ sessionId }),
    });
    const result = await response.json();
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message ?? "저장하지 못했어요.");
      return;
    }
    setMessage(`후보 ${result.saved}개를 정했어요. 학생 투표는 닫혔어요.`);
    reload();
  }

  async function reopen() {
    setBusy(true);
    await fetch(`/api/teacher/vote?sessionId=${sessionId}`, { method: "DELETE" });
    setBusy(false);
    setMessage("후보를 취소했어요. 학생들이 다시 투표할 수 있어요.");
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

  return (
    <section className="card flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="t-body font-bold">
          대표 후보 투표 {data ? `· 투표 ${data.voterCount}명 · 게임 ${data.games.length}개` : ""}
          {data?.result ? " · 후보 정함" : ""}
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
          <VoteRoster roster={data.roster ?? []} perStudent={data.config.votesPerStudent} />
          <p className="t-caption">
            기준: {data.config.criterion} · 1인 {data.config.votesPerStudent}표 · 후보 {data.config.topN}개 · 내 게임·중복 투표 불가
            <br />
            동점 규칙: 같은 표는 같은 등수(1, 2, 2, 4, 5, 5). {data.config.topN}등 안은 모두 후보라 {data.config.topN}등이
            동점이면 공동 {data.config.topN}등으로 함께 뽑혀요. 0표는 후보가 되지 않아요.
          </p>
          {!data.result && (
            <p className="t-body-sm font-semibold">
              지금 표대로라면 후보 {selectedCount}개{jointLast ? ` (공동 ${data.config.topN}등 포함)` : ""}
            </p>
          )}
          {notice && <p className="t-caption text-coral">{notice}</p>}

          <ul className="flex flex-col gap-1">
            {data.games.map((g) => (
              <li key={g.artifactId} className="flex flex-col gap-2 rounded-lg border border-line px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="t-body-sm min-w-0">
                    {g.selected && <b>후보 · </b>}
                    <b>
                      {rankLabel(g.rank, g.joint)} · {g.votes}표
                    </b>{" "}
                    {g.title} <span className="t-caption">({g.author})</span>
                    <span className={`t-caption font-semibold ${g.scoreOk ? "" : "text-coral"}`}>
                      {g.scoreOk ? " · 점수 전송 됨" : " · 점수 전송 확인 안 됨"}
                    </span>
                  </span>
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
                후보 취소 (투표 다시 열기)
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void confirm()}
                disabled={busy || selectedCount === 0}
                className="pill pill-primary t-body-sm disabled:opacity-50"
              >
                투표 마감하고 후보 {selectedCount}개 정하기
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
              <h2 className="t-headline">🎉 우리 반 대표 후보</h2>
              <button type="button" onClick={() => setStage(false)} className="pill pill-secondary t-body-sm">
                닫기
              </button>
            </div>
            <p className="t-body">
              반대항 게임대회에 나갈 게임이에요.
              {data.result.selected.some((row) => row.joint) && " 같은 표를 받은 게임은 공동 등수로 함께 뽑혔어요."} 만든 친구들에게 박수!
            </p>
            {notice && <p className="t-caption text-coral">{notice}</p>}
            <ol className="flex flex-col gap-3">
              {data.result.selected.map((row) => (
                <li key={row.artifactId} className="card flex flex-col gap-2 border-2 border-ink">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="t-headline">
                        {row.rank === 1 ? "🏆" : "🏅"}{" "}
                        {rankLabel(row.rank, row.joint ?? data.result!.selected.filter((o) => o.rank === row.rank).length > 1)} · {row.title}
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

/**
 * 출석한 학생마다 투표 상태 (12/7 교사 요청: 아직 안 한 학생을 보고 독려).
 * 누구에게 냈는지는 보이지 않는다 - 표 수만. 맨 위에 요약과 「아직 안 한 학생」을 크게.
 */
function VoteRoster({
  roster,
  perStudent,
}: {
  roster: { studentId: string; name: string; picks: number }[];
  perStudent: number;
}) {
  if (roster.length === 0) return <p className="t-body-sm">아직 출석한 학생이 없어요.</p>;
  // 1표만 내도 투표한 것으로 센다 (12/7 교사 요청). 낸 표는 몇 개든 집계에 들어간다
  const voted = roster.filter((row) => row.picks > 0).length;
  // 동점을 줄이려고 3표를 다 쓰도록 독려도 한다: 다 쓴 학생 수를 작게 함께, 1~2표는 은은한 노랑
  const full = roster.filter((row) => row.picks >= perStudent).length;
  const notYet = roster.filter((row) => row.picks === 0);
  const status = (picks: number) => (picks === 0 ? "아직" : `${Math.min(picks, perStudent)}/${perStudent}`);
  return (
    <div className="flex flex-col gap-2 rounded-lg border-2 border-ink px-3 py-3">
      <p className="t-headline">
        투표한 학생 {voted} / 출석 {roster.length}
      </p>
      <p className="t-caption">
        {perStudent}표 다 쓴 학생 {full}명 · 1~{perStudent - 1}표만 낸 학생 {voted - full}명(노랑, 다 쓰면 동점이 줄어요)
      </p>
      {notYet.length > 0 ? (
        <div className="rounded-lg bg-coral/15 px-3 py-2">
          <p className="t-body font-bold">아직 안 한 학생 {notYet.length}명</p>
          <p className="t-body">{notYet.map((row) => `${row.studentId} ${row.name}`).join(" · ")}</p>
        </div>
      ) : (
        <p className="t-body font-bold">출석한 학생이 모두 한 표 이상 냈어요.</p>
      )}
      <ul className="flex flex-wrap gap-1.5">
        {roster.map((row) => (
          <li
            key={row.studentId}
            className={`rounded-full px-2.5 py-1 t-caption ${
              row.picks >= perStudent
                ? "bg-ink text-canvas"
                : row.picks > 0
                  ? "bg-amber-100 dark:bg-amber-900/40"
                  : "border-2 border-coral font-semibold"
            }`}
          >
            {row.studentId} {row.name} · {status(row.picks)}
          </li>
        ))}
      </ul>
    </div>
  );
}
