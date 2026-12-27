import "server-only";

import { FieldPath, FieldValue, type Query } from "firebase-admin/firestore";

import { collectAppLinks, keyDatesFrom, resolveShortLinks, type AppLinkCandidate } from "./app-links";
import { dateKeyKST } from "./datetime";
import { db } from "./firebase-admin";
import { pickSeat, type SeatMap, type SeatPick } from "./name-entry";
import { recordCommentId } from "./record-comment-id";
import {
  DEFAULT_RELAY_TOPICS,
  freshPresentIds,
  isTurnExpired,
  planAutoAdvance,
  planLateJoins,
  splitIntoGroups,
  turnStartOf,
  type RelayGroup,
} from "./relay";
import { BOARD_SIZE, emptyBoard, makeDeck, shuffle, type Slot } from "./streams";
import {
  boardDocId,
  leftmostEmpty,
  matchDocId,
  type StreamsBoard,
  type StreamsMatch,
} from "./streams-broadcast";
import { isPeriodOver, periodTime } from "./timetable";
import type {
  Artifact,
  ArtifactFeedback,
  Attendance,
  ClassNo,
  ClassSession,
  LessonPhase,
  LessonPlan,
  MoodEntry,
  QuizAnswer,
  RecordComment,
  Reflection,
  SessionStatus,
  Student,
  TeacherEval,
} from "./types";

/**
 * Firestore 접근 레이어.
 *
 * 정렬은 대부분 메모리에서 한다. 한 반 28명 × 한 학기 규모라 복합 인덱스를 만들어 두는
 * 운영 부담보다 낫고, equality 필터만 쓰면 Firestore 자동 인덱스로 충분하다.
 */

export const COLLECTIONS = {
  students: "students",
  lessonPlans: "lessonPlans",
  classSessions: "classSessions",
  attendance: "attendance",
  moodEntries: "moodEntries",
  reflections: "reflections",
  codeReservations: "codeReservations",
  quizAnswers: "quizAnswers",
  artifacts: "artifacts",
  artifactFeedbacks: "artifactFeedbacks",
  /** 릴레이 그림 모둠 상태 (relay_draw). 문서 ID = `수업ID__g모둠번호`. 이미지가 커서 세션 문서와 분리한다. */
  relayGroups: "relayGroups",
  /** 릴레이 그림 화면 접속 기록 (relay_draw). 문서 ID = `수업ID__학번`. 출석과 별개로 최근 접속 시각만 둔다. */
  relayPresence: "relayPresence",
  /**
   * STREAMS 동기화 개인전(streams_broadcast)의 공유 매치 상태. 문서 ID = 세션ID.
   * 공용 셔플 덱·뽑은 장수·타임스탬프를 담는다(교사만 쓰고 학생은 폴링으로 읽음).
   */
  streamsMatches: "streamsMatches",
  /** STREAMS 동기화 개인전의 학생별 개인 판. 문서 ID = `세션ID__학번`. */
  streamsBoards: "streamsBoards",
  /** 반 전체 밸런스 투표(class_poll) 상태. 문서 ID = `세션ID__문항key`. 이름 없이 분포·이유만 학생에게 나간다 */
  classPolls: "classPolls",
  /** 우리 반 대표 게임 투표 (37차). 문서 ID = `활동ID__반__학번`. 반별로 남아 38차 대회 때 다시 읽는다 */
  gameVotes: "gameVotes",
  /** 교사가 확정한 반 대표 게임. 문서 ID = `활동ID__반` */
  gameVoteResults: "gameVoteResults",
  /** 모든 게임 해 보기와 투표 (41차). 문서 ID = `묶음__학번`. 37차 gameVotes 와 따로 둔다 (explore-vote-store.ts) */
  exploreVotes: "exploreVotes",
  /** 41차 투표 묶음의 교사 설정(뽑는 수·묶는 방법·뺀 게임). 문서 ID = 묶음 */
  exploreBundles: "exploreBundles",
  /** 2차 반대항전 기록 (42차). 문서 ID = `회차__작품ID__학번`. 1차 반대항전(artifactFeedbacks)과 따로 둔다 (contest-round-store.ts) */
  contestRoundScores: "contestRoundScores",
  /**
   * 교사 전용 발표 평가 (인간과 인공지능 7·8차시). 문서 ID = `활동ID__학번`.
   *
   * teacherFeedback(학생에게 보이는 피드백)과 **완전히 분리된** 컬렉션이다. 학생이 닿는
   * 어떤 라우트도 이 컬렉션을 조회하지 않는다 — 교사 /teacher/eval 에서만 읽고 쓴다.
   */
  teacherEvals: "teacherEvals",
  /** 분반 수강 명단. 문서 ID = `분반열쇠__학번` */
  enrollments: "enrollments",
  /** AI 호출 기록. 무엇을 물었는지는 안 남기고 누가·언제·무엇 때문에 불렀는지만 남긴다 */
  aiCallLogs: "aiCallLogs",
  /** 나만의 마음 요정 카드 (정보 나의 정보 일기). 문서 ID = 학번. 무작위 그림 ID 와 소품만, 학생 본인에게만 내려간다 */
  fairyCards: "fairyCards",
  /** 교사 AI 조교 대화방. 문서 ID = 교사 uid. 한 교사의 방 목록을 통째로 담는다 */
  assistantChats: "assistantChats",
  /**
   * AI 호출 상한 카운터. 문서 ID = `수업ID__학번` 과 `수업ID__total`.
   *
   * 메모리로 세면 서버리스 인스턴스마다 따로 놀아 비용 상한이 되지 못한다 (ai-quota.ts).
   */
  aiQuota: "aiQuota",
  /**
   * 반별 도우미 명단 (12차 도우미 선발). 문서 ID = 반 번호 문자열("1"~"4").
   * 이후 프로그래밍·피지컬 차시가 반 단위로 읽어 모둠 도우미로 세운다.
   */
  helpers: "helpers",
  /**
   * 파이썬 타자게임 점수 (12차 도우미 선발). 문서 ID = 학번.
   *
   * 타자게임은 별도 세션(외부 웹앱)에서 열리고, 끝날 때 학번·점수를 /api/typing-score 로
   * 보낸다. 세션이 아니라 **학번**에 묶어 저장하므로, 리더보드가 학번으로 조회한다.
   */
  typingScores: "typingScores",
  /** 생기부 세특 초안. 문서 ID = `회차__과목열쇠__학번` (recordCommentId). */
  recordComments: "recordComments",
  /**
   * 성함 입장 세션(nameEntry, 교사 연수)의 자리 배정표. 문서 ID = 세션ID.
   * { seats: { 학번: { name, key, at } } } - 이름은 이 문서와 그 세션 출석 문서(displayName)에만 둔다.
   */
  seatMaps: "seatMaps",
  meta: "meta",
} as const;

const PURGE_LOG_DOC = "purgeLog";

/** 이미 존재하는 문서에 create()를 호출했을 때 Firestore가 주는 코드 */
const ALREADY_EXISTS = 6;

function isAlreadyExists(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: number }).code === ALREADY_EXISTS;
}

/** 세션 × 학생 조합당 문서 하나. 중복 기록을 구조적으로 막는다. */
export function entryId(sessionId: string, studentId: string): string {
  return `${sessionId}__${studentId}`;
}

function withId<T>(doc: FirebaseFirestore.QueryDocumentSnapshot | FirebaseFirestore.DocumentSnapshot): T {
  return { id: doc.id, ...doc.data() } as T;
}

async function collectAll<T>(query: Query): Promise<T[]> {
  const snap = await query.get();
  return snap.docs.map((doc) => withId<T>(doc));
}

/**
 * 챗봇 범용 조회(queryData)용 원자료 fetch — 컬렉션 하나를 (선택)동등 필터로 좁혀 최대 cap 건.
 *
 * 색인 걱정 없이 안전하게 간다: Firestore 에는 동등 필터 하나만 밀고(자동 색인), 나머지
 * 거르기·정렬은 부르는 쪽이 메모리에서 한다. 한 학기·백여 명 규모라 이 편이 복합 색인
 * 운영보다 낫다. **컬렉션 이름은 부르는 쪽에서 반드시 화이트리스트로 검증한다.**
 */
