"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { InlinePlayFrame, POPUP_BLOCKED_NOTICE } from "@/components/html-player";
import { launchPlayWindow } from "@/lib/play-launch";
import { usePolled } from "@/lib/use-polled";

/**
 * 모든 게임 해 보기와 투표 (41차, 학생 화면).
 *
 * mode="play"    - 대표 게임이 아닌 게임 전부를 만든 반 탭으로 나눠 보이고 골라서 해 본다 (12/21 교사).
 * mode="vote"    - 해 본 게임에만 최대 3표와 이유 한 줄. 고르거나 쓰는 대로 저장한다(단추를 안 눌러 표가 사라지지 않게).
 * mode="summary" - 정리. 내가 낸 표를 보여 준다. 아직 안 냈으면 여기서도 투표할 수 있다.
 * 만든 사람은 오지 않는다(익명). 게임은 새 탭의 잠긴 칸(sandbox allow-scripts)에서만 돈다. 점수는 기록하지 않는다.
 */

type Game = { id: string; number: number; title: string; intro: string; classNo: number; played: boolean };
type Pick = { id: string; reason: string };
type Data = {
  votesPerStudent: number;
  reasonMaxLength: number;
  closed: boolean;
  games: Game[];
  hasMore: boolean;
  picks: Pick[];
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

const nameOf = (game: Game) => `${game.classNo}반 ${game.number}번${game.title ? ` · ${game.title}` : " 게임"}`;

export function ExploreVotePanel({ mode }: { mode: "play" | "vote" | "summary" }) {
  const { data, error, reload } = usePolled<Data>(URL_PATH);
  if (!data) return <p className="t-body-sm text-muted">{error || "불러오는 중…"}</p>;
  if (mode === "play") return <PlayList data={data} reload={reload} />;
  if (mode === "summary" && data.picks.length > 0) return <Summary data={data} />;
  return <VoteList data={data} reload={reload} late={mode === "summary"} />;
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

function PlayList({ data, reload }: { data: Data; reload: () => void }) {
  const player = usePlayer(reload);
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
          <br />해 본 게임에만 투표할 수 있어요.
        </p>
      </div>
      <p className="t-body font-semibold" role="status">
        해 본 게임 {done} / {data.games.length}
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
        {shown.map((game) => (
          <li
            key={game.id}
            className={`flex flex-col gap-2 rounded-lg border-2 p-3 ${game.played ? "border-ink bg-lilac" : "border-line bg-canvas"}`}
          >
            <p className="t-body break-words font-semibold">{nameOf(game)}</p>
            {game.intro && <p className="t-body-sm line-clamp-3 break-words">{game.intro}</p>}
            <div className="mt-auto flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => player.play(game)} disabled={data.closed} className="pill pill-primary t-body-sm disabled:opacity-50">
                ▶ 게임하기
              </button>
              {game.played && <span className="t-caption font-semibold">✓ 해 봤어요</span>}
            </div>
            {player.frame(game.id)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function VoteList({ data, reload, late }: { data: Data; reload: () => void; late: boolean }) {
  const player = usePlayer(() => undefined);
  const [picks, setPicks] = useState<Pick[]>(data.picks);
  const [status, setStatus] = useState("");
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef<Pick[] | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());

  // 저장은 차례대로 한 번에 하나씩. 늦게 온 옛 요청이 새 표를 덮지 않게
  const flush = useCallback((keepalive = false) => {
    window.clearTimeout(timer.current);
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

  // 교사가 단계를 넘기면 쓰던 이유까지 보내고 나간다
  useEffect(() => () => flush(true), [flush]);

  function change(next: Pick[], delay: number) {
    setPicks(next);
    setStatus("저장 중…");
    pending.current = next;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => flush(), delay);
  }

  const played = data.games.filter((g) => g.played);
  const full = picks.length >= data.votesPerStudent;

  if (data.closed) return <p className="t-body font-semibold">투표가 끝났어요.</p>;
  if (played.length === 0) {
    return (
      <div className="card flex flex-col gap-2">
        <p className="t-body">해 본 게임이 없어서 투표할 게임이 없어요.</p>
        <button type="button" onClick={reload} className="pill pill-secondary t-body-sm self-start">
          새로고침
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="card flex flex-col gap-1 border-2 border-ink">
        <p className="t-body">
          {late && (
            <>
              아직 투표하지 않았어요. 지금 골라도 돼요.
              <br />
            </>
          )}
          해 본 게임 중에서 {data.votesPerStudent}개까지 고르고, 이유를 한 줄 써요.
          <br />
          누가 골랐는지는 친구들에게 보이지 않아요.
        </p>
      </div>
      <p className="t-body font-semibold" role="status">
        {picks.length}표 골랐어요 (최대 {data.votesPerStudent}표) <span className="t-caption">{status}</span>
      </p>
      {player.notice && <p className="rounded bg-coral px-2 py-1 t-caption">{player.notice}</p>}
      <ul className="flex flex-col gap-2">
        {played.map((game) => {
          const pick = picks.find((p) => p.id === game.id);
          return (
            <li
              key={game.id}
              className={`flex flex-col gap-2 rounded-lg border-2 p-3 ${pick ? "border-ink bg-lilac" : "border-line bg-canvas"}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="t-body min-w-0 break-words font-semibold">{nameOf(game)}</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => player.play(game)} className="pill pill-secondary t-body-sm">
                    ▶ 다시 하기
                  </button>
                  <button
                    type="button"
                    aria-pressed={Boolean(pick)}
                    disabled={!pick && full}
                    onClick={() =>
                      change(pick ? picks.filter((p) => p.id !== game.id) : [...picks, { id: game.id, reason: "" }], 0)
                    }
                    className={`pill t-body-sm disabled:opacity-50 ${pick ? "pill-primary" : "pill-secondary"}`}
                  >
                    {pick ? "✓ 골랐어요" : "고르기"}
                  </button>
                </div>
              </div>
              {pick && (
                <input
                  type="text"
                  value={pick.reason}
                  maxLength={data.reasonMaxLength}
                  aria-label={`${nameOf(game)} 고른 이유`}
                  placeholder="고른 이유를 한 줄로 써요"
                  onChange={(event) =>
                    change(picks.map((p) => (p.id === game.id ? { ...p, reason: event.target.value } : p)), 900)
                  }
                  onBlur={() => flush()}
                  className="w-full rounded-lg border-2 border-line bg-canvas px-3 py-2 t-body"
                />
              )}
              {player.frame(game.id)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Summary({ data }: { data: Data }) {
  const byId = new Map(data.games.map((g) => [g.id, g]));
  return (
    <div className="card flex flex-col gap-2 border-2 border-ink">
      <p className="t-subhead">
        오늘 {data.games.filter((g) => g.played).length}개를 해 보고 {data.picks.length}표를 냈어요.
      </p>
      <ul className="flex flex-col gap-1">
        {data.picks.map((pick) => {
          const game = byId.get(pick.id);
          return game ? (
            <li key={pick.id} className="t-body break-words">
              <b>{nameOf(game)}</b>
              {pick.reason && ` - ${pick.reason}`}
            </li>
          ) : null;
        })}
      </ul>
      <p className="t-body-sm">1-2와 1-3의 표를 합쳐 다음에 함께 할 게임을 뽑아요.</p>
    </div>
  );
}
