"use client";

import { useCallback, useEffect, useState } from "react";

import { FEEDBACK_MAX, GAMES } from "@/lib/game-feedback";

/**
 * 게임 모음 카드 + 게임별 피드백 댓글 (/games).
 *
 *  · 카드를 누르면 게임이 새 탭으로 열린다. 아래 「피드백 N」 을 누르면 댓글이 펼쳐진다.
 *  · 댓글에는 학번만 보인다. 쓰기·고치기·지우기는 수업 코드로 들어온 학생만, 자기 것만.
 *  · 교사(대시보드 로그인)는 아무 댓글이나 지울 수 있다.
 */

interface Comment {
  id: string;
  gameId: string;
  studentId: string;
  text: string;
  createdAt: number;
  edited: boolean;
}

interface Feed {
  me: string | null;
  teacher: boolean;
  comments: Comment[];
}

export function GameBoard({ countSince }: { countSince?: number } = {}) {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(() => {
    return fetch("/api/game-feedback", { cache: "no-store" })
      .then((r) => r.json())
      .then((res) => {
        if (res?.ok) setFeed({ me: res.me, teacher: res.teacher, comments: res.comments });
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const id = setTimeout(() => void load(), 0);
    return () => clearTimeout(id);
  }, [load]);

  // 수업 단계 안에 띄울 때(36차): 오늘 내가 남긴 피드백 수
  const mineToday =
    countSince !== undefined && feed?.me
      ? (feed.comments ?? []).filter((c) => c.studentId === feed.me && c.createdAt >= countSince).length
      : null;

  return (
    <div className="flex flex-col gap-3">
      {mineToday !== null && (
        <p className={`self-start rounded-lg border-2 border-ink px-3 py-2 t-body-sm font-semibold ${mineToday > 0 ? "bg-lime" : "bg-cream"}`}>
          오늘 내가 남긴 피드백: {mineToday}개 {mineToday > 0 ? "✔" : "(1개 이상 남겨요)"}
          <button type="button" onClick={() => void load()} className="ml-2 underline t-caption">새로고침</button>
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {GAMES.map((g) => {
          const list = (feed?.comments ?? []).filter((c) => c.gameId === g.id);
          const isOpen = open === g.id;
          return (
            <div key={g.id} className={`flex flex-col gap-2 rounded-xl border-2 bg-canvas p-3 ${isOpen ? "border-ink sm:col-span-2 lg:col-span-3" : "border-line"}`}>
              <div className="flex items-center justify-between gap-2">
                <a href={g.url} target="_blank" rel="noreferrer" className="t-body font-bold underline-offset-2 hover:underline">
                  {g.label} ↗
                </a>
                <button type="button" onClick={() => setOpen(isOpen ? null : g.id)} className="pill pill-secondary t-caption">
                  피드백 {list.length} {isOpen ? "▲" : "▼"}
                </button>
              </div>
              {isOpen && <GameComments gameId={g.id} list={list} feed={feed} reload={load} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function GameComments({
  gameId,
  list,
  feed,
  reload,
}: {
  gameId: string;
  list: Comment[];
  feed: Feed | null;
  reload: () => Promise<void>;
}) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);

  async function send(method: "POST" | "PATCH" | "DELETE", body?: Record<string, string>, id?: string) {
    setBusy(true);
    setError("");
    try {
      const url = method === "DELETE" ? `/api/game-feedback?id=${encodeURIComponent(id ?? "")}` : "/api/game-feedback";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      })
        .then((r) => r.json())
        .catch(() => null);
      if (!res?.ok) {
        setError(res?.message ?? "다시 해 주세요.");
        return false;
      }
      await reload();
      return true;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {feed?.me ? (
        <div className="flex flex-col gap-1">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, FEEDBACK_MAX))}
            rows={2}
            placeholder="해 보니 어땠나요? 고칠 점, 더하고 싶은 기능, 아이디어를 적어요."
            className="field t-body-sm"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="t-caption text-muted">
              학번 {feed.me} 으로 올라가요 · {draft.length}/{FEEDBACK_MAX}
            </span>
            <button
              type="button"
              disabled={busy || !draft.trim()}
              onClick={async () => {
                if (await send("POST", { gameId, text: draft })) setDraft("");
              }}
              className="pill pill-primary t-body-sm disabled:opacity-50"
            >
              올리기
            </button>
          </div>
        </div>
      ) : (
        <p className="t-caption text-muted">피드백은 수업 코드로 들어온 뒤에 쓸 수 있어요. 읽기는 누구나 돼요.</p>
      )}
      {error && <p className="t-caption rounded bg-pink px-2 py-1">{error}</p>}

      {list.length === 0 && <p className="t-caption text-muted">아직 피드백이 없어요.</p>}
      <ul className="flex flex-col gap-2">
        {list.map((c) => {
          const mine = feed?.me === c.studentId;
          const isEditing = editing?.id === c.id;
          return (
            <li key={c.id} className="flex flex-col gap-1 rounded-lg border border-line bg-surface px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="t-caption font-bold">
                  {c.studentId}
                  <span className="ml-2 font-normal text-muted">
                    {new Date(c.createdAt).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                    {c.edited ? " (수정됨)" : ""}
                  </span>
                </span>
                <span className="flex gap-1">
                  {mine && !isEditing && (
                    <button type="button" onClick={() => setEditing({ id: c.id, text: c.text })} className="t-caption underline">
                      고치기
                    </button>
                  )}
                  {(mine || feed?.teacher) && !isEditing && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm("이 피드백을 지울까요?")) void send("DELETE", undefined, c.id);
                      }}
                      className="t-caption underline"
                    >
                      지우기
                    </button>
                  )}
                </span>
              </div>
              {isEditing ? (
                <div className="flex flex-col gap-1">
                  <textarea
                    value={editing.text}
                    onChange={(e) => setEditing({ id: c.id, text: e.target.value.slice(0, FEEDBACK_MAX) })}
                    rows={2}
                    className="field t-body-sm"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy || !editing.text.trim()}
                      onClick={async () => {
                        if (await send("PATCH", { id: c.id, text: editing.text })) setEditing(null);
                      }}
                      className="pill pill-primary t-caption disabled:opacity-50"
                    >
                      저장
                    </button>
                    <button type="button" onClick={() => setEditing(null)} className="pill pill-secondary t-caption">
                      취소
                    </button>
                  </div>
                </div>
              ) : (
                <p className="t-body-sm whitespace-pre-wrap">{c.text}</p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
