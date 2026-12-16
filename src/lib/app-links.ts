/**
 * 학생 한 명의 「인간과 인공지능」 제출 기록 전체에서 앱 링크 후보를 모은다 (12/15 교사 요청).
 *
 * 학생이 앱 링크를 낼 칸을 헷갈려 build_url 말고 다른 칸(고침 기록, 소감, 배포 링크 등)에
 * 적은 경우가 많다. 그래서 그 학생 작품 답의 **모든 칸**과 텍스트 안에 섞인 URL 을 훑는다.
 *
 * ## 최신 판정
 *
 * 답 칸에는 칸별 저장 시각이 없다. 대신 출석 기록(attendance.answeredKeys)이 그 시간에
 * 손댄 칸을 남기므로, "그 칸을 마지막으로 손댄 수업 날짜"를 그 링크의 시각으로 본다.
 * 같은 날이면 build_url·deploy_url 을 앞에 둔다(가장 마지막 제출 칸이라서).
 *
 * ## 종류
 *
 *  - published : 게시 링크(*.canva.site, canva.link, vercel 등) - 로그인 없이 열린다
 *  - view      : 캔바 디자인 공개 보기 링크(canva.com/design/<id>/.../view)
 *  - editor    : 편집 링크 - 본인 로그인이 있어야 열려 후순위(대표 링크로는 안 고른다)
 *
 * 같은 디자인 ID(또는 같은 게시 주소)는 최신 하나만 남긴다.
 */

import { EDITOR_URL_RE, PUBLISHED_URL_RE, normalizeUrl } from "./url";

export type AppLinkKind = "published" | "view" | "editor";

export interface AppLinkCandidate {
  url: string;
  kind: AppLinkKind;
  /** 어느 칸에서 찾았나 (답 칸 key) */
  key: string;
  /** 그 칸을 마지막으로 손댄 수업 날짜(YYYY-MM-DD). 모르면 "" */
  date: string;
}

