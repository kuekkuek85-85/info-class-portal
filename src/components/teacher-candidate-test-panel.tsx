"use client";

import { useEffect, useRef, useState } from "react";

import { InlinePlayFrame, POPUP_BLOCKED_NOTICE } from "@/components/html-player";
import { rankLabel } from "@/lib/game-vote";
import { launchPlayWindow } from "@/lib/play-launch";
import { usePolled } from "@/lib/use-polled";

/**
 * 대표 후보 게임 시험하고 고치기 - 교사 패널 (38차).
 *
 * 맨 위: 피드백 승인 대기(승인 모드일 때). 하나씩 승인·숨기기, 「모두 승인」, 대기 건수 배지. 15초마다 새로 읽는다.
 * 아래: 후보 게임마다 받은 피드백(쓴 사람·연습 기록·숨김/승인 상태), 점수 전송 확인, 오늘 고친 횟수, ▶ 실행.
 */

type Feedback = {
  id: string;
  from: string;
  good: string;
  found: string;
  idea: string;
  hidden: boolean;
  approved: boolean;
  practiceBest: number | null;
  at: number;
};

type Candidate = {
  artifactId: string;
  studentId: string;
  author: string;
  title: string;
  rank: number;
  joint: boolean;
  hasHtml: boolean;
  scoreOk: boolean;
  fixesToday: number;
  feedbacks: Feedback[];
};

type Data = { htmlKey: string; approval: boolean; pendingCount: number; candidates: Candidate[] };

function FeedbackText({ fb }: { fb: Feedback }) {
  return (
    <span>
      <b>{fb.from}</b>
      {fb.practiceBest !== null && <> · 연습 {fb.practiceBest.toLocaleString()}점</>}
      {fb.good && <> · 좋았던 점: {fb.good}</>}
      {fb.found && (fb.good || fb.idea ? <> · 오류: {fb.found}</> : <> · {fb.found}</>)}
      {fb.idea && <> · 개선: {fb.idea}</>}
    </span>
  );
}

/*
 * contest (39차 반대항전, galleryNoFeedback): 피드백이 없는 차시라 승인 피드·「승인 후 공개」·피드백 수·점수 전송 확인 표시를 숨기고
 * 이 반 대표 게임 ▶ 실행 확인만 남긴다 (12/16 교사).
 */
