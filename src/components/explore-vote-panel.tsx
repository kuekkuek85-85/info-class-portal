"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { InlinePlayFrame, POPUP_BLOCKED_NOTICE } from "@/components/html-player";
import { launchPlayWindow } from "@/lib/play-launch";
import { usePolled } from "@/lib/use-polled";

/**
 * 모든 게임 해 보기와 투표 (41차, 학생 화면). 12/21 교사 요청으로 고쳐 씀.
 *
 * mode="play"    - 대표 게임이 아닌 게임 전부를 만든 반 탭으로 나눠 보인다. 해 본 게임은 바로 「고르기」로
 *                  투표한다. 개수 제한 없이 좋은 게임은 모두. 누르는 대로 저장한다.
 * mode="vote"    - 결과 보기. 두 반 표를 합친 반별 순위 (10초마다 새로 읽는다).
 * mode="summary" - 정리. 내가 고른 게임을 보여 준다.
 * 만든 사람은 오지 않는다(익명). 게임은 새 탭의 잠긴 칸(sandbox allow-scripts)에서만 돈다. 점수는 기록하지 않는다.
 */

type Game = { id: string; number: number; title: string; intro: string; classNo: number; played: boolean };
type Pick = { id: string; reason: string };
type Result = { id: string; number: number; title: string; classNo: number; votes: number; rank: number; selected: boolean };
type Data = {
  closed: boolean;
  games: Game[];
  picks: Pick[];
  results: Result[] | null;
};

const URL_PATH = "/api/student/explore";

async function post(body: unknown, keepalive = false) {
  const response = await fetch(URL_PATH, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive,
  });
  return response.json();
}

const nameOf = (game: { classNo: number; number: number; title: string }) =>
  `${game.classNo}반 ${game.number}번${game.title ? ` · ${game.title}` : " 게임"}`;

export function ExploreVotePanel({ mode }: { mode: "play" | "vote" | "summary" }) {
  const { data, error, reload } = usePolled<Data>(URL_PATH, mode === "vote" ? 10_000 : undefined);
  if (!data) return <p className="t-body-sm text-muted">{error || "불러오는 중…"}</p>;
  if (mode === "play") return <PlayList data={data} reload={reload} />;
  if (mode === "vote") return <Results data={data} />;
  return <Summary data={data} />;
}

function usePlayer(onPlayed: () => void) {
  const [inline, setInline] = useState<{ id: string; html: string; title: string } | null>(null);
  const [notice, setNotice] = useState("");
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  function play(game: Game) {
    const loading = post({ play: game.id }).then((result) => {
      if (!result?.ok) throw new Error(String(result?.message ?? "게임을 불러오지 못했어요."));
      onPlayed();
      return { html: String(result.html ?? ""), title: nameOf(game) };
    });
    stop.current?.();
    setInline(null);
    // 창은 누른 순간 열어야 팝업 차단에 안 걸린다. 코드는 나중에 건넨다
    stop.current = launchPlayWindow(loading, { tab: true });
    const opened = stop.current !== null;
    setNotice(opened ? "" : POPUP_BLOCKED_NOTICE);
    loading.then(
      (loaded) => {
        if (!opened) setInline({ id: game.id, ...loaded });
      },
      (reason: unknown) => setNotice(reason instanceof Error ? reason.message : "게임을 불러오지 못했어요."),
    );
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

  return { play, frame, notice };
}

/** 고른 게임 저장. 차례대로 한 번에 하나씩 보내 늦게 온 옛 요청이 새 표를 덮지 않게 한다 */
function usePicks(initial: Pick[]) {
  const [picks, setPicks] = useState<Pick[]>(initial);
  const [status, setStatus] = useState("");
  const pending = useRef<Pick[] | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());

  const flush = useCallback((keepalive = false) => {
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    chain.current = chain.current.then(async () => {
      try {
        const result = await post({ picks: next }, keepalive);
        setStatus(result.ok ? "저장했어요." : (result.message ?? "저장하지 못했어요."));
      } catch {
        // 다음 저장 때 다시 보내도록 남겨 둔다
        pending.current ??= next;
        setStatus("연결이 끊겼어요. 한 번 더 눌러 주세요.");
      }
    });
  }, []);

  // 교사가 단계를 넘기면 못 보낸 표까지 보내고 나간다
  useEffect(() => () => flush(true), [flush]);

  function toggle(id: string) {
    const next = picks.some((p) => p.id === id) ? picks.filter((p) => p.id !== id) : [...picks, { id, reason: "" }];
    setPicks(next);
    setStatus("저장 중…");
    pending.current = next;
    flush();
  }

  return { picks, status, toggle };
}

