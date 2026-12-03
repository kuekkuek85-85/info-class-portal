/**
 * 36차시 계획 등록 - 「승엽쌤 게임 업그레이드하기」 (2026-12-04 교사 결정).
 *
 *   node --env-file=.env.local scripts/seed-lesson36.ts            (계획 + 아무도 안 들어온 열린 수업)
 *   node --env-file=.env.local scripts/seed-lesson36.ts --force    (이미 들어온 수업도 내용만 덮어씀)
 *
 * ## 흐름 (45분)
 *   대기(파이썬 타자 링크)·마음 체크인
 *   → ⓪ 게임 해 보기: 게임 모음(승엽쌤 게임)을 해 보고 피드백 1개 이상 (games_board, 오늘 단 피드백 수 표시)
 *   → ① 업그레이드 기획: 게임 모음(피드백 다시 보기) · 고를 게임 · 이름 · 아쉬웠던 점 · 업그레이드 아이디어
 *   → ② 화면 기획 → ③ 기능 기획
 *   → ④ 바이브 코딩·미리보기: 「기획으로 프롬프트 채우기」 → 포털 AI(Gemini)가 HTML 한 파일 생성 (vibe_code, vibeTarget html)
 *        → 같은 단계 맨 아래 「AI가 만든 마지막 코드 가져오기」 → 포털 안 sandbox 로 실행 (html_play)
 *        (되돌아가기가 꺼져 있어 단계를 나누면 ⑤ 에서 ④ 로 고치러 못 간다 - 12/4 운영 확인에서 합침)
 *   → ⑤ 게임 소개: 친구에게 보일 소개 한 줄 · 고친 점
 *   → ⑥ 감상·피드백: 친구 게임 3편 무작위 배정, 플레이하고 좋은 점·고칠 점 (인간과 인공지능 5차 동료 검토 그대로)
 *   → ⑦ 마무리 성찰
 *
 * ## 진로탐색 「인간과 인공지능」에서 가져온 것
 *  · 문제 찾기 → MVP 기획 → 만들기 → 검토 흐름(①~③ 기획 → ④ 만들기 → ⑥ 동료 검토)
 *  · 동료 검토 인프라 그대로: peerAssign random · peerCount 3 · galleryAssignedOnly · galleryAnswerKeys
 *    · feedbackPrompts(좋은 점 / 고칠 점) - hai5 설정을 게임용 문구로
 *  · 캔바 링크 대신 포털 안에서 만들고 실행한다(학교 관리자가 캔바 게시 링크를 막았다).
 *
 * ## 원작 코드
 *  게임 사이트는 모두 여러 파일로 묶인 앱(Vite·Next 빌드)이라 원본 HTML 한 장을 줄 수 없다.
 *  그래서 원작은 「게임 설명」으로 주고(보기 문구), AI가 그 규칙 위에 업그레이드 기획을 더해 새로 만든다.
 *
 * ## 새 키 (활동 통 game-upgrade)
 *  gu36_game · gu36_title · gu36_pain · gu36_idea · gu36_scr_start · gu36_scr_play · gu36_scr_end
 *  gu36_func1~3 · gu36_control · gu36_vibe · gu36_html · gu36_howto · gu36_fixed · gu36_reflect
 */

import { cert, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

import type { LessonPlan, PhaseContent, WorksheetQuestion } from "../src/lib/types.ts";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`✗ 환경변수 ${name} 가 없습니다. --env-file=.env.local 을 붙였는지 확인하세요.`);
    process.exit(1);
  }
  return value;
}

