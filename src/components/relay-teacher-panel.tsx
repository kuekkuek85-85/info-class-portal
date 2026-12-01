"use client";

import { useState } from "react";

import { usePolled } from "@/lib/use-polled";

/**
 * 릴레이 그림 - 교사 제어(대시보드). 모둠 나누기 / 늦게 온 학생 넣기 / 빼기 / 건너뛰기 / 공개.
 *
 * 모둠 상태를 5초마다 폴링해 각 모둠의 전체 순서, 접속 상태(지금 릴레이 화면에 있는지),
 * 완성 여부를 보여 준다. 모둠 나누기는 지금 릴레이 화면에 들어와 있는 학생만 쓴다.
 */

interface GroupRow {
  groupNo: number;
  topic: string;
  members: string[];
  memberNames: string[];
  memberPresent: boolean[];
  turnIndex: number;
  status: "drawing" | "done";
  image: string;
  currentDrawerName: string;
}
interface Data {
  reveal: boolean;
  presentCount: number;
  unassignedPresent: { studentId: string; name: string }[];
  groups: GroupRow[];
}

export function RelayTeacherPanel({ sessionId }: { sessionId: string }) {
  const { data, error: pollError, reload } = usePolled<Data>(
    `/api/teacher/relay?sessionId=${sessionId}`,
    5000,
  );
  const [groupCount, setGroupCount] = useState(4);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const groups = data?.groups ?? [];
  const reveal = data?.reveal === true;
  const started = groups.length > 0;
  const doneCount = groups.filter((g) => g.status === "done").length;
  const allDone = started && doneCount === groups.length;
  const late = data?.unassignedPresent ?? [];
  const presentCount = data?.presentCount ?? 0;

  async function post(payload: Record<string, unknown>, confirmMsg?: string) {
    if (confirmMsg && !confirm(confirmMsg)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/teacher/relay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, ...payload }),
      });
      const body = await response.json();
      if (body.ok) reload();
      else setError(body.message || "실행하지 못했습니다.");
    } catch {
      setError("연결을 확인해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  function toggleReveal() {
    if (reveal) {
      void post({ action: "reveal", reveal: false });
      return;
    }
    if (allDone) {
      void post({ action: "reveal", reveal: true });
      return;
    }
    void post(
      { action: "reveal", reveal: true, force: true },
      `아직 그리는 중인 모둠이 있어요 (완성 ${doneCount}/${groups.length}). 그래도 공개할까요? 그리는 중인 학생은 그림판이 그대로 유지돼요.`,
    );
  }

  return (
    <section className="card flex flex-col gap-4">
      <h2 className="t-body font-bold">릴레이 그림 - 모둠 제어</h2>

      {pollError && <p className="t-caption rounded-md bg-pink px-3 py-1">연결이 불안정해요. 잠시만요. ({pollError})</p>}

      <p className="t-caption text-muted">
        지금 릴레이 화면에 있는 학생: <b>{presentCount}명</b>. 모둠 나누기는 이 학생들만 넣어요.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <label className="t-body-sm">모둠 수</label>
        <input
          type="number"
          min={1}
          max={10}
          value={groupCount}
          onChange={(event) => setGroupCount(Math.max(1, Math.min(10, Number(event.target.value) || 1)))}
          className="field w-16 t-body-sm"
        />
        <button
          type="button"
          onClick={() =>
            void post(
              { action: "setup", groups: groupCount },
              started
                ? "전체를 다시 나누면 지금까지 그린 모든 모둠 그림이 지워지고 새 모둠·새 제시어로 바뀌어요. 늦게 온 학생만 넣으려면 '늦게 온 학생 넣기'를 쓰세요. 계속할까요?"
                : undefined,
            )
          }
          disabled={busy}
          className="pill pill-primary t-body-sm disabled:opacity-60"
        >
          {started ? "전체 다시 나누기 (그림 지워짐)" : "릴레이 화면 학생 모둠 나누기"}
        </button>
      </div>

      {started && late.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border-2 border-ink bg-cream px-3 py-2">
          <span className="t-body-sm">
            모둠 없이 기다리는 학생 {late.length}명: {late.map((s) => s.name).join(", ")}
          </span>
          <button
            type="button"
            onClick={() => void post({ action: "addLate" })}
            disabled={busy}
            className="pill pill-primary t-body-sm disabled:opacity-60"
          >
            늦게 온 학생 넣기
          </button>
        </div>
      )}

      {error && <p className="t-body-sm rounded-md bg-pink px-4 py-3">{error}</p>}

      {groups.length > 0 && (
        <ul className="flex flex-col gap-2">
          {groups.map((g) => (
            <li key={g.groupNo} className="flex flex-col gap-2 rounded-lg border border-line px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="t-body-sm font-semibold">
                    {g.groupNo}모둠 · {g.topic}
                  </p>
                  <p className="t-caption">
                    {g.status === "done"
                      ? "완성"
                      : `지금 ${g.currentDrawerName} 차례 (${g.turnIndex + 1}/${g.memberNames.length})`}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {g.image && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={g.image} alt={`${g.groupNo}모둠`} className="h-12 w-16 rounded border border-line bg-white object-cover" />
                  )}
                  {g.status === "drawing" && (
                    <button
                      type="button"
                      onClick={() => void post({ action: "skip", groupNo: g.groupNo })}
                      disabled={busy}
                      className="pill pill-secondary t-body-sm disabled:opacity-60"
                    >
                      건너뛰기
                    </button>
                  )}
                </div>
              </div>
              <ol className="flex flex-wrap gap-1">
                {g.members.map((id, i) => {
                  const drew = i < g.turnIndex;
                  const current = g.status === "drawing" && i === g.turnIndex;
                  const online = g.memberPresent[i] === true;
                  const removable = g.status === "drawing" && i >= g.turnIndex;
                  return (
                    <li
                      key={id}
                      className={`flex items-center gap-1 rounded-full border px-2 py-0.5 t-caption ${
                        current ? "border-ink bg-mint font-semibold" : "border-line"
                      } ${drew ? "text-muted" : ""}`}
                    >
                      <span
                        aria-label={online ? "접속 중" : "접속 안 함"}
                        title={online ? "릴레이 화면에 있음" : "릴레이 화면에 없음"}
                        className={`inline-block h-2 w-2 rounded-full ${online ? "bg-lime border border-ink" : "bg-pink"}`}
                      />
                      <span>
                        {i + 1}. {g.memberNames[i]}
                        {drew ? " (그림)" : ""}
                      </span>
                      {removable && (
                        <button
                          type="button"
                          onClick={() =>
                            void post(
                              { action: "remove", groupNo: g.groupNo, studentId: id },
                              `${g.memberNames[i]} 학생을 ${g.groupNo}모둠 순서에서 뺄까요?`,
                            )
                          }
                          disabled={busy}
                          className="underline disabled:opacity-60"
                        >
                          빼기
                        </button>
                      )}
                    </li>
                  );
                })}
              </ol>
            </li>
          ))}
        </ul>
      )}

      {groups.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <button
            type="button"
            onClick={toggleReveal}
            disabled={busy}
            className={`pill t-body-sm ${reveal ? "pill-secondary" : "pill-primary"} disabled:opacity-60`}
          >
            {reveal ? "공개 끄기(다시 잠금)" : "완성 그림 공개하기"}
          </button>
          <span className="t-caption">
            {reveal
              ? "학생 화면에 모든 모둠 그림이 보이는 중이에요."
              : allDone
                ? "모든 모둠이 완성됐어요. 공개해 함께 보세요."
                : `아직 그리는 중인 모둠이 있어요 (완성 ${doneCount}/${groups.length}).`}
          </span>
        </div>
      )}
    </section>
  );
}
