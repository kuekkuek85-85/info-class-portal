/**
 * 「디지털 마음 톡톡」 목요일 2기 전용 회기(12/17): 못다 한 활동 + 함께하는 게임.
 *
 *   node --env-file=.env.local scripts/open-mt-thu2-catchup.ts [--date=YYYY-MM-DD]   # 실제 세션(7교시, scheduled, 기본 2026-12-17)
 *   node --env-file=.env.local scripts/open-mt-thu2-catchup.ts --rehearsal            # 리허설(9교시, 바로 active)
 *   node --env-file=.env.local scripts/open-mt-thu2-catchup.ts --clear-rehearsal      # 리허설 흔적 삭제
 *   node --env-file=.env.local scripts/open-mt-thu2-catchup.ts --update [--rehearsal] # 열린 세션의 계획 스냅샷만 고침
 *
 * 화2기 12/15 최종본(open-mt-tue2-catchup.ts)을 복제해 목2기 기록(명단 22명, 작품 기준)에 맞췄다.
 *  · 넣음: 회복탄력성 영상·강점과 한 문장(목2기 204 세션에 없던 칸), 우리 학교 규칙 만들기(207, 0명)
 *  · 그대로: 밸런스 게임 9문제, 집단지성 퀴즈 7문제(+시상 단추), 208 의 자가진단·OX(실천·도움 요청은 208 에 남김)
 *  · 뺌: 윈윈 게임(목2기는 12/3 반복 죄수의 딜레마로 같은 협력 딜레마를 이미 함), 덕목 캘리그라피(캔바·시간)
 *
 * -- 활동 통 -------------------------------------------------------
 *  세션 하나는 통 하나. 규칙 만들기가 7회기(목요일판) 것이라 mt-2026-7-thu 에 잇는다. 이 통의 목2기 작품에
 *  칸이 더 붙을 뿐 기존 칸(릴레이 소감·딜레마·STREAMS)은 건드리지 않는다. 투표(classPolls)는 세션별.
 *
 * -- 표준·프라이버시 ------------------------------------------------
 *  대기=마음 체크인만, 마음 체크인 관문 on, freeNavigation off, 마침 버튼 숨김, 마음일기 비공개.
 *  감상은 규칙 감상 때문에 켜되 친구에게 나가는 칸은 rule_ideas 하나뿐(207 목요일판과 같음).
 *  강점·한 문장·자가진단 소감·투표 이유 외의 글은 친구에게 안 간다(투표 이유는 이름 없이 분포와 함께). 학생 글은 블록당 3줄 이내.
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

const PLAN_ID = "mt-thu2-catchup-209";
const LESSON_NO = 209;
const ACTIVITY_ID = "mt-2026-7-thu";
const GROUP_KEY = "mt-thu-2";
const GROUP_LABEL = "목요일 2기";
const CLASS_NO = 4;
const TITLE = "디지털 마음 톡톡 - 못다 한 활동 + 함께하는 게임 (목요일 2기)";

const REHEARSAL = process.argv.includes("--rehearsal");
const CLEAR = process.argv.includes("--clear-rehearsal");
const dateArg = process.argv.find((a) => a.startsWith("--date="))?.split("=")[1];
const DATE = dateArg ?? "2026-12-17";
const PERIOD = REHEARSAL || CLEAR ? 9 : 7;
const SESSION_ID = `${DATE}__${PERIOD}__${GROUP_KEY}`;
/** 리허설에서 쓰는 임시 학번(90번대, 명렬표 없이 통과) */
export const TEST_IDS = ["10490", "10491", "10492"];
const UPDATE = process.argv.includes("--update");

const EMPTY = { heading: "", body: "", url: "" };
const PRIVATE = "이 칸은 나와 선생님만 봐요.";

