/**
 * 37차시 계획 등록 - 「게임 완성과 우리 반 대표 후보 뽑기」 (2026-12-07 교사 결정).
 *
 *   node --env-file=.env.local scripts/seed-lesson37.ts            (계획 + 아무도 안 들어온 열린 수업)
 *   node --env-file=.env.local scripts/seed-lesson37.ts --force    (이미 들어온 수업도 내용만 덮어씀)
 *
 * 목적: 38차쯤부터 여는 반대항 게임대회에 나갈 우리 반 대표 후보 5개를 학생들이 뽑는다.
 * 36차 결과물을 그대로 이어 쓴다 - 활동 통이 같은 game-upgrade 라 artifact(game-upgrade__학번)의
 * gu36_* 답·바이브 코딩 기록·게임 코드가 그대로 열린다. 36차 게임을 못 낸 학생도 ① 에서 낸다.
 *
 * ## 흐름 (45분, 되돌아가기 off)
 *   대기(마음 체크인 + 파이썬 타자 도우미 링크)
 *   → ① 게임 완성 (build): 36차 코드·대화 이어서 바이브 코딩으로 고치기. 끝까지 돌아가게 + 점수 표시·점수 신호
 *   (감상·피드백 단계는 투표와 겹쳐 12/7 교사 결정으로 뺐다. galleryEnabled: false, 설정만 남김)
 *   → ② 투표 (grill): 반 게임 전체 익명·학생마다 섞인 차례. 1인 3표, 중복·내 게임 불가 (game_vote)
 *   → ③ 대표 후보 발표 (wrapmap): 교사가 투표를 마감해 정한 후보, 후보 게임만 만든 사람 축하 공개 (game_vote_result)
 *   → ④ 마무리 성찰
 *
 * ## 교사 결정 (12/7)
 *  · 인기투표가 되지 않게 감상·투표는 만든 사람 익명. 피드백은 욕설을 막으려고 쓴 사람이 보인다(feedbackShowAuthor).
 *  · 발표에서 대표 후보는 만든 사람 공개(토글 없음). 후보가 아닌 게임의 만든 사람·투표 내역은 계속 익명.
 *  · 38차 기록 경쟁 준비: 게임은 점수를 화면에 보이고, 끝나면 점수 신호(game-score)를 부모 창에 보낸다.
 *    37차에서는 저장하지 않고 「점수 전송 확인: N점」만 띄운다. 교사 투표 화면에 점수 전송 여부 표시.
 *  · 투표 규칙(gameVote)은 교사가 바꿀 수 있다 - 이 계획 값만 바꿔 다시 시드하면 된다.
 */

