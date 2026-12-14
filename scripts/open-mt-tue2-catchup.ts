/**
 * 「디지털 마음 톡톡」 화요일 2기 전용 회기(12/15): 못다 한 활동 + 함께하는 게임.
 *
 *   node --env-file=.env.local scripts/open-mt-tue2-catchup.ts [--date=YYYY-MM-DD]   # 실제 세션(7교시, scheduled)
 *   node --env-file=.env.local scripts/open-mt-tue2-catchup.ts --rehearsal            # 리허설(9교시, 바로 active)
 *   node --env-file=.env.local scripts/open-mt-tue2-catchup.ts --clear-rehearsal      # 리허설 흔적 삭제
 *
 * 화2기 명단 22명의 작품·마음일기를 직접 세어 0명이었던 활동만 모으고, 남는 시간은 포털 안에
 * 이미 구현된 공동체 게임(릴레이 그림, STREAMS 동기화 개인전)으로 채웠다(교사 승인 12/15).
 *  · 영화 활동지 추가 문항 3개(2회기, 화1기 버전) · 회복탄력성 영상(4회기, 메모상 못 함)
 *  · 나의 강점(4회기, 화1기만 함) · 마무리 한 문장(4회기, 화1기만 함) · STREAMS 기분 소감(7회기 화요일판)
 *
 * -- 활동 통 -------------------------------------------------------
 *  세션 하나는 통 하나. 강점·마무리·회복탄력성이 4회기 것이라 mt-2026-3 에 잇는다. 화2기 학생의
 *  4회기 작품에 칸이 더 붙을 뿐 다른 분반 학생 문서는 건드리지 않는다(작품 문서는 학번별).
 *  릴레이 모둠·STREAMS 판은 세션 ID 별로 따로 쌓인다.
 *
 * -- 플랜 ----------------------------------------------------------
 *  화2기 전용 복제 플랜(lessonPlans/mt-tue2-catchup-209, lessonNo 209, groups 는 mt-tue-2 하나).
 *  공용 플랜(204·207 등)은 수정하지 않는다.
 *
 * -- 표준·프라이버시 ------------------------------------------------
 *  대기=마음 체크인만(대기 게임 없음), 마음 체크인 관문 on, freeNavigation off, 마침 버튼 숨김.
 *  감상 off(친구에게 나가는 칸 없음), 마음일기 비공개. 학생 글은 블록당 3줄 이내.
 *  6~7교시 연속이지만 7교시 세션 하나(시작 후 15:55+10분까지 산다).
 */

import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`✗ 환경변수 ${name} 가 없습니다.`);
    process.exit(1);
  }
  return value;
}

