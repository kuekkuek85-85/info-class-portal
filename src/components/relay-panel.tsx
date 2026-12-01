"use client";

import { useEffect, useRef, useState } from "react";

import { RelayCanvas, type RelayCanvasHandle } from "@/components/relay-canvas";
import { usePolled } from "@/lib/use-polled";

/**
 * 릴레이 그림 - 학생 화면. 내 모둠 상태를 폴링하며:
 *  · 내 차례면 지금까지의 모둠 그림 위에 덧그려 제출한다.
 *  · 내 차례가 아니면 "지금 ○○ 차례" 와 현재 그림을 자동 새로고침으로 본다.
 *  · 교사가 공개하면 모든 모둠 완성 그림을 함께 본다(내 모둠이 아직 그리는 중이면 그림판 유지).
 *
 * 모둠 그림은 감정/게임 답(answers)과 분리된 별도 경로(relayGroups)라 감정 답이 새지 않는다.
 */

interface GroupView {
  groupNo: number;
  topic: string;
  memberNames: string[];
  turnIndex: number;
  status: "drawing" | "done";
  image: string;
  rev: number;
  updatedAt: number;
  /** 지금 차례 시작 시각(서버 ms). */
  turnStartedAt?: number;
  /** 지금 차례 마감 시각(서버 ms). 시간 제한이 없으면 null. */
  turnDeadlineAt?: number | null;
  /** 모둠 나누기 세대. 옛 문서는 null. */
  generation?: number | null;
  isMyTurn: boolean;
  canSetTopic: boolean;
  currentDrawerName: string;
}
interface RelayData {
  assigned: boolean;
  reveal: boolean;
  all: { groupNo: number; topic: string; image: string; status: string }[];
  /** 한 사람 차례 제한 시간(초). 없거나 0이면 시간 제한 없음(카운트다운 없음). */
  turnSeconds?: number;
  /** 응답을 만든 순간의 서버 시각(ms). 학생 기기 시계와의 차이를 맞추는 데 쓴다. */
  serverNow?: number;
  group?: GroupView;
}

/** 제출 결과. retry 면 자동 제출이 잠시 뒤 다시 보낸다. */
type SubmitResult = "ok" | "stop" | "retry";

const UNSTABLE = "연결이 불안정해요. 잠시만요.";
/** 제출 요청 하나를 기다리는 최대 시간. */
const SUBMIT_TIMEOUT_MS = 10_000;

