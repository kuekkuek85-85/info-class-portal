import "server-only";

import { FieldPath, FieldValue } from "firebase-admin/firestore";

import type { PollItem, PollStage, PollVote } from "./class-poll";
import { COLLECTIONS } from "./db";
import { db } from "./firebase-admin";
import type { ClassSession, WorksheetQuestion } from "./types";

/**
 * 반 전체 밸런스 투표(class_poll) 저장소. 문서 하나 = 세션 하나의 한 문항(게임).
 *   index  - 지금 문제 번호(0부터, -1 = 아직 시작 전)
 *   stage  - first / shown / result
 *   votes  - { 문제번호: { 학번: PollVote } }   (학생 화면엔 학번을 절대 보내지 않는다)
 *   hidden - { 문제번호: { "학번_first|final": true } }   (교사가 숨긴 이유)
 * 학생 쓰기는 자기 칸(votes.문제.학번)만 필드 경로로 고친다(동시 제출에도 서로 안 덮음).
 */

export interface PollDoc {
  sessionId: string;
  key: string;
  index: number;
  stage: PollStage;
  votes: Record<string, Record<string, PollVote>>;
  hidden: Record<string, Record<string, boolean>>;
  updatedAt: number;
}

function ref(sessionId: string, key: string) {
  return db().collection(COLLECTIONS.classPolls).doc(`${sessionId}__${key}`);
}

/** 세션 활동지에서 그 key 의 class_poll 문항을 찾는다 */
export function findPollQuestion(session: ClassSession, key: string): WorksheetQuestion | null {
  return (session.activity?.worksheet ?? []).find((q) => q.kind === "class_poll" && q.key === key) ?? null;
}

export function pollItemsOf(question: WorksheetQuestion | null): PollItem[] {
  return (question?.pollItems ?? []).filter((i) => i && i.q && (i.choices ?? []).length >= 2);
}

export async function getPoll(sessionId: string, key: string): Promise<PollDoc | null> {
  const snap = await ref(sessionId, key).get();
  if (!snap.exists) return null;
  const d = snap.data() as Partial<PollDoc>;
  return {
    sessionId,
    key,
    index: typeof d.index === "number" ? d.index : -1,
    stage: d.stage === "shown" || d.stage === "result" ? d.stage : "first",
    votes: d.votes ?? {},
    hidden: d.hidden ?? {},
    updatedAt: d.updatedAt ?? 0,
  };
}

/** 교사: 문제 index 를 stage 로 연다(시작·다음 문제). 그 문제의 지난 표는 그대로 둔다 */
export async function setPollState(sessionId: string, key: string, index: number, stage: PollStage): Promise<void> {
  await ref(sessionId, key).set({ sessionId, key, index, stage, updatedAt: Date.now() }, { merge: true });
}

export async function resetPoll(sessionId: string, key: string): Promise<void> {
  await ref(sessionId, key).delete();
}

export async function setReasonHidden(
  sessionId: string,
  key: string,
  index: number,
  reasonRef: string,
  hidden: boolean,
): Promise<void> {
  await ref(sessionId, key).update(
    new FieldPath("hidden", String(index), reasonRef),
    hidden ? true : FieldValue.delete(),
    "updatedAt",
    Date.now(),
  );
}

/** 학생: 자기 칸만 쓴다. crisis 면 이유 글은 저장하지 않고 표시만 남긴다 */
export async function writeVote(input: {
  sessionId: string;
  key: string;
  index: number;
  studentId: string;
  round: "first" | "final";
  choice: number;
  reason: string;
  crisis: boolean;
}): Promise<void> {
  const base = ["votes", String(input.index), input.studentId];
  const choiceField = input.round === "first" ? "first" : "final";
  const reasonField = input.round === "first" ? "firstReason" : "finalReason";
  const pairs: unknown[] = [
    new FieldPath(...base, choiceField),
    input.choice,
    new FieldPath(...base, reasonField),
    input.crisis ? "" : input.reason,
  ];
  if (input.crisis) pairs.push(new FieldPath(...base, "crisis"), true);
  pairs.push("updatedAt", Date.now());
  const [first, value, ...rest] = pairs;
  await ref(input.sessionId, input.key).update(first as FieldPath, value, ...rest);
}
