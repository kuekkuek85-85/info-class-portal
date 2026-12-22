"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { InlinePlayFrame, POPUP_BLOCKED_NOTICE } from "@/components/html-player";
import { isAppleTouch, launchPlayWindow } from "@/lib/play-launch";
import { usePolled } from "@/lib/use-polled";

/**
 * 2차 반대항전 (42차, 학생 화면).
 *
 * mode="play"   - 뽑힌 게임 목록(안 해 본 게임 먼저)과 반 순위. 게임이 끝나면 점수가 저절로 올라간다.
 * mode="result" - 반 순위와 내 점수, 내가 점수를 받은 게임.
 * 게임은 잠긴 칸(sandbox allow-scripts)에서만 돈다. 안드로이드는 새 탭, 아이폰은 이 화면 위에 크게 띄운다
 * (아이폰은 새 탭이 앞으로 오면 수업 탭이 멈춘다, play-launch.ts).
 */

type Game = {
  id: string;
  number: number;
  title: string;
  intro: string;
  myBest: number | null;
  myRank: number | null;
  myPoints: number;
  players: number;
  top: { rank: number; label: string; score: number }[];
};
type Data = {
  closed: boolean;
  games: Game[];
  classes: { classNo: number; points: number; players: number }[];
  me: { classNo: number; points: number; place: number | null };
};

const URL_PATH = "/api/student/contest-round";

async function post(body: unknown) {
  const response = await fetch(URL_PATH, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  });
  return response.json();
}

const nameOf = (game: { number: number; title: string }) => `${game.number}번${game.title ? ` · ${game.title}` : " 게임"}`;

export function ContestRoundPanel({ mode }: { mode: "play" | "result" }) {
  const { data, error, reload } = usePolled<Data>(URL_PATH, 10_000);
  if (!data) return <p className="t-body-sm text-muted">{error || "불러오는 중…"}</p>;
  if (mode === "play") return <PlayList data={data} reload={reload} />;
  return <Result data={data} />;
}