export async function fetchCollectionRaw(
  collection: string,
  primary: { field: string; value: unknown } | null,
  cap: number,
): Promise<Record<string, unknown>[]> {
  let query: Query = db().collection(collection);
  if (primary) query = query.where(primary.field, "==", primary.value);
  const snap = await query.limit(cap).get();
  return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

// ------------------------------------------------------------------- 학생

export async function getStudent(studentId: string): Promise<Student | null> {
  const doc = await db().collection(COLLECTIONS.students).doc(studentId).get();
  return doc.exists ? withId<Student>(doc) : null;
}

export async function listStudents(classNo?: ClassNo): Promise<Student[]> {
  const base = db().collection(COLLECTIONS.students);
  const query = classNo ? base.where("classNo", "==", classNo) : base;
  const students = await collectAll<Student>(query);
  return students.sort((a, b) => a.studentId.localeCompare(b.studentId));
}

/**
 * 이 수업에 앉아 있어야 할 학생 명단.
 *
 * 정보과는 "그 반 전체" 다. 선택과목은 다르다 — 22명이 5~8반에서 골라 모이므로
 * 반으로는 누가 와야 하는지 알 수 없다. 그래서 분반은 수강 명단을 따로 둔다.
 *
 * 이게 없을 때 대시보드의 "아직 안 들어온 학생" 에 **엉뚱한 1반 28명**이 떴다.
 * 수업 단위의 classNo(데이터 통 번호)를 반으로 읽은 탓이다.
 *
 * 수강 명단을 `students` 에 배열로 넣지 않는 이유: 수강이 바뀔 때마다 명렬표를 건드리게
 * 되고, 명렬표는 정보과가 매 수업 쓰는 문서다.
 */
export async function listRoster(session: {
  classNo: ClassNo;
  groupKey?: string;
  id?: string;
  partSessions?: { sessionId: string; roster: string[] }[];
}): Promise<Student[]> {
  if (!session.groupKey) return listStudents(session.classNo);

  // 보충 세션의 part(리포트 ① / 2부)는 그 part 대상자만 (types.ts partSessions)
  const part = session.id ? partRosterOf(session as { id: string; partSessions?: { sessionId: string; roster: string[] }[] }) : null;
  if (part) {
    const byId = await studentNameMap(part);
    return [...byId.values()].sort((a, b) => a.studentId.localeCompare(b.studentId));
  }

  const rows = await collectAll<{ studentId: string }>(
    db().collection(COLLECTIONS.enrollments).where("groupKey", "==", session.groupKey),
  );
  const byId = await studentNameMap(rows.map((r) => r.studentId));
  return [...byId.values()].sort((a, b) => a.studentId.localeCompare(b.studentId));
}

/**
 * 명단 세션(rosterOnly)에 들어올 수 있는 학생인가. 명단(enrollments)이나 part 명단에 있어야 한다.
 * 보충 세션 코드를 알아낸 다른 학생이 들어와 게임으로 새는 것을 막는다(12/2 약 20명).
 */
export async function isOnSessionRoster(
  session: { groupKey?: string; partSessions?: { roster: string[] }[] },
  studentId: string,
): Promise<boolean> {
  if ((session.partSessions ?? []).some((p) => p.roster.includes(studentId))) return true;
  if (!session.groupKey) return false;
  const snap = await db().collection(COLLECTIONS.enrollments).doc(`${session.groupKey}__${studentId}`).get();
  return snap.exists;
}

/** 학번 → 이름 조회용 맵. 활동 기록에 이름을 조인할 때 쓴다. */
export async function studentNameMap(studentIds: string[]): Promise<Map<string, Student>> {
  const unique = [...new Set(studentIds)].filter(Boolean);
  const map = new Map<string, Student>();
  if (unique.length === 0) return map;

  // Firestore `in` 쿼리는 한 번에 30개까지만 받는다.
  for (let i = 0; i < unique.length; i += 30) {
    const chunk = unique.slice(i, i + 30);
    const snap = await db()
      .collection(COLLECTIONS.students)
      .where(FieldPath.documentId(), "in", chunk)
      .get();
    for (const doc of snap.docs) map.set(doc.id, withId<Student>(doc));
  }
  return map;
}

export async function upsertStudents(students: Omit<Student, "createdAt">[]): Promise<number> {
  const now = Date.now();
  let written = 0;

  // 배치는 500개 제한. 112명이면 한 배치지만 안전하게 나눠 쓴다.
  for (let i = 0; i < students.length; i += 400) {
    const batch = db().batch();
    for (const student of students.slice(i, i + 400)) {
      const ref = db().collection(COLLECTIONS.students).doc(student.studentId);
      batch.set(ref, { ...student, createdAt: now }, { merge: true });
      written += 1;
    }
    await batch.commit();
  }
  return written;
}

export async function deleteStudent(studentId: string): Promise<void> {
  await db().collection(COLLECTIONS.students).doc(studentId).delete();
}

/** 임시 번호로 진입한 학생을 실제 학번에 연결한다 (PRD 3.1 전입·오류 대응) */
export async function linkTemporaryStudent(
  temporaryId: string,
  realStudentId: string,
): Promise<void> {
  await db()
    .collection(COLLECTIONS.students)
    .doc(temporaryId)
    .set({ linkedStudentId: realStudentId }, { merge: true });
}

// --------------------------------------------------------------- 차시 계획

export async function listLessonPlans(): Promise<LessonPlan[]> {
  const plans = await collectAll<LessonPlan>(db().collection(COLLECTIONS.lessonPlans));
  return plans.sort((a, b) => a.lessonNo - b.lessonNo);
}

export async function getLessonPlan(id: string): Promise<LessonPlan | null> {
  const doc = await db().collection(COLLECTIONS.lessonPlans).doc(id).get();
  return doc.exists ? withId<LessonPlan>(doc) : null;
}

export async function createLessonPlan(
  input: Omit<LessonPlan, "id" | "createdAt" | "updatedAt">,
): Promise<LessonPlan> {
  const now = Date.now();
  const ref = await db()
    .collection(COLLECTIONS.lessonPlans)
    .add({ ...input, createdAt: now, updatedAt: now });
  return { id: ref.id, ...input, createdAt: now, updatedAt: now };
}

export async function updateLessonPlan(
  id: string,
  patch: Partial<Omit<LessonPlan, "id" | "createdAt">>,
): Promise<void> {
  await db()
    .collection(COLLECTIONS.lessonPlans)
    .doc(id)
    .set({ ...patch, updatedAt: Date.now() }, { merge: true });
}

export async function deleteLessonPlan(id: string): Promise<void> {
  await db().collection(COLLECTIONS.lessonPlans).doc(id).delete();
}

// --------------------------------------------------------------- AI 조교 대화방

/**
 * 교사 AI 조교 대화방을 서버에 둔다 — 데스크톱·태블릿·휴대폰 어디서 열어도 같은 대화가 뜨게.
 *
 * 교사 한 명의 방 목록 전체를 한 문서(ID = uid)에 통째로 담는다. 방 하나를 고칠 때도 목록을
 * 통째로 다시 쓴다(교사 혼자 쓰는 도구라 쓰기 경합이 없고, 클라이언트가 이미 목록 전체를
 * 들고 있어 단순하다). 대화 글은 텍스트·출처뿐이라 문서 1MB 상한에 한참 못 미친다.
 */
export interface AssistantChatSource {
  label: string;
  course?: string;
  date?: string;
  sessionId?: string;
  href?: string;
}
export interface AssistantChatMsg {
  role: "user" | "assistant";
  text: string;
  sources?: AssistantChatSource[];
}
export interface AssistantChatRoom {
  id: string;
  name: string;
  messages: AssistantChatMsg[];
  updatedAt: number;
}

export async function getAssistantChat(
  uid: string,
): Promise<{ rooms: AssistantChatRoom[]; activeId: string } | null> {
  const doc = await db().collection(COLLECTIONS.assistantChats).doc(uid).get();
  if (!doc.exists) return null;
  const data = doc.data() as { rooms?: AssistantChatRoom[]; activeId?: string } | undefined;
  return { rooms: data?.rooms ?? [], activeId: data?.activeId ?? "" };
}

export async function saveAssistantChat(
  uid: string,
  rooms: AssistantChatRoom[],
  activeId: string,
): Promise<void> {
  await db()
    .collection(COLLECTIONS.assistantChats)
    .doc(uid)
    .set({ rooms, activeId, updatedAt: Date.now() });
}

// ------------------------------------------------------------------- 세션

/**
 * 시각표를 모르는 수업의 최후 방어선.
 *
 * 교시 시각을 아는 수업은 그 시각으로 닫힌다(아래). 리허설처럼 시각표에 없는 교시나
 * 시각표가 등록되지 않은 날짜는 그 규칙이 걸리지 않아, 이 값이 없으면 코드가 며칠씩
 * 살아 있게 된다. 한 수업이 아무리 길어도 여섯 시간을 넘지 않는다.
 */
const AUTO_CLOSE_MS = 6 * 60 * 60 * 1000;

/**
 * 이 세션이 닫혔는가. 학생 쓰기 API가 공통으로 쓴다.
 *
 * 닫히는 경우는 넷이다.
 *  ① 교사가 수업 종료를 눌렀다
 *  ② 그 교시가 끝나고 10분이 지났다 — 종료 버튼을 깜빡해도 코드가 하교 후까지
 *    살아 있지 않다
 *  ③ 시각표를 **모르는** 수업인데 시작한 지 여섯 시간이 지났다 (②가 안 걸리는 경우)
 *  ④ 리허설인데 날짜가 넘어갔다
 *
 * **진짜 수업은 날짜로 닫지 않는다.** 내일 수업을 오늘 미리 열어 확인할 수 있어야 한다 —
 * 내일 4교시는 오늘 기준으로 아직 끝나지 않았으므로 ②에 걸리지 않는다.
 */
export function isSessionClosed(session: ClassSession, now: Date = new Date()): boolean {
  if (session.status === "ended") return true;
  // 아직 시작하지 않은 수업은 "닫힌" 것이 아니다 — 들어갈 수 없을 뿐이다 (findSessionByCode)
  if (session.status !== "active") return false;

  /*
   * 리허설은 **그날 안에서만** 산다.
   *
   * 시각으로 닫지 않는 이유는 방과 후에 걸어보는 것이 목적이어서다. 9교시처럼 시각표에
   * 없는 교시를 쓰므로 ②③ 어느 쪽에도 안 걸린다. 그런데 그러면 영원히 살아서, 사흘 전
   * 리허설이 코드를 계속 붙잡고 있게 된다 — 2자리 코드는 90개뿐이다.
   *
   * 날짜가 넘어가면 닫는다. "오늘 만들어 오늘 걸어 본다" 는 목적은 그대로 지켜지고,
   * 다음 날 아침에는 저절로 치워져 있다.
   */
  if (session.rehearsal) return dateKeyKST(now) > session.date;

  /*
   * part 보충 세션(partSessions)은 교사가 하루에 여러 번 열고 닫는다(2교시에 열었다 닫고 방과 후에 다시).
   * 여섯 시간 자동 만료 대신 교사의 수업 종료와 날짜로만 닫는다.
   */
  if ((session.partSessions?.length ?? 0) > 0) return dateKeyKST(now) > session.date;

  /*
   * 교시 시각을 아는 수업은 **그 시각만** 본다.
   *
   * 시간 상한을 함께 걸면 미리 열어 둔 수업이 정작 수업 날 닫혀 있다 — 하루 전에
   * 확인하려고 켠 것이 여섯 시간 뒤 꺼지고, 다음 날 학생이 못 들어온다.
   */
  const known = periodTime(session.date, session.period) !== null;
  if (known) return isPeriodOver(session.date, session.period, now);

  const startedAt = session.startedAt ?? 0;
  return startedAt > 0 && now.getTime() - startedAt > AUTO_CLOSE_MS;
}

/**
 * 시간이 지난 수업을 실제로 종료 상태로 바꾼다.
 *
 * `isSessionClosed` 는 이미 **판정**은 하고 있었다 — 교시가 끝나고 10분이 지나면 학생은
 * 들어오지도 쓰지도 못한다. 그런데 문서의 status 는 계속 "active" 로 남아서 두 가지가
 * 어긋났다.
 *
 *  · 교사 화면에 며칠 전 수업이 "진행 중"으로 줄줄이 남는다
 *  · **그 코드가 계속 묶여 있다.** reserveCode 는 끝나지 않은 수업의 코드를 피하는데,
 *    2자리 코드는 90개뿐이라 종료를 깜빡한 수업이 쌓이면 쓸 코드가 줄어든다
 *
 * 판정 기준은 `isSessionClosed` 그대로다. 여기서 규칙을 새로 쓰지 않는다 — 두 곳이
 * 조금이라도 달라지면 "학생은 못 들어오는데 화면에는 진행 중" 같은 상태가 다시 생긴다.
 *
 * 그러므로 미리 열어 둔 다음 날 수업은 그대로 살아 있고, 리허설은 그날이 지나면 닫힌다.
 *
 * @returns 실제로 닫은 수업 수
 */
export async function closeExpiredSessions(now: Date = new Date()): Promise<number> {
  const live = await db()
    .collection(COLLECTIONS.classSessions)
    .where("status", "==", "active")
    .get();

  const expired = live.docs.filter((doc) => isSessionClosed(withId<ClassSession>(doc), now));
  if (expired.length === 0) return 0;

  const batch = db().batch();
  for (const doc of expired) {
    // endedAt 은 덮어쓰지 않는다 — 교사가 종료를 눌렀던 기록이 있으면 그 시각이 맞다
    const endedAt = (doc.data().endedAt as number | null) ?? now.getTime();
    batch.set(doc.ref, { status: "ended", endedAt }, { merge: true });
  }
  await batch.commit();
  return expired.length;
}

export async function getSession(id: string): Promise<ClassSession | null> {
  const doc = await db().collection(COLLECTIONS.classSessions).doc(id).get();
  return doc.exists ? withId<ClassSession>(doc) : null;
}

export async function listSessionsByDate(date: string): Promise<ClassSession[]> {
  const sessions = await collectAll<ClassSession>(
    db().collection(COLLECTIONS.classSessions).where("date", "==", date),
  );
  return sessions.sort((a, b) => a.period - b.period || a.classNo - b.classNo);
}

export async function listSessionsByClass(classNo: ClassNo): Promise<ClassSession[]> {
  const sessions = await collectAll<ClassSession>(
    db().collection(COLLECTIONS.classSessions).where("classNo", "==", classNo),
  );
  return sessions.sort(
    (a, b) => (a.date ?? "").localeCompare(b.date ?? "") || (a.period ?? 0) - (b.period ?? 0),
  );
}

export async function listAllSessions(): Promise<ClassSession[]> {
  const sessions = await collectAll<ClassSession>(db().collection(COLLECTIONS.classSessions));
  // 날짜/교시가 빠진 비정상 doc 이 섞여도 정렬이 터지지 않게 null-safe (orphan stub 방어)
  return sessions.sort(
    (a, b) => (a.date ?? "").localeCompare(b.date ?? "") || (a.period ?? 0) - (b.period ?? 0),
  );
}

/**
 * 수업 코드로 세션을 찾는다.
 *
 * **코드는 "수업 시작"부터 "수업 종료"까지 산다.** 날짜로 묶지 않는다.
 *
 * 예전에는 오늘 날짜 + 교시 시각으로 묶었다. 교사가 종료를 깜빡해도 하교 후까지 살아
 * 있지 않게 하려는 것이었는데, 그 규칙이 **내일 수업을 미리 열어 확인하려는 교사도**
 * 똑같이 막았다. 그래서 리허설 수업을 따로 만들어야 했고, 그게 매번 일이 됐다.
 *
 * 이제 교사가 누른 것만 본다. 시작을 눌러야 열리고 종료를 누르면 닫힌다.
 * 깜빡한 경우는 `isSessionClosed` 의 시간 상한이 받는다.
 *
 * 찾은 것이 없을 때 "코드가 틀렸다"와 "아직 시작 전이다"는 학생에게 완전히 다른 말이라,
 * 시작 전 세션도 함께 돌려주고 판단은 부르는 쪽에 맡긴다.
 */
export async function findSessionByCode(code: string): Promise<{
  open: ClassSession | null;
  /** 코드는 맞지만 아직 교사가 시작을 누르지 않은 수업 */
  notStarted: ClassSession | null;
}> {
  const sessions = await collectAll<ClassSession>(
    db().collection(COLLECTIONS.classSessions).where("code", "==", code),
  );

  const open = sessions.find((s) => s.status === "active" && !isSessionClosed(s)) ?? null;
  const notStarted = sessions.find((s) => s.status === "scheduled") ?? null;

  return { open, notStarted };
}

/**
 * 중복 없는 2자리 코드를 **원자적으로** 예약한다.
 *
 * 코드가 더 이상 날짜에 묶이지 않으므로(findSessionByCode 참조) **아직 끝나지 않은
 * 수업 전체에서** 유일해야 한다. 날짜별로만 챙기면 오늘 리허설과 내일 수업이 같은
 * 코드를 받을 수 있고, 그러면 학생이 코드를 쳤을 때 어느 수업으로 갈지 알 수 없다.
 *
 * 조회 후 배정하는 방식은 두 세션을 거의 동시에 만들 때 같은 코드를 내줄 수 있다.
 * 예약 문서 ID를 `날짜__코드`로 고정하고 create()로 만들어 Firestore가 중복을 거부하게 한다.
 * 끝난 수업의 코드는 다시 쓸 수 있다 — 90개뿐이라 영원히 묶어 두면 금방 바닥난다.
 */
export async function reserveCode(date: string): Promise<string> {
  const [reserved, live] = await Promise.all([
    db().collection(COLLECTIONS.codeReservations).where("date", "==", date).get(),
    db().collection(COLLECTIONS.classSessions).where("status", "in", ["scheduled", "active"]).get(),
  ]);

  const used = new Set<string>([
    ...reserved.docs.map((doc) => doc.data().code as string),
    ...live.docs.map((doc) => doc.data().code as string),
  ]);

  const candidates: string[] = [];
  for (let n = 10; n <= 99; n += 1) {
    const code = String(n);
    if (!used.has(code)) candidates.push(code);
  }
  // 뒤에서부터 순서대로 주면 코드를 추측하기 쉬워지므로 섞는다
  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  for (const code of candidates) {
    try {
      await db()
        .collection(COLLECTIONS.codeReservations)
        .doc(codeReservationId(date, code))
        .create({ date, code, createdAt: Date.now() });
      return code;
    } catch (error) {
      // 그 사이 다른 요청이 먼저 가져갔다면 다음 후보로
      if (isAlreadyExists(error)) continue;
      throw error;
    }
  }

  throw new Error(`${date}에 발급 가능한 수업 코드가 없습니다.`);
}

function codeReservationId(date: string, code: string): string {
  return `${date}__${code}`;
}

async function releaseCode(date: string, code: string): Promise<void> {
  await db().collection(COLLECTIONS.codeReservations).doc(codeReservationId(date, code)).delete();
}

/**
 * 세션 문서 ID. (날짜, 교시, 반)이 곧 식별자라 중복 생성이 Firestore 단계에서 막힌다.
 *
 * 분반으로 여는 수업(선택과목)은 반 자리에 분반 열쇠를 쓴다. 분반은 데이터 통으로
 * classNo 1~4 를 나눠 쓰는데, 그대로 두면 같은 날 같은 교시의 정보과 수업과 문서 ID 가
 * 겹칠 수 있다. 이름이 다르면 겹칠 일이 없다.
 */
export function sessionDocId(
  date: string,
  period: number,
  classNo: ClassNo,
  groupKey?: string,
): string {
  return `${date}__${period}__${groupKey || classNo}`;
}

/** 같은 (날짜, 교시, 반) 세션이 이미 있으면 null을 반환한다. 코드 예약도 함께 되돌린다. */
export async function createSession(
  input: Omit<ClassSession, "id" | "createdAt">,
): Promise<ClassSession | null> {
  const now = Date.now();
  const id = sessionDocId(input.date, input.period, input.classNo, input.groupKey);

  try {
    await db()
      .collection(COLLECTIONS.classSessions)
      .doc(id)
      .create({ ...input, createdAt: now });
  } catch (error) {
    if (isAlreadyExists(error)) {
      // 이 세션 때문에 잡아둔 코드를 놓아준다. 안 그러면 90개가 조용히 말라붙는다.
      await releaseCode(input.date, input.code).catch(() => undefined);
      return null;
    }
    throw error;
  }

  return { id, ...input, createdAt: now };
}

export async function updateSession(
  id: string,
  patch: Partial<Omit<ClassSession, "id" | "createdAt">>,
): Promise<void> {
  await db().collection(COLLECTIONS.classSessions).doc(id).set(patch, { merge: true });
}

export async function deleteSession(id: string): Promise<void> {
  const session = await getSession(id);
  await db().collection(COLLECTIONS.classSessions).doc(id).delete();

  // 코드 예약을 함께 풀어 같은 날 다시 쓸 수 있게 한다
  if (session) await releaseCode(session.date, session.code).catch(() => undefined);
}

export async function setSessionStatus(id: string, status: SessionStatus): Promise<void> {
  const patch: Partial<ClassSession> = { status };
  if (status === "active") {
    patch.startedAt = Date.now();
    /*
     * 종료했던 수업을 다시 시작하면 종료 직전 단계로 되돌린다. 종료는 단계를 done 으로 바꾸므로,
     * 이게 없으면 다시 연 수업이 학생에게 끝 화면만 보인다(보충 세션처럼 하루에 여러 번 여닫는 경우).
     */
    const current = await getSession(id);
    if (current?.phase === "done" && current.phaseBeforeEnd) patch.phase = current.phaseBeforeEnd;
  }
  if (status === "ended") {
    const current = await getSession(id);
    if (current && current.phase !== "done") patch.phaseBeforeEnd = current.phase;
    patch.endedAt = Date.now();
    patch.phase = "done";
  }
  await updateSession(id, patch);
}

/** 학생 화면 단계를 바꾼다. 교사만 호출한다. */
export async function setSessionPhase(id: string, phase: LessonPhase): Promise<void> {
  await updateSession(id, { phase });
  phaseCache.delete(id);
}

/**
 * 세션 캐시를 버린다. 교사가 세션 문서를 고친 직후에 부른다.
 *
 * 퀴즈 문항 이동처럼 교실에서 즉시 반영돼야 하는 변경이 캐시 때문에 몇 초 늦으면,
 * 교사는 버튼이 안 먹은 줄 알고 다시 누른다.
 */
export function invalidateSessionCache(id: string): void {
  phaseCache.delete(id);
}

/**
 * 학생 화면이 단계를 따라오려면 짧은 주기로 물어야 한다. 28명이 5초마다 묻는데 그때마다
 * Firestore 를 읽으면 한 차시에 만 건이 넘어 무료 한도(하루 5만 읽기)를 위협한다.
 * 몇 초짜리 캐시만 둬도 읽기가 한 자릿수 배로 줄고, 단계 전환 지연은 체감되지 않는다.
 */
const phaseCache = new Map<string, { session: ClassSession; at: number }>();
const PHASE_CACHE_MS = 3000;

export async function getSessionCached(id: string): Promise<ClassSession | null> {
  const hit = phaseCache.get(id);
  if (hit && Date.now() - hit.at < PHASE_CACHE_MS) return hit.session;

  const session = await getSession(id);
  if (session) phaseCache.set(id, { session, at: Date.now() });
  return session;
}

/**
 * 차시 계획을 고쳤을 때, **아직 시작하지 않은** 세션의 스냅샷만 갱신한다.
 *
 * 교사는 1반 수업을 해보고 부족한 부분을 다음 반 수업 전에 고친다. 이때 이미 끝난 1반
 * 세션까지 소급 변경되면 "1반은 어떤 질문에 답한 것인가"를 알 수 없게 된다 (PRD 5.1).
 *
 * @returns 갱신된 세션 수
 */
export async function syncScheduledSessions(plan: LessonPlan): Promise<number> {
  const snap = await db()
    .collection(COLLECTIONS.classSessions)
    .where("lessonPlanId", "==", plan.id)
    .where("status", "==", "scheduled")
    .get();

  if (snap.empty) return 0;

  const batch = db().batch();
  for (const doc of snap.docs) {
    // 세션마다 분반이 다르다 — 분반별 주소는 그 세션의 분반 것으로 골라 넣는다
    const groupKey = (doc.data() as { groupKey?: string }).groupKey;
    batch.set(doc.ref, snapshotOf(plan, groupKey), { merge: true });
  }
  await batch.commit();
  return snap.size;
}

/**
 * 분반마다 다른 주소를 **그 분반 것 하나로 줄인다.**
 *
 * 캔바 초대 주소가 분반별 그룹으로 따로 나 있어서, 차시 계획은 넷을 다 들고 있다.
 * 활동지는 학생 화면으로 통째로 내려가므로 그대로 두면 화요일 1기 학생의 브라우저에
 * 목요일 2기 초대 토큰까지 실려 간다 — 남의 분반 캔바 그룹에 들어갈 수 있다.
 *
 * 그래서 고른 뒤 **표 자체를 지운다.** 세션 문서에도 남기지 않는다.
 *
 * 반으로 여는 수업(정보과)에는 분반이 없다. 그때는 표를 지우기만 하고 linkUrl 은
 * 계획에 적힌 값을 그대로 쓴다.
 */
function resolveGroupLinks(
  activity: LessonPlan["activity"],
  groupKey?: string,
): LessonPlan["activity"] {
  if (!activity?.worksheet?.some((q) => q.linkUrlByGroup)) return activity;

  return {
    ...activity,
    worksheet: activity.worksheet.map((question) => {
      if (!question.linkUrlByGroup) return question;
      const { linkUrlByGroup, ...rest } = question;
      const picked = groupKey ? linkUrlByGroup[groupKey] : "";
      // 그 분반 주소가 없으면 계획에 적힌 기본 주소로 물러난다 (단추가 사라지는 것보다 낫다)
      return picked ? { ...rest, linkUrl: picked } : rest;
    }),
  };
}

/**
 * 차시 계획에서 세션으로 복사되는 부분. 생성·재배정·동기화가 모두 이 한 곳을 쓴다.
 *
 * `groupKey` 는 분반으로 여는 수업(선택과목)에서만 온다. 분반별로 다른 주소를 고르는 데 쓴다.
 */
export function snapshotOf(plan: LessonPlan, groupKey?: string) {
  return {
    activity: resolveGroupLinks(plan.activity, groupKey),
    moodCheckEnabled: plan.moodCheckEnabled,
    game: plan.game,
    gameExplainer: plan.gameExplainer,
    // 보상 게임(성찰 단계) — 없으면 안 실린다(ignoreUndefinedProperties, 기존 차시 무영향)
    rewardGame: plan.rewardGame,
    progress: plan.progress,
    assessment: plan.assessment,
    video: plan.video,
    videoPrompts: plan.videoPrompts ?? [],
    reflectionQuestions: plan.reflectionQuestions,
    reflectionPublic: plan.reflectionPublic,
    // 퀴즈·활동도 스냅샷에 포함한다. 교사가 2반 수업 전에 문항을 고쳐도 1반이 실제로
    // 답한 문항이 그대로 남아야 응답 분포를 읽을 수 있다 (PRD 5.1).
    quiz: plan.quiz,
    lessonNo: plan.lessonNo,
    title: plan.title,
    /*
     * 차시가 스스로 붙인 단계 이름과 이탈 제외 단계.
     *
     * 여기 빠뜨리면 화면에서 리허설을 만들 때만 조용히 사라진다 — 시드 스크립트는
     * 세션에 직접 써 넣어서 잘 되는데 교사가 버튼으로 만든 수업은 안 된다.
     * 실제로 그렇게 4차시 버튼이 "진도 안내"로 떴다.
     */
    phaseLabels: plan.phaseLabels ?? {},
    focusExempt: plan.focusExempt ?? [],
    /*
     * 교사 버튼 순서도 계획이 정한다 (types.ts 의 phaseOrder). 위 phaseLabels·focusExempt 와
     * 같은 이유로 여기 빠뜨리면 화면·open-info 로 만든 세션에만 조용히 안 실려, 대시보드가
     * LESSON_PHASES 기본 순서로 돌아간다 — 14·15차의 파이썬 타자 단계 순서와 기분 중복 제거가
     * 그 세션에서만 사라진다. 없으면 undefined 라 안 실린다(ignoreUndefinedProperties, 기존 차시 무영향).
     */
    phaseOrder: plan.phaseOrder,
    // 진도 체크 팝업 설정 — 없으면 안 실린다(ignoreUndefinedProperties). 화면에서 팝업 없음
    progressChecks: plan.progressChecks,
    /*
     * 되돌아가기 초기값도 계획이 정한다.
     *
     * 교사가 수업 중에 껐다 켤 수 있는 값이지만, 캔바를 드나드는 차시는 처음부터
     * 켜져 있어야 한다. 위 phaseLabels 와 같은 이유로 여기 빠뜨리면 화면에서 만든
     * 수업에서만 조용히 꺼진 채로 열린다.
     */
    freeNavigation: plan.freeNavigation ?? false,
    // "다 했어요" 제출 버튼 숨김 여부(24차~). phaseLabels 처럼 화면/open 세션에도 실려야 반영된다.
    hideDoneButton: plan.hideDoneButton,
  };
}

// ------------------------------------------------------------- 퀴즈 응답

/**
 * 문항 하나의 답을 기록한다. **이미 고른 문항은 덮어쓰지 않는다.**
 *
 * 정답이 공개된 뒤 슬쩍 바꾸는 것을 막는 것이 목적이라, 잠금은 화면이 아니라 여기서 건다.
 * 화면에서만 막으면 요청을 직접 보내는 것으로 우회된다.
 *
 * @returns 실제로 기록됐는지 (이미 답한 문항이면 false)
 */
export async function recordQuizAnswer(
  input: { sessionId: string; studentId: string; classNo: ClassNo; date: string },
  questionIndex: number,
  choiceIndex: number,
  questionCount: number,
): Promise<boolean> {
  const id = entryId(input.sessionId, input.studentId);
  const ref = db().collection(COLLECTIONS.quizAnswers).doc(id);

  return db().runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    const previous: number[] = doc.exists ? (doc.data()?.answers ?? []) : [];

    // 길이를 문항 수에 맞추고 빈 칸은 -1(미응답)로 채운다
    const answers = Array.from({ length: questionCount }, (_, i) => previous[i] ?? -1);
    if (answers[questionIndex] >= 0) return false;

    answers[questionIndex] = choiceIndex;
    tx.set(ref, { ...input, answers, updatedAt: Date.now() }, { merge: true });
    return true;
  });
}

