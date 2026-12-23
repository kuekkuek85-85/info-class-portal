/**
 * 수행평가 묶음은 「본인이 낸 모든 기록」을 보여 준다 (12/24 교사: 디지털 시민 리포트, 마이크로비트 수행평가).
 *
 *  - 쓴 글은 자르지 않고 전부
 *  - 링크(MakeCode 공유 링크 등)는 단추로, 링크 칸에 함께 붙여 넣은 코드는 접힌 「코드 보기」로
 *  - 코드 빈칸(_mbNN_mM), 붙여 넣은 코드, 바이브 코딩 기록의 코드는 접힌 「코드 보기」로 (프롬프트는 글로)
 *  - 빼는 것: 게임 HTML 원문, AI 가 써 준 검토(ai_review), LED·주사위·가위바위보 만들기 판의 저장 상태(JSON),
 *    성찰 키(*_reflect, 성찰은 「그때의 성찰」에 따로 나온다)
 * 본인 artifact.answers 만 받는 순수 함수다.
 */
import { looksLikeCode } from "./portfolio-scope.ts";

export const FULL_RECORD_ACTIVITIES: ReadonlySet<string> = new Set(["career-plan", "microbit-makecode"]);

export interface FullItem {
  label: string;
  value: string;
  link: boolean;
  /** 접힌 「코드 보기」로 보여 줄 코드 */
  code?: boolean;
}

/** 만들기 판의 저장 상태·AI 결과처럼 학생이 쓴 글이 아닌 칸 */
const SKIP_KINDS: ReadonlySet<string> = new Set(["ai_review", "led_animator", "dice_builder", "rps_sim", "rps_fill", "rps_judge", "image", "note", "game"]);

const URL_RE = /https?:\/\/[^\s"'<>)]+/g;

/** 바이브 코딩 기록 {entries:[{prompt, code}]} → 프롬프트 글 + 코드 */
function vibeItems(label: string, raw: string): FullItem[] {
  try {
    const parsed = JSON.parse(raw) as { entries?: { prompt?: unknown; code?: unknown }[] };
    const entries = Array.isArray(parsed?.entries) ? parsed.entries : [];
    const out: FullItem[] = [];
    entries.forEach((entry, i) => {
      const n = entries.length > 1 ? ` ${i + 1}` : "";
      const prompt = String(entry?.prompt ?? "").trim();
      const code = String(entry?.code ?? "").trim();
      if (prompt) out.push({ label: `${label}${n} - 내가 쓴 프롬프트`, value: prompt, link: false });
      if (code) out.push({ label: `${label}${n} - 받은 코드`, value: code, link: false, code: true });
    });
    return out;
  } catch {
    return raw.trim() ? [{ label, value: raw.trim(), link: false, code: looksLikeCode(raw) }] : [];
  }
}

/** 코드 빈칸 답 {"a": "...", "b": "..."} → 코드 한 덩어리 */
function fillCode(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object") {
      return Object.values(parsed as Record<string, unknown>)
        .map((v) => String(v ?? "").trimEnd())
        .filter((v) => v.trim())
        .join("\n");
    }
  } catch {
    // 글 그대로
  }
  return raw.trim();
}

/** 글 한 칸: 링크는 단추로, 함께 붙인 코드는 접어서, 나머지 글은 전부 */
function textItems(label: string, value: string): FullItem[] {
  const links = [...new Set(value.match(URL_RE) ?? [])];
  const rest = value.replace(URL_RE, "").trim();
  const out: FullItem[] = links.map((url) => ({ label, value: url, link: true }));
  if (rest && !(links.length > 0 && rest.length < 3)) {
    out.push({ label: links.length > 0 ? `${label} (함께 붙인 글)` : label, value: rest, link: false, code: looksLikeCode(rest) });
  }
  return out;
}

/**
 * 한 활동의 모든 기록. keys 는 활동지 순서(뒤에 활동지에 없는 키를 붙여서), kindOf·labelOf 는 그 칸의 종류·이름.
 * render 는 rows·list·cloze 같은 칸을 읽기 좋은 글로 바꾼다(라우트의 renderAnswer).
 */
export function fullRecordItems(
  keys: string[],
  answers: Record<string, string | undefined>,
  kindOf: (key: string) => string | undefined,
  labelOf: (key: string) => string,
  render: (key: string, raw: string) => string | null,
): FullItem[] {
  const out: FullItem[] = [];
  for (const key of keys) {
    const raw = String(answers[key] ?? "").trim();
    if (!raw) continue;
    if (/_reflect$/.test(key) || /_html$/.test(key)) continue;
    const kind = kindOf(key);
    if (kind && SKIP_KINDS.has(kind)) continue;
    const label = labelOf(key);
    if (kind === "vibe_code") {
      out.push(...vibeItems(label, raw));
      continue;
    }
    if (key.startsWith("_") || kind === "code_fill") {
      const code = fillCode(raw);
      if (code) out.push({ label, value: code, link: false, code: true });
      continue;
    }
    const value = (kind ? render(key, raw) : null) ?? raw;
    out.push(...textItems(label, value));
  }
  return out;
}