const WORKSHEET = [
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
    phase: "build",
    label: "나를 소개하는 한 문장: 나는 ___한 사람이고, ___할 때 다시 일어선다",
    hint: "예) 나는 잘 웃는 사람이고, 넘어져도 툭툭 털고 다시 도전할 때 다시 일어선다.\n" + PRIVATE,
    kind: "long",
    maxLength: 200,
  },
  // ⑤ 우리 학교 규칙 만들기 (7회기 목요일판, 목2기 0명) - 207 과 같은 칸·같은 감상 방식
  {
    key: "_rule_intro",
    phase: "problem",
    label: "우리 학교 상점·벌점 규칙을 만들어 봐요",
    hint:
      "함께 지키면 좋을 규칙을 여러 개 제안해요. 카테고리(예: 수업 태도·배려·안전·환경),\n" +
      "규칙 내용, 상점인지 벌점인지, 점수를 적어요. '+ 줄 추가' 로 여러 개 쓸 수 있어요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "rule_ideas",
    phase: "problem",
    label: "규칙 아이디어",
    hint: "한 줄에 규칙 하나씩. 상점/벌점은 눌러서 고르고, 점수는 숫자로 적어요.",
    kind: "rows",
    maxRows: 5,
    rowColumns: [
      { key: "category", label: "카테고리", placeholder: "예) 수업 태도" },
      { key: "item", label: "규칙 내용", placeholder: "예) 발표를 열심히 들어요" },
      { key: "type", label: "상점/벌점", emojis: ["상점", "벌점"] },
      { key: "score", label: "점수", placeholder: "예) 3" },
    ],
    maxLength: 0,
  },
  {
    key: "rule_feedback",
    phase: "problem",
    label: "친구들이 내 규칙에 남긴 피드백",
    hint: "친구들의 의견을 보고, 위 규칙을 더 좋게 고쳐 보세요. (아직 없으면 감상·피드백 뒤에 나타나요.)",
    kind: "received_feedback",
    maxLength: 0,
  },
  {
    key: "_rules_done_intro",
    phase: "recheck",
    label: "우리 반 규칙을 하나로 모았어요",
    hint: "선생님이 우리 반 친구들의 규칙을 모아 하나의 표로 정리했어요.\n누가 냈는지는 표시하지 않아요. 우리 모두가 함께 만든 규칙이에요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "rule_result",
    phase: "recheck",
    label: "우리 학교 규칙 (완성)",
    hint: "",
    kind: "rules_result",
    rulesSourceKey: "rule_ideas",
    maxLength: 0,
  },  // ⑥-0 워밍업: 밸런스 게임 (정답 없는 반 전체 투표, 교사가 고른 후보 중 학생에게 맞는 9개)
  {
    key: "_bal_note",
    phase: "wordquiz",
    label: "밸런스 게임, 너라면 뭘 골라?",
    hint:
      "정답 없는 게임이에요. 둘 중 하나를 고르고 이유를 한 줄 써요.\n" +
      "선생님이 공개하면 반 전체 선택과 이유가 이름 없이 보여요. 마음이 바뀌면 최종 선택에서 바꿔요.\n" +
      "이유에는 진짜 비밀이나 친구 이름은 쓰지 않아요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "bal_poll",
    phase: "wordquiz",
    label: "밸런스 게임",
    hint: "공개하면 반 전체 선택과 친구들 이유가 이름 없이 보여요.",
    kind: "class_poll",
    pollItems: [
      { q: "쉬는 시간 10분, 더 억울한 건?", choices: ["화장실 줄 서다가 종 치기", "교실 의자에 앉자마자 종 치기"] },
      { q: "수업 중 더 민망한 건?", choices: ["내 배에서 꼬르륵 소리 크게 나기", "혼자 웃음 터져서 선생님이랑 눈 마주치기"] },
      { q: "등굣길, 더 괴로운 건?", choices: ["지각인데 신호등 3번 연속 걸리기", "아침부터 양말 한쪽 젖은 채로 걷기"] },
      { q: "초능력 하나를 고른다면?", choices: ["10초 뒤 미래 보기", "5초 전으로 되돌리기"] },
      { q: "평생 하나를 해야 한다면?", choices: ["재채기할 때마다 '야옹'", "딸꾹질할 때마다 '멍'"] },
      { q: "하나를 고른다면?", choices: ["음식 맛이 3초 뒤에 느껴지기", "모든 소리가 3초 뒤에 들리기"] },
      { q: "노래방 1시간 내내 부른다면?", choices: ["애국가만", "동요만"] },
      { q: "더 힘든 친구는?", choices: ["약속에 30분 늦는 친구", "약속 3시간 전부터 계속 재촉하는 친구"] },
      { q: "더 편한 친구는?", choices: ["내 흑역사까지 다 아는 친구", "내 비밀을 하나도 모르는 친구"] },
    ],
    maxLength: 0,
  },
  // ⑦ 공동체 게임 3: 집단지성 퀴즈 (같은 투표 화면, 정답이 있는 문제)
  {
    key: "_cq_note",
    phase: "grill",
    label: "집단지성 퀴즈, 함께 생각하면 더 정확해질까?",
    hint:
      "먼저 혼자 풀고 이유를 한 줄 써요. 선생님이 공개하면 친구들 답과 이유가 이름 없이 보여요.\n" +
      "이유를 읽고 생각을 바꿔도, 그대로여도 좋아요. 마지막에 정답률이 어떻게 변했는지 봐요.\n" +
      "혼자보다 함께 생각하면 더 잘 풀리듯, 마음이 힘들 때도 함께 나누면 길이 보여요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "cq_poll",
    phase: "grill",
    label: "집단지성 퀴즈",
    hint: "공개하면 반 전체 답과 친구들 이유가 이름 없이 보여요.",
    kind: "class_poll",
    pollItems: [
      { q: "감정 지도에서 '불안함'은 어느 색 칸에 있을까요?", choices: ["빨강", "노랑", "파랑", "초록"], answer: 0 },
      { q: "문어의 심장은 몇 개일까요?", choices: ["1개", "2개", "3개", "심장 대신 와이파이"], answer: 2 },
      {
        q: "펭귄에게 무릎이 있을까요?",
        choices: ["있다 (털 속에 숨어 있다)", "없다", "겨울에만 생긴다", "무릎 대신 바퀴"],
        answer: 0,
      },
      { q: "고양이는 단맛을 느낄까요?", choices: ["못 느낀다", "아주 잘 느낀다", "탕후루만 느낀다", "월요일에만 느낀다"], answer: 0 },
      {
        q: "컴퓨터에서 Ctrl + Z 를 누르면?",
        choices: ["방금 한 것 되돌리기", "전부 저장", "컴퓨터 잠자기", "선생님 소환"],
        answer: 0,
      },
      {
        q: "아주 오래 두어도 잘 상하지 않는 음식은?",
        choices: ["꿀", "우유", "김밥", "엄마가 숨겨 둔 케이크"],
        answer: 0,
      },
      {
        q: "영화 「인사이드 아웃」 1편에서 라일리 머릿속 감정 캐릭터는 모두 몇 명일까요?",
        choices: ["4명", "5명", "6명", "7명"],
        answer: 1,
      },
    ],
    maxLength: 0,
  },
  // ⑧ 7교시: 마음 건강 (208 의 자가진단·OX 만 목2기에 미리 가져옴. 실천·도움 요청, 뇌구조·행복·인생 그래프·8주 돌아보기·전체 후기는 208 에 남김)
  {
    key: "_selftest_intro",
    phase: "mvp",
    label: "AI 과의존 자가진단, 나와 스마트폰·AI 사이의 거리",
    hint:
      "맨 위 성별·연령대·지역을 먼저 골라요. 안 고르면 결과가 안 나와요.\n" +
      "오늘은 검사만 해요. 상담 신청 칸(이름·전화번호)에는 아무것도 쓰지 않아요.\n" +
      "결과는 나만 보고 포털에 저장되지 않아요. 다 못 해도 괜찮아요.",
    kind: "note",
    linkUrl: "https://www.maum-sopoong.or.kr/ai-overdependency-self-diagnosis-test",
    linkLabel: "AI 과의존 자가진단 열기 (새 탭)",
    maxLength: 0,
  },
  {
    key: "selftest_feel",
    phase: "mvp",
    label: "자가진단을 해 본 소감을 한 줄로",
    hint: "점수나 결과는 적지 않아요. 해 보니 어땠는지 느낌만 편하게.\n예) 생각보다 괜찮았다 / 좀 신경 쓰이는 게 있었다. " + PRIVATE,
    kind: "text",
    maxLength: 120,
  },
];

