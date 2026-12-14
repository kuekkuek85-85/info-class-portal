/**
 * 학생이 만든 HTML 게임(36차)을 포털 안에서 안전하게 돌리기 위한 문서 만들기.
 *
 * 실행은 iframe sandbox="allow-scripts" + srcdoc 으로 한다(html-player.tsx).
 *  - allow-same-origin 이 없어 출처가 비어(opaque) 포털 쿠키·localStorage·부모 화면에 못 닿는다.
 *  - allow-modals·allow-popups·allow-top-navigation·allow-forms 가 없어 알림창·새 창·위쪽 이동·form 제출이 막힌다.
 * 여기서는 그 위에 CSP 를 한 겹 더 씌워 외부로 나가는 요청(fetch·이미지·스크립트 주소)을 막는다.
 * 학교망 밖 사이트를 불러오거나 학생 화면에서 다른 곳으로 데이터를 보내는 것을 막는 용도다.
 */

/** 외부 요청을 막는 CSP. 인라인 스크립트·스타일과 data:/blob: 그림·소리만 허락한다 */
export const SANDBOX_CSP =
  "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; " +
  "img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; " +
  "form-action 'none'; base-uri 'none'; frame-src 'none'; worker-src blob:";

const CSP_META = `<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}">`;

/** 저장·실행할 HTML 의 최대 길이 (Firestore 문서 1MB 안에서 넉넉히) */
// 50000 → 120000 (38차 체스 게임이 4만 자를 넘어 잘리던 문제, 2026-12-11)
export const HTML_MAX_LENGTH = 120000;

/**
 * 학생 HTML 앞에 CSP 를 끼운다. <head> 가 있으면 그 바로 뒤, 없으면 맨 앞에.
 * CSP meta 는 다른 요소보다 먼저 와야 그 뒤 요청에 걸리므로 위치가 중요하다.
 */
export function buildSandboxDoc(html: string): string {
  const source = String(html ?? "").slice(0, HTML_MAX_LENGTH);
  const head = source.match(/<head(\s[^>]*)?>/i);
  if (head && head.index !== undefined) {
    const at = head.index + head[0].length;
    return source.slice(0, at) + CSP_META + source.slice(at);
  }
  const html0 = source.match(/<html(\s[^>]*)?>/i);
  if (html0 && html0.index !== undefined) {
    const at = html0.index + html0[0].length;
    return source.slice(0, at) + `<head>${CSP_META}</head>` + source.slice(at);
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8">${CSP_META}</head><body>${source}</body></html>`;
}

/** 글이 HTML 게임처럼 보이는가 (감상 카드 요약에서 코드 대신 「게임 해 보기」를 띄울 때) */
export function looksLikeHtml(value: string): boolean {
  return /^\s*(<!doctype html|<html|<head|<body|<canvas|<script|<div|<style)/i.test(value);
}

/** 바이브 코딩 기록(JSON)에서 마지막으로 받은 코드를 꺼낸다. 없으면 "" */
export function lastVibeCode(raw: string | undefined): string {
  if (!raw?.trim()) return "";
  try {
    const log = JSON.parse(raw) as { entries?: { code?: string }[] };
    const entries = Array.isArray(log.entries) ? log.entries : [];
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const code = String(entries[i]?.code ?? "").trim();
      if (code) return code;
    }
    return "";
  } catch {
    return "";
  }
}

/**
 * 지금 보여 줄 게임 코드 (2026-12-14 1-4 37차 긴급).
 * 학생이 바이브 코딩으로 새 코드를 받고 「가져오기」를 안 눌러 저장 칸(html)이 옛 AI 코드에 머문 경우,
 * 마지막 AI 코드를 쓴다. 저장 칸이 비었거나 **예전 AI 코드와 똑같을 때만** 바꾼다 -
 * 학생이 손으로 고친 코드(어느 AI 기록과도 다름)는 그대로 둔다.
 */
export function currentGameHtml(html: string | undefined, vibeRaw: string | undefined): string {
  const saved = String(html ?? "");
  if (!vibeRaw?.trim()) return saved;
  let codes: string[] = [];
  try {
    const log = JSON.parse(vibeRaw) as { entries?: { code?: string }[] };
    codes = (Array.isArray(log.entries) ? log.entries : [])
      .map((entry) => String(entry?.code ?? "").trim())
      .filter(Boolean);
  } catch {
    return saved;
  }
  const last = codes.at(-1);
  if (!last) return saved;
  const trimmed = saved.trim();
  if (!trimmed || (trimmed !== last && codes.slice(0, -1).includes(trimmed))) return last;
  return saved;
}

/** 기획 칸들을 모아 바이브 코딩 프롬프트를 만든다(빈 칸은 뺀다) */
export function buildPromptFrom(
  intro: string,
  fields: { key: string; label: string }[],
  answers: Record<string, string>,
): string {
  const lines = fields
    .map((f) => ({ label: f.label, value: String(answers[f.key] ?? "").trim() }))
    .filter((row) => row.value)
    .map((row) => `- ${row.label}: ${row.value.replace(/\s*\n\s*/g, " / ")}`);
  return [intro.trim(), ...lines].filter(Boolean).join("\n");
}
