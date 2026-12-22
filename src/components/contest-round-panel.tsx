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

function usePlayer(onSaved: () => void) {
  const [shown, setShown] = useState<{ id: string; html: string; title: string; overlay: boolean } | null>(null);
  const [notice, setNotice] = useState("");
  const [last, setLast] = useState<{ title: string; score: number } | null>(null);
  const savedRef = useRef(onSaved);
  useEffect(() => {
    savedRef.current = onSaved;
  }, [onSaved]);

  const scorer = (game: Game) => (score: number) => {
    setLast({ title: nameOf(game), score });
    void post({ game: game.id, score }).then(
      () => savedRef.current(),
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
    if (isAppleTouch()) {
      loading.then((loaded) => setShown({ id: game.id, ...loaded, overlay: true }), fail);
      return;
    }
    // 창은 누른 순간 열어야 팝업 차단에 안 걸린다. 코드는 나중에 건넨다
    const stop = launchPlayWindow(loading, { tab: true, onScore: scorer(game) });
    if (stop) return;
    setNotice(POPUP_BLOCKED_NOTICE);
    loading.then((loaded) => setShown({ id: game.id, ...loaded, overlay: false }), fail);
  }

  const onScore = (id: string, games: Game[]) => {
    const game = games.find((g) => g.id === id);
    return game ? scorer(game) : undefined;
  };

  return { play, shown, close: () => setShown(null), notice, last, onScore };
}

function PlayList({ data, reload }: { data: Data; reload: () => void }) {
  const player = usePlayer(reload);
  const [open, setOpen] = useState<string | null>(null);
  const done = data.games.filter((g) => g.myBest !== null).length;

  return (
    <div className="flex flex-col gap-3">
      <div className="card flex flex-col gap-1 border-2 border-ink">
        <p className="t-body">
          게임마다 네 반 전체에서 1~10등이 10~1점을 받아요.
          <br />
          게임이 끝나면 점수가 저절로 올라가요. 안 해 본 게임이 위에 있어요.
          <br />
          휴대폰에서는 게임 화면 밑에 생기는 버튼을 눌러 조작해요.
        </p>
      </div>
      <ClassBoard data={data} />
      <p className="t-body font-semibold" role="status">
        해 본 게임 {done} / {data.games.length} · 내 점수 {data.me.points}점
        {data.me.place ? ` (전체 ${data.me.place}등)` : ""}
      </p>
      {player.last && (
        <p className="rounded bg-lilac px-2 py-1 t-body-sm font-semibold" role="status">
          {player.last.title} 점수 {player.last.score.toLocaleString()}점이 올라갔어요.
        </p>
      )}
      {player.notice && <p className="rounded bg-coral px-2 py-1 t-caption">{player.notice}</p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {data.games.map((game) => (
          <li
            key={game.id}
            className={`flex flex-col gap-2 rounded-lg border-2 p-3 ${game.myBest !== null ? "border-ink bg-canvas" : "border-line bg-canvas"}`}
          >
            <p className="t-body break-words font-semibold">{nameOf(game)}</p>
            {game.intro && <p className="t-body-sm line-clamp-3 break-words">{game.intro}</p>}
            <p className="t-caption">
              {game.myBest === null
                ? "아직 안 해 봤어요"
                : `내 최고 ${game.myBest.toLocaleString()}점${game.myRank ? ` · ${game.myRank}등 (${game.myPoints}점)` : ""}`}
            </p>
            <div className="mt-auto flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => player.play(game)}
                disabled={data.closed}
                className="pill pill-primary t-body-sm disabled:opacity-50"
              >
                ▶ 게임하기
              </button>
              <button
                type="button"
                aria-expanded={open === game.id}
                onClick={() => setOpen(open === game.id ? null : game.id)}
                className="pill pill-secondary t-body-sm"
              >
                순위 보기
              </button>
            </div>
            {open === game.id && (
              <ol className="flex flex-col gap-1">
                {game.top.length === 0 && <li className="t-caption text-muted">아직 기록이 없어요.</li>}
                {game.top.map((row, index) => (
                  <li key={index} className="t-body-sm">
                    {row.rank}등 {row.label} · {row.score.toLocaleString()}점
                  </li>
                ))}
              </ol>
            )}
            {player.shown?.id === game.id && !player.shown.overlay && (
              <div className="flex flex-col gap-2">
                <button type="button" onClick={player.close} className="pill pill-secondary t-body-sm self-start">
                  닫기
                </button>
                <InlinePlayFrame html={player.shown.html} title={player.shown.title} onScore={player.onScore(game.id, data.games)} />
              </div>
            )}
          </li>
        ))}
      </ul>
      {player.shown?.overlay && (
        <Overlay
          html={player.shown.html}
          title={player.shown.title}
          onScore={player.onScore(player.shown.id, data.games)}
          onClose={player.close}
        />
      )}
    </div>
  );
}

/** 아이폰·아이패드: 수업 화면 위에 크게 띄운다 (HtmlPlayer 의 겹친 화면과 같다) */
function Overlay({ html, title, onScore, onClose }: { html: string; title: string; onScore?: (score: number) => void; onClose: () => void }) {
  const [run, setRun] = useState(0);
  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col bg-inverse-canvas">
      <div className="flex h-11 shrink-0 items-center gap-2 bg-canvas px-3">
        <span className="t-body-sm min-w-0 flex-1 truncate font-semibold">{title}</span>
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