/** 7교시 마음 건강 OX (208 과 같은 문항, quiz 단계) */
const QUIZ = {
  label: "마음 건강 OX",
  questions: [
    { prompt: "충분한 잠과 휴식은 마음 건강에도 도움이 된다.", answerIndex: 0, nowText: "맞아요. 잠이 부족하면 감정 조절이 더 어려워져요. 몸과 마음은 이어져 있어요." },
    { prompt: "힘든 감정은 무조건 참고 혼자 버티는 것이 가장 좋다.", answerIndex: 1, nowText: "아니에요. 믿을 만한 사람에게 이야기하면 마음이 가벼워져요. 참기만 하면 더 커지기도 해요." },
    { prompt: "몸이 아프면 병원에 가듯, 마음이 아플 때도 도움을 받을 수 있다.", answerIndex: 0, nowText: "맞아요. 상담도 치료처럼 도움을 받는 일이에요. 부끄러운 일이 아니에요." },
    { prompt: "다른 사람과 나를 자주 비교할수록 마음이 더 건강해진다.", answerIndex: 1, nowText: "아니에요. 비교는 나를 작게 느끼게 만들기 쉬워요. 어제의 나와 비교하는 게 더 좋아요." },
    {
      prompt: "친구가 '죽고 싶다' 같은 말을 하면, 비밀로 지켜 주는 것이 친구를 위한 것이다.",
      answerIndex: 1,
      nowText: "아니에요. 그럴 때는 꼭 어른(선생님·부모님)에게 알려 함께 도와야 해요. 알리는 건 친구를 지키는 일이에요. (1388·109)",
    },
  ].map((q) => ({ ...q, choices: ["⭕ 맞아요", "❌ 아니에요"], stickers: [], group: "quiz" })),
};
const PHASE_ORDER = ["waiting", "wordquiz", "emotion", "build", "problem", "gallery", "recheck", "mvp", "quiz", "grill", "reflection"];
const PHASE_LABELS: Record<string, string> = {
  emotion: "회복탄력성 영상",
  build: "나의 강점과 한 문장",
  wordquiz: "밸런스 게임",
  problem: "규칙 만들기 · 피드백 반영",
  gallery: "서로 감상·피드백",
  recheck: "우리 학교 규칙 완성",
  grill: "집단지성 퀴즈",
  mvp: "AI 과의존 자가진단",
  quiz: "마음 건강 OX",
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
    "우리 반이 만든 규칙 중, 내가 꼭 지키고 싶은 것 하나와 그 이유를 적어 주세요.",
    "지금 내 기분은 어떤가요? 왜 그런 것 같나요?",
  ],
  reflectionPublic: false,
  freeNavigation: false,
  hideDoneButton: true,
  phaseOrder: PHASE_ORDER,
  phaseLabels: PHASE_LABELS,
  focusExempt: ["emotion", "mvp"],
  quiz: QUIZ,
  activity: {
    activityId: ACTIVITY_ID,
    places: [],
    year: 2026,
    sourcesEnabled: false,
    // 규칙 감상 때문에 켠다. 친구에게 나가는 칸은 rule_ideas 하나뿐(서버 galleryAnswerKeys 화이트리스트).
    galleryEnabled: true,
    galleryAnswerKeys: ["rule_ideas"],
    feedbackPrompts: {
      found: { label: "이 규칙에서 좋은 점 (칭찬)", placeholder: "예) 배려하는 규칙이라 좋아요" },
      question: { label: "더 좋게 만들 제안 (존중하며)", placeholder: "예) 점수를 조금 낮추면 어떨까요?" },
    },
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
  // 투표 기록(classPolls)은 리허설 세션 것만. 교사 테스트 좌석(10590) 작품은 교사 요청으로 지우지 않는다.
  await del(db.collection("classPolls").where("sessionId", "==", SESSION_ID));
  console.log(`✓ 리허설 흔적 ${n}건 삭제 (${SESSION_ID}, 테스트 학번 ${TEST_IDS.join("·")})`);
}