export function TeacherCandidateTestPanel({ sessionId, contest = false }: { sessionId: string; contest?: boolean }) {
  const { data, error, reload } = usePolled<Data>(`/api/teacher/candidates?sessionId=${sessionId}`, 15_000);
  const [openId, setOpenId] = useState<string | null>(null);
  const [inline, setInline] = useState<{ id: string; html: string; title: string } | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const stopPlay = useRef<(() => void) | null>(null);
  useEffect(() => () => stopPlay.current?.(), []);

  async function act(payload: { action: string; feedbackId?: string; on?: boolean }) {
    setBusy(true);
    try {
      const response = await fetch("/api/teacher/candidates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, ...payload }),
      });
      const result = await response.json();
      if (!result.ok) setNotice(result.message ?? "처리하지 못했어요.");
    } finally {
      setBusy(false);
      reload();
    }
  }

  function play(row: Candidate) {
    if (!data) return;
    const key = data.htmlKey;
    const title = `${row.studentId} ${row.title}`;
    const game = fetch(`/api/teacher/artifacts?sessionId=${sessionId}&id=${row.artifactId}`)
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
      (loaded) => (loaded.html.trim() ? setInline({ id: row.artifactId, ...loaded }) : setNotice("게임 코드를 불러오지 못했어요.")),
      () => setNotice("게임 코드를 불러오지 못했어요."),
    );
  }

  const list = data?.candidates ?? [];
  const scoreOk = list.filter((row) => row.scoreOk).length;

  return (
    <section className="card flex flex-col gap-3">
      {/* 맨 위는 피드백 리스트만: 1~3반 피드백 승인/거절 (세션과 상관없이, 12/11 교사 결정) */}
      {!contest && <CandidateFeed />}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="t-body font-bold">
          {contest
            ? `이 반 대표 게임 실행 확인${data ? ` · ${list.length}개` : ""}`
            : `대표 게임 시험·고치기 ${data ? `· 대표 게임 ${list.length}개 · 점수 전송 확인 ${scoreOk}개` : ""}`}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {data && !contest && (
            <label className="flex items-center gap-1 t-body-sm">
              <input
                type="checkbox"
                checked={data.approval}
                disabled={busy}
                onChange={(event) => void act({ action: "approval", on: event.target.checked })}
              />
              승인 후 공개
            </label>
          )}
          <button type="button" onClick={reload} className="pill pill-secondary t-body-sm">
            새로고침
          </button>
        </div>
      </div>
      {!data && <p className="t-body-sm">{error || "불러오는 중…"}</p>}
      {notice && <p className="rounded bg-coral px-2 py-1 t-caption">{notice}</p>}

      <details className="flex flex-col gap-2">
      <summary className="cursor-pointer t-body-sm font-semibold">
        {contest ? "이 반 대표 게임 ▶ 실행 펼치기" : "이 반 대표 게임별 현황 (피드백 수 · 점수 전송 · 고친 횟수 · ▶ 실행) 펼치기"}
      </summary>
      {data && list.length === 0 && <p className="t-body-sm">이 반은 아직 대표 게임이 정해지지 않았어요 (37차 투표 마감 필요).</p>}
      <ul className="mt-2 flex flex-col gap-2">
        {list.map((row) => {
          const shown = row.feedbacks.filter((fb) => !fb.hidden).length;
          const records = row.feedbacks.map((fb) => fb.practiceBest).filter((v): v is number => v !== null);
          return (
            <li key={row.artifactId} className="flex flex-col gap-2 rounded-lg border border-line px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col">
                  <p className="t-body font-semibold">
                    {rankLabel(row.rank, row.joint)} · {row.title}
                  </p>
                  {contest ? (
                    <p className="t-caption">
                      {row.studentId} {row.author}
                      {!row.hasHtml && <span className="rounded bg-coral px-1"> 게임 코드 없음</span>}
                    </p>
                  ) : (
                  <p className="t-caption">
                    {row.studentId} {row.author} · 받은 피드백 {shown}개 · 오늘 고친 횟수 {row.fixesToday}회
                    {records.length > 0 && <> · 연습 최고 {Math.max(...records).toLocaleString()}점</>} ·{" "}
                    <span className={`rounded px-1 font-semibold ${row.scoreOk ? "bg-mint" : "bg-coral"}`}>
                      점수 전송 {row.scoreOk ? "확인됨" : "아직"}
                    </span>
                    {!row.hasHtml && <span className="rounded bg-coral px-1"> 게임 코드 없음</span>}
                  </p>
                  )}
                </div>
                <div className="flex gap-2">
                  {!contest && (
                  <button
                    type="button"
                    onClick={() => setOpenId(openId === row.artifactId ? null : row.artifactId)}
                    className="pill pill-secondary t-body-sm"
                  >
                    {openId === row.artifactId ? "피드백 접기" : "피드백 보기"}
                  </button>
                  )}
                  <button
                    type="button"
                    onClick={() => play(row)}
                    disabled={!row.hasHtml}
                    className="pill pill-primary t-body-sm disabled:opacity-50"
                  >
                    ▶ 실행
                  </button>
                </div>
              </div>
              {openId === row.artifactId && (
                <ul className="flex flex-col gap-1">
                  {row.feedbacks.length === 0 && <li className="t-caption">아직 받은 피드백이 없어요.</li>}
                  {row.feedbacks.map((fb) => (
                    <li
                      key={fb.id}
                      className={`flex flex-wrap items-start justify-between gap-2 t-body-sm ${fb.hidden ? "opacity-50" : ""}`}
                    >
                      <span className="min-w-0 flex-1">
                        {fb.hidden ? "[숨김] " : data?.approval ? (fb.approved ? "[승인] " : "[대기] ") : ""}
                        <FeedbackText fb={fb} />
                      </span>
                      <span className="flex gap-1">
                        {data?.approval && !fb.approved && !fb.hidden && (
                          <button
                            type="button"
                            onClick={() => void act({ action: "approve", feedbackId: fb.id })}
                            disabled={busy}
                            className="pill pill-primary t-caption"
                          >
                            승인
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void act({ action: fb.hidden ? "unhide" : "hide", feedbackId: fb.id })}
                          disabled={busy}
                          className="pill pill-secondary t-caption"
                        >
                          {fb.hidden ? "다시 보이기" : "숨기기"}
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {inline?.id === row.artifactId && (
                <div className="flex flex-col gap-2">
                  <button type="button" onClick={() => setInline(null)} className="pill pill-secondary t-body-sm self-start">
                    닫기
                  </button>
                  <InlinePlayFrame html={inline.html} title={inline.title} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      </details>
    </section>
  );
}

type FeedItem = {
  id: string;
  game: string;
  owner: string;
  from: string;
  good: string;
  found: string;
  idea: string;
  practiceBest: number | null;
  at: number;
};

type FeedData = { pendingCount: number; approvedCount: number; rejectedCount: number; pending: FeedItem[] };

/**
 * 1~3반 대표 후보 게임 피드백 승인 피드 (12/11 교사 결정). 세션과 상관없이 모든 반 피드백이 오래된 것부터
 * 한 줄로 온다. 카드마다 반·게임명, 쓴 학생, 내용, 「승인」 「거절」(=숨김)만. 15초마다 새로 읽는다.
 */
function CandidateFeed() {
  const { data, error, reload } = usePolled<FeedData>("/api/teacher/candidate-feed", 15_000);
  const [done, setDone] = useState<Set<string>>(new Set());

  async function send(body: Record<string, unknown>) {
    try {
      await fetch("/api/teacher/candidate-feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } finally {
      reload();
    }
  }

  // 누른 카드는 다음 갱신을 기다리지 않고 바로 뺀다
  const items = (data?.pending ?? []).filter((item) => !done.has(item.id));
  const decide = (id: string, action: "approve" | "reject") => {
    setDone((prev) => new Set(prev).add(id));
    void send({ feedbackId: id, action });
  };

  return (
    <div className="flex flex-col gap-2 rounded-lg border-2 border-ink bg-cream p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="t-body font-bold">
          피드백 승인 (1~3반 전체){" "}
          <span className={`rounded-full px-2 py-0.5 t-body-sm ${items.length ? "bg-coral" : "bg-mint"}`}>
            대기 {items.length}건
          </span>
        </p>
      </div>
      {!data && <p className="t-caption">{error || "불러오는 중…"}</p>}
      {data && items.length === 0 && <p className="t-caption">기다리는 피드백이 없어요.</p>}
      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-1 rounded-lg bg-canvas px-3 py-2">
            <p className="t-caption">
              <b>{item.game}</b> · 쓴 학생 <b>{item.from}</b>
            </p>
            {/* 12/11부터 글상자 하나(found). 예전 칸 형식이면 이름표를 달아 보인다 */}
            {item.found && !item.good && !item.idea ? (
              <p className="t-body-sm whitespace-pre-line">{item.found}</p>
            ) : (
              <>
                {item.good && <p className="t-body-sm">좋았던 점 · {item.good}</p>}
                {item.found && <p className="t-body-sm">오류 · {item.found}</p>}
                {item.idea && <p className="t-body-sm">개선 · {item.idea}</p>}
              </>
            )}
            <div className="flex gap-2">
              <button type="button" onClick={() => decide(item.id, "approve")} className="pill pill-primary t-body-sm">
                승인
              </button>
              <button type="button" onClick={() => decide(item.id, "reject")} className="pill pill-secondary t-body-sm">
                거절
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
