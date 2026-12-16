"use client";

import { useState } from "react";

import { REASON_MAX } from "@/lib/class-poll";
import type { PollPublicView } from "@/lib/class-poll-view";
import { usePolled } from "@/lib/use-polled";

/**
 * 반 전체 밸런스 투표(class_poll) - 학생 화면. 윈윈 게임·집단지성 퀴즈가 같은 화면을 쓴다(문항만 다름).
 *  1차 선택 + 이유 -> (선생님 공개) 반 전체 분포와 친구들 이유(이름 없이) -> 최종 선택 + 바꾼/유지한 이유
 *  -> (선생님 공개) 1차 vs 최종 결과.
 * 상태는 서버(classPolls)에 있고 3초마다 따라온다. answers 에 저장하지 않는다.
 */

type StudentData =
  | { started: false }
  | (PollPublicView & {
      my: { first: number | null; firstReason: string; final: number | null; finalReason: string };
    });

const LETTERS = ["A", "B", "C", "D"];

export function PollBars({
  choices,
  counts,
  answer,
  mine,
}: {
  choices: string[];
  counts: number[];
  answer?: number;
  mine?: number | null;
}) {
  const total = counts.reduce((a, b) => a + b, 0);
  return (
    <div className="flex flex-col gap-2">
      {choices.map((c, i) => {
        const n = counts[i] ?? 0;
        const pct = total > 0 ? Math.round((n / total) * 100) : 0;
        const right = answer === i;
        return (
          <div key={i} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-2 t-body-sm">
              <span className={`min-w-0 break-keep ${right ? "font-bold" : ""}`}>
                {LETTERS[i]}. {c}
                {right ? " (정답)" : ""}
                {mine === i ? " (내 선택)" : ""}
              </span>
              {/* 휴대폰 폭에서 "14명 · 74%" 가 두 줄로 쪼개지지 않게 */}
              <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums">
                {n}명 · {pct}%
              </span>
            </div>
            <div className="h-4 w-full overflow-hidden rounded-full bg-cream">
              <div
                className={`h-full rounded-full ${right ? "bg-green-500" : "bg-ink"}`}
                style={{ width: `${pct}%`, opacity: right || answer === undefined ? 1 : 0.45 }}
              />
            </div>
          </div>
        );
      })}
      <p className="t-caption text-muted">모두 {total}명</p>
    </div>
  );
}

