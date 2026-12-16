/**
 * 분반 명렬표 (주제선택·진로탐색, 요일·기수별) - 교사 대시보드 명렬표 화면에서 쓴다 (2026-12-16 교사 요청).
 * 순수 함수만 둔다 (테스트 가능, 서버·화면 공용).
 */

export type GroupSubject = "mt" | "hai";
export type GroupDay = "tue" | "thu";

export const GROUP_SUBJECT_LABELS: Record<GroupSubject, string> = { mt: "주제선택", hai: "진로탐색" };
export const GROUP_DAY_LABELS: Record<GroupDay, string> = { tue: "화", thu: "목" };
export const GROUP_COHORTS = [1, 2] as const;

/** 분반 열쇠 꼴: mt-tue-1, hai-thu-2 ... */
const GROUP_KEY = /^(mt|hai)-(tue|thu)-([1-9])$/;

export function groupKeyOf(subject: GroupSubject, day: GroupDay, cohort: number): string {
  return `${subject}-${day}-${cohort}`;
}

export function isGroupKey(value: string): boolean {
  return GROUP_KEY.test(value);
}

export function groupLabelOf(groupKey: string): string {
  const m = GROUP_KEY.exec(groupKey);
  if (!m) return groupKey;
  return `${GROUP_SUBJECT_LABELS[m[1] as GroupSubject]} ${GROUP_DAY_LABELS[m[2] as GroupDay]}요일 ${m[3]}기`;
}

/** 교사 임시 좌석(30번)·테스트 좌석(90번 이상)·학번 꼴이 아닌 것 */
export function isExtraSeat(studentId: string): boolean {
  const seat = Number(studentId.slice(-2));
  return !/^\d{5}$/.test(studentId) || seat === 30 || seat >= 90;
}

export interface GroupRosterRow {
  studentId: string;
  name: string;
  classNo: number;
  number: number;
}

/** 학번순 정렬 + (기본) 30번·90번대 빼기 */
export function prepareRoster(rows: GroupRosterRow[], includeExtra = false): GroupRosterRow[] {
  return rows
    .filter((r) => includeExtra || !isExtraSeat(r.studentId))
    .sort((a, b) => a.studentId.localeCompare(b.studentId));
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** 엑셀에서 한글이 깨지지 않게 BOM 을 붙인 CSV. 칸: 번호(차례), 학번, 반, 번호(반 번호), 이름 */
export function groupRosterCsv(rows: GroupRosterRow[]): string {
  const lines = [["순", "학번", "반", "번호", "이름"].map(csvCell).join(",")];
  rows.forEach((r, i) => lines.push([i + 1, r.studentId, r.classNo, r.number, r.name].map(csvCell).join(",")));
  return "﻿" + lines.join("\r\n");
}
