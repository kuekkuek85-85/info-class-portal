"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 앱 링크 팝업 (「인간과 인공지능」).
 *
 * 두 가지 쓰임:
 *  1. linkPromptStudentIds: 교사가 콕 집은 학번에게만, 앱 링크를 내라고 띄운다.
 *     기록 어딘가에 열리는 앱 링크가 이미 있으면(서버 appLink) 띄우지 않는다.
 *  2. confirmAll(session.appLinkConfirm, 12/15): **모든 학생**에게 「내 앱 최종 확인」.
 *     서버가 기록 전체에서 찾은 최신 앱 링크를 눌러 볼 수 있게 보여 주고 [맞아요] /
 *     [아니에요, 새 링크 낼게요]를 받는다. 링크가 아예 없으면 바로 제출 칸(1과 같은 화면).
 *     이미 답한 학생(answers.app_confirm 있음)에게는 다시 안 뜬다.
 *
 * 저장은 /api/student/artifact POST 에 linkPrompt: true 를 붙여 보낸다. 서버는 이 표시가 있을
 * 때만 build_url·app_confirm 을 받는다(활동지 자동 저장의 옛 값이 새 링크를 덮지 않게).
 * 마음 체크인 관문과는 독립적으로 화면 위에 뜬다.
 */

interface Props {
  sessionId: string;
  studentId: string;
  promptIds?: string[];
  confirmAll?: boolean;
}

type Mode = "confirm" | "input";

/** 기본 형식 검사. 문제가 있으면 안내 문구, 괜찮으면 "" */
function linkProblem(trimmed: string): string {
  if (!trimmed) return "링크를 붙여넣어 주세요.";
  if (/\s/.test(trimmed) || !/^(https?:\/\/)?[^/\s]+\.[^/\s]+/i.test(trimmed)) {
    return "링크 주소만 붙여넣어 주세요. 예: https://○○○.my.canva.site/...";
  }
  if (/canva\.com\/design\/[^\s/]+\/[^\s]*edit/i.test(trimmed)) {
    return "편집 링크예요. 게시 링크나 [공개 보기 링크]를 넣어 주세요.";
  }
  return "";
}