async function main(): Promise<void> {
  if (CLEAR) {
    await clearRehearsal();
    process.exit(0);
  }

  // 목2기 전용 복제 플랜(멱등)
  const planRef = db.collection("lessonPlans").doc(PLAN_ID);
  const planSnap = await planRef.get();
  await planRef.set({ ...PLAN, createdAt: planSnap.exists ? planSnap.data()?.createdAt : Date.now(), updatedAt: Date.now() });

  const existing = await db.collection("classSessions").doc(SESSION_ID).get();
  if (UPDATE) {
    if (!existing.exists) {
      console.error(`✗ ${SESSION_ID} 가 없습니다.`);
      process.exit(1);
    }
    // 계획 스냅샷 칸만. code·status·phase·startedAt·rehearsal 등 진행 상태는 건드리지 않는다.
    await existing.ref.update({
      title: PLAN.title,
      activity: PLAN.activity,
      phaseOrder: PLAN.phaseOrder,
      phaseLabels: PLAN.phaseLabels,
      reflectionQuestions: PLAN.reflectionQuestions,
      focusExempt: PLAN.focusExempt,
      quiz: PLAN.quiz,
    });
    const s = (await existing.ref.get()).data() as {
      code?: string;
      status?: string;
      phase?: string;
      phaseOrder?: string[];
      activity?: { galleryEnabled?: boolean; worksheet?: { key: string }[] };
    };
    console.log(`✓ 스냅샷 고침 ${SESSION_ID} · 코드 ${s.code} · ${s.status} · 단계 ${s.phase}`);
    console.log(`  흐름: ${(s.phaseOrder ?? []).map((ph) => PHASE_LABELS[ph] ?? ph).join(" > ")}`);
    console.log(`  감상 ${s.activity?.galleryEnabled ? "켬(규칙만)" : "끔"} · 공개칸 ${JSON.stringify((s.activity as { galleryAnswerKeys?: string[] })?.galleryAnswerKeys ?? [])} · 문항 ${(s.activity?.worksheet ?? []).map((q) => q.key).join(",")}`);
    process.exit(0);
  }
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
  console.log(`  감상 ${back.activity?.galleryEnabled ? "켬(규칙만)" : "끔"} · 공개칸 ${JSON.stringify(back.activity?.galleryAnswerKeys ?? [])} · 마음일기 ${back.reflectionPublic ? "공개(문제)" : "비공개"} · 통 ${back.activity?.activityId}`);
  console.log(`  흐름: ${po.map((ph) => PHASE_LABELS[ph] ?? ph).join(" > ")}`);
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});