export async function getQuizAnswer(
  sessionId: string,
  studentId: string,
): Promise<QuizAnswer | null> {
  const doc = await db()
    .collection(COLLECTIONS.quizAnswers)
    .doc(entryId(sessionId, studentId))
    .get();
  return doc.exists ? withId<QuizAnswer>(doc) : null;
}

export async function listQuizAnswers(sessionId: string): Promise<QuizAnswer[]> {
  return collectAll<QuizAnswer>(
    db().collection(COLLECTIONS.quizAnswers).where("sessionId", "==", sessionId),
  );
}

// ----------------------------------------------------------------- 작품

/** 문서 ID = activityId__학번. 차시가 아니라 활동에 묶여야 이어 그리기가 된다. */
export function artifactId(activityId: string, studentId: string): string {
  return `${activityId}__${studentId}`;
}

/**
 * 한 번에 뛸 수 있는 저장 순번의 최대 폭.
 *
 * 정상적인 사용에서 순번은 한 번에 1씩만 올라간다. 30분 수업 내내 그려도 수백을 넘지 않는다.
 */
const REV_MAX_JUMP = 100_000;

export async function getArtifact(
  activityId: string,
  studentId: string,
): Promise<Artifact | null> {
  const doc = await db()
    .collection(COLLECTIONS.artifacts)
    .doc(artifactId(activityId, studentId))
    .get();
  return doc.exists ? withId<Artifact>(doc) : null;
}

export async function getArtifactById(id: string): Promise<Artifact | null> {
  const doc = await db().collection(COLLECTIONS.artifacts).doc(id).get();
  return doc.exists ? withId<Artifact>(doc) : null;
}

export async function listArtifacts(activityId: string, classNo?: ClassNo): Promise<Artifact[]> {
  const base = db().collection(COLLECTIONS.artifacts).where("activityId", "==", activityId);
  const rows = await collectAll<Artifact>(
    classNo ? base.where("classNo", "==", classNo) : base,
  );
  return rows.sort((a, b) => a.studentId.localeCompare(b.studentId));
}

/**
 * 한 학생이 과목·차시를 통틀어 만든 작품 전부.
 *
 * 교사 챗봇이 "이 학생 산출물 찾아줘" 에 답할 때 쓴다. 작품은 activityId 로 묶이지만
 * 여기서는 학생 하나를 가로질러 본다 — 문서에 studentId 필드가 있어 그대로 질의된다.
 */
/** 이 세션이 part 보충 세션이면 그 part 대상 학번 목록, 아니면 null */
export function partRosterOf(session: { id: string; partSessions?: { sessionId: string; roster: string[] }[] }): string[] | null {
  const part = (session.partSessions ?? []).find((p) => p.sessionId === session.id);
  return part ? part.roster : null;
}

/**
 * 세션 화면(교사 작품 목록·학생 감상)에 쓸 작품 목록.
 *
 * 보통은 그 반(classNo) 것이다. rosterOnly 세션(반이 섞인 보충)은 활동 통이 원래 반 수업과 같아서
 * 반으로 거르면 한 반 전체가 나온다. 명단(enrollments)과 이 세션 출석에 있는 학생 것만 남긴다.
 */
export async function listSessionArtifacts(
  session: { id: string; classNo: ClassNo; groupKey?: string; rosterOnly?: boolean; partSessions?: { sessionId: string; roster: string[] }[] },
  activityId: string,
): Promise<Artifact[]> {
  if (!session.rosterOnly) return listArtifacts(activityId, session.classNo);
  // part 보충 세션은 그 part 대상자만 (출석만 한 학생·테스트 학번은 빼고)
  const part = partRosterOf(session);
  if (part) {
    const only = new Set(part);
    return (await listArtifacts(activityId)).filter((row) => only.has(row.studentId));
  }
  const [rows, roster, attendance] = await Promise.all([
    listArtifacts(activityId),
    listRoster(session),
    listAttendance(session.id),
  ]);
  const allowed = new Set([...roster.map((s) => s.studentId), ...attendance.map((a) => a.studentId)]);
  return rows.filter((row) => allowed.has(row.studentId));
}

export async function listArtifactsByStudent(studentId: string): Promise<Artifact[]> {
  const rows = await collectAll<Artifact>(
    db().collection(COLLECTIONS.artifacts).where("studentId", "==", studentId),
  );
  return rows.sort((a, b) => a.activityId.localeCompare(b.activityId));
}

// --------------------------------------------------- 교사 전용 발표 평가 (7·8차)

/**
 * 교사 전용 발표 평가 문서 ID = `활동ID__학번` (artifactId 와 같은 꼴, 다른 컬렉션).
 * teacherFeedback 과 완전히 분리돼 있어 학생 라우트가 이 컬렉션을 조회하지 않는다.
 */
export function teacherEvalId(activityId: string, studentId: string): string {
  return `${activityId}__${studentId}`;
}

export async function getTeacherEval(
  activityId: string,
  studentId: string,
): Promise<TeacherEval | null> {
  const doc = await db()
    .collection(COLLECTIONS.teacherEvals)
    .doc(teacherEvalId(activityId, studentId))
    .get();
  return doc.exists ? withId<TeacherEval>(doc) : null;
}

export async function listTeacherEvals(
  activityId: string,
  classNo?: ClassNo,
): Promise<TeacherEval[]> {
  const base = db().collection(COLLECTIONS.teacherEvals).where("activityId", "==", activityId);
  return collectAll<TeacherEval>(classNo ? base.where("classNo", "==", classNo) : base);
}

/** 교사 평가를 저장(병합)한다. 교사 화면(/teacher/eval)에서만 호출한다. */
export async function setTeacherEval(rec: {
  activityId: string;
  studentId: string;
  classNo: ClassNo;
  scores: Record<string, number>;
  comment: string;
  by: string;
}): Promise<void> {
  const id = teacherEvalId(rec.activityId, rec.studentId);
  await db()
    .collection(COLLECTIONS.teacherEvals)
    .doc(id)
    .set(
      {
        id,
        activityId: rec.activityId,
        studentId: rec.studentId,
        classNo: rec.classNo,
        scores: rec.scores,
        comment: rec.comment,
        at: Date.now(),
        by: rec.by,
      },
      { merge: true },
    );
}

// --------------------------------------------------------------- 도우미 명단

/**
 * 반별 도우미 명단 (12차 도우미 선발). 문서 ID = 반 번호 문자열.
 *
 * 교사가 대시보드에서 자동 top7 을 확인해 「확정」을 누르면 여기 저장된다. 이후
 * 프로그래밍·피지컬 차시가 반 단위로 읽어 모둠 도우미로 세운다. 한 반의 명단을 통째로
 * 덮어쓴다(교사 혼자 쓰는 도구라 쓰기 경합이 없다).
 */
export interface ClassHelpers {
  classNo: number;
  /** 순위대로 저장한 학번 목록(상위가 앞) */
  studentIds: string[];
  /** 확정한 근거 세션 — 나중에 어느 선발에서 나온 명단인지 알 수 있게 */
  sessionId: string;
  updatedAt: number;
}

export async function getClassHelpers(classNo: number): Promise<ClassHelpers | null> {
  const doc = await db().collection(COLLECTIONS.helpers).doc(String(classNo)).get();
  return doc.exists ? (doc.data() as ClassHelpers) : null;
}

export async function saveClassHelpers(
  classNo: number,
  studentIds: string[],
  sessionId: string,
): Promise<void> {
  await db()
    .collection(COLLECTIONS.helpers)
    .doc(String(classNo))
    .set({ classNo, studentIds, sessionId, updatedAt: Date.now() });
}