const app = initializeApp({
  credential: cert({
    projectId: requiredEnv("FIREBASE_PROJECT_ID"),
    clientEmail: requiredEnv("FIREBASE_CLIENT_EMAIL"),
    privateKey: requiredEnv("FIREBASE_PRIVATE_KEY").replace(/^["']|["']$/g, "").replace(/\\n/g, "\n"),
  }),
});
const db = getFirestore(app);
db.settings({ ignoreUndefinedProperties: true });

const PLAN_ID = "mt-tue2-catchup-209";
const LESSON_NO = 209;
const ACTIVITY_ID = "mt-2026-3";
const GROUP_KEY = "mt-tue-2";
const GROUP_LABEL = "화요일 2기";
const CLASS_NO = 3;
const TITLE = "디지털 마음 톡톡 - 못다 한 활동 + 함께하는 게임 (화요일 2기)";

const REHEARSAL = process.argv.includes("--rehearsal");
const CLEAR = process.argv.includes("--clear-rehearsal");
const dateArg = process.argv.find((a) => a.startsWith("--date="))?.split("=")[1];
const DATE = dateArg ?? new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const PERIOD = REHEARSAL || CLEAR ? 9 : 7;
const SESSION_ID = `${DATE}__${PERIOD}__${GROUP_KEY}`;
/** 리허설에서 쓰는 임시 학번(90번대, 명렬표 없이 통과) */
export const TEST_IDS = ["10390", "10391", "10392"];
/** 교사 테스트 좌석(각 반 30번 관례). 화2기 classNo 3 이라 10330 */
const TEACHER_SEAT = "10330";

const EMPTY = { heading: "", body: "", url: "" };
const PRIVATE = "이 칸은 나와 선생님만 봐요.";

const WORKSHEET = [
  // ① 인사이드 아웃 다시 떠올리기 (2회기 영화 활동지 추가 문항)
  {
    key: "_io_note",
    phase: "problem",
    label: "「인사이드 아웃 2」 다시 떠올리기",
    hint: "10월에 함께 본 영화를 떠올려요. 정답이 있는 질문이 아니에요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "io_line",
    phase: "problem",
    label: "가장 마음에 남은 말이나 장면 한 가지",
    hint: "예) 기쁨이가 화를 내는 장면 / “어른이 된다는 건 기쁨이 줄어드는 건가 봐”",
    kind: "text",
    maxLength: 80,
  },
  {
    key: "io_grow",
    phase: "problem",
    label: "“어른이 된다는 건 기쁨이 줄어드는 건가 봐”, 이 말에 얼마나 동의하나요?",
    hint: "",
    kind: "choice",
    choices: ["맞는 것 같다", "반은 맞고 반은 아니다", "그렇지 않다"],
    maxLength: 0,
  },
  {
    key: "io_anxiety",
    phase: "problem",
    label: "불안이는 라일리를 지키려던 거였어요. 나를 힘들게 하는 감정도 그럴까요?",
    hint: "요즘 나를 힘들게 하는 감정 하나가 나에게 무엇을 알려 주려는지 적어 봐요.\n예) 시험 전에 불안한 건 준비를 더 하라고 알려 주는 것 같아요.\n" + PRIVATE,
    kind: "long",
    maxLength: 250,
  },
  // ② 회복탄력성 영상 (4회기)
  {
    key: "_resilience_video",
    phase: "emotion",
    label: "회복탄력성, 다시 일어서는 마음 근육",
    hint:
      "넘어져도 다시 일어서는 힘을 회복탄력성이라고 해요. 쓸수록 강해지는 마음의 근육이에요.\n" +
      "꼭 크게 성공한다는 약속이 아니라, 결과가 어떻든 다시 일어서는 힘이에요. 시작은 나를 용서하는 것.\n" +
      "아래 단추로 영상을 함께 봐요. (한글자막이 없어서 선생님이 짚어 줘요.)",
    kind: "note",
    linkUrl: "https://www.youtube.com/watch?v=0T8IziNtb18",
    linkLabel: "회복탄력성 영상 보기 (새 창)",
    maxLength: 0,
  },
  // ③ 나의 강점 (4회기, 화1기만 함)
  {
    key: "_str_note",
    phase: "build",
    label: "다시 일어설 때 딛는 밑천, 나의 강점",
    hint: "넘어졌다 일어서려면 딛고 설 힘이 필요해요. 그게 내 강점이에요.\n잘하는 것, 자주 듣는 칭찬, 친구가 고마워했던 일을 떠올려 봐요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "strength_kw",
    phase: "build",
    label: "나의 강점 키워드 3개 이상 (형용사·명사 다 좋아요)",
    hint: "예) #끈기 있는  #웃음을 잃지 않는  #도전적인  #성실한  #배려심",
    kind: "text",
    maxLength: 120,
  },
  {
    key: "strength_line",
    phase: "build",
    label: "그 강점을 한 문장으로: 나는 ___할 때, ___한 강점이 있다",
    hint: "예) 나는 힘든 과제가 나와도 끝까지 해 볼 때, 끈기라는 강점이 있다.\n" + PRIVATE,
    kind: "long",
    maxLength: 200,
  },
  // ④ 마무리 한 문장 (4회기, 화1기만 함)
  {
    key: "closing_line",
    phase: "wrapheal",
    label: "나를 소개하는 한 문장: 나는 ___한 사람이고, ___할 때 다시 일어선다",
    hint: "예) 나는 잘 웃는 사람이고, 넘어져도 툭툭 털고 다시 도전할 때 다시 일어선다.\n" + PRIVATE,
    kind: "long",
    maxLength: 200,
  },
  // ⑤ 공동체 게임 1: 릴레이 그림 (포털 안)
  {
    key: "_relay_intro",
    phase: "mvp",
    label: "함께 잇는 그림 2탄, 우리 학교 장면",
    hint:
      "모둠이 한 그림을 말 없이 이어 그려요. 내 차례에 조금 더 그리고 ‘제출하고 다음 사람에게’ 를 눌러요.\n" +
      "다음 친구가 알아보게, 그 친구 입장에서 생각하며 그려요.\n" +
      "순서는 이름 없이 ‘N번째’ 로만 보여요. 지난번보다 더 잘 이어 볼까요?",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "relay",
    phase: "mvp",
    label: "릴레이 그림",
    hint: "선생님이 모둠을 나누면 시작돼요. 내 차례에 이어 그려요.",
    kind: "relay_draw",
    relayTopics: ["운동회", "급식 시간", "우리 교실", "학교 축제", "도서관", "소풍", "운동장", "합창", "청소 시간", "졸업식"],
    maxLength: 0,
  },
  // ⑥ 공동체 게임 2: STREAMS 동기화 개인전 2판 + 기분 소감
  {
    key: "_st_intro",
    phase: "wrapmap",
    label: "STREAMS 2판, 숫자 줄기 잇기",
    hint:
      "선생님이 숫자를 뽑으면 모두 같은 숫자를 받아 자기 판에 놓아요. 30초가 지나면 맨 왼쪽 빈 칸에 놓여요.\n" +
      "왼쪽부터 같거나 커지는 숫자가 한 ‘줄기’ 예요. 길수록 점수가 커지고, 조커(★)는 어디든 이어져요.\n" +
      "20장을 다 놓으면 점수를 계산해요. 선생님이 3등부터 1등까지 발표해요!",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "st_game",
    phase: "wrapmap",
    label: "STREAMS 동기화 개인전",
    hint: "선생님이 뽑는 숫자를 모두 같이 받아요. 빈 칸을 눌러 놓고, 30초가 지나면 자동으로 놓여요.",
    kind: "streams_broadcast",
    streamsDrawSeconds: 30,
    maxLength: 0,
  },
  {
    key: "st_feel",
    phase: "wrapmap",
    label: "게임하는 동안 기분이 어땠나요? 짜릿했거나 아쉬웠던 순간이 있었나요?",
    hint: "예) 긴 줄기가 이어질 때 신났다 / 큰 숫자가 일찍 나와 아쉬웠다.",
    kind: "long",
    maxLength: 250,
  },
];

const PHASE_ORDER = ["waiting", "problem", "emotion", "build", "wrapheal", "mvp", "wrapmap", "reflection"];
const PHASE_LABELS: Record<string, string> = {
  problem: "인사이드 아웃 다시 떠올리기",
  emotion: "회복탄력성 영상",
  build: "나의 강점",
  wrapheal: "나를 소개하는 한 문장",
  mvp: "릴레이 그림 2탄 (우리 학교)",
  wrapmap: "STREAMS 2판",
  reflection: "마음일기",
};

const PLAN = {
  lessonNo: LESSON_NO,
  title: TITLE,
  groups: [{ key: GROUP_KEY, label: GROUP_LABEL, classNo: CLASS_NO }],
  moodCheckEnabled: true,
  game: EMPTY,
  gameExplainer: EMPTY,
  progress: EMPTY,
  assessment: EMPTY,
  video: EMPTY,
  videoPrompts: [],
  reflectionQuestions: [
    "오늘 활동 중 다시 일어서는 힘이나 나의 강점을 느낀 순간은 언제였나요?",
    "지금 내 기분은 어떤가요? 왜 그런 것 같나요?",
  ],
  reflectionPublic: false,
  freeNavigation: false,
  hideDoneButton: true,
  phaseOrder: PHASE_ORDER,
  phaseLabels: PHASE_LABELS,
  focusExempt: ["emotion"],
  activity: {
    activityId: ACTIVITY_ID,
    places: [],
    year: 2026,
    sourcesEnabled: false,
    galleryEnabled: false,
    galleryAnswerKeys: [],
    relayAnonymous: true,
    relayTurnSeconds: 20,
    worksheet: WORKSHEET,
  },
};

async function clearRehearsal(): Promise<void> {
  const ref = db.collection("classSessions").doc(SESSION_ID);
  const snap = await ref.get();
  if (snap.exists && (snap.data() as { rehearsal?: boolean }).rehearsal !== true) {
    console.error(`✗ ${SESSION_ID} 는 리허설이 아닙니다. 지우지 않습니다.`);
    process.exit(1);
  }
  let n = 0;
  const del = async (q: FirebaseFirestore.Query) => {
    for (const d of (await q.get()).docs) {
      await d.ref.delete();
      n += 1;
    }
  };
  if (snap.exists) {
    const code = (snap.data() as { code?: string }).code;
    if (code) await db.collection("codeReservations").doc(`${DATE}__${code}`).delete();
    await ref.delete();
    n += 1;
  }
  for (const c of ["attendance", "moodEntries", "reflections", "quizAnswers", "relayGroups", "streamsBoards"]) {
    await del(db.collection(c).where("sessionId", "==", SESSION_ID));
  }
  const match = await db.collection("streamsMatches").doc(SESSION_ID).get();
  if (match.exists) {
    await match.ref.delete();
    n += 1;
  }
  for (const sid of TEST_IDS) {
    for (const act of [`${ACTIVITY_ID}__rehearsal`, ACTIVITY_ID]) {
      // 테스트 학번(90번대)만. 실제 통(mt-2026-3)에 잘못 써진 테스트 흔적이 있어도 지운다.
      await del(db.collection("artifacts").where("activityId", "==", act).where("studentId", "==", sid));
    }
  }
  // 교사 테스트 좌석(30번)은 리허설 꼬리표 통만 지운다(실제 통의 지난 흔적은 건드리지 않음).
  await del(db.collection("artifacts").where("activityId", "==", `${ACTIVITY_ID}__rehearsal`).where("studentId", "==", TEACHER_SEAT));
  console.log(`✓ 리허설 흔적 ${n}건 삭제 (${SESSION_ID}, 테스트 학번 ${TEST_IDS.join("·")})`);
}

async function main(): Promise<void> {
  if (CLEAR) {
    await clearRehearsal();
    process.exit(0);
  }

  // 화2기 전용 복제 플랜(멱등)
  const planRef = db.collection("lessonPlans").doc(PLAN_ID);
  const planSnap = await planRef.get();
  await planRef.set({ ...PLAN, createdAt: planSnap.exists ? planSnap.data()?.createdAt : Date.now(), updatedAt: Date.now() });

  const existing = await db.collection("classSessions").doc(SESSION_ID).get();
  if (existing.exists) {
    const s = existing.data() as { code?: string; status?: string };
    console.log(`이미 있습니다 - ${SESSION_ID} (코드 ${s.code}, ${s.status}). 덮어쓰지 않고 멈춥니다.`);
    process.exit(0);
  }

  const taken = new Set(
    (await db.collection("classSessions").get()).docs
      .map((d) => d.data() as { code?: string; status?: string; date?: string })
      .filter((s) => s.status !== "ended" || s.date === DATE)
      .map((s) => String(s.code ?? "")),
  );
  const reserved = new Set(
    (await db.collection("codeReservations").where("date", "==", DATE).get()).docs.map((d) => String((d.data() as { code?: string }).code ?? "")),
  );
  let code = "";
  for (let n = 11; n <= 99 && !code; n += 1) if (!taken.has(String(n)) && !reserved.has(String(n))) code = String(n);
  if (!code) {
    console.error("✗ 쓸 수 있는 수업 코드가 없습니다.");
    process.exit(1);
  }
  await db.collection("codeReservations").doc(`${DATE}__${code}`).set({ date: DATE, code, createdAt: Date.now() });

  const { groups: _groups, ...content } = PLAN;
  await db.collection("classSessions").doc(SESSION_ID).set({
    ...content,
    id: SESSION_ID,
    lessonPlanId: PLAN_ID,
    classNo: CLASS_NO,
    groupKey: GROUP_KEY,
    groupLabel: REHEARSAL ? `${GROUP_LABEL} (리허설)` : GROUP_LABEL,
    date: DATE,
    period: PERIOD,
    code,
    status: REHEARSAL ? "active" : "scheduled",
    phase: "waiting",
    rehearsal: REHEARSAL,
    demo: false,
    teacherNote: "",
    startedAt: REHEARSAL ? Date.now() : null,
    endedAt: null,
    createdAt: Date.now(),
  });

  const back = (await db.collection("classSessions").doc(SESSION_ID).get()).data() as Record<string, any>;
  const po: string[] = back.phaseOrder ?? [];
  console.log(`✓ 열림 ${SESSION_ID} · 코드 ${back.code} · ${back.status} · 단계 ${back.phase} · rehearsal ${back.rehearsal}`);
  console.log(`  표준: 대기게임 ${back.game?.heading ? "있음(문제)" : "없음"} · freeNav ${back.freeNavigation ? "켬(문제)" : "끔"} · 마침숨김 ${back.hideDoneButton ? "켬" : "끔(문제)"} · 마음체크 ${back.moodCheckEnabled ? "켬" : "끔(문제)"}`);
  console.log(`  감상 ${back.activity?.galleryEnabled ? "켬(문제)" : "끔"} · 마음일기 ${back.reflectionPublic ? "공개(문제)" : "비공개"} · 통 ${back.activity?.activityId}`);
  console.log(`  흐름: ${po.map((ph) => PHASE_LABELS[ph] ?? ph).join(" > ")}`);
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});