export function RelayPanel() {
  const { data, error: pollError, reload } = usePolled<RelayData>("/api/student/relay", 4000);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!data) {
    return <p className="t-body-sm text-muted">{pollError ? UNSTABLE : "불러오는 중…"}</p>;
  }

  const myGroupDrawing = data.assigned && data.group?.status === "drawing";

  // 공개 - 모든 모둠 완성 그림 감상. 내 모둠이 아직 그리는 중이면 그림판을 먼저 지킨다.
  if (data.reveal && data.all.length > 0 && !myGroupDrawing) {
    return (
      <div className="flex flex-col gap-3">
        {pollError && <p className="t-caption text-muted">{UNSTABLE}</p>}
        <p className="t-caption">우리 반 모둠들이 이어 그린 그림이에요.</p>
        {data.all.map((g) => (
          <figure key={g.groupNo} className="flex flex-col gap-1">
            <figcaption className="t-body-sm font-semibold">
              {g.groupNo}모둠 · {g.topic}
            </figcaption>
            {g.image ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={g.image}
                alt={`${g.groupNo}모둠 그림`}
                className="w-full rounded-lg border-2 border-ink bg-white"
              />
            ) : (
              <p className="t-body-sm text-muted">아직 그림이 없어요.</p>
            )}
          </figure>
        ))}
      </div>
    );
  }

  if (!data.assigned || !data.group) {
    return (
      <div className="flex flex-col gap-2">
        {pollError && <p className="t-caption text-muted">{UNSTABLE}</p>}
        <p className="rounded-lg border border-line bg-surface px-4 py-3 t-body-sm text-muted">
          선생님이 모둠을 나누면 그림 그리기가 시작돼요. 잠깐 기다려 주세요.
        </p>
      </div>
    );
  }

  const g = data.group;

  async function submit(image: string): Promise<SubmitResult> {
    setSubmitting(true);
    setError("");
    // 요청이 멈추면 재시도도 멈추므로, 오래 걸리는 제출은 끊고 다시 보내는 흐름으로 간다.
    const controller = new AbortController();
    const abortTimer = setTimeout(() => controller.abort(), SUBMIT_TIMEOUT_MS);
    try {
      const response = await fetch("/api/student/relay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image, generation: g.generation ?? null }),
        signal: controller.signal,
      });
      let body: { ok?: boolean; message?: string } | null = null;
      try {
        body = await response.json();
      } catch {
        body = null;
      }
      if (body?.ok) {
        reload();
        return "ok";
      }
      if (!body || response.status >= 500) {
        setError("연결이 불안정해요. 다시 보내는 중이에요.");
        return "retry";
      }
      // 내 차례가 아님, 이미 완성, 새 판 등: 다시 보내도 소용없다. 화면을 새로 읽는다.
      setError(body.message || "제출하지 못했어요. 다시 해 주세요.");
      reload();
      return "stop";
    } catch {
      setError("연결을 확인하고 있어요. 잠시만요.");
      return "retry";
    } finally {
      clearTimeout(abortTimer);
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {pollError && <p className="t-caption text-muted">{UNSTABLE}</p>}
      <div className="rounded-lg bg-cream px-3 py-2">
        <p className="t-body-sm font-semibold">
          {g.groupNo}모둠 · 주제: {g.topic || "(첫 사람이 정해요)"}
        </p>
        <p className="t-caption">
          순서: {g.memberNames.map((n, i) => (i === g.turnIndex ? `[${n}]` : n)).join(" → ")}
        </p>
      </div>

      {g.status === "done" ? (
        <div className="flex flex-col gap-2">
          <p className="rounded-lg border-2 border-ink bg-lime px-3 py-2 t-body-sm font-semibold">
            우리 모둠 그림이 완성됐어요! 선생님이 공개하면 다 같이 봐요.
          </p>
          {g.image && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={g.image} alt="우리 모둠 그림" className="w-full rounded-lg border-2 border-ink bg-white" />
          )}
        </div>
      ) : g.isMyTurn ? (
        <MyTurnCanvas
          // 턴마다(새 판 포함) 새로 마운트해 카운트다운과 캔버스를 리셋한다. 폴링만으로는 바뀌지 않는다.
          key={`turn-${g.generation ?? "x"}-${g.turnStartedAt ?? g.updatedAt}-${g.turnIndex}`}
          turnSeconds={data.turnSeconds ?? 0}
          deadlineAt={g.turnDeadlineAt ?? null}
          serverNow={data.serverNow ?? 0}
          background={g.image}
          onSubmit={submit}
          submitting={submitting}
        />
      ) : (
        <div className="flex flex-col gap-2">
          <p className="rounded-lg bg-surface px-3 py-2 t-body-sm">
            지금 <b>{g.currentDrawerName}</b> 차례예요. 잠깐 기다리며 그림을 지켜봐요.
          </p>
          {g.image ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={g.image} alt="우리 모둠 그림" className="w-full rounded-lg border-2 border-line bg-white" />
          ) : (
            <p className="t-body-sm text-muted">아직 아무도 안 그렸어요. 곧 시작돼요.</p>
          )}
        </div>
      )}

      {error && <p className="t-body-sm rounded-md bg-pink px-4 py-3">{error}</p>}
    </div>
  );
}

