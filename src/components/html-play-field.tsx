"use client";

import { HtmlPlayer } from "@/components/html-player";
import { lastVibeCode } from "@/lib/html-sandbox";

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
  const limit = maxLength || 50000;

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
      <HtmlPlayer html={value} title="내 게임 미리보기" />
    </div>
  );
}