function ClassBoard({ data }: { data: Data }) {
  return (
    <div className="card flex flex-col gap-1 border-2 border-ink">
      <p className="t-subhead">반 순위</p>
      <ol className="flex flex-col gap-1">
        {data.classes.map((row, index) => (
          <li
            key={row.classNo}
            className={`flex items-center justify-between rounded-lg px-3 py-1 ${row.classNo === data.me.classNo ? "bg-lilac font-semibold" : "bg-canvas"}`}
          >
            <span className="t-body">
              {index + 1}위 · 1-{row.classNo}
            </span>
            <span className="t-body">{row.points}점</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/*
 * 12/22 교사 요청 "대표 후보게임 때처럼 각 게임에서 기록을 쌓는 형태로": 1차(39·40차 게임 보기 창)와 같이
 * 게임마다 창을 열어 그 안에서 실행하고, 같은 창에 「점수 전송 확인」, 내 최고 기록, 이 게임 순위 TOP 5,
 * 내 순위가 판마다 쌓여 보이게 한다. 저장은 판마다 보낸다(서버가 더 클 때만 최고 기록을 바꾸고 판 수를 센다).
 */
function usePlayer(onSaved: () => void) {
  const [shown, setShown] = useState<{ id: string; html: string; title: string; overlay: boolean } | null>(null);
  const [notice, setNotice] = useState("");
  const [last, setLast] = useState<{ id: string; score: number } | null>(null);
  /** 저장 응답으로 받은 내 최고 기록 (순위 집계가 잠시 늦어도 창에는 바로 보인다) */
  const [bests, setBests] = useState<Record<string, number>>({});
  const savedRef = useRef(onSaved);
  const stopRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    savedRef.current = onSaved;
  }, [onSaved]);
  useEffect(() => () => stopRef.current?.(), []);

  const scorer = (game: Game) => (score: number) => {
    setLast({ id: game.id, score });
    void post({ game: game.id, score }).then(
      (result) => {
        const best = Number(result?.best);
        if (result?.ok && Number.isFinite(best)) {
          setBests((prev) => ({ ...prev, [game.id]: Math.max(prev[game.id] ?? 0, best) }));
        }
        savedRef.current();
      },
      () => setNotice("점수를 보내지 못했어요. 한 판 더 해 주세요."),
    );
  };

  function play(game: Game) {
    const loading = post({ play: game.id }).then((result) => {
      if (!result?.ok) throw new Error(String(result?.message ?? "게임을 불러오지 못했어요."));
      return { html: String(result.html ?? ""), title: String(result.title ?? nameOf(game)) };
    });
    const fail = (reason: unknown) => setNotice(reason instanceof Error ? reason.message : "게임을 불러오지 못했어요.");
    setShown(null);
    setNotice("");
    // 새 탭은 이름이 같은 창 하나를 다시 쓰므로, 앞 게임 점수가 다른 게임으로 가지 않게 앞의 듣기를 끈다
    stopRef.current?.();
    stopRef.current = null;
    if (isAppleTouch()) {
      loading.then((loaded) => setShown({ id: game.id, ...loaded, overlay: true }), fail);
      return;
    }
    // 창은 누른 순간 열어야 팝업 차단에 안 걸린다. 코드는 나중에 건넨다
    const stop = launchPlayWindow(loading, { tab: true, onScore: scorer(game) });
    if (stop) {
      stopRef.current = stop;
      return;
    }
    setNotice(POPUP_BLOCKED_NOTICE);
    loading.then((loaded) => setShown({ id: game.id, ...loaded, overlay: false }), fail);
  }

  const onScore = (id: string, games: Game[]) => {
    const game = games.find((g) => g.id === id);
    return game ? scorer(game) : undefined;
  };

  return { play, shown, close: () => setShown(null), notice, last, bests, onScore };
}

type Player = ReturnType<typeof usePlayer>;

function PlayList({ data, reload }: { data: Data; reload: () => void }) {
  const player = usePlayer(reload);
  const [open, setOpen] = useState<string | null>(null);
  const done = data.games.filter((g) => g.myBest !== null).length;
  const opened = data.games.find((g) => g.id === open) ?? null;

  return (
    <div className="flex flex-col gap-3">
      <div className="card flex flex-col gap-1 border-2 border-ink">
        <p className="t-body">
          게임마다 네 반 전체에서 1~10등이 10~1점을 받아요.
          <br />
          게임 창을 열고 ▶ 게임하기. 끝나면 점수가 저절로 쌓여요.
          <br />
          휴대폰에서는 게임 화면 밑에 생기는 버튼을 눌러 조작해요.
        </p>
      </div>
      <ClassBoard data={data} />
      <p className="t-body font-semibold" role="status">
        해 본 게임 {done} / {data.games.length} · 내 점수 {data.me.points}점
        {data.me.place ? ` (전체 ${data.me.place}등)` : ""}
      </p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {data.games.map((game) => {
          const best = bestOf(game, player);
          return (
            <li
              key={game.id}
              className={`flex flex-col gap-2 rounded-lg border-2 p-3 ${best !== null ? "border-ink bg-canvas" : "border-line bg-canvas"}`}
            >
              <p className="t-body break-words font-semibold">{nameOf(game)}</p>
              {game.intro && <p className="t-body-sm line-clamp-3 break-words">{game.intro}</p>}
              <p className="t-caption">
                {best === null
                  ? "아직 안 해 봤어요"
                  : `내 최고 ${best.toLocaleString()}점${game.myRank ? ` · ${game.myRank}등 (${game.myPoints}점)` : ""}`}
              </p>
              <button
                type="button"
                onClick={() => setOpen(game.id)}
                className="pill pill-primary t-body-sm mt-auto self-start"
              >
                ▶ 게임 창 열기
              </button>
            </li>
          );
        })}
      </ul>
      {opened && (
        <GameWindow game={opened} games={data.games} closed={data.closed} player={player} onClose={() => setOpen(null)} />
      )}
      {player.shown?.overlay && (
        <Overlay
          html={player.shown.html}
          title={player.shown.title}
          score={player.last?.id === player.shown.id ? player.last.score : null}
          onScore={player.onScore(player.shown.id, data.games)}
          onClose={player.close}
        />
      )}
    </div>
  );
}

function bestOf(game: Game, player: Player): number | null {
  const values = [game.myBest, player.bests[game.id]].filter((v): v is number => typeof v === "number");
  return values.length ? Math.max(...values) : null;
}

/** 1차 「게임 보기」 창과 같은 꼴: 게임 실행 + 이 게임 내 기록 + 이 게임 순위 */
function GameWindow({
  game,
  games,
  closed,
  player,
  onClose,
}: {
  game: Game;
  games: Game[];
  closed: boolean;
  player: Player;
  onClose: () => void;
}) {
  const best = bestOf(game, player);
  const score = player.last?.id === game.id ? player.last.score : null;
  const inline = player.shown?.id === game.id && !player.shown.overlay ? player.shown : null;
  const close = () => {
    if (inline) player.close();
    onClose();
  };
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-lg bg-canvas p-5 sm:rounded-lg">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="t-headline min-w-0 break-words">{nameOf(game)}</h3>
          <button type="button" onClick={close} className="pill pill-secondary t-body-sm shrink-0">
            닫기
          </button>
        </div>
        <div className="flex flex-col gap-3">
          {game.intro && <p className="t-body break-words">{game.intro}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => player.play(game)}
              disabled={closed}
              className="pill pill-primary t-body-sm disabled:opacity-50"
            >
              ▶ 게임하기
            </button>
          </div>
          <p className="t-caption font-semibold">게임이 끝나면 점수가 저절로 올라가요. 게임 후 이 탭으로 돌아와요.</p>
          {player.notice && <p className="rounded bg-coral px-2 py-1 t-caption">{player.notice}</p>}
          {score !== null && (
            <p className="t-body-sm font-semibold" role="status">
              점수 전송 확인: {score.toLocaleString()}점
            </p>
          )}
          {inline && (
            <div className="flex flex-col gap-2">
              <InlinePlayFrame html={inline.html} title={inline.title} onScore={player.onScore(game.id, games)} />
              <button type="button" onClick={player.close} className="pill pill-secondary t-body-sm self-start">
                ■ 멈추기
              </button>
            </div>
          )}
          <p className={`rounded-lg px-3 py-2 t-body-sm font-semibold ${best === null ? "bg-coral" : "bg-mint"}`}>
            {best === null
              ? "이 게임은 아직 점수가 안 와요. 끝까지 하면 점수가 저절로 저장돼요."
              : `내 최고 기록: ${best.toLocaleString()}점 (자동 저장돼요)`}
          </p>
          <div className="flex flex-col gap-1 rounded-lg border-2 border-ink bg-surface px-3 py-2">
            <p className="t-body-sm font-bold">🏆 이 게임 순위 TOP 5</p>
            {game.top.length === 0 ? (
              <p className="t-body-sm">아직 기록이 없어요.</p>
            ) : (
              <ol className="flex flex-col gap-0.5">
                {game.top.map((row, index) => (
                  <li key={index} className="t-body-sm">
                    <b>{row.rank}위</b> · {row.label} · {row.score.toLocaleString()}점
                  </li>
                ))}
              </ol>
            )}
            <p className="t-caption">점수가 같으면 먼저 낸 사람이 앞서요. 순위는 잠시 뒤에 바뀌어요.</p>
            <p className="t-caption font-semibold">
              {game.myRank
                ? `내 순위: ${game.myRank}위 / ${game.players}명${game.myPoints > 0 ? ` (${game.myPoints}점 받는 중)` : ""}`
                : "내 순위: 아직 기록이 없어요"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 아이폰·아이패드: 수업 화면 위에 크게 띄운다 (HtmlPlayer 의 겹친 화면과 같다) */
function Overlay({
  html,
  title,
  score,
  onScore,
  onClose,
}: {
  html: string;
  title: string;
  score: number | null;
  onScore?: (score: number) => void;
  onClose: () => void;
}) {
  const [run, setRun] = useState(0);
  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col bg-inverse-canvas">
      <div className="flex h-11 shrink-0 items-center gap-2 bg-canvas px-3">
        <span className="t-body-sm min-w-0 flex-1 truncate font-semibold">{title}</span>
        {score !== null && (
          <span className="t-caption shrink-0 rounded-full bg-lilac px-2 py-1 font-semibold" role="status">
            {score.toLocaleString()}점
          </span>
        )}
        <button type="button" onClick={() => setRun((n) => n + 1)} className="pill pill-secondary t-caption shrink-0">
          ↻ 다시
        </button>
        <button type="button" onClick={onClose} className="pill pill-primary t-caption shrink-0">
          닫기
        </button>
      </div>
      <InlinePlayFrame key={run} html={html} title={title} onScore={onScore} className="min-h-0 w-full flex-1 border-0 bg-white" />
    </div>,
    document.body,
  );
}

function Result({ data }: { data: Data }) {
  const scored = data.games.filter((g) => g.myPoints > 0).sort((a, b) => b.myPoints - a.myPoints);
  return (
    <div className="flex flex-col gap-3">
      <ClassBoard data={data} />
      <div className="card flex flex-col gap-2 border-2 border-ink">
        <p className="t-subhead">
          내 점수 {data.me.points}점{data.me.place ? ` · 전체 ${data.me.place}등` : ""}
        </p>
        <p className="t-body-sm">
          {scored.length > 0 ? `${scored.length}개 게임에서 10등 안에 들었어요.` : "10등 안에 든 게임이 아직 없어요."}
        </p>
        <ul className="flex flex-col gap-1">
          {scored.map((game) => (
            <li key={game.id} className="t-body-sm break-words">
              <b>{nameOf(game)}</b> {game.myRank}등 · {game.myPoints}점
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
