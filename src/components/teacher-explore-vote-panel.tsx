"use client";

import { useEffect, useRef, useState } from "react";

import { InlinePlayFrame, POPUP_BLOCKED_NOTICE } from "@/components/html-player";
import { rankLabel } from "@/lib/game-vote";
import { launchPlayWindow } from "@/lib/play-launch";
import type { ExploreRow } from "@/lib/explore-vote";
import type { ExploreVoteSettings } from "@/lib/types";
import { usePolled } from "@/lib/use-polled";

/**
 * 모든 게임 해 보기와 투표 - 교사 패널 (41차). 만든 사람(학번·이름)과 이유는 여기서만 보인다.
 *
 * 같은 투표 묶음을 쓰는 수업(1-2, 1-3)의 표가 합쳐져 나온다. 뽑는 수·묶는 방법·정렬은 바꾸는 즉시 저장되고
 * 두 수업 화면에 같이 적용된다. 「빼기」한 게임은 학생 목록에서 사라지고 등수에서도 빠진다(되돌릴 수 있다).
 */

type GameRow = ExploreRow & { studentId: string; author: string; number: number; title: string; reasons: string[] };
type Data = {
  settings: ExploreVoteSettings;
  voterClasses: number[];
  votesPerStudent: number;
  voterCount: number;
  roster: { studentId: string; name: string; played: number; picks: number }[];
  games: GameRow[];
};

