"use client";

import { useEffect, useRef, useState } from "react";

import { InlinePlayFrame, POPUP_BLOCKED_NOTICE } from "@/components/html-player";
import { rankLabel } from "@/lib/game-vote";
import { launchPlayWindow } from "@/lib/play-launch";
import { usePolled } from "@/lib/use-polled";

/**
 * 우리 반 대표 후보 투표·발표 (37차, 학생 화면).
 *
 * mode="vote"   - 반 친구 게임을 익명(이름 또는 「게임 N」)으로, 학생마다 섞인 차례로 보여 준다.
 *                 「해 보기」는 /play 새 창(막히면 이 칸 안의 같은 잠긴 칸), 표는 「투표하기」로 저장.
 * mode="result" - 교사가 정한 대표 후보. 후보 게임만 만든 사람을 축하하며 공개한다.
 * 상태는 서버(gameVotes)에 있고 answers 에 남기지 않는다.
 */

type VoteData = {
  criterion: string;
  votesPerStudent: number;
  topN: number;
  games: { id: string; title: string; mine: boolean }[];
  myPicks: string[];
  closed: boolean;
  result: { id: string; rank: number; joint: boolean; votes: number; title: string; author: string; playable: boolean }[] | null;
};

function usePlayer() {
  const [inline, setInline] = useState<{ id: string; html: string; title: string } | null>(null);
  const [notice, setNotice] = useState("");
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  function play(id: string, title: string) {
    const game = fetch(`/api/student/vote?play=${encodeURIComponent(id)}`)
      .then((response) => response.json())
      .then((result) => ({ html: String(result?.html ?? ""), title: String(result?.title ?? title) }));
    stop.current?.();
    stop.current = launchPlayWindow(game);
    setInline(null);
    if (stop.current) {
      setNotice("");
      return;
    }
    setNotice(POPUP_BLOCKED_NOTICE);
    void game.then(
      (loaded) => (loaded.html.trim() ? setInline({ id, ...loaded }) : setNotice("게임을 불러오지 못했어요.")),
      () => setNotice("게임을 불러오지 못했어요."),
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

export function GameVotePanel({ mode }: { mode: "vote" | "result" }) {
  // 발표 단계는 교사가 후보를 정할 때까지 기다리므로 가끔 다시 묻는다. 투표 단계는 열 때 한 번
  const { data, error, reload } = usePolled<VoteData>("/api/student/vote", mode === "result" ? 10_000 : undefined);
  const [picks, setPicks] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const player = usePlayer();

  if (!data) return <p className="t-body-sm text-muted">{error || "불러오는 중…"}</p>;

  if (mode === "result") {
    if (!data.result) {
      return (
        <div className="card flex flex-col gap-2">
          <p className="t-body">선생님이 결과를 발표하면 여기에 우리 반 대표 후보가 떠요.</p>
          <button type="button" onClick={reload} className="pill pill-secondary t-body-sm self-start">
            새로고침
          </button>
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-3">
        <p className="t-headline">🎉 우리 반 대표 후보 {data.result.length}개</p>
        <p className="t-body-sm">
          {data.result.some((row) => row.joint) && "같은 표를 받은 게임은 공동 등수로 함께 뽑혔어요. "}만든 친구들에게 박수!
        </p>
        <p className="t-body-sm text-muted">
          뽑힌 게임은 반대항 게임대회의 대표 후보예요. 선생님이 대회용으로 올려 시험해 보고, 오류가 있으면 대회에 못 나갈 수도 있어요.
        </p>
        {player.notice && <p className="t-caption text-coral">{player.notice}</p>}
        <ol className="flex flex-col gap-2">
          {data.result.map((row) => (
            <li key={row.id} className="card flex flex-col gap-2 border-2 border-ink">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="t-subhead">
                    {row.rank === 1 ? "🏆" : "🏅"} {rankLabel(row.rank, row.joint)} · {row.title}
                  </p>
                  <p className="t-body-sm font-semibold">만든 사람: {row.author} · {row.votes}표</p>
                </div>
                {row.playable && (
                  <button type="button" onClick={() => player.play(row.id, row.title)} className="pill pill-primary t-body-sm">
                    ▶ 해 보기
                  </button>
                )}
              </div>
              {player.frame(row.id)}
            </li>
          ))}
        </ol>
      </div>
    );
  }

  const chosen = picks ?? data.myPicks;
  const toggle = (id: string) => {
    setMessage("");
    setPicks(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  };
  const full = chosen.length >= data.votesPerStudent;
  const changed = picks !== null && [...picks].sort().join() !== [...data.myPicks].sort().join();

  async function save() {
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/student/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ picks: chosen }),
      });
      const result = await response.json();
      if (!result.ok) {
        setMessage(result.message ?? "저장하지 못했어요.");
        return;
      }
      setPicks(null);
      reload();
      setMessage(chosen.length === 0 ? "투표를 비웠어요." : `${chosen.length}표를 냈어요. 끝나기 전까지 바꿀 수 있어요.`);
    } catch {
      setMessage("연결이 끊겼어요. 다시 눌러 주세요.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="card flex flex-col gap-1 border-2 border-ink">
        <p className="t-subhead">{data.criterion}</p>
        <p className="t-body-sm">
          1표만 골라도 돼요. {data.votesPerStudent}표를 다 쓰면 동점이 줄어요.
          <br />
          같은 게임에 두 번, 내 게임에는 투표할 수 없어요.
          <br />
          누가 만들었는지, 누가 투표했는지는 친구들에게 보이지 않아요.
        </p>
      </div>

      {data.closed ? (
        <p className="t-body font-semibold">투표가 끝났어요. 다음 단계에서 결과를 확인해요.</p>
      ) : (
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg bg-canvas py-2">
          <span className="t-body font-semibold">
            {chosen.length}표 골랐어요 (최대 {data.votesPerStudent}표)
          </span>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving || !changed}
            className="pill pill-primary t-body-sm disabled:opacity-50"
          >
            {saving ? "저장 중…" : "투표하기"}
          </button>
          {message && <span className="t-caption">{message}</span>}
        </div>
      )}

      {player.notice && <p className="t-caption text-coral">{player.notice}</p>}
      {data.games.length === 0 && <p className="t-body-sm text-muted">아직 게임을 낸 친구가 없어요.</p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {data.games.map((game) => {
          const on = chosen.includes(game.id);
          return (
            <li
              key={game.id}
              className={`flex flex-col gap-2 rounded-lg border-2 p-3 ${on ? "border-ink bg-lilac" : "border-line bg-canvas"}`}
            >
              <p className="t-body font-semibold">
                {game.title}
                {game.mine && <span className="t-caption"> (내 게임)</span>}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => player.play(game.id, game.title)} className="pill pill-secondary t-body-sm">
                  ▶ 해 보기
                </button>
                {!game.mine && !data.closed && (
                  <button
                    type="button"
                    onClick={() => toggle(game.id)}
                    disabled={!on && full}
                    aria-pressed={on}
                    className={`pill t-body-sm disabled:opacity-50 ${on ? "pill-primary" : "pill-secondary"}`}
                  >
                    {on ? "✓ 골랐어요" : "고르기"}
                  </button>
                )}
              </div>
              {player.frame(game.id)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