function PlayList({ data, reload }: { data: Data; reload: () => void }) {
  const player = usePlayer(reload);
  const { picks, status, toggle } = usePicks(data.picks);
  const done = data.games.filter((g) => g.played).length;
  const classes = [...new Set(data.games.map((g) => g.classNo))].sort((a, b) => a - b);
  // 첫 탭은 내 차례의 첫 게임이 있는 반. 학생마다 달라서 한 반 탭에만 몰리지 않는다
  const [tab, setTab] = useState<number | null>(null);
  const current = tab ?? data.games[0]?.classNo ?? classes[0];
  const shown = data.games.filter((g) => g.classNo === current);

  return (
    <div className="flex flex-col gap-3">
      <div className="card flex flex-col gap-1 border-2 border-ink">
        <p className="t-body">
          반 탭을 눌러 여러 반의 게임을 골고루 해 봐요.
          <br />
          해 본 게임 중 좋은 게임은 「고르기」를 눌러요. 몇 개든 괜찮아요.
        </p>
      </div>
      <p className="t-body font-semibold" role="status">
        해 본 게임 {done} / {data.games.length} · 고른 게임 {picks.length} <span className="t-caption">{status}</span>
      </p>
      {data.games.length === 0 && <p className="t-body-sm text-muted">아직 게임이 없어요. 선생님께 알려 주세요.</p>}
      {classes.length > 0 && (
        <div role="tablist" aria-label="반" className="flex flex-wrap gap-2">
          {classes.map((classNo) => {
            const inClass = data.games.filter((g) => g.classNo === classNo);
            const playedIn = inClass.filter((g) => g.played).length;
            return (
              <button
                key={classNo}
                type="button"
                role="tab"
                aria-selected={classNo === current}
                onClick={() => setTab(classNo)}
                className={`pill t-body-sm ${classNo === current ? "pill-primary" : "pill-secondary"}`}
              >
                {classNo}반 {playedIn}/{inClass.length}
              </button>
            );
          })}
        </div>
      )}
      {player.notice && <p className="rounded bg-coral px-2 py-1 t-caption">{player.notice}</p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {shown.map((game) => {
          const picked = picks.some((p) => p.id === game.id);
          return (
            <li
              key={game.id}
              className={`flex flex-col gap-2 rounded-lg border-2 p-3 ${picked ? "border-ink bg-lilac" : game.played ? "border-ink bg-canvas" : "border-line bg-canvas"}`}
            >
              <p className="t-body break-words font-semibold">{nameOf(game)}</p>
              {game.intro && <p className="t-body-sm line-clamp-3 break-words">{game.intro}</p>}
              <div className="mt-auto flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => player.play(game)} disabled={data.closed} className="pill pill-secondary t-body-sm disabled:opacity-50">
                  ▶ 게임하기
                </button>
                <button
                  type="button"
                  aria-pressed={picked}
                  disabled={data.closed || (!game.played && !picked)}
                  onClick={() => toggle(game.id)}
                  className={`pill t-body-sm disabled:opacity-50 ${picked ? "pill-primary" : "pill-secondary"}`}
                >
                  {picked ? "✓ 골랐어요" : "고르기"}
                </button>
                {!game.played && <span className="t-caption text-muted">해 보면 고를 수 있어요</span>}
              </div>
              {player.frame(game.id)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Results({ data }: { data: Data }) {
  const rows = data.results ?? [];
  const classes = [...new Set(rows.map((r) => r.classNo))].sort((a, b) => a - b);
  const [tab, setTab] = useState<number | null>(null);
  const current = tab ?? classes[0];
  const shown = rows.filter((r) => r.classNo === current).sort((a, b) => a.rank - b.rank);
  const mine = new Set(data.picks.map((p) => p.id));

  if (!data.results) return <p className="t-body-sm text-muted">결과를 모으는 중이에요. 잠시만 기다려요.</p>;
  return (
    <div className="flex flex-col gap-3">
      <div className="card flex flex-col gap-1 border-2 border-ink">
        <p className="t-body">
          1-2와 1-3이 고른 표를 합친 결과예요.
          <br />
          색칠된 게임이 다음 시간에 네 반이 함께 할 후보예요.
        </p>
      </div>
      <div role="tablist" aria-label="반" className="flex flex-wrap gap-2">
        {classes.map((classNo) => (
          <button
            key={classNo}
            type="button"
            role="tab"
            aria-selected={classNo === current}
            onClick={() => setTab(classNo)}
            className={`pill t-body-sm ${classNo === current ? "pill-primary" : "pill-secondary"}`}
          >
            {classNo}반 게임
          </button>
        ))}
      </div>
      <ol className="flex flex-col gap-1">
        {shown.map((row) => (
          <li
            key={row.id}
            className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 px-3 py-2 ${row.selected ? "border-ink bg-lilac" : "border-line bg-canvas"}`}
          >
            <span className="t-body min-w-0 break-words">
              <b>{row.votes > 0 ? `${row.rank}위` : "-"}</b> {nameOf(row)}
              {mine.has(row.id) && <span className="t-caption font-semibold"> · 내가 고름</span>}
            </span>
            <span className="t-body font-semibold">{row.votes}표</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Summary({ data }: { data: Data }) {
  const byId = new Map(data.games.map((g) => [g.id, g]));
  const mine = data.picks.flatMap((p) => byId.get(p.id) ?? []);
  return (
    <div className="card flex flex-col gap-2 border-2 border-ink">
      <p className="t-subhead">
        오늘 {data.games.filter((g) => g.played).length}개를 해 보고 {mine.length}개를 골랐어요.
      </p>
      <ul className="flex flex-col gap-1">
        {mine.map((game) => (
          <li key={game.id} className="t-body break-words">
            <b>{nameOf(game)}</b>
          </li>
        ))}
      </ul>
      <p className="t-body-sm">1-2와 1-3의 표를 합쳐 다음 시간에 네 반이 함께 할 게임을 뽑아요.</p>
    </div>
  );
}