// --------------------------------------------------------------- 타자게임 점수

/**
 * 타자게임 점수를 **최고점만** 저장한다 (12차, 학번에 묶임).
 *
 * 외부 타자게임 앱이 /api/typing-score 로 보낸 점수를 저장한다. 여러 번 도전하므로
 * **더 높을 때만** 갱신한다 — 트랜잭션으로 읽고 비교해, 동시에 두 번 도착해도 낮은
 * 점수가 높은 점수를 덮지 않는다. score 는 라우트에서 이미 0~100 정수로 정제해 넘긴다.
 */
export async function saveTypingScore(studentId: string, score: number): Promise<void> {
  const ref = db().collection(COLLECTIONS.typingScores).doc(studentId);
  await db().runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    const prev = doc.exists ? Number(doc.data()?.score ?? 0) : 0;
    if (doc.exists && prev >= score) return; // 최고점이 이미 더 높다 — 그대로 둔다
    tx.set(ref, { studentId, score, updatedAt: Date.now() }, { merge: true });
  });
}

export async function getTypingScore(studentId: string): Promise<number | null> {
  const doc = await db().collection(COLLECTIONS.typingScores).doc(studentId).get();
  return doc.exists ? Number(doc.data()?.score ?? 0) : null;
}

/**
 * 여러 학번의 타자 점수를 한 번에 읽어 학번→점수 맵으로 (리더보드가 쓴다).
 *
 * Firestore `in` 은 한 번에 30개까지라 나눠 조회한다 (studentNameMap 과 같은 방식).
 * 점수가 없는 학번은 맵에 안 들어간다 — 부르는 쪽에서 0 으로 본다.
 */
export async function listTypingScores(studentIds: string[]): Promise<Map<string, number>> {
  const unique = [...new Set(studentIds)].filter(Boolean);
  const map = new Map<string, number>();
  if (unique.length === 0) return map;

  for (let i = 0; i < unique.length; i += 30) {
    const chunk = unique.slice(i, i + 30);
    const snap = await db()
      .collection(COLLECTIONS.typingScores)
      .where(FieldPath.documentId(), "in", chunk)
      .get();
    for (const doc of snap.docs) map.set(doc.id, Number(doc.data()?.score ?? 0));
  }
  return map;
}

/**
 * 없으면 만들고 있으면 그대로 돌려준다. 그림판 첫 진입에서 쓴다.
 *
 * 만들 때는 반드시 create() 를 쓴다. merge 저장으로 만들면, 거의 동시에 들어온 두 요청 중
 * 늦은 쪽이 이미 만들어진 문서 위에 빈 기본값(`strokes: []`, `saveRev: 0`)을 덮어써서
 * 그 사이 저장된 그림과 순번을 날린다.
 */
export async function ensureArtifact(input: {
  activityId: string;
  studentId: string;
  classNo: ClassNo;
  year: number;
}): Promise<Artifact> {
  const existing = await getArtifact(input.activityId, input.studentId);
  if (existing) return existing;

  const now = Date.now();
  const doc: Omit<Artifact, "id"> = {
    activityId: input.activityId,
    studentId: input.studentId,
    classNo: input.classNo,
    place: "",
    year: input.year,
    strokes: [],
    texts: [],
    answers: {},
    traits: [],
    sources: { site: "", ai: "" },
    status: "draft",
    hidden: false,
    saveRev: 0,
    createdAt: now,
    updatedAt: now,
  };
  const id = artifactId(input.activityId, input.studentId);
  try {
    await db().collection(COLLECTIONS.artifacts).doc(id).create(doc);
    return { id, ...doc };
  } catch (error) {
    // 그 사이 다른 요청이 먼저 만들었다면 그쪽 것을 그대로 쓴다
    if (!isAlreadyExists(error)) throw error;
    const created = await getArtifact(input.activityId, input.studentId);
    if (created) return created;
    throw error;
  }
}

/**
 * AI 호출 한 번을 기록한다.
 *
 * **무엇을 물었는지는 안 남긴다.** 누가·언제·어느 기능 때문에 불렀는지만 남는다 —
 * 남용을 확인하는 데는 그것으로 충분하고, 학생이 실제로 쓴 문장을 따로 저장할 이유가
 * 없다 (개인정보처리방침 §7과 같은 원칙). 프롬프트 본문과 응답 전문도 마찬가지다.
 *
 * `source`·`reason`·`latencyMs` 는 **수업 당일 판단용**이다. 학생 화면은 AI 가 왔는지
 * 고정 질문이 왔는지 구분해 주지 않으므로 (그래야 수업이 안 멈춘다), 오늘 AI 가 실제로
 * 돌았는지 알 수 있는 곳이 여기뿐이다. 아침에 교실 네트워크에서 한 번 눌러 보고
 * `reason` 이 "ok" 인지 확인하는 것이 학교망 차단을 잡는 유일한 방법이다.
 */
export async function logAiCall(input: {
  studentId: string;
  lessonNo: number;
  feature: string;
  sessionId?: string;
  source?: "ai" | "fallback";
  reason?: string;
  latencyMs?: number;
}): Promise<void> {
  await db()
    .collection(COLLECTIONS.aiCallLogs)
    .add({ ...input, createdAt: Date.now() });
}

export async function updateArtifact(
  id: string,
  patch: Partial<Omit<Artifact, "id" | "createdAt">>,
): Promise<void> {
  await db()
    .collection(COLLECTIONS.artifacts)
    .doc(id)
    .set({ ...patch, updatedAt: Date.now() }, { merge: true });
}

/**
 * 그림을 저장한다. append 는 새로 그은 획만, replace 는 통째로.
 *
 * 트랜잭션으로 읽고 쓰는 이유 두 가지.
 *  ① 두 요청이 겹치면 각자 읽은 배열에 각자 덧붙여 한쪽 획이 통째로 사라진다.
 *  ② **도착 순서가 뒤집힐 수 있다.** 자동저장이 날아가는 중에 학생이 화면을 떠나
 *     마지막 저장이 함께 출발하면, 늦게 도착한 옛 요청이 최신 그림을 덮어쓴다.
 *     그래서 저장 순번(saveRev)이 더 낮은 요청은 조용히 버린다.
 *
 * @returns 저장 뒤의 대략적인 문서 크기, 거부 여부, 뒤늦게 온 요청인지
 */
export async function writeStrokes(
  id: string,
  input: {
    mode: "append" | "replace";
    strokes: Artifact["strokes"];
    texts?: Artifact["texts"];
    rev: number;
  },
  limits: { warn: number; reject: number },
): Promise<{
  size: number;
  rejected: boolean;
  total: number;
  stale: boolean;
  /** 서버가 지금 들고 있는 순번. 클라이언트가 여기에 맞춰 다시 센다 */
  serverRev: number;
}> {
  return db().runTransaction(async (tx) => {
    const ref = db().collection(COLLECTIONS.artifacts).doc(id);
    const doc = await tx.get(ref);
    const current: Artifact["strokes"] = doc.exists ? (doc.data()?.strokes ?? []) : [];
    const storedRev: number = doc.exists ? (doc.data()?.saveRev ?? 0) : 0;

    /*
     * 순번이 터무니없이 크면 받지 않는다.
     *
     * 요청을 직접 만들어 순번을 아주 큰 값으로 한 번 저장해 버리면, 그 뒤로 정상적인
     * 저장이 전부 "옛 요청"으로 버려진다. 자기 그림만 못 쓰게 만드는 짓이지만,
     * 한 번 그렇게 되면 되돌릴 방법이 화면에 없다.
     */
    if (!Number.isSafeInteger(input.rev) || input.rev > storedRev + REV_MAX_JUMP) {
      return {
        size: roughSize(current),
        rejected: false,
        total: current.length,
        stale: true,
        serverRev: storedRev,
      };
    }

    // 이미 더 최신 저장이 들어와 있다 — 이 요청은 늦게 도착한 옛것이므로 버린다.
    // 현재 순번을 함께 돌려줘 클라이언트가 한 번에 따라잡게 한다 (그리기 화면을
    // 다시 열면 순번이 0부터 시작해 한동안 계속 버려지는 것을 막는다).
    if (input.rev <= storedRev) {
      return {
        size: roughSize(current),
        rejected: false,
        total: current.length,
        stale: true,
        serverRev: storedRev,
      };
    }

    const merged = input.mode === "replace" ? input.strokes : [...current, ...input.strokes];
    const size = roughSize(merged);

    // 한도를 넘으면 새 획만 거부한다. 통째로 실패시키면 이미 그린 것까지 못 올린다.
    // 순번도 올리지 않는다 — 아무것도 쓰지 않았으므로.
    if (size > limits.reject) {
      return {
        size: roughSize(current),
        rejected: true,
        total: current.length,
        stale: false,
        serverRev: storedRev,
      };
    }

    const patch: Record<string, unknown> = {
      strokes: merged,
      saveRev: input.rev,
      updatedAt: Date.now(),
    };
    // 텍스트도 같은 트랜잭션에서 쓴다. 따로 쓰면 획과 텍스트가 서로 다른 시점의
    // 상태로 섞일 수 있다.
    if (input.texts) patch.texts = input.texts;

    tx.set(ref, patch, { merge: true });
    return { size, rejected: false, total: merged.length, stale: false, serverRev: input.rev };
  });
}

/** 획 배열이 Firestore 문서에서 차지하는 크기의 근사값. 숫자 하나를 8바이트로 본다. */
export function roughSize(strokes: Artifact["strokes"]): number {
  let bytes = 0;
  for (const stroke of strokes) {
    bytes += 32 + stroke.p.length * 8;
  }
  return bytes;
}

// --------------------------------------------------------------- 피드백

export function feedbackId(artifact: string, authorId: string): string {
  return `${artifact}__${authorId}`;
}

/**
 * 피드백을 남기거나 고친다.
 *
 * **보내지 않은 칸은 건드리지 않는다.** 이모지만 눌렀는데 이미 써 둔 글이 지워지면
 * 학생은 자기가 뭘 잘못했는지 모른다. 반대로 글만 고쳤을 때 눌러 둔 이모지도 남아야 한다.
 * authorReply 는 작품 주인이 쓰는 값이라 여기서 아예 다루지 않는다.
 */
export async function upsertFeedback(
  input: Pick<ArtifactFeedback, "artifactId" | "authorId" | "ownerId" | "classNo"> &
    Partial<Pick<ArtifactFeedback, "foundTech" | "question" | "reactions" | "good" | "practiceBest">>,
): Promise<void> {
  const id = feedbackId(input.artifactId, input.authorId);
  const ref = db().collection(COLLECTIONS.artifactFeedbacks).doc(id);
  const existing = await ref.get();
  const now = Date.now();

  const patch: Record<string, unknown> = {
    artifactId: input.artifactId,
    authorId: input.authorId,
    ownerId: input.ownerId,
    classNo: input.classNo,
    createdAt: existing.exists ? (existing.data()?.createdAt ?? now) : now,
    updatedAt: now,
  };
  if (input.foundTech !== undefined) patch.foundTech = input.foundTech;
  if (input.question !== undefined) patch.question = input.question;
  if (input.good !== undefined) patch.good = input.good;
  // 연습 기록은 자동 저장된 값과 둘 중 큰 값만 남긴다 (피드백 16)
  if (input.practiceBest !== undefined) {
    const prev = existing.data()?.practiceBest;
    patch.practiceBest = typeof prev === "number" ? Math.max(prev, input.practiceBest) : input.practiceBest;
    // 순위표 동점 처리용: 기록이 실제로 오른 때만 시각을 남긴다
    if (typeof prev !== "number" || input.practiceBest > prev) patch.practiceAt = now;
  }
  // 글을 고치면 교사 승인을 다시 받는다 (38차 승인 모드 - 승인 뒤 바꿔 쓰는 것을 막는다)
  if (input.foundTech !== undefined || input.question !== undefined || input.good !== undefined) {
    patch.approvedByTeacher = false;
  }
  if (input.reactions !== undefined) {
    patch.reactions = input.reactions;
    // 하나만 누를 수 있던 시절의 값이 남아 있으면 지운다 (두 곳을 같이 읽지 않도록)
    patch.reaction = "";
  }

  await ref.set(patch, { merge: true });
}

/**
 * 「해봄」 표시 (38차 피드백 13): 친구 게임을 연 순간 그 작품의 내 피드백 문서에 playedAt 을 적는다.
 * 글·승인·updatedAt 은 건드리지 않는다(교사 피드 차례가 안 흔들리게). playedAt 은 처음 연 시각.
 * 39차 실시간 현황(12/16 교사): 열 때마다 openedAt(마지막으로 연 시각)도 적는다. 문서 하나를 덮어써서 쓰기가 늘지 않는다.
 */
export async function markPlayed(
  input: Pick<ArtifactFeedback, "artifactId" | "authorId" | "ownerId" | "classNo">,
): Promise<void> {
  const id = feedbackId(input.artifactId, input.authorId);
  const ref = db().collection(COLLECTIONS.artifactFeedbacks).doc(id);
  const existing = await ref.get();
  const now = Date.now();
  await ref.set(
    existing.exists
      ? { openedAt: now, ...(existing.data()?.playedAt ? {} : { playedAt: now }) }
      : { ...input, createdAt: now, updatedAt: now, playedAt: now, openedAt: now },
    { merge: true },
  );
}

/**
 * 연습 최고 기록 자동 저장 (38차 피드백 16): 점수 신호가 오면 그 작품의 내 피드백 문서에 practiceBest 를
 * 더 클 때만 적는다. 글·승인·updatedAt 은 그대로 (교사 피드는 글 있는 것만 보고, 차례도 안 흔들린다).
 * 점수가 왔다는 건 게임을 연 것이라 playedAt 도 없으면 채운다.
 */
export async function recordPracticeBest(
  input: Pick<ArtifactFeedback, "artifactId" | "authorId" | "ownerId" | "classNo">,
  score: number,
): Promise<number> {
  const id = feedbackId(input.artifactId, input.authorId);
  const ref = db().collection(COLLECTIONS.artifactFeedbacks).doc(id);
  return db().runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    const data = existing.data();
    const prev = typeof data?.practiceBest === "number" ? data.practiceBest : -1;
    const now = Date.now();
    // 39차 실시간 현황: 판마다 판수·최근 점수·최근 시각을 같은 문서에 (최고 기록은 더 클 때만)
    const plays = (typeof data?.plays === "number" ? data.plays : 0) + 1;
    const live = { plays, lastScore: score, lastScoreAt: now };
    tx.set(
      ref,
      existing.exists
        ? {
            ...live,
            ...(score > prev ? { practiceBest: score, practiceAt: now } : {}),
            ...(data?.playedAt ? {} : { playedAt: now }),
          }
        : { ...input, createdAt: now, updatedAt: now, playedAt: now, practiceBest: score, practiceAt: now, ...live },
      { merge: true },
    );
    return Math.max(prev, score);
  });
}

/** 교사 숨기기·승인 (38차). 문서가 없으면 아무것도 안 한다 */
export async function moderateFeedback(
  id: string,
  patch: Partial<Pick<ArtifactFeedback, "hiddenByTeacher" | "approvedByTeacher">>,
): Promise<boolean> {
  const ref = db().collection(COLLECTIONS.artifactFeedbacks).doc(id);
  if (!(await ref.get()).exists) return false;
  await ref.set(patch, { merge: true });
  return true;
}