export function LinkPromptModal({ sessionId, studentId, promptIds, confirmAll }: Props) {
  const targeted = Boolean(confirmAll) || (Array.isArray(promptIds) && promptIds.includes(studentId));

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("input");
  const [found, setFound] = useState("");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // 교사가 "이 링크는 안 열린다"고 표시한 학생(session.appLinkRecheckIds): 확인 대신 새 링크 칸
  const [blocked, setBlocked] = useState("");
  const startedRef = useRef(false);

  const doneKey = `linkPrompt:${sessionId}:${studentId}`;

  useEffect(() => {
    if (!targeted || startedRef.current) return;
    startedRef.current = true;

    try {
      if (sessionStorage.getItem(doneKey) === "done") return;
    } catch {
      /* 저장소가 막혀도 모달은 떠야 한다 */
    }

    let alive = true;
    (async () => {
      let link = "";
      try {
        const res = await fetch("/api/student/artifact", { cache: "no-store" });
        const result = await res.json();
        link = String(result?.appLink?.url ?? "");
        const answered = String(result?.artifact?.answers?.app_confirm ?? "");
        if (result?.appLinkRecheck) {
          // 새 링크를 낼 때까지 매번 뜬다
          if (!alive) return;
          setBlocked(link);
          setFound("");
          setMode("input");
          setOpen(true);
          return;
        }
        if (confirmAll) {
          // 이미 확인했으면 다시 묻지 않는다
          if (answered === "ok" || answered === "new") return;
        } else if (link) {
          // 콕 집은 학생이라도 기록에 열리는 링크가 있으면 띄우지 않는다
          return;
        }
      } catch {
        /* 조회 실패해도 모달은 띄운다 (제출 칸으로) */
      }
      if (!alive) return;
      setFound(link);
      setMode(confirmAll && link ? "confirm" : "input");
      setOpen(true);
    })();

    return () => {
      alive = false;
      startedRef.current = false;
    };
  }, [targeted, doneKey, confirmAll]);

  const dismiss = useCallback(() => {
    // 닫기만. 새로고침하면 또 뜬다
    setOpen(false);
  }, []);

  async function save(answers: Record<string, string>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/student/artifact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ answers, linkPrompt: true }),
      });
      const result = await res.json();
      if (!result?.ok) {
        setError(result?.message ?? "저장하지 못했어요. 다시 눌러 주세요.");
        return;
      }
      try {
        sessionStorage.setItem(doneKey, "done");
      } catch {
        /* 저장은 됐다 */
      }
      setOpen(false);
    } catch {
      setError("저장하지 못했어요. 다시 눌러 주세요.");
    } finally {
      setBusy(false);
    }
  }

  function submitNew() {
    const trimmed = value.trim();
    const problem =
      blocked && trimmed.replace(/^https?:\/\//i, "").replace(/\/+$/, "") === blocked.replace(/^https?:\/\//i, "").replace(/\/+$/, "")
        ? "이 링크는 다른 사람이 열 수 없어요. 캔바에서 [게시]를 다시 눌러 나온 새 링크를 넣어 주세요."
        : linkProblem(trimmed);
    if (problem) {
      setError(problem);
      return;
    }
    void save({ build_url: trimmed, ...(confirmAll || blocked ? { app_confirm: "new" } : {}) });
  }

  if (!targeted || !open) return null;

  return (
    // 휴대폰에서 자판이 올라와 화면이 낮아져도 위가 잘리지 않게: items-start + my-auto + 바깥 스크롤
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4">
      <div className="relative my-auto flex w-full max-w-md flex-col gap-4 rounded-xl border-2 border-ink bg-canvas p-5 shadow-xl">
        <button
          type="button"
          onClick={dismiss}
          aria-label="닫기"
          className="absolute right-3 top-3 rounded-full border border-line px-2 py-0.5 t-body-sm text-muted active:scale-[0.99]"
        >
          ✕
        </button>

        {mode === "confirm" ? (
          <>
            <div className="flex flex-col gap-1 pr-6">
              <p className="t-headline">내 앱 최종 확인</p>
              <p className="t-body-sm text-muted">
                오늘 발표 때 이 링크로 내 앱을 열어요. 눌러서 내 최종 앱이 맞는지 확인해 주세요.
              </p>
            </div>
            <a
              href={found}
              target="_blank"
              rel="noreferrer"
              className="break-all rounded-md bg-cream px-3 py-2 t-body-sm underline"
            >
              {found}
            </a>
            {error && <p className="t-body-sm rounded-md bg-pink px-3 py-2">{error}</p>}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void save({ build_url: found, app_confirm: "ok" })}
                disabled={busy}
                className="pill pill-primary"
              >
                {busy ? "저장하는 중…" : "맞아요"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setValue("");
                  setMode("input");
                }}
                className="pill"
              >
                아니에요, 새 링크 낼게요
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1 pr-6">
              <p className="t-headline">{found || blocked ? "새 앱 링크를 내 주세요" : "앱 게시 링크를 제출해 주세요"}</p>
              {blocked && (
                <p className="t-body-sm rounded-md bg-pink px-3 py-2">
                  지금 낸 링크는 다른 사람이 열 수 없어요. 캔바에서 [게시]를 다시 눌러 링크를 내 주세요.
                </p>
              )}
              <p className="t-body-sm text-muted">
                캔바에서 내 앱을 열고 [게시]를 눌러 나온 링크를 붙여넣어요. 편집 링크는 친구가 못 열어요.
              </p>
              <p className="t-body-sm text-muted">
                게시가 안 되면 [공유] &gt; [공개 보기 링크]를 복사해 넣거나, 손을 들어 선생님께 알려요.
              </p>
            </div>

            <label className="flex flex-col gap-1">
              <span className="t-eyebrow">앱 링크</span>
              <input
                value={value}
                onChange={(event) => setValue(event.target.value)}
                maxLength={1000}
                inputMode="url"
                placeholder="예: https://○○○.my.canva.site/..."
                className="field"
              />
            </label>

            {error && <p className="t-body-sm rounded-md bg-pink px-3 py-2">{error}</p>}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => (found ? setMode("confirm") : dismiss())}
                className="pill flex-1"
              >
                {found ? "뒤로" : "나중에"}
              </button>
              <button
                type="button"
                onClick={submitNew}
                disabled={busy}
                className="pill pill-primary flex-[2]"
              >
                {busy ? "내는 중…" : "제출"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
