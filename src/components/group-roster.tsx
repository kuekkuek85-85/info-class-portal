"use client";

import { useEffect, useState } from "react";

import {
  GROUP_COHORTS,
  GROUP_DAY_LABELS,
  GROUP_SUBJECT_LABELS,
  groupKeyOf,
  groupLabelOf,
  groupRosterCsv,
  prepareRoster,
  type GroupDay,
  type GroupRosterRow,
  type GroupSubject,
} from "@/lib/group-roster";

/**
 * 분반 명렬표 - 주제선택·진로탐색을 요일·기수별로 (2026-12-16 교사 요청).
 * 교사 전용 API(/api/teacher/group-roster)만 읽는다. 내려받기·인쇄는 이 브라우저 안에서만 만든다.
 */

interface ApiRow extends GroupRosterRow {
  extra: boolean;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

export function GroupRoster() {
  const [subject, setSubject] = useState<GroupSubject>("mt");
  const [day, setDay] = useState<GroupDay>("tue");
  const [cohort, setCohort] = useState<number>(1);
  const [includeExtra, setIncludeExtra] = useState(false);
  const [rows, setRows] = useState<ApiRow[] | null>(null);
  const [error, setError] = useState("");

  const groupKey = groupKeyOf(subject, day, cohort);
  const label = groupLabelOf(groupKey);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/teacher/group-roster?groupKey=${encodeURIComponent(groupKey)}`)
      .then((r) => r.json())
      .then((body) => {
        if (cancelled) return;
        if (!body.ok) {
          setError(body.message ?? "명단을 불러오지 못했습니다.");
          setRows([]);
          return;
        }
        setError("");
        setRows(body.students as ApiRow[]);
      })
      .catch(() => {
        if (!cancelled) setError("명단을 불러오지 못했습니다.");
      });
    return () => {
      cancelled = true;
    };
  }, [groupKey]);

  const visible = prepareRoster(rows ?? [], includeExtra);
  const hiddenCount = (rows ?? []).length - prepareRoster(rows ?? [], false).length;

  function download() {
    const blob = new Blob([groupRosterCsv(visible)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `명렬표_${label.replace(/\s+/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function print() {
    const win = window.open("", "_blank");
    if (!win) return;
    const body = visible
      .map(
        (r, i) =>
          `<tr><td>${i + 1}</td><td>${r.studentId}</td><td>${r.classNo}</td><td>${r.number}</td><td>${escapeHtml(r.name)}</td><td class="memo"></td></tr>`,
      )
      .join("");
    win.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(label)} 명렬표</title>` +
        `<style>body{font-family:sans-serif;margin:24px}h1{font-size:18px}table{border-collapse:collapse;width:100%}` +
        `th,td{border:1px solid #444;padding:4px 8px;font-size:13px;text-align:center}td.memo{width:40%}</style></head>` +
        `<body><h1>${escapeHtml(label)} 명렬표 (${visible.length}명)</h1>` +
        `<table><thead><tr><th>순</th><th>학번</th><th>반</th><th>번호</th><th>이름</th><th>비고</th></tr></thead><tbody>${body}</tbody></table>` +
        `<script>window.onload=function(){window.print()}</script></body></html>`,
    );
    win.document.close();
  }

  const pill = (on: boolean) => `rounded-lg px-3 py-1.5 text-sm ${on ? "bg-accent text-white" : "border border-line"}`;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">분반 명렬표 (주제선택·진로탐색)</h2>
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(GROUP_SUBJECT_LABELS) as GroupSubject[]).map((s) => (
          <button key={s} type="button" onClick={() => setSubject(s)} className={pill(subject === s)}>
            {GROUP_SUBJECT_LABELS[s]}
          </button>
        ))}
        <span className="mx-1 text-muted">|</span>
        {(Object.keys(GROUP_DAY_LABELS) as GroupDay[]).map((d) => (
          <button key={d} type="button" onClick={() => setDay(d)} className={pill(day === d)}>
            {GROUP_DAY_LABELS[d]}요일
          </button>
        ))}
        <span className="mx-1 text-muted">|</span>
        {GROUP_COHORTS.map((c) => (
          <button key={c} type="button" onClick={() => setCohort(c)} className={pill(cohort === c)}>
            {c}기
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          <b>{label}</b> {rows === null ? "불러오는 중…" : `${visible.length}명`}
          {!includeExtra && hiddenCount > 0 && (
            <span className="ml-2 text-muted">(선생님·테스트 좌석 {hiddenCount}명 숨김)</span>
          )}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1 text-sm text-muted">
            <input type="checkbox" checked={includeExtra} onChange={(e) => setIncludeExtra(e.target.checked)} />
            30번·90번대 좌석도 보기
          </label>
          <button type="button" onClick={download} disabled={visible.length === 0} className="rounded-lg border border-line px-3 py-1.5 text-sm disabled:opacity-40">
            CSV(엑셀) 내려받기
          </button>
          <button type="button" onClick={print} disabled={visible.length === 0} className="rounded-lg border border-line px-3 py-1.5 text-sm disabled:opacity-40">
            인쇄하기
          </button>
        </div>
      </div>

      {error && <p className="text-sm text-rose-600">{error}</p>}

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full border-collapse text-sm">
          <thead className="bg-card text-left text-xs text-muted">
            <tr>
              <th className="px-3 py-2">순</th>
              <th className="px-3 py-2">학번</th>
              <th className="px-3 py-2">반</th>
              <th className="px-3 py-2">번호</th>
              <th className="px-3 py-2">이름</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r, i) => (
              <tr key={r.studentId} className="border-t border-line">
                <td className="px-3 py-2 tabular-nums text-muted">{i + 1}</td>
                <td className="px-3 py-2 tabular-nums">{r.studentId}</td>
                <td className="px-3 py-2">{r.classNo}</td>
                <td className="px-3 py-2 tabular-nums">{r.number}</td>
                <td className="px-3 py-2">{r.name || <span className="text-muted">(이름 없음)</span>}</td>
              </tr>
            ))}
            {rows !== null && visible.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-muted">
                  이 분반에 등록된 학생이 없습니다.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