/** 작품 주인이 남기는 한 줄 응답 */
export async function replyToFeedback(id: string, reply: string): Promise<void> {
  await db()
    .collection(COLLECTIONS.artifactFeedbacks)
    .doc(id)
    .set({ authorReply: reply, updatedAt: Date.now() }, { merge: true });
}

export async function listFeedbacksFor(artifactIds: string[]): Promise<ArtifactFeedback[]> {
  const unique = [...new Set(artifactIds)].filter(Boolean);
  if (unique.length === 0) return [];

  const rows: ArtifactFeedback[] = [];
  // Firestore `in` 은 한 번에 30개까지
  for (let i = 0; i < unique.length; i += 30) {
    rows.push(
      ...(await collectAll<ArtifactFeedback>(
        db()
          .collection(COLLECTIONS.artifactFeedbacks)
          .where("artifactId", "in", unique.slice(i, i + 30)),
      )),
    );
  }
  return rows.sort((a, b) => a.createdAt - b.createdAt);
}

/** 작품 주인(ownerId)들이 받은 동료 피드백을 한 번에 — AI 조교의 topFeedback 집계용 */
export async function listFeedbacksByOwners(ownerIds: string[]): Promise<ArtifactFeedback[]> {
  const unique = [...new Set(ownerIds)].filter(Boolean);
  if (unique.length === 0) return [];
  const rows: ArtifactFeedback[] = [];
  // Firestore `in` 은 한 번에 30개까지
  for (let i = 0; i < unique.length; i += 30) {
    rows.push(
      ...(await collectAll<ArtifactFeedback>(
        db()
          .collection(COLLECTIONS.artifactFeedbacks)
          .where("ownerId", "in", unique.slice(i, i + 30)),
      )),
    );
  }
  return rows;
}

/** 내가 쓴 피드백 — 갤러리에서 "이미 남겼는지" 표시에 쓴다 */
export async function listFeedbacksByAuthor(
  authorId: string,
  artifactIds: string[],
): Promise<ArtifactFeedback[]> {
  const all = await listFeedbacksFor(artifactIds);
  return all.filter((row) => row.authorId === authorId);
}

// ------------------------------------------------------------------- 출석

export async function recordAttendance(input: Omit<Attendance, "id">): Promise<void> {
  const id = entryId(input.sessionId, input.studentId);
  const ref = db().collection(COLLECTIONS.attendance).doc(id);
  // 이미 있으면 최초 접속 시각을 유지한다. 재접속으로 출석 시각이 밀리면 안 된다.
  const existing = await ref.get();
  if (existing.exists) return;
  await ref.set(input);
}

/**
 * 지난 차시에서 이어지는 제출 단계를 오늘 출석 문서에 옮겨 적는다.
 *
 * ## 왜 필요한가
 *
 * 작품은 **활동**에 묶이고(career-plan), 출석은 **세션**에 묶인다. 그래서 7차시에 2차를
 * 내고 검토를 못 받은 학생이 8차시에 들어오면, 자기 화면은 2차 대기로 뜨는데(작품에서
 * 읽는다) 교사의 검토 대기 줄에는 안 뜬다(출석에서 읽는다). **학생은 기다리는데 선생님
 * 화면에는 아무도 없는** 상태다 — 8차시를 여는 시점에 1반 8명, 3반 5명, 4반 4명이 그랬다.
 *
 * ## 판정 여부도 같이 옮긴다
 *
 * 단계만 옮기면 지난 시간에 「고치기」를 받은 학생까지 수업 시작부터 줄에 선다. 아직
 * 아무것도 안 고쳤는데 말이다. 그래서 판정을 받은 때(`teacherFeedback.at`)를 검토
 * 시각으로 함께 옮겨, 그 학생은 **고쳐서 2차를 다시 낼 때** 줄에 서게 한다
 * (recordSubmitStage 가 그때 이 값을 지운다).
 *
 * 자기 점검 답은 작품의 답 칸에서 가져온다 — 대기 줄의 순서를 정하는 값이다.
 *
 * 읽기는 학생당 1건, 그 수업에 처음 들어올 때 한 번이다.
 */
export async function carryOverSubmitStage(
  sessionId: string,
  studentId: string,
  activityId: string,
): Promise<void> {
  const ref = db().collection(COLLECTIONS.attendance).doc(entryId(sessionId, studentId));
  const entry = await ref.get();
  // 출석이 없거나 오늘 이미 뭔가 냈으면 손대지 않는다
  if (!entry.exists) return;
  if (((entry.data() as Attendance).submitStage ?? 0) > 0) return;

  const artifact = await getArtifact(activityId, studentId);
  const stage = artifact?.submitStage ?? 0;
  if (!artifact || stage < 1) return;

  /*
   * 낸 것이 판정보다 나중이면 아직 기다리는 중이다.
   *
   * 단계만 보면 못 가른다 — 고치라는 말을 듣고 고쳐서 다시 낸 학생도, 통과를 받은
   * 학생도 똑같이 3차다. 낸 때가 판정보다 나중이면 그 뒤로 아무도 안 본 글이므로
   * 검토 시각을 비워 대기 줄에 세운다.
   */
  const reviewedAt = artifact.teacherFeedback?.at ?? 0;
  const submittedAt = artifact.submitStageAt ?? 0;
  const stillWaiting = submittedAt > reviewedAt;
  const passed = !stillWaiting && artifact.teacherFeedback?.verdict === "pass";

  await ref.set(
    {
      // 통과는 최종 제출이다. 옛 기록이 2차인 채로 남아 있어도 여기서 3차로 본다
      submitStage: passed ? 3 : stage,
      reviewedAt: stillWaiting ? 0 : reviewedAt,
      // 지난 차시에 받은 통과도 오늘 명단에 뜬다. 고쳐서 다시 냈으면 통과가 아니다
      passed,
      selfCheck: artifact.answers?.news_check2 ?? "",
    },
    { merge: true },
  );
}

/**
 * 이탈 에피소드 하나를 출석 문서에 누적한다.
 *
 * `increment()` 를 쓰는 이유: 읽고-더하고-쓰는 트랜잭션이 필요 없고, 여러 건이 동시에
 * 도착해도 어긋나지 않는다.
 *
 * 최장 기록만 읽어서 비교한다 — increment 로는 최댓값을 갱신할 수 없다. 이 한 건은
 * 에피소드가 생길 때만 도는 읽기라 대시보드 폴링과 무관하다.
 */
export async function addAwayEpisode(
  sessionId: string,
  studentId: string,
  awayMs: number,
): Promise<void> {
  const ref = db().collection(COLLECTIONS.attendance).doc(entryId(sessionId, studentId));
  const snap = await ref.get();
  // 출석 기록이 없으면 만들지 않는다. 인증을 거치지 않은 요청으로 문서가 생기면 안 된다.
  if (!snap.exists) return;

  const longest = Number((snap.data() as Attendance).longestAwayMs ?? 0);

  await ref.set(
    {
      awayMs: FieldValue.increment(awayMs),
      awayCount: FieldValue.increment(1),
      longestAwayMs: Math.max(longest, awayMs),
      lastAwayAt: Date.now(),
    },
    { merge: true },
  );
}

/**
 * 감정 렌즈에서 위기 신호가 걸린 것을 출석 문서에 표시한다.
 *
 * 이탈 누적치와 같은 자리에 얹는다 — 대시보드가 이미 출석 문서를 읽고 있어서
 * **추가 읽기가 0건**이다. 이 표시가 없으면 교사가 알 방법이 아예 없다.
 * 학생 화면에는 "선생님과 이야기하자" 만 뜨는데, 그 학생이 손을 들지 않으면 그걸로 끝이다.
 *
 * **글 내용은 넘기지 않는다.** 시각과 횟수만 남긴다 (개인정보처리방침 §7).
 */
export async function flagCareAlert(sessionId: string, studentId: string): Promise<void> {
  const ref = db().collection(COLLECTIONS.attendance).doc(entryId(sessionId, studentId));
  const snap = await ref.get();
  // 출석 기록이 없으면 만들지 않는다 (addAwayEpisode 와 같은 이유)
  if (!snap.exists) return;

  await ref.set(
    { careAlertAt: Date.now(), careAlertCount: FieldValue.increment(1) },
    { merge: true },
  );
}

/**
 * 수행평가 제출 단계를 출석 문서에 적어 둔다 (7차시).
 *
 * recordWorkProgress 와 같은 이유로 여기에 얹는다 — 대시보드가 이미 이 문서를 읽고
 * 있어서 **추가 읽기가 0건**이다. 대기 줄을 보려고 artifact 를 폴링하면 28건이 붙는다.
 *
 * ## 다시 내면 다시 줄을 선다
 *
 * 2차든 최종이든, **학생이 새로 낸 것은 아직 아무도 안 본 글이다.** 그래서 낼 때마다
 * `reviewedAt` 을 지운다 — 안 지우면 이미 본 학생으로 남아 영영 차례가 안 온다.
 *
 * 최종(3차)까지 지우는 이유는, 피드백을 받은 학생이 누르는 단추가 「고쳤어요 · 최종
 * 제출」 이기 때문이다. 그 단추가 3차로 간다. 2차만 지우면 **고쳐서 낸 학생이 줄에
 * 안 선다** — 선생님은 고치라고 했고 학생은 고쳐 냈는데 아무 데도 안 뜬다.
 *
 * 교사가 「통과」를 주면서 올리는 3차는 여기를 지나지 않는다. 그쪽은 markReviewed 가
 * 단계와 검토 시각을 한 번에 쓴다 — 통과시키자마자 줄에 다시 서면 안 되기 때문이다.
 */
export async function recordSubmitStage(
  sessionId: string,
  studentId: string,
  stage: 1 | 2 | 3,
  selfCheck?: string,
): Promise<void> {
  const ref = db().collection(COLLECTIONS.attendance).doc(entryId(sessionId, studentId));
  const snap = await ref.get();
  // 출석 기록이 없으면 만들지 않는다 (recordWorkProgress 와 같은 이유)
  if (!snap.exists) return;

  const patch: Record<string, unknown> = { submitStage: stage };
  if (stage === 2 || stage === 3) {
    patch.reviewedAt = 0;
    if (selfCheck) patch.selfCheck = selfCheck;
  }

  await ref.set(patch, { merge: true });
}

/**
 * 교사가 피드백을 보냈다고 출석 문서에 표시한다 (7차시).
 *
 * 대기 줄에서 빠지는 기준이다. 기사 본문이나 피드백 내용은 얹지 않는다 —
 * 그것은 artifact 에 있고, 대시보드는 "누구를 아직 안 봤나" 만 알면 된다.
 *
 * ## 통과는 단계까지 여기서 올린다
 *
 * 통과는 그 자체가 최종 제출이다 — 학생 화면이 게임으로 바뀌어 「최종 제출」 을 누를
 * 자리가 없어지기 때문이다. 그런데 그 3차를 recordSubmitStage 로 올리면 그쪽이
 * `reviewedAt` 을 지워서 **방금 통과시킨 학생이 곧바로 대기 줄에 다시 선다.**
 * 그래서 단계와 검토 시각을 여기서 한 문서 쓰기로 같이 적는다.
 */
export async function markReviewed(
  sessionId: string,
  studentId: string,
  passed = false,
): Promise<void> {
  const ref = db().collection(COLLECTIONS.attendance).doc(entryId(sessionId, studentId));
  const snap = await ref.get();
  if (!snap.exists) return;
  /*
   * 통과 여부를 여기에도 적는다.
   *
   * 대시보드의 통과 명단이 이 값을 읽는다 — 이 문서는 이미 폴링에 실려 오므로 명단이
   * 저절로 갱신되고 읽기는 안 는다. 「고치기」 일 때 false 로 덮는 것이 중요하다.
   * 통과를 잘못 준 학생을 되돌리면 명단에서도 빠져야 한다.
   */
  await ref.set(
    passed ? { reviewedAt: Date.now(), submitStage: 3, passed: true } : { reviewedAt: Date.now(), passed: false },
    { merge: true },
  );
}

/**
 * 활동지 진도를 출석 문서에 적어 둔다 (Attendance 의 answeredKeys 참조).
 *
 * 학생이 자동 저장할 때마다 함께 부른다. 쓰기가 한 건 늘지만, 이것이 없으면 교사가
 * "누가 못 따라오고 있나" 를 알 방법이 대시보드에 아예 없다 — 활동지를 폴링해서 보려면
 * 읽기 한도를 넘긴다.
 *
 * 답 내용은 넘기지 않는다. 채운 칸의 열쇠와 획 수만 남긴다.
 */
export async function recordWorkProgress(
  sessionId: string,
  studentId: string,
  progress: { answeredKeys: string[]; strokeCount?: number },
): Promise<void> {
  const ref = db().collection(COLLECTIONS.attendance).doc(entryId(sessionId, studentId));
  const snap = await ref.get();
  // 출석 기록이 없으면 만들지 않는다 (flagCareAlert 와 같은 이유)
  if (!snap.exists) return;

  const patch: Record<string, unknown> = {
    answeredKeys: progress.answeredKeys,
    workedAt: Date.now(),
  };
  /*
   * 획 수는 그림을 보낸 요청에서만 갱신한다.
   *
   * 활동지만 저장한 요청에 0 을 적으면, 그리기를 끝내고 글을 쓰는 학생의 그림이
   * 없어진 것처럼 보인다 — 그리기 단계 진도가 초록에서 빨강으로 떨어진다.
   */
  if (typeof progress.strokeCount === "number") patch.strokeCount = progress.strokeCount;

  await ref.set(patch, { merge: true });
}

/**
 * 시연 참가자에게 빈 자리(임시 학번) 하나를 준다.
 *
 * **`create()` 로 자리를 잡는다.** 스무 명이 같은 순간에 링크를 누르면 목록을 읽고
 * 고르는 방식으로는 같은 번호가 둘에게 간다. 문서가 이미 있으면 Firestore 가 거부하므로,
 * 거부당한 사람만 다음 번호로 넘어간다.
 *
 * 자리가 다 차면 null. 부르는 쪽에서 "자리가 가득 찼다"고 알려 준다.
 */
export async function claimDemoSeat(
  session: Pick<ClassSession, "id" | "classNo" | "date">,
  candidates: string[],
): Promise<string | null> {
  for (const studentId of candidates) {
    const ref = db().collection(COLLECTIONS.attendance).doc(entryId(session.id, studentId));
    try {
      await ref.create({
        studentId,
        sessionId: session.id,
        classNo: session.classNo,
        date: session.date,
        joinedAt: Date.now(),
      });
      return studentId;
    } catch (error) {
      if (isAlreadyExists(error)) continue;
      throw error;
    }
  }
  return null;
}

/**
 * 성함 입장 세션에서 이름 하나에 자리(임시 학번) 하나를 준다 (name-entry.ts 의 pickSeat).
 *
 * 배정표 문서 하나를 트랜잭션으로 읽고 쓴다. 스무 명이 동시에 눌러도 같은 빈 자리를 둘이 받지 않고,
 * 같은 이름이 다시 오면(새로고침·다른 기기) 같은 자리를 돌려준다. 다 차면 { kind: "full" }.
 */
export async function claimNamedSeat(
  sessionId: string,
  name: string,
  key: string,
): Promise<SeatPick> {
  const ref = db().collection(COLLECTIONS.seatMaps).doc(sessionId);
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const seats = ((snap.data()?.seats ?? {}) as SeatMap) || {};
    const pick = pickSeat(seats, key);
    if (pick.kind === "new") {
      tx.set(
        ref,
        { sessionId, seats: { [pick.seat]: { name, key, at: Date.now() } }, updatedAt: Date.now() },
        { merge: true },
      );
    }
    return pick;
  });
}

