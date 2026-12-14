"use client";

import { useEffect, useRef } from "react";

import { HtmlPlayer } from "@/components/html-player";
import { currentGameHtml, lastVibeCode } from "@/lib/html-sandbox";
import { htmlHash } from "@/lib/play-window";

/**
 * html_play 칸 (36차 ③ 바이브 코딩·미리보기). 코드를 붙여넣거나 바이브 코딩 칸의 마지막 코드를 가져와,
 * 바로 아래에서 실행해 본다. 저장은 일반 자동저장(answers[key])이 한다.
 */
export function HtmlPlayField({
  value,
  onChange,
  maxLength,
  vibeRaw,
  disabled,
}: {
  value: string;
  onChange: (next: string) => void;
  maxLength: number;
  /** htmlFromVibeKey 칸의 기록(JSON). 비면 가져오기 단추를 숨긴다 */
  vibeRaw?: string;
  disabled?: boolean;
}) {
  const fromAi = lastVibeCode(vibeRaw);
  /*
   * AI가 새 코드를 주면 저장 칸이 비었거나 예전 AI 코드 그대로일 때 바로 바꿔 넣는다(12/14 교사 요청).
   * 손으로 고친 코드는 건드리지 않는다(currentGameHtml 규칙). 그래야 투표·감상에 최신 게임이 뜬다.
   */
  useEffect(() => {
    if (disabled) return;
    const next = currentGameHtml(value, vibeRaw);
    if (next !== value) onChange(next.slice(0, maxLength || 120000));
    // vibeRaw 가 바뀔 때(새 AI 코드)만 본다 - value 를 넣으면 손으로 지울 때도 다시 채워 버린다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vibeRaw]);
  /*
   * 37차: 내 게임이 점수 신호를 보내면 「이 코드는 점수 전송 됨」을 서버에 한 번 알린다(점수는 안 보낸다).
   * 저장된 코드와 지문이 같을 때만 서버가 받는다 - 교사 투표 화면의 「점수 전송」 표시가 이것이다.
   * 투표가 없는 차시는 서버가 그냥 넘긴다.
   */
  const reported = useRef("");
  const onScore = () => {
    const hash = htmlHash(value);
    if (reported.current === hash) return;
    reported.current = hash;
    void fetch("/api/student/score-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hash }),
    })
      .then((response) => response.json())
      .then((result) => {
        // 아직 자동저장 전이라 지문이 안 맞으면 다음 점수 때 다시 알린다
        if (!result?.ok || !result.matched) reported.current = "";
      })
      .catch(() => {
        reported.current = "";
      });
  };
  const limit = maxLength || 120000;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {fromAi && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              if (value.trim() && !window.confirm("지금 칸의 코드를 AI가 마지막으로 만든 코드로 바꿀까요?")) return;
              onChange(fromAi.slice(0, limit));
            }}
            className="pill pill-primary t-body-sm disabled:opacity-50"
          >
            AI가 만든 마지막 코드 가져오기
          </button>
        )}
        <span className="t-caption self-center text-muted">
          {value.length.toLocaleString()} / {limit.toLocaleString()}자
        </span>
      </div>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value.slice(0, limit))}
        rows={8}
        spellCheck={false}
        disabled={disabled}
        placeholder="<!DOCTYPE html> 로 시작하는 게임 코드 전체를 붙여넣어요."
        className="field font-mono text-sm"
      />
      <HtmlPlayer html={value} title="내 게임 미리보기" onScore={onScore} />
    </div>
  );
}