/** 자동 제출 재시도 횟수. 그래도 안 되면 서버 마감이 턴을 넘긴다. */
const AUTO_SUBMIT_ATTEMPTS = 8;

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/**
 * 내 차례 그림판 + 제한 시간 카운트다운.
 *
 * 남은 시간은 서버가 준 마감 시각(deadlineAt)으로 계산한다. 새로고침해도 시간이 다시 늘지 않는다.
 * 0초가 되면 지금 캔버스를 자동 제출한다. 실패하면 짧게 쉬었다가 다시 보낸다(성공하거나, 서버가
 * "내 차례 아님" 같은 답을 줄 때까지). 화면이 바뀌면(턴 종료) 재시도도 멈춘다.
 *
 * 턴이 바뀌면 부모가 key 로 이 컴포넌트를 새로 마운트한다. deadlineAt 이 없으면 타이머 없이 기존 동작.
 */
function MyTurnCanvas({
  turnSeconds,
  deadlineAt,
  serverNow,
  background,
  onSubmit,
  submitting,
}: {
  turnSeconds: number;
  deadlineAt: number | null;
  serverNow: number;
  background: string;
  onSubmit: (dataUrl: string) => Promise<SubmitResult>;
  submitting: boolean;
}) {
  const canvasRef = useRef<RelayCanvasHandle>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const firedRef = useRef(false);
  const aliveRef = useRef(true);
  // 서버 시각 - 기기 시각. 폴링 응답마다 다시 맞춘다.
  const offsetRef = useRef(0);
  // 최신 값을 참조해 stale closure·중복 제출을 막는다.
  const onSubmitRef = useRef(onSubmit);
  const submittingRef = useRef(submitting);
  useEffect(() => {
    onSubmitRef.current = onSubmit;
    submittingRef.current = submitting;
  });

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (serverNow > 0) offsetRef.current = serverNow - Date.now();
  }, [serverNow]);

  const timed = turnSeconds > 0 && typeof deadlineAt === "number";

  // 서버 마감 기준 카운트다운.
  useEffect(() => {
    if (!timed || deadlineAt === null) return;
    const update = () => {
      const left = Math.ceil((deadlineAt - (Date.now() + offsetRef.current)) / 1000);
      setRemaining(Math.max(0, Math.min(turnSeconds, left)));
    };
    const first = setTimeout(update, 0);
    const id = setInterval(update, 500);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [timed, deadlineAt, turnSeconds]);

  // 0초가 되면 자동 제출(턴마다 한 번 시작). 실패하면 백오프로 다시 보낸다.
  useEffect(() => {
    if (!timed || remaining === null || remaining > 0 || firedRef.current) return;
    firedRef.current = true;
    void (async () => {
      for (let attempt = 0; attempt < AUTO_SUBMIT_ATTEMPTS && aliveRef.current; attempt += 1) {
        if (!submittingRef.current) {
          // 아무것도 안 그렸어도 지금 캔버스(이전 그림)를 제출해 턴만 넘긴다.
          const url = canvasRef.current?.getDataUrl();
          if (url) {
            const result = await onSubmitRef.current(url);
            if (result !== "retry") return;
          }
        }
        await sleep(Math.min(1000 * (attempt + 1), 4000));
      }
    })();
  }, [timed, remaining]);

  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-center justify-between gap-2 rounded-lg border-2 border-ink bg-mint px-3 py-2 t-body-sm font-semibold">
        <span>내 차례예요! 지금까지 그림 위에 이어서 그린 뒤 제출해요.</span>
        {timed && remaining !== null && (
          <span
            aria-label={`남은 시간 ${remaining}초`}
            className={`shrink-0 rounded-full border-2 border-ink px-2 py-0.5 tabular-nums ${
              remaining <= 5 ? "bg-pink" : "bg-white"
            }`}
          >
            ⏱ {remaining}초
          </span>
        )}
      </p>
      <RelayCanvas
        ref={canvasRef}
        background={background}
        onSubmit={(url) => void onSubmit(url)}
        submitting={submitting}
      />
    </div>
  );
}