/** 성함 입장 참가자의 표시 이름을 그 세션 출석 문서에 얹는다 (대시보드가 추가 읽기 없이 보여 준다) */
export async function setAttendanceDisplayName(
  sessionId: string,
  studentId: string,
  displayName: string,
): Promise<void> {
  await db()
    .collection(COLLECTIONS.attendance)
    .doc(entryId(sessionId, studentId))
    .set({ displayName }, { merge: true });
}

/**
 * 단계별 교사 검토(33차) 시각을 그 세션 출석 문서에 얹는다 - 대시보드가 추가 읽기 없이 "검토 요청" 줄을 그린다.
 * 출석이 없으면 만들지 않는다(인증을 거치지 않은 요청으로 문서가 생기면 안 된다).
 */
export async function setAttendanceStepReview(
  sessionId: string,
  studentId: string,
  patch: {
    stepReviewRequestedAt?: number;
    stepReviewedAt?: number;
    stepVerdict?: "good" | "revise";
    stepReviewCount?: number;
  },
): Promise<void> {
  const ref = db().collection(COLLECTIONS.attendance).doc(entryId(sessionId, studentId));
  const snap = await ref.get();
  if (!snap.exists) return;
  await ref.set(patch, { merge: true });
}

/** 이 수업에서 단계 검토를 요청한 시각 (34차 instantUnlock: 이 수업 요청만 게임을 연다). 없으면 null */
/** 이미 통과한 학생(session.prePassed)을 출석에 「통과」로 적는다. 이 수업에서 이미 판정이 있으면(교사가 다시 본 경우) 건드리지 않는다 */
export async function markAttendancePrePassed(sessionId: string, studentId: string): Promise<void> {
  const ref = db().collection(COLLECTIONS.attendance).doc(entryId(sessionId, studentId));
  const snap = await ref.get();
  if (!snap.exists || (snap.data() as { stepVerdict?: string }).stepVerdict) return;
  await ref.set({ stepReviewedAt: Date.now(), stepVerdict: "good" }, { merge: true });
}

export async function getAttendanceStepRequestedAt(sessionId: string, studentId: string): Promise<number | null> {
  const snap = await db().collection(COLLECTIONS.attendance).doc(entryId(sessionId, studentId)).get();
  const at = snap.exists ? (snap.data() as { stepReviewRequestedAt?: number }).stepReviewRequestedAt : undefined;
  return typeof at === "number" ? at : null;
}

export async function listAttendance(sessionId: string): Promise<Attendance[]> {
  const rows = await collectAll<Attendance>(
    db().collection(COLLECTIONS.attendance).where("sessionId", "==", sessionId),
  );
  return rows.sort((a, b) => a.joinedAt - b.joinedAt);
}

/**
 * 「인간과 인공지능」 학생 한 명의 앱 링크 후보 (app-links.ts 규칙).
 * 작품 답 전체 + 그 학생의 분반 수업 출석 기록(칸별 마지막 손댄 날짜)으로 최신순을 정한다.
 * groupKey 가 있으면 그 분반 세션 출석만 본다(같은 학번의 다른 과목 기록과 안 섞이게).
 */
export async function appLinksOf(
  activityId: string,
  studentId: string,
  answers?: Record<string, unknown>,
  groupKey?: string,
): Promise<AppLinkCandidate[]> {
  const ans = answers ?? (await getArtifact(activityId, studentId))?.answers ?? {};
  const rows = await collectAll<Attendance>(
    db().collection(COLLECTIONS.attendance).where("studentId", "==", studentId),
  );
  const mine = rows.filter((r) =>
    groupKey ? String(r.sessionId).endsWith(`__${groupKey}`) : String(r.sessionId).includes("__hai-"),
  );
  return resolveShortLinks(collectAppLinks(ans, keyDatesFrom(mine as { date?: string; answeredKeys?: string[] }[])));
}

// ------------------------------------------------------------------- 감정

export async function upsertMoodEntry(
  input: Omit<MoodEntry, "id" | "createdAt" | "updatedAt" | "reviewedByTeacher">,
): Promise<void> {
  const id = entryId(input.sessionId, input.studentId);
  const ref = db().collection(COLLECTIONS.moodEntries).doc(id);
  const existing = await ref.get();
  const now = Date.now();

  await ref.set(
    {
      ...input,
      createdAt: existing.exists ? (existing.data()?.createdAt ?? now) : now,
      updatedAt: now,
      // 내용이 바뀌면 교사 확인을 다시 받아야 한다 (PRD 5.4)
      reviewedByTeacher: false,
    },
    { merge: true },
  );
}

export async function getMoodEntry(
  sessionId: string,
  studentId: string,
): Promise<MoodEntry | null> {
  const doc = await db()
    .collection(COLLECTIONS.moodEntries)
    .doc(entryId(sessionId, studentId))
    .get();
  return doc.exists ? withId<MoodEntry>(doc) : null;
}

export async function listMoodEntries(sessionId: string): Promise<MoodEntry[]> {
  const rows = await collectAll<MoodEntry>(
    db().collection(COLLECTIONS.moodEntries).where("sessionId", "==", sessionId),
  );
  return rows.sort((a, b) => a.studentId.localeCompare(b.studentId));
}

export async function listMoodEntriesByStudent(studentId: string): Promise<MoodEntry[]> {
  const rows = await collectAll<MoodEntry>(
    db().collection(COLLECTIONS.moodEntries).where("studentId", "==", studentId),
  );
  return rows.sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * 여러 학생의 감정 기록을 한 번에. 반 전체 감정을 살필 때 쓴다 (교사 챗봇의 classEmotions).
 *
 * 학생을 하나씩 도는 대신 `in` 질의로 묶어 읽는다 — Firestore `in` 은 한 번에 30개까지라
 * 나눠 부른다. **반 번호가 아니라 학번으로 묶는다**: 선택과목은 데이터 통 classNo 를
 * 정규수업과 나눠 쓰므로, classNo 로 읽으면 다른 분반 기록이 섞인다.
 */
/** 한 반의 마음 체크인 전부 (정보 일기 「우리 반 친구들의 마음」 집계용. 라벨만 세어 숫자로 내보낸다) */
/** 나만의 마음 요정 카드 (없으면 null). 본인 학번으로만 읽는다 */
export async function getFairyCard(studentId: string): Promise<import("./fairy-card").FairyCard | null> {
  const snap = await db().collection(COLLECTIONS.fairyCards).doc(studentId).get();
  return snap.exists ? (snap.data() as import("./fairy-card").FairyCard) : null;
}

export async function listMoodEntriesByClass(classNo: number): Promise<MoodEntry[]> {
  return collectAll<MoodEntry>(db().collection(COLLECTIONS.moodEntries).where("classNo", "==", classNo));
}

export async function listMoodEntriesByStudents(studentIds: string[]): Promise<MoodEntry[]> {
  const unique = [...new Set(studentIds)].filter(Boolean);
  const out: MoodEntry[] = [];
  for (let i = 0; i < unique.length; i += 30) {
    const chunk = unique.slice(i, i + 30);
    const rows = await collectAll<MoodEntry>(
      db().collection(COLLECTIONS.moodEntries).where("studentId", "in", chunk),
    );
    out.push(...rows);
  }
  return out.sort((a, b) => b.createdAt - a.createdAt);
}

export async function markMoodReviewed(sessionId: string, studentIds: string[]): Promise<void> {
  if (studentIds.length === 0) return;
  const batch = db().batch();
  for (const studentId of studentIds) {
    batch.set(
      db().collection(COLLECTIONS.moodEntries).doc(entryId(sessionId, studentId)),
      { reviewedByTeacher: true },
      { merge: true },
    );
  }
  await batch.commit();
}

// ------------------------------------------------------------------- 성찰

export async function upsertReflection(
  input: Omit<Reflection, "id" | "createdAt" | "updatedAt">,
): Promise<Reflection> {
  const id = entryId(input.sessionId, input.studentId);
  const ref = db().collection(COLLECTIONS.reflections).doc(id);
  const existing = await ref.get();
  const now = Date.now();
  const createdAt = existing.exists ? (existing.data()?.createdAt ?? now) : now;

  // 한 번 제출한 글은 다시 초안으로 내려가지 않는다.
  // 제출 버튼을 누른 직후 늦게 도착한 자동 임시저장이 "제출 완료"를 지워 버리면,
  // 교사 화면에는 계속 "작성 중"으로 남는다.
  const alreadySubmitted = existing.exists && existing.data()?.draft === false;
  const draft = alreadySubmitted ? false : input.draft;

  // answers 는 배열이라 merge 로는 원소가 지워지지 않는다. 통째로 덮어쓴다.
  const doc = { ...input, draft, createdAt, updatedAt: now };
  await ref.set(doc);
  return { id, ...doc };
}

export async function getReflection(
  sessionId: string,
  studentId: string,
): Promise<Reflection | null> {
  const doc = await db()
    .collection(COLLECTIONS.reflections)
    .doc(entryId(sessionId, studentId))
    .get();
  return doc.exists ? withId<Reflection>(doc) : null;
}

export async function listReflections(sessionId: string): Promise<Reflection[]> {
  const rows = await collectAll<Reflection>(
    db().collection(COLLECTIONS.reflections).where("sessionId", "==", sessionId),
  );
  return rows.sort((a, b) => a.studentId.localeCompare(b.studentId));
}

/** 학생 본인의 누적 기록. 한 학기치 성장 기록으로 보여준다 (PRD 3.4) */
export async function listReflectionsByStudent(studentId: string): Promise<Reflection[]> {
  const rows = await collectAll<Reflection>(
    db().collection(COLLECTIONS.reflections).where("studentId", "==", studentId),
  );
  return rows.sort((a, b) => b.createdAt - a.createdAt);
}

// ------------------------------------------------------- 생기부 세특 초안

export { recordCommentId };

/** 한 회차의 세특 초안 전체. 학번 오름차순 */
export async function listRecordComments(round: string): Promise<RecordComment[]> {
  const rows = await collectAll<RecordComment>(
    db().collection(COLLECTIONS.recordComments).where("round", "==", round),
  );
  return rows.sort((a, b) => a.studentId.localeCompare(b.studentId));
}

export async function saveRecordComment(input: Omit<RecordComment, "id" | "updatedAt">): Promise<void> {
  const id = recordCommentId(input.round, input.subjectKey, input.studentId);
  await db()
    .collection(COLLECTIONS.recordComments)
    .doc(id)
    .set({ ...input, updatedAt: Date.now() }, { merge: true });
}

/**
 * 정보 과목 우수 학생(5문장) 교사 지정만 바꾼다. value=null 이면 지정을 지워 자동 추천으로 돌아간다.
 * 문구(text·status)는 건드리지 않는다(merge).
 */
export async function setRecordCommentExcellent(input: {
  round: string;
  subjectKey: string;
  studentId: string;
  classNo: ClassNo;
  value: boolean | null;
}): Promise<void> {
  const id = recordCommentId(input.round, input.subjectKey, input.studentId);
  await db()
    .collection(COLLECTIONS.recordComments)
    .doc(id)
    .set(
      {
        round: input.round,
        subjectKey: input.subjectKey,
        studentId: input.studentId,
        classNo: input.classNo,
        excellent: input.value === null ? FieldValue.delete() : input.value,
      },
      { merge: true },
    );
}

/**
 * 서술 강도(상/중/하) 교사 지정만 바꾼다. value=null 이면 지정을 지워 자동 추정으로 돌아간다.
 * 문구(text·status)는 건드리지 않는다(merge). 교사 전용 값이다.
 */
export async function setRecordCommentLevel(input: {
  round: string;
  subjectKey: string;
  studentId: string;
  classNo: ClassNo;
  groupKey?: string;
  value: "상" | "중" | "하" | null;
}): Promise<void> {
  const id = recordCommentId(input.round, input.subjectKey, input.studentId);
  await db()
    .collection(COLLECTIONS.recordComments)
    .doc(id)
    .set(
      {
        round: input.round,
        subjectKey: input.subjectKey,
        studentId: input.studentId,
        classNo: input.classNo,
        ...(input.groupKey ? { groupKey: input.groupKey } : {}),
        level: input.value === null ? FieldValue.delete() : input.value,
      },
      { merge: true },
    );
}

// ------------------------------------------------------- 보관·삭제 (PRD 5.2)

export type PurgeTarget =
  | "moodReasons"
  | "moodEntries"
  | "reflections"
  | "attendance"
  | "artifacts"
  | "aiLogs"
  | "students";

/** 컬렉션을 페이지 단위로 지운다. 학기말 일괄 삭제·월 단위 이유 삭제에 쓴다. */
async function deleteQueryBatch(query: Query): Promise<number> {
  let deleted = 0;
  for (;;) {
    const snap = await query.limit(300).get();
    if (snap.empty) break;

    const batch = db().batch();
    for (const doc of snap.docs) batch.delete(doc.ref);
    await batch.commit();
    deleted += snap.size;

    if (snap.size < 300) break;
  }
  return deleted;
}

export interface PurgeRecord {
  at: number;
  affected: number;
}

/**
 * 마지막 삭제 일자를 서버에 남긴다 (PRD 5.2 — 교사 화면에 마지막 삭제 일자 표시).
 * 브라우저 로컬 저장이 아니라 서버에 두어야 다른 기기에서도 같은 값이 보인다.
 */
export async function recordPurge(target: PurgeTarget, affected: number): Promise<void> {
  await db()
    .collection(COLLECTIONS.meta)
    .doc(PURGE_LOG_DOC)
    .set({ [target]: { at: Date.now(), affected } }, { merge: true });
}

export async function readPurgeLog(): Promise<Partial<Record<PurgeTarget, PurgeRecord>>> {
  const doc = await db().collection(COLLECTIONS.meta).doc(PURGE_LOG_DOC).get();
  return doc.exists ? (doc.data() as Partial<Record<PurgeTarget, PurgeRecord>>) : {};
}

export async function purge(target: PurgeTarget): Promise<number> {
  switch (target) {
    case "moodReasons": {
      // 아이콘·색은 남기고 자유서술만 지운다. 가장 민감한 항목의 보관 기간을 짧게 가져간다.
      let cleared = 0;
      const snap = await db().collection(COLLECTIONS.moodEntries).get();
      for (let i = 0; i < snap.docs.length; i += 300) {
        const batch = db().batch();
        for (const doc of snap.docs.slice(i, i + 300)) {
          if (!doc.data().reason) continue;
          batch.set(doc.ref, { reason: "" }, { merge: true });
          cleared += 1;
        }
        await batch.commit();
      }
      return cleared;
    }
    case "moodEntries":
      return deleteQueryBatch(db().collection(COLLECTIONS.moodEntries));
    case "reflections":
      return deleteQueryBatch(db().collection(COLLECTIONS.reflections));
    case "attendance":
      return deleteQueryBatch(db().collection(COLLECTIONS.attendance));
    case "artifacts": {
      // 작품·퀴즈 답·피드백은 한 덩어리로 지운다. 작품만 지우고 피드백을 남기면
      // 무엇에 대한 피드백인지 알 수 없는 문서만 떠다닌다.
      const removed =
        (await deleteQueryBatch(db().collection(COLLECTIONS.artifacts))) +
        (await deleteQueryBatch(db().collection(COLLECTIONS.artifactFeedbacks))) +
        (await deleteQueryBatch(db().collection(COLLECTIONS.quizAnswers)));
      return removed;
    }
    case "aiLogs":
      // AI 호출 기록·상한 카운터. 내용(질문)은 안 남지만 학번과 함께 "위기 신호가 걸린 학생"
      // 같은 민감 플래그가 남는다. 파기 대상에 넣어 월 단위/학기말에 지운다.
      return (
        (await deleteQueryBatch(db().collection(COLLECTIONS.aiCallLogs))) +
        (await deleteQueryBatch(db().collection(COLLECTIONS.aiQuota)))
      );
    case "students":
      // 명렬표를 지우면 학번에 묶인 파생 식별자(AI 호출 로그·상한)도 함께 지운다.
      // 안 그러면 이름은 지워도 "몇 반 몇 번의 위기 이력"이 로그에 남는다.
      return (
        (await deleteQueryBatch(db().collection(COLLECTIONS.students))) +
        (await deleteQueryBatch(db().collection(COLLECTIONS.aiCallLogs))) +
        (await deleteQueryBatch(db().collection(COLLECTIONS.aiQuota)))
      );
  }
}

// ------------------------------------------------- 릴레이 그림 (relay_draw)

/** 한 학생의 릴레이 화면 접속 기록. 문서 ID = `수업ID__학번`. 출석(attendance)과 별개다. */
interface RelayPresenceDoc {
  sessionId: string;
  studentId: string;
  seenAt: number;
}

/** 같은 학생의 접속 기록 쓰기를 이 간격 안에서는 건너뛴다(쓰기 수 줄이기, 인스턴스 메모리 기준). */
const RELAY_PRESENCE_WRITE_MS = 10_000;
const relayPresenceWrittenAt = new Map<string, number>();

/** 학생이 릴레이 화면에서 폴링할 때 부른다. 최근 접속 시각만 남긴다. */
export async function touchRelayPresence(sessionId: string, studentId: string): Promise<void> {
  const id = entryId(sessionId, studentId);
  const now = Date.now();
  const last = relayPresenceWrittenAt.get(id) ?? 0;
  if (now - last < RELAY_PRESENCE_WRITE_MS) return;
  if (relayPresenceWrittenAt.size > 2000) relayPresenceWrittenAt.clear();
  relayPresenceWrittenAt.set(id, now);
  const doc: RelayPresenceDoc = { sessionId, studentId, seenAt: now };
  await db().collection(COLLECTIONS.relayPresence).doc(id).set(doc);
}

/** 이 수업의 릴레이 화면 접속 기록 전체. */
export async function listRelayPresence(sessionId: string): Promise<RelayPresenceDoc[]> {
  const snap = await db()
    .collection(COLLECTIONS.relayPresence)
    .where("sessionId", "==", sessionId)
    .get();
  return snap.docs.map((d) => d.data() as RelayPresenceDoc);
}

/** 지금 릴레이 화면에 있는 학번 집합(최근 접속). studentIds 를 주면 그 학생들만 읽는다. */
export async function relayPresentIds(sessionId: string, studentIds?: string[]): Promise<Set<string>> {
  let rows: RelayPresenceDoc[];
  if (studentIds) {
    if (studentIds.length === 0) return new Set();
    const refs = studentIds.map((id) =>
      db().collection(COLLECTIONS.relayPresence).doc(entryId(sessionId, id)),
    );
    const snaps = await db().getAll(...refs);
    rows = snaps.filter((s) => s.exists).map((s) => s.data() as RelayPresenceDoc);
  } else {
    rows = await listRelayPresence(sessionId);
  }
  return freshPresentIds(rows, Date.now());
}

/**
 * 릴레이 그림 모둠을 새로 나눈다. 넘겨받은 학번(지금 릴레이 화면에 있는 출석 학생)을 섞어
 * N모둠으로 가르고, 각 모둠 안은 학번 순(턴 순서)으로 정렬한다. 주제는 풀에서 모둠마다 하나씩
 * 뽑는다. 기존 모둠은 지운다.
 *
 * 트랜잭션 하나로 세션의 relayGeneration 을 1 올리고, 공개를 잠그고(relayReveal=false), 모둠을
 * 만든다. 두 교사 탭이 동시에 눌러도 세션 문서 충돌로 직렬화되고, 옛 세대 화면의 제출은 거절된다.
 */
export async function setupRelayGroups(input: {
  sessionId: string;
  classNo: ClassNo;
  activityId: string;
  studentIds: string[];
  nameOf: (studentId: string) => string;
  groupCount: number;
  topics: string[];
}): Promise<{ groups: number; generation: number }> {
  const groups = splitIntoGroups(shuffle(input.studentIds), input.groupCount);
  const pool = shuffle(input.topics.length ? input.topics : [...DEFAULT_RELAY_TOPICS]);
  const sessionRef = db().collection(COLLECTIONS.classSessions).doc(input.sessionId);
  const groupsQuery = db()
    .collection(COLLECTIONS.relayGroups)
    .where("sessionId", "==", input.sessionId);

  const generation = await db().runTransaction(async (tx) => {
    const sessionSnap = await tx.get(sessionRef);
    const existing = await tx.get(groupsQuery);
    const prev = (sessionSnap.data() as { relayGeneration?: number } | undefined)?.relayGeneration;
    const gen = (typeof prev === "number" ? prev : 0) + 1;

    const now = Date.now();
    const newIds = new Set<string>();
    groups.forEach((members, i) => {
      const groupNo = i + 1;
      const id = `${input.sessionId}__g${groupNo}`;
      newIds.add(id);
      const group: RelayGroup = {
        id,
        sessionId: input.sessionId,
        classNo: input.classNo,
        activityId: input.activityId,
        groupNo,
        members,
        memberNames: members.map(input.nameOf),
        topic: pool[i % pool.length] ?? "자유 주제",
        image: "",
        turnIndex: 0,
        status: "drawing",
        rev: 0,
        updatedAt: now,
        turnStartedAt: now,
        drawerSeenAt: 0,
        generation: gen,
      };
      tx.set(db().collection(COLLECTIONS.relayGroups).doc(id), group);
    });
    for (const doc of existing.docs) {
      if (!newIds.has(doc.id)) tx.delete(doc.ref);
    }
    tx.set(sessionRef, { relayGeneration: gen, relayReveal: false }, { merge: true });
    return gen;
  });
  invalidateSessionCache(input.sessionId);
  return { groups: groups.length, generation };
}

/** 이 수업의 모든 릴레이 모둠(모둠번호 순). */
export async function listRelayGroups(sessionId: string): Promise<RelayGroup[]> {
  const snap = await db()
    .collection(COLLECTIONS.relayGroups)
    .where("sessionId", "==", sessionId)
    .get();
  return snap.docs.map((d) => d.data() as RelayGroup).sort((a, b) => a.groupNo - b.groupNo);
}

/** 이 학생이 속한 모둠(없으면 null). 복합 인덱스를 피하려 메모리에서 찾는다(모둠 수가 적다). */
export async function getRelayGroupForStudent(
  sessionId: string,
  studentId: string,
): Promise<RelayGroup | null> {
  const groups = await listRelayGroups(sessionId);
  return groups.find((g) => g.members.includes(studentId)) ?? null;
}

/** 턴이 바뀔 때 같이 적는 값. 새 차례 시작 시각과 비운 하트비트. */
function newTurnFields(now: number): Pick<RelayGroup, "turnStartedAt" | "drawerSeenAt" | "updatedAt"> {
  return { turnStartedAt: now, drawerSeenAt: 0, updatedAt: now };
}

/**
 * 내 차례일 때 이어 그린 이미지를 제출하고 턴을 넘긴다. 동시 제출 충돌은 트랜잭션으로 막는다
 * (현재 턴의 학생만, 지금 상태가 drawing 일 때만 통과). generation 을 주면 모둠 세대와 같을 때만
 * 받는다(새 판이 시작된 뒤 옛 화면의 제출 방지). 세대가 없는 옛 문서는 검사하지 않는다.
 */
export async function submitRelayTurn(input: {
  sessionId: string;
  studentId: string;
  image: string;
  generation?: number;
}): Promise<{ ok: boolean; reason?: string; group?: RelayGroup }> {
  const mine = await getRelayGroupForStudent(input.sessionId, input.studentId);
  if (!mine) return { ok: false, reason: "no_group" };
  const ref = db().collection(COLLECTIONS.relayGroups).doc(mine.id);

  return db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return { ok: false, reason: "gone" };
    const g = snap.data() as RelayGroup;
    // 세대가 있는 모둠이면 제출에 같은 세대가 있어야 한다(세대 없는 옛 화면 제출도 거절).
    if (typeof g.generation === "number" && input.generation !== g.generation) {
      return { ok: false, reason: "stale" };
    }
    if (g.status !== "drawing") return { ok: false, reason: "done" };
    if (g.members[g.turnIndex] !== input.studentId) return { ok: false, reason: "not_your_turn" };

    const turnIndex = g.turnIndex + 1;
    const status: RelayGroup["status"] = turnIndex >= g.members.length ? "done" : "drawing";
    // 주제는 모둠 나누기 때 배정된 것으로 고정이라 학생 제출로 바꾸지 않는다.
    const updated: RelayGroup = {
      ...g,
      image: input.image,
      topic: g.topic,
      turnIndex,
      status,
      rev: g.rev + 1,
      ...newTurnFields(Date.now()),
    };
    tx.set(ref, updated);
    return { ok: true, group: updated };
  });
}