export function TeacherExploreVotePanel({ sessionId }: { sessionId: string }) {
  const { data, error, reload } = usePolled<Data>(`/api/teacher/explore?sessionId=${sessionId}`, 15_000);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [inline, setInline] = useState<{ id: string; html: string; title: string } | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  async function save(settings: Partial<ExploreVoteSettings>) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/teacher/explore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, settings }),
      });
      const result = await response.json();
      setMessage(result.ok ? "저장했어요." : (result.message ?? "저장하지 못했어요."));
      reload();
    } catch {
      setMessage("연결이 끊겼어요. 다시 눌러 주세요.");
    } finally {
      setBusy(false);
    }
  }

  function play(row: GameRow) {
    const title = `${row.studentId} ${row.title || `게임 ${row.number}`}`;
    const loading = fetch(`/api/teacher/explore?sessionId=${sessionId}&play=${encodeURIComponent(row.id)}`)
      .then((response) => response.json())
      .then((result) => ({ html: String(result?.html ?? ""), title }));
    stop.current?.();
    setInline(null);
    stop.current = launchPlayWindow(loading, { tab: true });
    if (stop.current) return;
    setMessage(POPUP_BLOCKED_NOTICE);
    void loading.then(
      (loaded) => setInline({ id: row.id, ...loaded }),
      () => setMessage("게임을 불러오지 못했어요."),
    );
  }

  if (!data) {
    return (
      <section className="card">
        <p className="t-body-sm">모든 게임 투표: {error || "불러오는 중…"}</p>
      </section>
    );
  }

  const { settings } = data;
  const groups: { label: string; rows: GameRow[] }[] =
    settings.groupBy === "class"
      ? [...new Set(data.games.map((g) => g.classNo))].map((classNo) => ({
          label: `1-${classNo} 학생이 만든 게임`,
          rows: data.games.filter((g) => g.classNo === classNo),
        }))
      : [{ label: "전체 게임", rows: data.games }];
  const selected = data.games.filter((g) => g.selected).length;
  const voted = data.roster.filter((r) => r.picks > 0).length;
  const target = settings.groupBy === "class" ? settings.topPerClass : settings.topTotal;

  return (
    <section className="card flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="t-body font-bold">
          모든 게임 투표 · {data.voterClasses.map((c) => `1-${c}`).join(" + ")} 합산 · 투표 {data.voterCount}명 · 뽑힌 게임 {selected}편
        </h2>
        <button type="button" onClick={reload} className="pill pill-secondary t-body-sm">
          새로고침
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 t-body-sm">
        <label className="flex items-center gap-1">
          묶는 방법
          <select
            value={settings.groupBy}
            disabled={busy}
            onChange={(e) => void save({ groupBy: e.target.value as ExploreVoteSettings["groupBy"] })}
            className="rounded border border-line bg-canvas px-2 py-1"
          >
            <option value="class">만든 반마다</option>
            <option value="all">네 반 전체</option>
          </select>
        </label>
        <label className="flex items-center gap-1">
          {settings.groupBy === "class" ? "반마다" : "모두"}
          <select
            value={target}
            disabled={busy}
            onChange={(e) =>
              void save(settings.groupBy === "class" ? { topPerClass: Number(e.target.value) } : { topTotal: Number(e.target.value) })
            }
            className="rounded border border-line bg-canvas px-2 py-1"
          >
            {[...new Set([target, ...(settings.groupBy === "class" ? [3, 4, 5, 6, 7, 8] : [10, 15, 20, 25, 30])])]
              .sort((a, b) => a - b)
              .map((n) => (
                <option key={n} value={n}>
                  {n}편
                </option>
              ))}
          </select>
        </label>
        <label className="flex items-center gap-1">
          정렬
          <select
            value={settings.sortBy}
            disabled={busy}
            onChange={(e) => void save({ sortBy: e.target.value as ExploreVoteSettings["sortBy"] })}
            className="rounded border border-line bg-canvas px-2 py-1"
          >
            <option value="votes">득표수 (같으면 득표율)</option>
            <option value="rate">득표율 (같으면 득표수)</option>
          </select>
        </label>
        {message && <span className="t-caption">{message}</span>}
      </div>
      <p className="t-caption">
        득표율은 해 본 사람 가운데 표를 준 비율이에요. 득표수와 득표율이 모두 같으면 공동 등수로 함께 뽑혀요. 0표는 뽑지 않아요.
      </p>

      <div className="rounded-lg border-2 border-ink px-3 py-2">
        <p className="t-body font-bold">
          이 수업: 투표한 학생 {voted} / 출석 {data.roster.length}
        </p>
        <ul className="mt-1 flex flex-wrap gap-1.5">
          {data.roster.map((r) => (
            <li
              key={r.studentId}
              className={`rounded-full px-2.5 py-1 t-caption ${r.picks > 0 ? "bg-ink text-canvas" : "border-2 border-coral font-semibold"}`}
            >
              {r.studentId} {r.name} · 해 봄 {r.played} · {r.picks > 0 ? `${r.picks}표` : "투표 전"}
            </li>
          ))}
        </ul>
      </div>

      <label className="flex items-center gap-2 t-body-sm">
        <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
        뽑히지 않은 게임도 모두 보기 (게임 빼기는 여기서)
      </label>

      {groups.map((group) => {
        const rows = showAll ? group.rows : group.rows.filter((r) => r.selected);
        return (
          <div key={group.label} className="flex flex-col gap-1">
            <h3 className="t-body font-bold">
              {group.label} · 뽑힘 {group.rows.filter((r) => r.selected).length} / 전체 {group.rows.filter((r) => !r.excluded).length}
            </h3>
            {rows.length === 0 && <p className="t-body-sm text-muted">아직 표를 받은 게임이 없어요.</p>}
            <ul className="flex flex-col gap-1">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className={`flex flex-col gap-1 rounded-lg border px-3 py-2 ${row.selected ? "border-ink bg-lilac" : "border-line"} ${row.excluded ? "opacity-60" : ""}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="t-body-sm min-w-0 break-words">
                      <b>{row.excluded ? "뺀 게임" : `${rankLabel(row.rank, row.joint)} · ${row.votes}표`}</b>{" "}
                      {row.title || `게임 ${row.number}`} ({row.studentId} {row.author}) · 해 본 사람 {row.players}명 · 득표율{" "}
                      {Math.round(row.rate * 100)}%
                      <span className="t-caption">
                        {" "}
                        · {data.voterClasses.map((c) => `1-${c} ${row.votesByClass[c] ?? 0}표`).join(", ")}
                      </span>
                    </span>
                    <span className="flex gap-2">
                      <button type="button" onClick={() => play(row)} className="pill pill-secondary t-caption">
                        ▶ 실행
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void save({
                            excludedIds: row.excluded
                              ? settings.excludedIds.filter((id) => id !== row.id)
                              : [...settings.excludedIds, row.id],
                          })
                        }
                        className="pill pill-secondary t-caption"
                      >
                        {row.excluded ? "되돌리기" : "빼기"}
                      </button>
                    </span>
                  </div>
                  {row.reasons.length > 0 && <p className="t-caption break-words">이유: {row.reasons.join(" / ")}</p>}
                  {inline?.id === row.id && <InlinePlayFrame html={inline.html} title={inline.title} />}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