/** 한 칸에서 URL 후보를 뽑는다. 링크 칸은 값 전체, 그 밖의 칸은 글 속 주소만 */
function urlsIn(key: string, value: unknown): string[] {
  const raw = String(value ?? "").trim();
  if (!raw || raw.startsWith("data:")) return [];
  if ((key === "build_url" || key === "deploy_url") && !/\s/.test(raw)) return [normalizeUrl(raw)];
  const out = [...raw.matchAll(/https?:\/\/[^\s"'<>]+/gi)].map((m) => m[0]);
  // 스킴 없이 적은 게시 주소(예: abc.my.canva.site/x)도 줍는다
  for (const m of raw.matchAll(/(?:^|[\s(])((?:[a-z0-9-]+\.)+canva\.site[^\s"'<>]*|canva\.link\/[^\s"'<>]+)/gi)) {
    out.push(normalizeUrl(m[1]));
  }
  return out.map((u) => u.replace(/[.,);\]]+$/, ""));
}

function kindOf(url: string): AppLinkKind | null {
  const s = url.toLowerCase();
  if (EDITOR_URL_RE.test(s)) return "editor";
  if (PUBLISHED_URL_RE.test(s)) return "published";
  if (/canva\.com\/design\/[^\s/]+\/[^\s]*view/i.test(s)) return "view";
  if (/canva\.com\/design\//i.test(s)) return "editor";
  return null;
}

/** 같은 앱으로 볼 묶음 열쇠: 캔바 디자인 ID, 아니면 호스트+경로 */
function sameKey(url: string): string {
  const design = url.match(/canva\.com\/design\/([A-Za-z0-9_-]+)/i);
  if (design) return `design:${design[1]}`;
  try {
    const u = new URL(url);
    return `${u.host.toLowerCase()}${u.pathname.replace(/\/+$/, "").toLowerCase()}`;
  } catch {
    return url.toLowerCase();
  }
}

const TIER: Record<AppLinkKind, number> = { published: 0, view: 1, editor: 2 };
const KEY_FIRST = new Set(["build_url", "deploy_url"]);
/** 링크가 있어도 앱이 아닌 칸 (6차 발표 슬라이드) */
const NOT_APP_KEYS = new Set(["slides_url"]);

/**
 * @param answers  그 학생 작품 답 전체
 * @param keyDates 칸 key → 그 칸을 마지막으로 손댄 수업 날짜 (attendance.answeredKeys 로 만든다)
 * @returns 최신순 후보 목록. 같은 앱은 하나로 묶였다.
 */
export function collectAppLinks(
  answers: Record<string, unknown> | null | undefined,
  keyDates: Record<string, string> = {},
): AppLinkCandidate[] {
  const found: AppLinkCandidate[] = [];
  // 학생이 「내 앱 최종 확인」에서 확정(맞아요·새 링크)했으면 build_url 이 가장 최신이다
  const confirmed = String((answers ?? {}).app_confirm ?? "");
  if (confirmed === "ok" || confirmed === "new") keyDates = { ...keyDates, build_url: "9999-12-31" };
  // 교사가 직접 받아 넣어 준 링크(teacher_app_url, 12/16)도 가장 최신으로 본다.
  // 학생이 그 뒤 팝업에서 새 링크를 내면 같은 날짜에서 build_url 이 앞선다(KEY_FIRST).
  if (String((answers ?? {}).teacher_app_url ?? "").trim()) {
    keyDates = { ...keyDates, teacher_app_url: "9999-12-31" };
  }
  for (const [key, value] of Object.entries(answers ?? {})) {
    // 안내 칸·동료평가·발표 슬라이드(앱이 아니라 발표 자료)는 뺀다
    if (key.startsWith("_") || key.startsWith("pe_") || NOT_APP_KEYS.has(key)) continue;
    for (const url of urlsIn(key, value)) {
      const kind = kindOf(url);
      if (!kind) continue;
      found.push({ url, kind, key, date: keyDates[key] ?? "" });
    }
  }
  found.sort(byFreshness);
  const seen = new Set<string>();
  return found.filter((c) => {
    const k = sameKey(c.url);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** 최신 → 같은 날이면 제출 칸(build_url·deploy_url) 먼저 → 종류(게시 > 보기 > 편집) */
function byFreshness(a: AppLinkCandidate, b: AppLinkCandidate): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  const ka = KEY_FIRST.has(a.key) ? 0 : 1;
  const kb = KEY_FIRST.has(b.key) ? 0 : 1;
  if (ka !== kb) return ka - kb;
  return TIER[a.kind] - TIER[b.kind];
}

const SHORT_RE = /\/\/(?:www\.)?canva\.link\//i;
const shortCache = new Map<string, { kind: AppLinkKind | null; at: number }>();

/**
 * canva.link 짧은 주소가 실제로 어디로 가는지 본다 (12/16 목2기 측정).
 *
 * canva.link 는 캔바 [공유] 버튼이 만드는 짧은 주소라, 게시된 앱이 아니라 **편집 화면**
 * (canva.com/design/.../edit)으로 넘어가는 것이 섞여 있었다. 주소만 보고는 알 수 없어서
 * 서버가 한 번 열어 넘어가는 곳(Location)을 보고 종류를 다시 정한다. 못 열면 그대로 둔다.
 * 학생 정보는 싣지 않고 주소만 요청한다.
 */
export async function resolveShortLinkKind(url: string): Promise<AppLinkKind | null> {
  if (!SHORT_RE.test(url)) return kindOf(url);
  const hit = shortCache.get(url);
  if (hit && Date.now() - hit.at < 6 * 60 * 60 * 1000) return hit.kind;
  let kind: AppLinkKind | null = "published";
  try {
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(3000) });
    const loc = res.headers.get("location") ?? "";
    if (loc) kind = kindOf(loc) ?? (/canva\.com\/(login|signup)/i.test(loc) ? "editor" : "published");
  } catch {
    return "published";
  }
  shortCache.set(url, { kind, at: Date.now() });
  return kind;
}

/** 후보 중 canva.link 를 실제 종류로 바꾸고 다시 줄 세운다 */
export async function resolveShortLinks(candidates: AppLinkCandidate[]): Promise<AppLinkCandidate[]> {
  if (!candidates.some((c) => SHORT_RE.test(c.url))) return candidates;
  const out = await Promise.all(
    candidates.map(async (c) =>
      SHORT_RE.test(c.url) ? { ...c, kind: (await resolveShortLinkKind(c.url)) ?? c.kind } : c,
    ),
  );
  return out.sort(byFreshness);
}

/** 대표 앱 링크: 열리는 것(게시·보기) 중 가장 최신. 없으면 null */
export function bestAppLink(candidates: AppLinkCandidate[]): AppLinkCandidate | null {
  return candidates.find((c) => c.kind !== "editor") ?? null;
}

/** attendance 기록들로 칸 key → 마지막 손댄 날짜 표를 만든다 */
export function keyDatesFrom(
  rows: { date?: string; answeredKeys?: string[] }[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of rows) {
    const d = String(r.date ?? "");
    for (const k of r.answeredKeys ?? []) if (!out[k] || out[k] < d) out[k] = d;
  }
  return out;
}