/** 교사가 현재 턴을 건너뛴다(결석·막힌 학생이 모둠을 막지 않게). */
export async function skipRelayTurn(sessionId: string, groupNo: number): Promise<boolean> {
  const ref = db().collection(COLLECTIONS.relayGroups).doc(`${sessionId}__g${groupNo}`);
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return false;
    const g = snap.data() as RelayGroup;
    if (g.status !== "drawing") return false;
    const turnIndex = g.turnIndex + 1;
    const status: RelayGroup["status"] = turnIndex >= g.members.length ? "done" : "drawing";
    tx.set(ref, { ...g, turnIndex, status, rev: g.rev + 1, ...newTurnFields(Date.now()) });
    return true;
  });
}

/**
 * 교사가 모둠에서 학생을 뺀다. 아직 차례가 안 온 학생(또는 지금 차례인 학생)만 뺄 수 있다.
 * 지금 차례인 학생을 빼면 건너뛰기와 같다(다음 사람 차례가 새로 시작). 뺀 학생은 미배정이 되어
 * 다시 넣을 수 있다.
 */
export async function removeRelayMember(
  sessionId: string,
  groupNo: number,
  studentId: string,
): Promise<{ ok: boolean; reason?: string }> {
  const ref = db().collection(COLLECTIONS.relayGroups).doc(`${sessionId}__g${groupNo}`);
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return { ok: false, reason: "gone" };
    const g = snap.data() as RelayGroup;
    const idx = g.members.indexOf(studentId);
    if (idx < 0) return { ok: false, reason: "not_member" };
    if (g.status !== "drawing" || idx < g.turnIndex) return { ok: false, reason: "already_drew" };
    const members = g.members.filter((_, i) => i !== idx);
    const memberNames = g.memberNames.filter((_, i) => i !== idx);
    const status: RelayGroup["status"] = g.turnIndex >= members.length ? "done" : "drawing";
    const now = Date.now();
    const turnFields =
      idx === g.turnIndex
        ? newTurnFields(now)
        : { updatedAt: now, turnStartedAt: turnStartOf(g) };
    tx.set(ref, { ...g, members, memberNames, status, rev: g.rev + 1, ...turnFields });
    return { ok: true };
  });
}

/**
 * 늦게 온 학생(릴레이 화면에는 있지만 어떤 모둠에도 없는 학생)을 모둠 순서 맨 뒤에 붙인다.
 * 그리는 중인 모둠 가운데 인원이 가장 적은 곳을 먼저 고르고, 모두 끝났으면 가장 작은 완료
 * 모둠을 다시 그리기 상태로 되살린다(planLateJoins). 반환: 실제로 넣은 학생 수.
 */
export async function addLateRelayStudents(
  sessionId: string,
  studentIds: string[],
  nameOf: (studentId: string) => string,
): Promise<number> {
  const groupsQuery = db().collection(COLLECTIONS.relayGroups).where("sessionId", "==", sessionId);
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(groupsQuery);
    const groups = snap.docs.map((d) => d.data() as RelayGroup);
    if (groups.length === 0) return 0;
    const assigned = new Set(groups.flatMap((g) => g.members));
    const ids = [...new Set(studentIds)].filter((id) => !assigned.has(id));
    if (ids.length === 0) return 0;

    const plan = planLateJoins(
      groups.map((g) => ({ groupNo: g.groupNo, size: g.members.length, done: g.status === "done" })),
      ids,
    );
    const now = Date.now();
    let added = 0;
    for (const g of groups) {
      const extra = plan.get(g.groupNo);
      if (!extra || extra.length === 0) continue;
      const members = [...g.members, ...extra];
      const memberNames = [...g.memberNames, ...extra.map(nameOf)];
      // 옛 문서(turnStartedAt 없음)도 진행 중인 턴 시작 시각을 그대로 옮겨 적어, updatedAt 이
      // 바뀌어도 지금 턴 시간이 늘어나지 않게 한다.
      const next: RelayGroup =
        g.status === "done"
          ? {
              ...g,
              members,
              memberNames,
              status: "drawing",
              turnIndex: g.members.length,
              rev: g.rev + 1,
              ...newTurnFields(now),
            }
          : {
              ...g,
              members,
              memberNames,
              rev: g.rev + 1,
              updatedAt: now,
              turnStartedAt: turnStartOf(g),
            };
      tx.set(db().collection(COLLECTIONS.relayGroups).doc(g.id), next);
      added += extra.length;
    }
    return added;
  });
}

/**
 * 멈춘 턴을 서버가 넘긴다(트랜잭션 안에서 다시 검사). 규칙은 relay.ts 의 isTurnExpired 와
 * planAutoAdvance 에 있다:
 *  - 턴 시간이 지나고 그릴 학생의 하트비트가 끊겼으면 넘긴다(결석).
 *  - 하트비트가 있어도 턴 시간 + 하드 유예가 지나면 무조건 넘긴다(자동 제출 실패, 새로고침
 *    반복 등으로 생기는 무한 대기 방지).
 *  - 다음 차례 학생이 릴레이 화면에 없으면 같은 처리에서 바로 이어서 넘긴다(최대 횟수 제한).
 */
async function advanceExpiredRelayTurn(
  groupId: string,
  turnSeconds: number,
  presentIds: ReadonlySet<string>,
): Promise<boolean> {
  const ref = db().collection(COLLECTIONS.relayGroups).doc(groupId);
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return false;
    const g = snap.data() as RelayGroup;
    const now = Date.now();
    const plan = planAutoAdvance(g, now, turnSeconds, presentIds);
    if (plan.steps === 0) return false;
    tx.set(ref, {
      ...g,
      turnIndex: plan.turnIndex,
      status: plan.status,
      rev: g.rev + 1,
      ...newTurnFields(now),
    });
    return true;
  });
}

/** 세션의 모든 모둠에서 멈춘 턴을 넘긴다(교사 폴링용). 넘긴 모둠 수 반환. */
export async function autoAdvanceStaleRelayTurns(
  sessionId: string,
  turnSeconds: number,
  presentIds: ReadonlySet<string> = new Set(),
): Promise<number> {
  if (!turnSeconds || turnSeconds <= 0) return 0;
  const groups = await listRelayGroups(sessionId);
  const now = Date.now();
  let advanced = 0;
  for (const g of groups) {
    if (!isTurnExpired(g, now, turnSeconds)) continue;
    if (await advanceExpiredRelayTurn(g.id, turnSeconds, presentIds)) advanced += 1;
  }
  return advanced;
}