export function PollReasons({ choices, reasons }: { choices: string[]; reasons: string[][] }) {
  if (reasons.every((g) => g.length === 0)) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {choices.map((c, i) => (
        <div key={i} className="rounded-lg border border-line p-3">
          <p className="t-body-sm font-bold">{LETTERS[i]}를 고른 친구들의 이유</p>
          <p className="t-caption text-muted">{c}</p>
          {(reasons[i] ?? []).length === 0 ? (
            <p className="t-caption text-muted">아직 없어요.</p>
          ) : (
            <ul className="mt-1 flex flex-col gap-1">
              {(reasons[i] ?? []).map((r, j) => (
                <li key={j} className="t-body-sm rounded-md bg-cream px-2 py-1">
                  {r}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

export function WinwinBox({ label, score }: { label: string; score: NonNullable<PollPublicView["winwinFinal"]> }) {
  return (
    <div className="rounded-lg border border-line p-3 t-body-sm">
      <p className="font-bold">
        {label}: 우리 반 점수 {score.classScore}점 (모두 협력하면 {score.classMax}점)
      </p>
      <p className="text-muted">
        협력 {score.coopCount}명 / {score.total}명
        {score.coopCount > 0 ? ` · 협력한 사람 ${score.coopEach}점` : ""}
        {score.total - score.coopCount > 0 ? ` · 경쟁한 사람 ${score.competeEach}점` : ""}
      </p>
    </div>
  );
}

function ChoiceForm({
  choices,
  initialChoice,
  initialReason,
  reasonLabel,
  submitLabel,
  onSubmit,
}: {
  choices: string[];
  initialChoice: number | null;
  initialReason: string;
  reasonLabel: string;
  submitLabel: string;
  onSubmit: (choice: number, reason: string) => Promise<string>;
}) {
  const [choice, setChoice] = useState<number | null>(initialChoice);
  const [reason, setReason] = useState(initialReason);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const saved = initialChoice !== null && initialChoice === choice && initialReason === reason.trim();

  async function submit() {
    if (choice === null) {
      setMsg("보기 하나를 골라 주세요.");
      return;
    }
    if (reason.trim().length < 2) {
      setMsg("이유를 한 줄 써 주세요.");
      return;
    }
    setBusy(true);
    setMsg(await onSubmit(choice, reason));
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2">
        {choices.map((c, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setChoice(i)}
            aria-pressed={choice === i}
            className={`rounded-xl border-2 px-4 py-3 text-left t-body font-semibold ${
              choice === i ? "border-ink bg-ink text-canvas" : "border-line bg-canvas"
            }`}
          >
            {LETTERS[i]}. {c}
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1">
        <span className="t-body-sm font-semibold">{reasonLabel}</span>
        <input
          value={reason}
          onChange={(e) => setReason(Array.from(e.target.value).slice(0, REASON_MAX).join(""))}
          maxLength={REASON_MAX * 2}
          placeholder="한 줄로 짧게 (이름 없이 친구들에게 보여요)"
          className="rounded-lg border border-line px-3 py-2 t-body"
        />
      </label>
      {saved ? (
        <p className="t-body-sm rounded-md bg-cream px-3 py-2 text-center font-semibold">
          제출했어요. 바꾸고 싶으면 다시 고르고 제출해요.
        </p>
      ) : (
        <button type="button" onClick={() => void submit()} disabled={busy} className="pill pill-primary disabled:opacity-60">
          {busy ? "보내는 중..." : submitLabel}
        </button>
      )}
      {msg && <p className="t-body-sm rounded-md bg-pink px-3 py-2">{msg}</p>}
    </div>
  );
}

export function ClassPoll({ pollKey }: { pollKey: string }) {
  const { data, reload } = usePolled<StudentData>(`/api/student/class-poll?key=${encodeURIComponent(pollKey)}`, 3000);

  if (!data || !data.started) {
    return (
      <p className="t-body-sm rounded-lg bg-cream px-4 py-3 text-center">
        선생님이 시작하면 문제가 나와요. 잠시 기다려요.
      </p>
    );
  }
  const view = data;

  async function send(round: "first" | "final", choice: number, reason: string): Promise<string> {
    try {
      const res = await fetch("/api/student/class-poll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: pollKey, index: view.index, round, choice, reason }),
      });
      const body = await res.json();
      reload();
      return body.ok ? "" : body.message || "보내지 못했어요. 다시 해 주세요.";
    } catch {
      return "연결을 확인해 주세요.";
    }
  }

  const formKey = `${view.index}-${view.stage}`;

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-line p-4">
      <div>
        <p className="t-caption text-muted">
          문제 {view.index + 1}/{view.count} ·{" "}
          {view.stage === "first" ? "1차 선택" : view.stage === "shown" ? "친구들 생각 보고 최종 선택" : "결과"}
        </p>
        <h3 className="t-body font-bold whitespace-pre-line">{view.item.q}</h3>
      </div>

      {view.stage === "first" && (
        <>
          <ChoiceForm
            key={formKey}
            choices={view.item.choices}
            initialChoice={view.my.first}
            initialReason={view.my.firstReason}
            reasonLabel="고른 이유 한 줄"
            submitLabel="1차 선택 제출"
            onSubmit={(c, r) => send("first", c, r)}
          />
          <p className="t-caption text-muted">지금 {view.submittedFirst}명 냈어요. 선생님이 공개하면 반 전체 생각이 보여요.</p>
        </>
      )}

      {view.stage !== "first" && view.firstCounts && (
        <div className="flex flex-col gap-3">
          <p className="t-body-sm font-bold">1차 선택 결과</p>
          <PollBars choices={view.item.choices} counts={view.firstCounts} mine={view.my.first} />
          {view.stage === "shown" && <PollReasons choices={view.item.choices} reasons={view.firstReasons ?? []} />}
        </div>
      )}

      {view.stage === "shown" && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <p className="t-body-sm font-bold">친구들 이유를 읽고, 최종 선택을 해요. 그대로여도 좋아요.</p>
          <ChoiceForm
            key={formKey}
            choices={view.item.choices}
            initialChoice={view.my.final ?? view.my.first}
            initialReason={view.my.finalReason}
            reasonLabel="바꾼 이유 또는 그대로인 이유 한 줄"
            submitLabel="최종 선택 제출"
            onSubmit={(c, r) => send("final", c, r)}
          />
          <p className="t-caption text-muted">지금 {view.submittedFinal}명이 최종 선택을 냈어요.</p>
        </div>
      )}

      {view.stage === "result" && view.finalCounts && (
        <div className="flex flex-col gap-3 border-t border-line pt-3">
          <p className="t-body-sm font-bold">최종 선택 결과</p>
          <PollBars choices={view.item.choices} counts={view.finalCounts} answer={view.answer} mine={view.my.final} />
          <p className="t-body-sm font-semibold">
            친구들 생각을 보고 {view.changed ?? 0}명이 생각을 바꿨고, {view.kept ?? 0}명은 그대로였어요.
          </p>
          {view.mode === "quiz" && (
            <p className="t-body rounded-md bg-cream px-3 py-2 font-bold">
              정답률 {view.firstRate}% → {view.finalRate}%{" "}
              {(view.finalRate ?? 0) > (view.firstRate ?? 0)
                ? "함께 생각하니 더 정확해졌어요!"
                : (view.finalRate ?? 0) < (view.firstRate ?? 0)
                  ? "함께 생각했는데 오히려 내려갔어요. 왜 그랬을까요?"
                  : "1차와 같아요."}
            </p>
          )}
          {view.mode === "winwin" && view.winwinFirst && view.winwinFinal && (
            <div className="flex flex-col gap-2">
              <WinwinBox label="1차" score={view.winwinFirst} />
              <WinwinBox label="최종" score={view.winwinFinal} />
            </div>
          )}
          <PollReasons choices={view.item.choices} reasons={view.finalReasons ?? []} />
        </div>
      )}
    </section>
  );
}
