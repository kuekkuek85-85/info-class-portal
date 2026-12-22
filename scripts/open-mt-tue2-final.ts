/**
 * 「디지털 마음 톡톡」 화요일 2기 마지막 회기(12/22 화, 6~7교시, 단축수업 60분).
 *
 *   node --env-file=.env.local scripts/open-mt-tue2-final.ts            # 2026-12-22 7교시, scheduled
 *     --date=YYYY-MM-DD  날짜 (기본 2026-12-22)
 *     --dry-run          DB 를 읽기만 하고 만들 내용을 보여 준다
 *     --update           이미 만든 수업의 내용만 고친다 (예정·대기이고 출석·체크인 0건일 때만)
 *
 * 흐름은 208 순서에서 12/15 전용 회기(자가진단·OX)를 뺀 나머지 중 마무리에 맞는 것만 남겼다.
 * 목2기 8번째(212)와 같은 뼈대: 실천 방법과 도움 요청 > 지난 수업 돌아보기 > 수업 설문 > 전체 후기.
 * 뇌구조·행복·인생 그래프는 60분에 다 못 하므로 뺐다.
 *
 * -- 프라이버시 ------------------------------------------------------
 *  · 감상(갤러리) 끔, 나가는 칸 없음. 돌아보기는 본인 기록만 보여 준다.
 *  · 수업 설문은 활동지 칸(answers)에 저장되고 교사만 본다. Gemini 로 가는 길이 없다
 *    (마음 톡톡은 생기부 생성기에서도 sensitive 라 답을 안 보낸다).
 *  · 마음일기(전체 후기) 비공개.
 *
 * -- 표준 ------------------------------------------------------------
 *  대기=마음 체크인만(관문 on), 되돌아가기 off, 마침 단추 숨김, 단계 순서 강제.
 *  6~7교시 연속이라 7교시 세션 하나(코드가 7교시 끝까지 산다). 시작은 교사가 누른다.
 */

import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

import { CLOSING_WORKSHEET } from "./mt-thu2-final-plans.ts";

const GROUP_KEY = "mt-tue-2";
const GROUP_LABEL = "화요일 2기";
const CLASS_NO = 3;
const PLAN_ID = "mt-tue2-closing-213";
const LESSON_NO = 213;
const ACTIVITY_ID = "mt-2026-9-tue2";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`✗ 환경변수 ${name} 가 없습니다.`);
    process.exit(1);
  }
  return value;
}