import { cert, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

import { GAME_SCORE_PROMPT } from "../src/lib/play-window.ts";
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
const LESSON_NO = 37;
const FORCE = process.argv.includes("--force");
// 36차와 같은 활동 통 - 지난 시간 게임·대화를 그대로 이어 쓴다
const ACTIVITY_ID = "game-upgrade";

const Q = (q: Partial<WorksheetQuestion> & Pick<WorksheetQuestion, "key" | "phase" | "label" | "kind">): WorksheetQuestion =>
  ({ hint: "", maxLength: 0, ...q }) as WorksheetQuestion;

const WORKSHEET: WorksheetQuestion[] = [
  /* ① 게임 완성 (build) */
  Q({
    key: "_gu37_finish_note",
    phase: "build",
    label: "① 게임 완성 - 끝까지 돌아가게",
    hint:
      "지난 시간 게임과 AI 대화가 그대로 있어요. 실행해 보고 이상한 곳을 한 가지씩 고쳐 달라고 해요.\n" +
      "시작부터 끝(점수, 다시 하기)까지 돌아가고 점수가 보이면 완성! 대회에 나가려면 오류 없이 끝까지 돌아가야 해요.\n" +
      "지난 시간에 게임을 못 냈다면 「기획으로 프롬프트 채우기」로 지금 만들어요.",
    kind: "note",
  }),
  Q({
    key: "_gu37_score_note",
    phase: "build",
    label: "다음 시간 반대항 대회를 위해 - 점수 보내기",
    hint:
      "「기획으로 프롬프트 채우기」를 누르면 '끝나면 점수를 보내 줘' 라는 부탁이 저절로 들어가요.\n" +
      "시간을 재는 게임도 클수록 잘한 점수로 바꿔요. 내 이름이나 학번은 보내지 않아요.\n" +
      "끝까지 해 보고 「점수 전송 확인: ○○점」이 뜨면 성공, 안 뜨면 AI에게 고쳐 달라고 해요.",
    kind: "note",
  }),
  Q({
    key: "gu36_title",
    phase: "build",
    label: "게임 이름 (친구들에게 이 이름으로 보여요)",
    hint: "비워 두면 「게임 3」처럼 번호로 보여요. 내 이름이나 학번은 넣지 않아요.",
    kind: "text",
    maxLength: 40,
  }),
  Q({
    key: "gu36_vibe",
    phase: "build",
    label: "바이브 코딩",
    kind: "vibe_code",
    vibeTarget: "html",
    vibeBaseCode: "",
    vibeContinue: true,
    vibePromptLabel: "프롬프트 - AI에게 무엇을 고쳐 달라고 할까요?",
    vibeSendLabel: "바이브 코딩 하기",
    vibePlaceholder: "예) 마지막으로 받은 코드에서 이어서, 게임 오버 뒤에 「다시 하기」 단추가 안 눌려. 고쳐 줘.",
    vibePromptIntro:
      "웹 게임을 HTML 파일 하나로 완성해 줘. 지난번에 만든 코드가 있으면 그 코드에서 이어서 고치고, 없으면 아래 기획대로 새로 만들어 줘. " +
      "시작부터 끝까지 막힘 없이 돌아가게 하고, 끝나면 「다시 하기」가 되게 해 줘. 꼭 지킬 것: " +
      GAME_SCORE_PROMPT,
    vibePromptFrom: [
      { key: "gu36_game", label: "원작 게임" },
      { key: "gu36_topic", label: "직접 정한 주제와 규칙" },
      { key: "gu36_title", label: "게임 이름(화면 제목)" },
      { key: "gu36_idea", label: "업그레이드 아이디어" },
      { key: "gu36_screen", label: "화면" },
      { key: "gu36_func", label: "기능·조작 방법" },
    ],
  }),
  Q({
    key: "gu36_html",
    phase: "build",
    label: "내 게임 (② 투표에 이 게임이 나가요)",
    hint: "「AI가 만든 마지막 코드 가져오기」 → 「새 창에서 실행하기」로 끝까지 해 봐요.",
    kind: "html_play",
    htmlFromVibeKey: "gu36_vibe",
    maxLength: 50000,
  }),
  Q({
    key: "gu36_howto",
    phase: "build",
    label: "게임 소개 한 줄 - 어떻게 하나요? (친구에게 보여요)",
    hint: "예) 방향키로 피하고 스페이스로 점프! 오래 버틸수록 점수가 올라요",
    kind: "text",
    maxLength: 150,
  }),

  /* ② 투표 (grill) */
  Q({
    key: "_gu37_vote_note",
    phase: "grill",
    label: "② 우리 반 대표 후보 투표",
    hint:
      "게임을 「해 보기」로 직접 해 보고 골라요. 만든 사람은 보이지 않아요.\n" +
      "1표만 골라도 돼요. 3표를 다 쓰면 동점이 줄어요. 고른 뒤 「투표하기」, 마감 전까지 바꿀 수 있어요.\n" +
      "뽑힌 게임은 대표 후보예요. 선생님이 대회용으로 시험해 보고, 오류가 있으면 대회에 못 나갈 수도 있어요.",
    kind: "note",
  }),
  Q({ key: "_gu37_vote", phase: "grill", label: "투표", kind: "game_vote" }),

  /* ③ 대표 후보 발표 (wrapmap) */
  Q({ key: "_gu37_result", phase: "wrapmap", label: "③ 우리 반 대표 후보 발표", kind: "game_vote_result" }),
];

function empty(): PhaseContent {
  return { heading: "", body: "", url: "" };
}

const PLAN: Omit<LessonPlan, "id" | "createdAt" | "updatedAt"> = {
  lessonNo: LESSON_NO,
  title: "게임 완성과 우리 반 대표 후보 뽑기",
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
    "친구 게임을 해 보며 새로 알게 된 점은 무엇인가요?",
    "대표 후보를 고를 때 무엇을 가장 중요하게 봤나요? 반대항 대회 전까지 내 게임에서 고치고 싶은 점은?",
  ],
  reflectionPublic: false,
  reflectionAnswerKey: "gu37_reflect",

  // 게임은 새 창으로 연다 - 대기·완성·감상·투표·발표 모두 창을 오간다
  focusExempt: ["waiting", "build", "gallery", "grill", "wrapmap"],
  phaseLabels: {
    build: "① 게임 완성",
   grill: "② 투표",
    wrapmap: "③ 대표 후보 발표",
    reflection: "④ 마무리",
  },
  phaseOrder: ["waiting", "build", "grill", "wrapmap", "reflection"],
  freeNavigation: false,

  activity: {
    activityId: ACTIVITY_ID,
    places: [],
    year: 2036,
    worksheet: WORKSHEET,
    sourcesEnabled: false,

    // 감상·피드백 단계는 투표와 겹쳐 뺐다(12/7 교사 결정). 아래 갤러리 설정은 다시 켤 때를 위해 남긴다
    galleryEnabled: false,
    peerAssign: "random",
    peerCount: 3,
    galleryAssignedOnly: true,
    // 꼭 보기 3편 아래에 같은 반 나머지 게임도 전부 (12/7 교사 요청, 만든 사람은 익명 그대로)
    galleryShowMore: true,
    // 감상을 켜면 감상만: 그림/활동지 탭 없이 친구 게임 실행 + 피드백만 (12/7 교사 요청)
    galleryOnly: true,
    galleryNoun: "게임",
    galleryTabLabel: "친구 게임 해 보기",
    galleryShowStudentId: false,
    galleryNumberKey: "gu36_title",
    galleryAnswerKeys: ["gu36_title", "gu36_howto", "gu36_html"],
    galleryAnswerLabels: {
      gu36_title: "게임",
      gu36_howto: "소개",
      gu36_html: "해 보기",
    },
    feedbackShowAuthor: true,
    feedbackNotice: "피드백에는 내 이름이 함께 보여요. 친구가 기분 좋게 읽을 수 있게 써요.",
    feedbackPrompts: {
      found: {
        label: "좋은 점 한 가지 - 직접 해 보고",
        placeholder: "예) 갈수록 빨라져서 긴장돼요. 대회에서 겨루기 좋겠어요",
      },
      question: {
        label: "더 고치면 좋을 점 한 가지",
        placeholder: "예) 처음에 조작 방법이 보이면 더 좋겠어요",
      },
    },

    // ② 투표 - 교사가 바꿀 수 있는 값이라 여기만 바꿔 다시 시드한다
    gameVote: {
      criterion: "재미있고, 다른 반과 겨루기 좋은 게임에 투표해요 (점수가 나오는 게임으로)",
      votesPerStudent: 3,
      topN: 5,
      allowSelf: false,
      htmlKey: "gu36_html",
      titleKey: "gu36_title",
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
      // status·phase·freeNavigation·출석은 건드리지 않는다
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
      // 감상 단계를 뺐다(12/7 교사 결정): 그 단계에 있던 수업은 투표로 옮긴다
      if ((session.data() as { phase?: string }).phase === "gallery") {
        await session.ref.update({ phase: "grill" });
        console.log(`   ${session.id} - 감상 단계였던 수업을 투표 단계로 옮김`);
      }
      applied += 1;
    }
    console.log(`   열린 수업 ${applied}개에 반영`);
  }
  console.log("단계: 대기 → 기분 → ① 게임 완성 → ② 투표 → ③ 대표 후보 발표 → ④ 마무리");
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});
