"use client";

import { useState } from "react";

import { PollBars, PollReasons, WinwinBox } from "@/components/class-poll";
import { AWARD_RULE } from "@/lib/class-poll";
import type { PollPublicView } from "@/lib/class-poll-view";
import { usePolled } from "@/lib/use-polled";

/**
 * 반 전체 밸런스 투표(class_poll) - 교사 진행 칸(대시보드). 문제마다
 *   [1차 마감, 분포·이유 공개] -> [최종 마감, 결과 공개] -> [다음 문제]
 * 공개 전에 이유를 접힌 칸에서 미리 읽고 부적절한 것은 숨긴다. 검토 칸에도 이름은 없다(화면에
 * 띄워도 안전). 위기 신호는 글 없이 이름만 알린다.
 */

type TeacherData =
  | { started: false; count: number }
  | (PollPublicView & {
      reviews: { ref: string; round: "first" | "final"; choice: number; text: string; hidden: boolean }[];
      crisis: string[];
      liveFirst: number[];
      liveFinal: number[];
    });

export function ClassPollTeacherPanel({ sessionId, pollKey, label }: { sessionId: string; pollKey: string; label: string }) {
  const { data, reload } = usePolled<TeacherData>(
    `/api/teacher/class-poll?sessionId=${encodeURIComponent(sessionId)}&key=${encodeURIComponent(pollKey)}`,
    3000,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [awards, setAwards] = useState<{
    candidates: number;
    quizItems: number;
    winners: { studentId: string; name: string; joined: number; correct: number; switched: number; reasons: number; tie: boolean }[];
  } | null>(null);

  async function pickAwards() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/teacher/class-poll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, key: pollKey, action: "awards" }),
      });
      const body = await res.json();
      if (body.ok) setAwards(body);
      else setError(body.message || "계산하지 못했습니다.");
    } catch {
      setError("연결을 확인해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  async function post(payload: Record<string, unknown>, confirmMsg?: string) {
    if (confirmMsg && !confirm(confirmMsg)) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/teacher/class-poll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, key: pollKey, ...payload }),
      });
      const body = await res.json();
      if (body.ok) reload();
      else setError(body.message || "실행하지 못했습니다.");
    } catch {
      setError("연결을 확인해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  const btn = "pill t-body-sm disabled:opacity-60";

  if (!data) return null;
  if (!data.started) {
    return (
      <section className="card flex flex-col gap-3">
        <h2 className="t-body font-bold">{label} - 진행</h2>
        {error && <p className="t-body-sm rounded-md bg-pink px-4 py-3">{error}</p>}
        <p className="t-caption text-muted">문제 {data.count}개. 시작하면 1번 문제의 1차 선택이 열려요.</p>
        <button type="button" disabled={busy} onClick={() => void post({ action: "start" })} className={`${btn} pill-primary self-start`}>
          시작 (1번 문제 열기)
        </button>
      </section>
    );
  }

  const v = data;
  const last = v.index + 1 >= v.count;
  const pendingReviews = v.reviews.filter((r) => (v.stage === "first" ? r.round === "first" : true));

  return (
    <section className="card flex flex-col gap-4">
      <h2 className="t-body font-bold">
        {label} - 문제 {v.index + 1}/{v.count} ·{" "}
        {v.stage === "first" ? "1차 선택 중" : v.stage === "shown" ? "분포 공개, 최종 선택 중" : "결과 공개"}
      </h2>
      <p className="t-body-sm whitespace-pre-line">{v.item.q}</p>
      {error && <p className="t-body-sm rounded-md bg-pink px-4 py-3">{error}</p>}
      {v.crisis.length > 0 && (
        <p className="t-body-sm rounded-md bg-pink px-4 py-3 font-semibold">
          위기 신호 표현이 걸린 이유가 있어요(글은 저장·공개하지 않음): {v.crisis.join(", ")}. 따로 살펴봐 주세요.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="t-body-sm font-semibold">
          1차 {v.submittedFirst}명 · 최종 {v.submittedFinal}명 제출
        </span>
        {v.stage === "first" && (
          <button type="button" disabled={busy} onClick={() => void post({ action: "reveal" })} className={`${btn} pill-primary`}>
            1차 마감, 분포·이유 공개
          </button>
        )}
        {v.stage === "shown" && (
          <button type="button" disabled={busy} onClick={() => void post({ action: "result" })} className={`${btn} pill-primary`}>
            최종 마감, 결과 공개
          </button>
        )}
        {v.stage === "result" && !last && (
          <button type="button" disabled={busy} onClick={() => void post({ action: "next" })} className={`${btn} pill-primary`}>
            다음 문제 ({v.index + 2}번)
          </button>
        )}
        {v.stage === "result" && last && <span className="t-body-sm font-bold">마지막 문제까지 끝!</span>}
        <button
          type="button"
          disabled={busy}
          onClick={() => void post({ action: "reset" }, "이 게임의 모든 선택·이유를 지우고 처음으로 돌아갈까요?")}
          className={`${btn} pill-secondary`}
        >
          기록 지우기
        </button>
      </div>

      {v.firstCounts && (
        <div className="flex flex-col gap-2">
          <p className="t-body-sm font-bold">1차 선택</p>
          <PollBars choices={v.item.choices} counts={v.firstCounts} />
          {v.stage === "shown" && <PollReasons choices={v.item.choices} reasons={v.firstReasons ?? []} />}
        </div>
      )}
      {v.finalCounts && (
        <div className="flex flex-col gap-2">
          <p className="t-body-sm font-bold">최종 선택</p>
          <PollBars choices={v.item.choices} counts={v.finalCounts} answer={v.answer} />
          <p className="t-body-sm font-semibold">
            생각을 바꾼 학생 {v.changed ?? 0}명, 그대로 {v.kept ?? 0}명
          </p>
          {v.mode === "quiz" && (
            <p className="t-body font-bold">
              정답률 {v.firstRate}% → {v.finalRate}%
            </p>
          )}
          {v.mode === "winwin" && v.winwinFirst && v.winwinFinal && (
            <div className="flex flex-col gap-2">
              <WinwinBox label="1차" score={v.winwinFirst} />
              <WinwinBox label="최종" score={v.winwinFinal} />
            </div>
          )}
          <PollReasons choices={v.item.choices} reasons={v.finalReasons ?? []} />
        </div>
      )}

      {v.mode === "quiz" && (
        <div className="flex flex-col gap-2 rounded-lg border border-line p-3">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={busy} onClick={() => void pickAwards()} className={`${btn} pill-primary`}>
              🏆 시상 3명 뽑기
            </button>
            <span className="t-caption text-muted">기준: {AWARD_RULE} (교사·테스트 좌석 제외, 교사 화면에만)</span>
          </div>
          {awards && (
            <div className="flex flex-col gap-1">
              <p className="t-caption text-muted">
                정답 있는 문제 {awards.quizItems}개 기준 · 후보 {awards.candidates}명
              </p>
              {awards.winners.length === 0 ? (
                <p className="t-body-sm">최종 답을 낸 학생이 아직 없어요.</p>
              ) : (
                awards.winners.map((w, i) => (
                  <p key={w.studentId} className="t-body font-bold">
                    {i + 1}등 {w.studentId} {w.name} · 참여 {w.joined} · 정답 {w.correct} · 바꿔서 맞힘 {w.switched} · 이유 {w.reasons}
                    {w.tie ? " (동점, 무작위)" : ""}
                  </p>
                ))
              )}
            </div>
          )}
        </div>
      )}
      <details className="rounded-lg border border-line px-3 py-2">
        <summary className="t-body-sm font-semibold cursor-pointer">
          공개 전 이유 검토 · 숨기기 ({pendingReviews.length}개, 화면에 띄울 땐 접어 두세요)
        </summary>
        <p className="mt-2 t-caption text-muted">
          실시간 분포(교사만): 1차 {v.liveFirst.join(" / ")} · 최종 {v.liveFinal.join(" / ")}
        </p>
        <ul className="mt-2 flex flex-col gap-1">
          {pendingReviews.map((r) => (
            <li key={r.ref} className="flex items-center justify-between gap-2 t-body-sm">
              <span className={r.hidden ? "text-muted line-through" : ""}>
                [{r.round === "first" ? "1차" : "최종"} {String.fromCharCode(65 + r.choice)}] {r.text}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void post({ action: "hide", ref: r.ref, hidden: !r.hidden })}
                className={`${btn} pill-secondary shrink-0`}
              >
                {r.hidden ? "보이기" : "숨기기"}
              </button>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