const app = initializeApp({
  credential: cert({
    projectId: requiredEnv("FIREBASE_PROJECT_ID"),
    clientEmail: requiredEnv("FIREBASE_CLIENT_EMAIL"),
    privateKey: requiredEnv("FIREBASE_PRIVATE_KEY")
      .replace(/^["']|["']$/g, "")
      .replace(/\\n/g, "\n"),
  }),
});
const db = getFirestore(app);
db.settings({ ignoreUndefinedProperties: true });

const LESSON_PLANS = "lessonPlans";
const LESSON_NO = 36;
const FORCE = process.argv.includes("--force");
const ACTIVITY_ID = "game-upgrade";

/** 원작 게임 - 게임 모음(lib/game-feedback.ts GAMES) 순서. 보기 문구가 곧 AI에게 가는 원작 설명이다 */
const GAME_CHOICES = [
  "UNO - 같은 색이나 같은 숫자 카드를 내며 손에 든 카드를 먼저 다 내는 카드 게임",
  "똥피하기 - 위에서 떨어지는 똥을 좌우로 움직여 피하는 게임",
  "테트리스 - 떨어지는 블록을 돌려 쌓고, 가로줄을 꽉 채우면 줄이 사라지는 게임",
  "2048 - 방향키로 숫자 타일을 밀어 같은 수끼리 합쳐 2048을 만드는 게임",
  "하노이탑 - 작은 원판이 늘 위에 오게 옮겨 모든 원판을 다른 기둥으로 옮기는 퍼즐",
  "지뢰찾기 - 숫자 힌트를 보고 지뢰가 없는 칸을 모두 여는 게임",
  "한붓그리기 - 붓을 떼지 않고 모든 선을 한 번씩만 지나 그리는 퍼즐",
  "4색 지도 칠하기 - 이웃한 지역이 같은 색이 되지 않게 4가지 색으로 지도를 칠하는 퍼즐",
  "끝없는 계단 - 방향을 바꿔 가며 계단을 끝없이 오르는 게임",
  "스네이크 - 먹이를 먹을수록 길어지는 뱀이 벽이나 자기 몸에 부딪히지 않게 움직이는 게임",
  "과일 상자 - 숫자가 적힌 과일을 묶어 합이 10이 되면 없애는 게임",
];

const Q = (q: Partial<WorksheetQuestion> & Pick<WorksheetQuestion, "key" | "phase" | "label" | "kind">): WorksheetQuestion =>
  ({ hint: "", maxLength: 0, ...q }) as WorksheetQuestion;

const WORKSHEET: WorksheetQuestion[] = [
  /* ⓪ 게임 해 보기 (problem) */
  Q({
    key: "_gu36_play_note",
    phase: "problem",
    label: "⓪ 승엽쌤 게임 해 보기",
    hint:
      "게임 이름을 누르면 새 탭으로 열려요. 두세 개를 해 보세요.\n" +
      "해 본 게임의 「피드백」을 눌러 아쉬운 점이나 더하고 싶은 것을 1개 이상 남겨요.\n" +
      "오늘은 이 게임 중 하나를 골라 나만의 업그레이드판을 만들어요!",
    kind: "note",
  }),
  Q({ key: "_gu36_games", phase: "problem", label: "게임 모음 (만든 사람: 승엽쌤)", kind: "games_board" }),

  /* ① 업그레이드 기획 (mvp) */
  Q({
    key: "_gu36_plan_note",
    phase: "mvp",
    label: "① 업그레이드 기획",
    hint: "피드백하던 눈으로, 업그레이드할 게임 하나를 골라요.\n아래 게임 모음에서 내 피드백과 친구 피드백을 다시 열어 보고, 무엇을 바꿀지 정해요.",
    kind: "note",
  }),
  // 되돌아가기가 꺼져 있어 ⓪ 로 못 돌아가므로, 피드백을 다시 볼 수 있게 ① 에도 게임 모음을 둔다
  Q({ key: "_gu36_games_again", phase: "mvp", label: "게임 모음 - 피드백 다시 보기", kind: "games_board" }),
  Q({ key: "gu36_game", phase: "mvp", label: "업그레이드할 게임 (원작: 승엽쌤)", kind: "choice", choices: GAME_CHOICES, maxLength: 120 }),
  Q({
    key: "gu36_title",
    phase: "mvp",
    label: "업그레이드판 이름",
    hint: "예) 똥피하기 업그레이드, 스네이크 2",
    kind: "text",
    maxLength: 40,
  }),
  Q({
    key: "gu36_pain",
    phase: "mvp",
    label: "해 보면서 아쉬웠던 점 (내 피드백·친구 피드백 참고)",
    hint: "위 게임 모음의 피드백을 참고해 고치고 싶은 점을 적어요.",
    kind: "long",
    maxLength: 500,
  }),
  Q({
    key: "gu36_idea",
    phase: "mvp",
    label: "업그레이드 아이디어 - 무엇을 더하거나 바꿀까요?",
    hint: "한두 가지면 충분해요. 원작의 기본 규칙은 살려요.",
    kind: "long",
    maxLength: 500,
  }),

  /* ② 화면 기획 (build) */
  Q({
    key: "_gu36_screen_note",
    phase: "build",
    label: "② 화면 기획",
    hint: "게임이 열렸을 때, 하는 중일 때, 끝났을 때 화면에 무엇이 보이는지 적어요.\n색, 글자, 점수 위치처럼 눈에 보이는 것을 구체적으로.",
    kind: "note",
  }),
  Q({ key: "gu36_scr_start", phase: "build", label: "시작 화면", hint: "예) 제목과 「시작」 단추, 조작 방법 안내", kind: "long", maxLength: 300 }),
  Q({ key: "gu36_scr_play", phase: "build", label: "게임 화면", hint: "예) 위에 점수와 목숨, 배경은 밤하늘", kind: "long", maxLength: 300 }),
  Q({ key: "gu36_scr_end", phase: "build", label: "끝 화면", hint: "예) 최종 점수와 「다시 하기」 단추", kind: "long", maxLength: 300 }),

  /* ③ 기능 기획 (grill) */
  Q({
    key: "_gu36_func_note",
    phase: "grill",
    label: "③ 기능 기획",
    hint: "업그레이드에 꼭 필요한 기능을 하나씩 적어요.\n「무엇을 하면 → 무엇이 된다」 꼴로 쓰면 AI가 잘 알아들어요.",
    kind: "note",
  }),
  Q({ key: "gu36_func1", phase: "grill", label: "기능 ① (필수)", hint: "예) 아이템을 먹으면 5초 동안 무적이 된다", kind: "text", maxLength: 150 }),
  Q({ key: "gu36_func2", phase: "grill", label: "기능 ②", kind: "text", maxLength: 150 }),
  Q({ key: "gu36_func3", phase: "grill", label: "기능 ③", kind: "text", maxLength: 150 }),
  Q({ key: "gu36_control", phase: "grill", label: "조작 방법", hint: "예) 방향키로 움직이고 스페이스로 점프", kind: "text", maxLength: 150 }),

  /* ④ 바이브 코딩·미리보기 (emotion) - 되돌아가기가 꺼져 있으니 만들기·해 보기·고치기를 한 단계에서 오간다 */
  Q({
    key: "_gu36_vibe_note",
    phase: "emotion",
    label: "④ 바이브 코딩·미리보기 - AI로 HTML 게임 만들고 바로 해 보기",
    hint:
      "「기획으로 프롬프트 채우기」로 ①~③ 을 모으고, 더 할 말을 덧붙여 보내요. 1분쯤 걸려요.\n" +
      "받으면 맨 아래 「AI가 만든 마지막 코드 가져오기」 → 「실행하기」로 해 봐요.\n" +
      "이상하면 '마지막으로 받은 코드에서 이어서' 로 한 가지씩 고쳐 달라고 하고, 다시 가져와요.",
    kind: "note",
  }),
  Q({
    key: "gu36_vibe",
    phase: "emotion",
    label: "바이브 코딩",
    kind: "vibe_code",
    vibeTarget: "html",
    vibeBaseCode: "",
    vibeContinue: true,
    vibePromptLabel: "프롬프트 - AI에게 무엇을 만들어 달라고 할까요?",
    vibeSendLabel: "바이브 코딩 하기",
    vibePlaceholder: "「기획으로 프롬프트 채우기」를 누르고, 더 하고 싶은 말을 덧붙여요.",
    vibePromptIntro:
      "승엽쌤이 만든 웹 게임을 업그레이드한 새 버전을 HTML 파일 하나로 만들어 줘. 원작의 기본 규칙은 살리고, 아래 업그레이드 기획을 더해 줘.",
    vibePromptFrom: [
      { key: "gu36_game", label: "원작 게임" },
      { key: "gu36_title", label: "업그레이드판 이름(화면 제목)" },
      { key: "gu36_pain", label: "원작에서 아쉬웠던 점" },
      { key: "gu36_idea", label: "업그레이드 아이디어" },
      { key: "gu36_scr_start", label: "시작 화면" },
      { key: "gu36_scr_play", label: "게임 화면" },
      { key: "gu36_scr_end", label: "끝 화면" },
      { key: "gu36_func1", label: "기능 1" },
      { key: "gu36_func2", label: "기능 2" },
      { key: "gu36_func3", label: "기능 3" },
      { key: "gu36_control", label: "조작 방법" },
    ],
  }),

  Q({
    key: "gu36_html",
    phase: "emotion",
    label: "내 업그레이드 게임 (친구들이 이 게임을 해 봐요)",
    kind: "html_play",
    htmlFromVibeKey: "gu36_vibe",
    maxLength: 50000,
  }),

  /* ⑤ 게임 소개 (wrapmap) */
  Q({
    key: "_gu36_intro_note",
    phase: "wrapmap",
    label: "⑤ 게임 소개 - 친구에게 보여 줄 한 줄",
    hint: "④ 미리보기 칸에 넣은 게임이 친구들에게 보여요.\n무엇이 업그레이드됐고 어떻게 하는지 한 줄로 소개해요.",
    kind: "note",
  }),
  Q({
    key: "gu36_howto",
    phase: "wrapmap",
    label: "게임 소개 한 줄 - 무엇이 업그레이드됐고 어떻게 하나요? (친구에게 보여요)",
    hint: "예) 아이템을 먹으면 무적! 방향키로 피하고 스페이스로 점프해요",
    kind: "text",
    maxLength: 150,
  }),
  Q({
    key: "gu36_fixed",
    phase: "wrapmap",
    label: "해 보고 고친 점 (선택)",
    hint: "④ 에서 해 보며 무엇이 이상했고 어떻게 고쳐 달라고 했는지 적어요.",
    kind: "long",
    maxLength: 500,
  }),
];

function empty(): PhaseContent {
  return { heading: "", body: "", url: "" };
}

const PLAN: Omit<LessonPlan, "id" | "createdAt" | "updatedAt"> = {
  lessonNo: LESSON_NO,
  title: "승엽쌤 게임 업그레이드하기 - 기획부터 바이브 코딩, 서로 해 보기까지",
  moodCheckEnabled: true,
  hideDoneButton: true,

  game: {
    heading: "기다리는 동안 - 파이썬 타자 연습",
    body:
      "수업이 시작되길 기다리는 동안 파이썬 타자 연습을 해 봐요.\n" +
      "아래 단추로 새 탭에서 열려요. 수업이 시작되면 돌아오세요.",
    url: "link:https://python-typing-helper.vercel.app/",
  },
  gameExplainer: empty(),

  progress: empty(),
  assessment: empty(),
  video: empty(),

  reflectionQuestions: [
    "친구 게임을 해 보고 피드백을 주고받으며 새로 알게 된 점은 무엇인가요?",
    "내 업그레이드에서 가장 잘된 점과, 시간이 더 있다면 고치고 싶은 점은 무엇인가요?",
  ],
  reflectionPublic: false,
  reflectionAnswerKey: "gu36_reflect",

  // 게임은 새 탭으로 연다(⓪), 대기·바이브 코딩·미리보기·감상도 자리를 오래 비우지 않지만 탭을 오간다
  focusExempt: ["waiting", "problem", "mvp", "emotion", "wrapmap", "gallery"],
  phaseLabels: {
    problem: "⓪ 게임 해 보기",
    mvp: "① 업그레이드 기획",
    build: "② 화면 기획",
    grill: "③ 기능 기획",
    emotion: "④ 바이브 코딩·미리보기",
    wrapmap: "⑤ 게임 소개",
    gallery: "⑥ 감상·피드백",
    reflection: "⑦ 마무리",
  },
  phaseOrder: ["waiting", "problem", "mvp", "build", "grill", "emotion", "wrapmap", "gallery", "reflection"],
  freeNavigation: false,

  activity: {
    activityId: ACTIVITY_ID,
    places: [],
    year: 2036,
    worksheet: WORKSHEET,
    sourcesEnabled: false,

    // ⑥ 감상·피드백 - 인간과 인공지능 5차 동료 검토 설정을 그대로 (무작위 3편, 배정만 노출)
    galleryEnabled: true,
    peerAssign: "random",
    peerCount: 3,
    galleryAssignedOnly: true,
    galleryNoun: "게임",
    galleryTabLabel: "친구 게임 해 보기",
    galleryShowStudentId: true,
    galleryAnswerKeys: ["gu36_title", "gu36_game", "gu36_howto", "gu36_html"],
    galleryAnswerLabels: {
      gu36_title: "게임",
      gu36_game: "원작(승엽쌤)",
      gu36_howto: "소개",
      gu36_html: "해 보기",
    },
    feedbackPrompts: {
      found: {
        label: "좋은 점 한 가지 - 직접 해 보고",
        placeholder: "예) 아이템을 먹으니 무적이 돼서 원작보다 재밌어요",
      },
      question: {
        label: "더 업그레이드하면 좋을 점 한 가지",
        placeholder: "예) 처음에 조작 방법이 보이면 더 좋겠어요",
      },
    },
  },
};

async function main(): Promise<void> {
  const found = await db.collection(LESSON_PLANS).where("lessonNo", "==", LESSON_NO).get();
  const mine = found.docs.filter((d) => !(d.data() as { variant?: string }).variant);
  const now = Date.now();
  if (mine.length === 0) {
    const ref = await db.collection(LESSON_PLANS).add({ ...PLAN, createdAt: now, updatedAt: now });
    console.log(`＋ 등록 - ${PLAN.title} (${ref.id})`);
  } else {
    const doc = mine[0];
    await doc.ref.set({ ...PLAN, updatedAt: now, quiz: FieldValue.delete() }, { merge: true });
    await doc.ref.update({ phaseLabels: PLAN.phaseLabels, activity: PLAN.activity });
    console.log(`↻ 갱신 - ${PLAN.title} (${doc.id})`);

    const live = await db
      .collection("classSessions")
      .where("lessonNo", "==", LESSON_NO)
      .where("status", "in", ["scheduled", "active"])
      .get();
    let applied = 0;
    for (const session of live.docs.filter((s) => (s.data() as { lessonPlanId?: string }).lessonPlanId === doc.id)) {
      const joined = await db.collection("attendance").where("sessionId", "==", session.id).limit(1).get();
      if (!joined.empty && !FORCE) {
        console.log(`· ${session.id} - 이미 학생이 들어와 있어 건드리지 않습니다 (--force 로 덮어쓸 수 있습니다)`);
        continue;
      }
      await session.ref.set(
        {
          title: PLAN.title,
          moodCheckEnabled: PLAN.moodCheckEnabled,
          hideDoneButton: PLAN.hideDoneButton,
          game: PLAN.game,

          reflectionQuestions: PLAN.reflectionQuestions,
          reflectionAnswerKey: PLAN.reflectionAnswerKey,
          focusExempt: PLAN.focusExempt,
          phaseOrder: PLAN.phaseOrder,
        },
        { merge: true },
      );
      await session.ref.update({ phaseLabels: PLAN.phaseLabels, activity: PLAN.activity });
      applied += 1;
    }
    console.log(`   열린 수업 ${applied}개에 반영`);
  }
  console.log("단계: 대기 → 기분 → ⓪ 게임 해 보기 → ①~③ 기획 → ④ 바이브 코딩·미리보기 → ⑤ 게임 소개 → ⑥ 감상·피드백 → ⑦ 마무리");
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});