/**
 * 학생 폴링 처리. 릴레이 화면 접속 기록을 남기고, 내 모둠의 턴이 만료됐으면 넘긴 뒤, 내가 지금
 * 그릴 사람이면 하트비트(drawerSeenAt)를 갱신한다. 현재(갱신 후) 내 모둠을 돌려준다.
 */
export async function pollRelayForStudent(
  sessionId: string,
  studentId: string,
  turnSeconds: number,
): Promise<RelayGroup | null> {
  // 접속 기록 실패가 폴링 자체를 막지 않게 한다.
  await touchRelayPresence(sessionId, studentId).catch((error) =>
    console.error("[relay] presence", error instanceof Error ? error.message : error),
  );
  let mine = await getRelayGroupForStudent(sessionId, studentId);
  if (!mine || mine.status !== "drawing" || !turnSeconds || turnSeconds <= 0) return mine;

  if (isTurnExpired(mine, Date.now(), turnSeconds)) {
    const present = await relayPresentIds(sessionId, mine.members);
    if (await advanceExpiredRelayTurn(mine.id, turnSeconds, present)) {
      const snap = await db().collection(COLLECTIONS.relayGroups).doc(mine.id).get();
      const fresh = snap.exists ? (snap.data() as RelayGroup) : null;
      mine = fresh && fresh.members.includes(studentId) ? fresh : null;
      if (!mine || mine.status !== "drawing") return mine;
    }
  }

  if (mine.members[mine.turnIndex] === studentId) {
    // 내가 지금 그릴 사람이면 하트비트 갱신. turnIndex 가 그대로일 때만.
    const ref = db().collection(COLLECTIONS.relayGroups).doc(mine.id);
    await db().runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      const g = snap.data() as RelayGroup;
      if (g.status !== "drawing" || g.members[g.turnIndex] !== studentId) return;
      tx.set(ref, { drawerSeenAt: Date.now() }, { merge: true });
    });
  }
  return mine;
}

// ------------------------------------------- STREAMS 동기화 개인전 (streams_broadcast)

/**
 * 새 매치를 연다(또는 다시 연다). 공용 40장 덱을 셔플해 매치 문서에 담고, **이 세션의 기존
 * 매치·모든 학생 판을 지운다**(새 판/리셋). 교사만 호출한다. 반환: 만든 매치.
 */
export async function setupStreamsMatch(input: {
  sessionId: string;
  classNo: ClassNo;
  activityId: string;
  drawSeconds: number;
}): Promise<StreamsMatch> {
  const now = Date.now();
  const match: StreamsMatch = {
    id: matchDocId(input.sessionId),
    sessionId: input.sessionId,
    classNo: input.classNo,
    activityId: input.activityId,
    deck: shuffle(makeDeck()),
    drawCount: 0,
    lastDrawAt: 0,
    drawSeconds: Math.max(0, Math.floor(input.drawSeconds)),
    status: "drawing",
    revealRank: false,
    revealStep: 0,
    rev: 0,
    updatedAt: now,
  };

  // 기존 학생 판을 모두 지운다(이전 매치 흔적 제거). 매치 문서는 바로 덮어쓴다.
  const boards = await db()
    .collection(COLLECTIONS.streamsBoards)
    .where("sessionId", "==", input.sessionId)
    .get();
  const batch = db().batch();
  for (const d of boards.docs) batch.delete(d.ref);
  batch.set(db().collection(COLLECTIONS.streamsMatches).doc(match.id), match);
  await batch.commit();
  return match;
}

/** 이 세션의 매치(없으면 null). */
export async function getStreamsMatch(sessionId: string): Promise<StreamsMatch | null> {
  const doc = await db().collection(COLLECTIONS.streamsMatches).doc(matchDocId(sessionId)).get();
  return doc.exists ? (doc.data() as StreamsMatch) : null;
}

/**
 * 교사가 다음 숫자 한 장을 뽑는다 — drawCount +1, lastDrawAt 갱신. 20장(BOARD_SIZE)을 다
 * 뽑으면 status 가 finished 가 된다. 트랜잭션으로 동시 뽑기 중복을 막는다.
 */
export async function drawStreamsCard(
  sessionId: string,
): Promise<{ ok: boolean; reason?: string; match?: StreamsMatch }> {
  const ref = db().collection(COLLECTIONS.streamsMatches).doc(matchDocId(sessionId));
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return { ok: false, reason: "no_match" };
    const m = snap.data() as StreamsMatch;
    if (m.drawCount >= BOARD_SIZE) return { ok: false, reason: "finished" };
    const drawCount = m.drawCount + 1;
    const updated: StreamsMatch = {
      ...m,
      drawCount,
      lastDrawAt: Date.now(),
      status: drawCount >= BOARD_SIZE ? "finished" : "drawing",
      rev: m.rev + 1,
      updatedAt: Date.now(),
    };
    tx.set(ref, updated);
    return { ok: true, match: updated };
  });
}

/** 교사가 등수 발표(공개)를 켜고 끈다. 켜거나 끌 때 발표 단계는 0으로 되돌린다. */
export async function setStreamsReveal(sessionId: string, reveal: boolean): Promise<boolean> {
  const ref = db().collection(COLLECTIONS.streamsMatches).doc(matchDocId(sessionId));
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return false;
    const m = snap.data() as StreamsMatch;
    tx.set(ref, { ...m, revealRank: reveal, revealStep: 0, rev: m.rev + 1, updatedAt: Date.now() });
    return true;
  });
}

/**
 * 발표 단계를 정한다(0~3). 교사가 '3등 공개 → 2등 → 1등'을 누를 때마다 서버 단계를 올려,
 * 대시보드와 교실 앞 공유 화면이 같은 단계를 보게 한다. 발표가 꺼져 있으면 변화 없이 false.
 */
export async function setStreamsRevealStep(sessionId: string, step: number): Promise<boolean> {
  const ref = db().collection(COLLECTIONS.streamsMatches).doc(matchDocId(sessionId));
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return false;
    const m = snap.data() as StreamsMatch;
    if (!m.revealRank) return false;
    const next = Math.max(0, Math.min(3, Math.floor(step)));
    tx.set(ref, { ...m, revealStep: next, rev: m.rev + 1, updatedAt: Date.now() });
    return true;
  });
}

/** 이 세션의 모든 학생 판(학번 순). 교사 등수 발표·집계에 쓴다. */
export async function listStreamsBoards(sessionId: string): Promise<StreamsBoard[]> {
  const snap = await db()
    .collection(COLLECTIONS.streamsBoards)
    .where("sessionId", "==", sessionId)
    .get();
  return snap.docs
    .map((d) => d.data() as StreamsBoard)
    .sort((a, b) => a.studentId.localeCompare(b.studentId));
}

/** 한 학생의 판(없으면 null). */
export async function getStreamsBoard(
  sessionId: string,
  studentId: string,
): Promise<StreamsBoard | null> {
  const doc = await db()
    .collection(COLLECTIONS.streamsBoards)
    .doc(boardDocId(sessionId, studentId))
    .get();
  return doc.exists ? (doc.data() as StreamsBoard) : null;
}

/** 빈 학생 판을 만든다(공유 매치의 메타를 따른다). 내부용. */
function freshStreamsBoard(match: StreamsMatch, studentId: string): StreamsBoard {
  return {
    id: boardDocId(match.sessionId, studentId),
    sessionId: match.sessionId,
    studentId,
    classNo: match.classNo,
    activityId: match.activityId,
    board: emptyBoard(),
    placed: 0,
    rev: 0,
    updatedAt: Date.now(),
  };
}

/**
 * 학생이 '지금 놓을 차례의 숫자'를 한 칸에 놓는다. **값은 서버가 정한다**(deck[placed]) —
 * 모두가 같은 순서로 뽑으므로 학생이 다른 값을 심을 수 없다. 이미 놓인 칸·아직 안 뽑힌 장은
 * 거부한다. 트랜잭션으로 매치·판을 함께 읽어 경쟁을 막는다.
 */
export async function placeStreamsCard(input: {
  sessionId: string;
  studentId: string;
  slot: number;
}): Promise<{ ok: boolean; reason?: string; board?: StreamsBoard }> {
  const matchRef = db().collection(COLLECTIONS.streamsMatches).doc(matchDocId(input.sessionId));
  const boardRef = db()
    .collection(COLLECTIONS.streamsBoards)
    .doc(boardDocId(input.sessionId, input.studentId));

  return db().runTransaction(async (tx) => {
    const matchSnap = await tx.get(matchRef);
    if (!matchSnap.exists) return { ok: false, reason: "no_match" };
    const match = matchSnap.data() as StreamsMatch;

    const boardSnap = await tx.get(boardRef);
    const current = boardSnap.exists
      ? (boardSnap.data() as StreamsBoard)
      : freshStreamsBoard(match, input.studentId);

    if (current.placed >= match.drawCount) return { ok: false, reason: "no_card" };
    if (current.placed >= BOARD_SIZE) return { ok: false, reason: "full" };
    const slot = input.slot;
    if (!Number.isInteger(slot) || slot < 0 || slot >= BOARD_SIZE) {
      return { ok: false, reason: "bad_slot" };
    }
    if (current.board[slot] !== null) return { ok: false, reason: "occupied" };

    const value = match.deck[current.placed];
    if (value === undefined) return { ok: false, reason: "no_card" };

    const board: Slot[] = current.board.slice();
    board[slot] = value;
    const updated: StreamsBoard = {
      ...current,
      board,
      placed: current.placed + 1,
      rev: current.rev + 1,
      updatedAt: Date.now(),
    };
    tx.set(boardRef, updated);
    return { ok: true, board: updated };
  });
}

/**
 * 타임아웃 자동 배치 — 아직 안 놓은(뽑혔지만 미배치) 숫자를 **빈 칸 중 맨 왼쪽**부터 차례로
 * 모두 놓는다. 학생 클라이언트가 카운트다운 0에서 호출한다(게임이 멈추지 않게). 서버가 값을
 * 정하므로(deck 순서) 조작 불가. 놓을 것이 없으면 변화 없이 ok.
 */
export async function autofillStreamsBoard(input: {
  sessionId: string;
  studentId: string;
}): Promise<{ ok: boolean; reason?: string; board?: StreamsBoard; placedNow: number }> {
  const matchRef = db().collection(COLLECTIONS.streamsMatches).doc(matchDocId(input.sessionId));
  const boardRef = db()
    .collection(COLLECTIONS.streamsBoards)
    .doc(boardDocId(input.sessionId, input.studentId));

  return db().runTransaction(async (tx) => {
    const matchSnap = await tx.get(matchRef);
    if (!matchSnap.exists) return { ok: false, reason: "no_match", placedNow: 0 };
    const match = matchSnap.data() as StreamsMatch;

    const boardSnap = await tx.get(boardRef);
    const current = boardSnap.exists
      ? (boardSnap.data() as StreamsBoard)
      : freshStreamsBoard(match, input.studentId);

    const board: Slot[] = current.board.slice();
    let placed = current.placed;
    let placedNow = 0;
    // 뽑힌 만큼(placed < drawCount) 빈 칸 맨 왼쪽부터 메운다.
    while (placed < match.drawCount && placed < BOARD_SIZE) {
      const slot = leftmostEmpty(board);
      if (slot < 0) break; // 빈 칸 없음(이론상 placed 와 함께 끝남)
      board[slot] = match.deck[placed];
      placed += 1;
      placedNow += 1;
    }
    if (placedNow === 0) return { ok: true, board: current, placedNow: 0 };

    const updated: StreamsBoard = {
      ...current,
      board,
      placed,
      rev: current.rev + 1,
      updatedAt: Date.now(),
    };
    tx.set(boardRef, updated);
    return { ok: true, board: updated, placedNow };
  });
}

/** 이 세션의 매치와 모든 학생 판을 지운다(완전 리셋). */
export async function clearStreamsMatch(sessionId: string): Promise<void> {
  const [boards, matchExists] = await Promise.all([
    db().collection(COLLECTIONS.streamsBoards).where("sessionId", "==", sessionId).get(),
    db().collection(COLLECTIONS.streamsMatches).doc(matchDocId(sessionId)).get(),
  ]);
  const batch = db().batch();
  for (const d of boards.docs) batch.delete(d.ref);
  if (matchExists.exists) batch.delete(matchExists.ref);
  await batch.commit();
}

// ------------------------------------------- 우리 반 대표 게임 투표 (37차, game_vote)

/** 투표가 묶이는 반 열쇠. 정규 반은 반 번호, 분반은 분반 열쇠 */
export function voteClassKey(session: { classNo: ClassNo; groupKey?: string }): string {
  return String(session.groupKey ?? session.classNo);
}

export interface GameVoteDoc {
  activityId: string;
  classKey: string;
  studentId: string;
  sessionId: string;
  /** 고른 게임의 작품 ID (활동ID__학번). 학생 화면에는 공개 번호로만 나간다 */
  picks: string[];
  updatedAt: number;
}

export interface GameVoteResultDoc {
  activityId: string;
  classKey: string;
  sessionId: string;
  /** 대표 게임, 등수 차례. 등수 topN 이내 전부(5등 동점이면 공동 5등 모두), 0표 제외. joint = 공동 등수 */
  selected: {
    artifactId: string;
    studentId: string;
    title: string;
    votes: number;
    rank: number;
    joint?: boolean;
    /**
     * 38차 대표 게임 목록에서 뺀다 (12/11 교사: 실행이 안 되는 게임). 투표 결과·작품·피드백은 그대로 두고,
     * 목록·개수·교사 후보 패널·승인 피드에서 빠지고, 만든 학생도 게임 테스터가 된다(내 게임 고치기 없음).
     */
    excluded?: boolean;
  }[];
  /** 그때까지 투표한 학생 수 */
  voterCount: number;
  savedAt: number;
}

export async function getGameVote(activityId: string, classKey: string, studentId: string): Promise<GameVoteDoc | null> {
  const doc = await db().collection(COLLECTIONS.gameVotes).doc(`${activityId}__${classKey}__${studentId}`).get();
  return doc.exists ? (doc.data() as GameVoteDoc) : null;
}

export async function setGameVote(vote: GameVoteDoc): Promise<void> {
  await db()
    .collection(COLLECTIONS.gameVotes)
    .doc(`${vote.activityId}__${vote.classKey}__${vote.studentId}`)
    .set(vote);
}

export async function listGameVotes(activityId: string, classKey: string): Promise<GameVoteDoc[]> {
  const snap = await db()
    .collection(COLLECTIONS.gameVotes)
    .where("activityId", "==", activityId)
    .where("classKey", "==", classKey)
    .get();
  return snap.docs.map((doc) => doc.data() as GameVoteDoc);
}

export async function getGameVoteResult(activityId: string, classKey: string): Promise<GameVoteResultDoc | null> {
  const doc = await db().collection(COLLECTIONS.gameVoteResults).doc(`${activityId}__${classKey}`).get();
  return doc.exists ? (doc.data() as GameVoteResultDoc) : null;
}

export async function setGameVoteResult(result: GameVoteResultDoc): Promise<void> {
  await db().collection(COLLECTIONS.gameVoteResults).doc(`${result.activityId}__${result.classKey}`).set(result);
}

export async function deleteGameVoteResult(activityId: string, classKey: string): Promise<void> {
  await db().collection(COLLECTIONS.gameVoteResults).doc(`${activityId}__${classKey}`).delete();
}