function stop(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const DATE = arg("date") ?? "2026-12-22";
const PERIOD = 7;
const DRY = process.argv.includes("--dry-run");
const UPDATE = process.argv.includes("--update");
if (!/^\d{4}-\d{2}-\d{2}$/.test(DATE)) stop("--date=YYYY-MM-DD 를 적어 주세요.");
const SESSION_ID = `${DATE}__${PERIOD}__${GROUP_KEY}`;

const EMPTY = { heading: "", body: "", url: "" };

/** ① 실천·도움 요청은 목2기 212 와 같다. 돌아보기만 화2기가 한 수업으로 바꾼다 */
const PRACTICE = CLOSING_WORKSHEET.filter((q) => q.phase === "grill");

const WORKSHEET = [
  ...PRACTICE,
  // ② 지난 수업 돌아보기 (화2기가 실제로 한 수업 이름)
  {
    key: "portfolio",
    phase: "wrapmap",
    label: "기억에 남는 활동과 그때의 마음 (한 줄에 하나씩)",
    hint: "위에서 지난 수업을 펼쳐 보고, 기억에 남는 수업을 골라요.\n그때 마음과 기억에 남는 것을 적어요. [+ 줄 추가]로 늘려요.",
    kind: "rows",
    maxRows: 6,
    rowColumns: [
      {
        key: "activity",
        label: "수업",
        emojis: ["감정 알아차리기", "실패를 노래로", "관점과 감정 읽기", "의사소통과 공감", "릴레이 그림·학교 규칙", "강점·게임·자가진단"],
      },
      { key: "feel", label: "그때 마음", placeholder: "예) 쑥스러웠다, 후련했다" },
      { key: "memory", label: "기억에 남는 것", placeholder: "예) 친구도 나랑 비슷한 감정이었다" },
    ],
    maxLength: 2000,
  },
  // ③ 수업 설문 (성찰 1, 고르기 위주라 짧다. 답은 선생님만 본다)
  {
    key: "_survey_intro",
    phase: "build",
    label: "한 학기 수업 설문",
    hint: "'디지털 마음 톡톡'을 마치며 솔직한 생각을 들려주세요.\n이름이 붙은 채로 선생님만 봐요. 친구에게는 안 보여요.\n다음 후배들 수업을 더 좋게 만드는 데 써요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "survey_overall",
    phase: "build",
    label: "이 수업은 전체적으로 어땠나요?",
    hint: "",
    kind: "choice",
    choices: ["아주 좋았어요", "좋았어요", "보통이에요", "조금 아쉬웠어요", "많이 아쉬웠어요"],
    maxLength: 40,
  },
  {
    key: "survey_help",
    phase: "build",
    label: "내 마음(감정)을 알고 다루는 데 도움이 되었나요?",
    hint: "",
    kind: "choice",
    choices: ["많이 도움이 됐어요", "조금 도움이 됐어요", "잘 모르겠어요", "별로 도움이 안 됐어요"],
    maxLength: 40,
  },
  {
    key: "survey_best",
    phase: "build",
    label: "인상 깊었거나 기억에 남는 활동을 모두 골라요",
    hint: "여러 개 골라도 돼요.",
    kind: "multi",
    choices: [
      "감정 낱말·감정 캐릭터",
      "인사이드 아웃·감정 지도",
      "실패를 노래로 자랑하기",
      "관점 차이·표정 AI",
      "나 전달법·위로 챗봇",
      "관계 캘리그래피",
      "릴레이 그림·STREAMS",
      "학교 규칙 만들기",
      "밸런스·윈윈 게임",
      "마음 체크인·마음일기",
    ],
    maxLength: 400,
  },
  {
    key: "survey_good",
    phase: "build",
    label: "이 수업에서 좋았던 점 한 가지",
    hint: "예) 내 감정을 말로 꺼내 보는 게 생각보다 편했다.",
    kind: "text",
    maxLength: 150,
  },
  {
    key: "survey_wish",
    phase: "build",
    label: "바라는 점이나 바꿨으면 하는 점",
    hint: "후배들 수업에 반영할게요. 없으면 '없음'이라고 써도 돼요.\n예) 게임 시간이 조금 더 길었으면 좋겠다.",
    kind: "text",
    maxLength: 150,
  },
];

const PLAN = {
  lessonNo: LESSON_NO,
  title: "디지털 마음 톡톡 - 마무리 (화요일 2기)",
  groups: [{ key: GROUP_KEY, label: GROUP_LABEL, classNo: CLASS_NO }],
  moodCheckEnabled: true,
  game: EMPTY,
  gameExplainer: EMPTY,
  progress: EMPTY,
  assessment: EMPTY,
  video: EMPTY,
  videoPrompts: [],
  reflectionPublic: false,
  freeNavigation: false,
  hideDoneButton: true,
  strictPhaseOrder: true,
  reflectionQuestions: [
    "'디지털 마음 톡톡'을 하며 내 마음(감정)에 대해 새로 알게 되었거나 달라진 점은 무엇인가요?",
    "앞으로 마음이 힘들 때 나는 어떻게 하면 좋을까요? 오늘의 나에게 다짐 한마디를 적어 주세요.",
  ],
  // 12/22 수업 중 교사 요청으로 돌아보기 바로 뒤에 마음일기(체크인 리포트 + AI 총평)를 넣었다
  phaseOrder: ["waiting", "grill", "wrapmap", "mooddiary", "build", "reflection"],
  phaseLabels: {
    grill: "마음 건강 실천 방법과 도움 요청",
    wrapmap: "지난 수업 돌아보기",
    mooddiary: "마음일기 (마음 체크인 리포트)",
    build: "수업 설문",
    reflection: "전체 후기",
  },
  // 도움받을 곳을 새 탭에서 찾아보는 단계라 이탈로 잡지 않는다
  focusExempt: ["grill"],
  activity: {
    activityId: ACTIVITY_ID,
    places: [],
    year: 2026,
    sourcesEnabled: false,
    worksheet: WORKSHEET,
    galleryEnabled: false,
    galleryAnswerKeys: [],
    portfolio: true,
    // 마음일기: 본인 체크인만 계산·그래프로. Gemini 에는 기분 이름·숫자·회기 번호만 간다
    moodReport: true,
    // 화2기가 실제로 한 수업 (세션 기록 기준). 돌아보기는 지금 수업과 다른 통이어야 보인다.
    portfolioSections: [
      { activityId: "mt-2026-2", heading: "감정 알아차리기", subhead: "10월 27일, 11월 3일: 인사이드 아웃, 감정 캐릭터, 감정 지도, 힐링 스페이스" },
      { activityId: "mt-2026-3", heading: "실패를 노래로 · 못다 한 활동", subhead: "11월 10일, 12월 15일: 실패 노래, 회복탄력성, 나의 강점, 자가진단·OX" },
      { activityId: "mt-2026-5", heading: "관점과 감정 읽기", subhead: "11월 17일: 관점 차이, 문화마다 다른 감정 표현, 표정 AI" },
      { activityId: "mt-2026-6", heading: "의사소통과 공감", subhead: "11월 24일: 나 전달법, 갈등 분석, 관계 캘리그래피, 감정 위로 챗봇" },
      { activityId: "mt-2026-7-thu", heading: "릴레이 그림과 학교 규칙", subhead: "12월 1일: 릴레이 그림, 죄수의 딜레마, STREAMS, 우리 학교 규칙" },
    ],
  },
};

async function main(): Promise<void> {
  const db = getFirestore(
    initializeApp({
      credential: cert({
        projectId: requiredEnv("FIREBASE_PROJECT_ID"),
        clientEmail: requiredEnv("FIREBASE_CLIENT_EMAIL"),
        privateKey: requiredEnv("FIREBASE_PRIVATE_KEY").replace(/^["']|["']$/g, "").replace(/\\n/g, "\n"),
      }),
    }),
  );
  db.settings({ ignoreUndefinedProperties: true });

  const { groups, ...content } = PLAN;
  if (groups.length !== 1 || groups[0].key !== GROUP_KEY) stop("화2기 전용 계획이 아닙니다.");
  if (JSON.stringify(content).includes("linkUrlByGroup")) stop("분반 주소 표가 남아 있습니다.");
  if (/[\u2013\u2014]/.test(JSON.stringify(PLAN))) stop("긴 대쉬가 있습니다.");
  if (content.activity.galleryEnabled || content.activity.galleryAnswerKeys.length > 0) stop("마무리 회기는 감상을 끕니다.");

  const ref = db.collection("classSessions").doc(SESSION_ID);
  const [existing, sameDay, roster] = await Promise.all([
    ref.get(),
    db.collection("classSessions").where("date", "==", DATE).get(),
    db.collection("enrollments").where("groupKey", "==", GROUP_KEY).get(),
  ]);

  console.log(`${PLAN.title} · ${LESSON_NO}`);
  console.log(`  ${DATE} ${PERIOD}교시 · ${GROUP_LABEL} · 명단 ${roster.size}명 · ${SESSION_ID}`);
  console.log(`  흐름: 대기 > ${PLAN.phaseOrder.slice(1).map((ph) => (PLAN.phaseLabels as Record<string, string>)[ph]).join(" > ")}`);
  console.log(`  감상 끔 · 통 ${ACTIVITY_ID} · 문항 ${WORKSHEET.length}개 (실천 ${PRACTICE.length})`);
  for (const d of sameDay.docs.filter((x) => x.id !== SESSION_ID && String(x.data().groupKey ?? "").startsWith("mt-"))) {
    console.log(`  ! 같은 날 마음 톡톡 수업이 또 있습니다: ${d.id}`);
  }

  if (UPDATE) {
    if (!existing.exists) stop("고칠 수업이 없습니다.");
    const cur = existing.data() as { code?: string; status?: string; phase?: string };
    const [att, mood] = await Promise.all(
      ["attendance", "moodEntries"].map((c) => db.collection(c).where("sessionId", "==", SESSION_ID).get()),
    );
    console.log(`  고치기 전: ${cur.status} · ${cur.phase} · 출석 ${att.size} · 체크인 ${mood.size}`);
    if (cur.status !== "scheduled" || cur.phase !== "waiting" || att.size > 0 || mood.size > 0) {
      stop("이미 시작했거나 학생이 들어와 있습니다. 손대지 않고 멈춥니다.");
    }
    if (DRY) return console.log("  (dry-run: 쓰지 않았습니다)");
    await ref.update({ ...content, lessonPlanId: PLAN_ID });
    await db.collection("lessonPlans").doc(PLAN_ID).set({ ...PLAN, updatedAt: Date.now() }, { merge: true });
    return console.log(`✓ 고침 · 코드 ${cur.code}`);
  }

  if (existing.exists) stop(`이미 있습니다 (코드 ${existing.data()?.code}, ${existing.data()?.status}). 내용만 고치려면 --update`);
  if (DRY) return console.log("  (dry-run: 쓰지 않았습니다)");

  // 끝나지 않은 수업과 그날 수업의 코드를 피한다
  const [live, reserved] = await Promise.all([
    db.collection("classSessions").where("status", "in", ["scheduled", "active"]).get(),
    db.collection("codeReservations").where("date", "==", DATE).get(),
  ]);
  const used = new Set([...live.docs, ...sameDay.docs, ...reserved.docs].map((d) => String(d.data().code ?? "")));
  let code = "";
  for (let n = 11; n <= 99 && !code; n += 1) if (!used.has(String(n))) code = String(n);
  if (!code) stop("쓸 수 있는 수업 코드가 없습니다.");

  const now = Date.now();
  const batch = db.batch();
  batch.set(db.collection("lessonPlans").doc(PLAN_ID), { ...PLAN, createdAt: now, updatedAt: now });
  batch.create(db.collection("codeReservations").doc(`${DATE}__${code}`), { date: DATE, code, createdAt: now });
  batch.create(ref, {
    ...content,
    id: SESSION_ID,
    lessonPlanId: PLAN_ID,
    classNo: CLASS_NO,
    groupKey: GROUP_KEY,
    groupLabel: GROUP_LABEL,
    date: DATE,
    period: PERIOD,
    code,
    status: "scheduled",
    phase: "waiting",
    rehearsal: false,
    demo: false,
    teacherNote: "",
    startedAt: null,
    endedAt: null,
    createdAt: now,
  });
  await batch.commit();
  console.log(`✓ 만듦 · 코드 ${code} · 예정(scheduled) · 대기 화면`);
}

main().then(
  () => process.exit(0),
  (error: unknown) => stop(`실패: ${error instanceof Error ? error.message : error}`),
);
