/**
 * 「인간과 인공지능」 8차시 발표 (2) + 수업 설문 - 화요일 2기 마지막 수업 (hai108-tue-2).
 *
 *   node --env-file=.env.local scripts/seed-hai8-tue2.ts
 *
 * seed-hai7-tue2 를 복제했다. 12/22 가 화2기 마지막 수업이고 단축수업이라 30분이다.
 *   - 대기 = 마음 체크인만, 되돌아가기 켬 (인간과AI 예외)
 *   - 7차에 못 한 학생 전원이 오늘 발표한다 (다음 시간 없음, "다음 시간에" 안내 없음)
 *   - 회고 = 한 학기 수업 설문 (성찰 질문 4개, 기존 성찰 기능)
 *   - lessonNo 108.5 (공용 108 계획과 섞이지 않게). 세션 lessonNo 는 108.
 */
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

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
    privateKey: requiredEnv("FIREBASE_PRIVATE_KEY").replace(/^["']|["']$/g, "").replace(/\\n/g, "\n"),
  }),
});
const db = getFirestore(app);
db.settings({ ignoreUndefinedProperties: true });

const PLAN_ID = "hai108-tue-2";
const TITLE = "인간과 인공지능 8차시 - 발표 (2)와 수업 설문";

/* 평가 기준 표(SVG). seed-hai7 의 svgTable 과 같은 그림이다 */
function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function wrapCell(text: string, perLine: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const ch of text) {
    if (ch === "\n") {
      out.push(line);
      line = "";
      continue;
    }
    line += ch;
    if ([...line].length >= perLine) {
      out.push(line);
      line = "";
    }
  }
  if (line) out.push(line);
  return out.length ? out : [""];
}
function svgTable(o: { title: string; headers: string[]; headFills: string[]; headText: string[]; rows: string[][]; colW: number[] }): string {
  const pad = 12;
  const fontS = 15;
  const lineH = 22;
  const cellPadX = 10;
  const cellPadY = 14;
  const titleH = 40;
  const headH = 38;
  const W = o.colW.reduce((a, b) => a + b, 0) + pad * 2;
  const perLine = o.colW.map((w) => Math.max(4, Math.floor((w - cellPadX * 2) / (fontS + 1))));
  const rowLines = o.rows.map((r) => r.map((cell, ci) => wrapCell(cell, perLine[ci])));
  const rowH = rowLines.map((cells) => Math.max(...cells.map((l) => l.length)) * lineH + cellPadY * 2);
  const parts: string[] = [];
  let y = titleH;
  let x = pad;
  o.headers.forEach((h, ci) => {
    parts.push(`<rect x="${x}" y="${y}" width="${o.colW[ci]}" height="${headH}" fill="${o.headFills[ci]}" stroke="#e5e7eb"/>`);
    parts.push(`<text x="${x + cellPadX}" y="${y + 25}" font-size="15" font-weight="700" fill="${o.headText[ci]}">${esc(h)}</text>`);
    x += o.colW[ci];
  });
  y += headH;
  rowLines.forEach((cells, ri) => {
    const h = rowH[ri];
    const fill = ri % 2 ? "#f8fafc" : "#ffffff";
    let cx = pad;
    cells.forEach((lines, ci) => {
      parts.push(`<rect x="${cx}" y="${y}" width="${o.colW[ci]}" height="${h}" fill="${fill}" stroke="#e5e7eb"/>`);
      lines.forEach((ln, li) => {
        const ty = y + cellPadY + fontS + li * lineH - 3;
        const weight = ci === 0 ? ` font-weight="700"` : "";
        parts.push(`<text x="${cx + cellPadX}" y="${ty}" font-size="${fontS}" fill="#111827"${weight}>${esc(ln)}</text>`);
      });
      cx += o.colW[ci];
    });
    y += h;
  });
  const H = y + pad;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" ` +
    `font-family="'Malgun Gothic','Apple SD Gothic Neo',sans-serif">` +
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>` +
    `<text x="${W / 2}" y="26" text-anchor="middle" font-size="18" font-weight="700" fill="#111827">${esc(o.title)}</text>` +
    parts.join("") +
    `</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const PEER_CRITERIA_TABLE = svgTable({
  title: "친구 평가(동료평가) 기준",
  headers: ["평가 요소", "무엇을 보나요", "방식"],
  headFills: ["#bfdbfe", "#bfdbfe", "#fde68a"],
  headText: ["#1e40af", "#1e40af", "#92400e"],
  colW: [150, 340, 110],
  rows: [
    ["내용 이해", "문제와 해결 아이디어가 잘 이해됐나요?", "3점 척도"],
    ["아이디어·유용성", "핵심 기능이 쓸모 있어 보였나요?", "3점 척도"],
    ["건설적 피드백·질문", "잘한 점 + 더 좋아질 점 + 발표자에게 궁금한 점(질문)을 글로", "주관식"],
  ],
});

const TEACHER_CRITERIA_TABLE = svgTable({
  title: "선생님 평가(루브릭) 기준",
  headers: ["평가 요소", "무엇을 보나요"],
  headFills: ["#bbf7d0", "#bbf7d0"],
  headText: ["#166534", "#166534"],
  colW: [175, 425],
  rows: [
    ["내용 충실성", "문제·해결·핵심 기능·개선점·소감을 담았는가"],
    ["문제·해결의 적절성", "문제가 분명하고, 해결이 그에 잘 맞는가"],
    ["창의성", "해결 방식이 새롭고 독창적인가"],
    ["전달력", "이해하기 쉬운 설명, 태도와 목소리"],
    ["동료 피드백 반영", "받은 피드백을 반영해 개선한 점이 보이는가"],
  ],
});

const worksheet = [
  {
    key: "_l8_today",
    phase: "build",
    label: "① 오늘 순서",
    hint:
      "오늘은 마지막 수업이에요. 지난 시간에 발표하지 않은 친구가 모두 발표하고, 마지막에 수업 설문을 해요.\n" +
      "단축수업이라 시간이 짧아요. 한 사람당 약 1분 30초, 내 앱을 열어 핵심 기능 하나만 보여 줘요.\n" +
      "질문은 말 대신 평가 창에 글로 적고, 바로 다음 발표자로 넘어가요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "_l8_run",
    phase: "build",
    label: "② 듣는 사람은 이렇게 해요",
    hint:
      "발표가 시작되면 화면에 지금 발표자와 평가 창이 떠요.\n" +
      "3점 평가 두 개를 고르고, 잘한 점·더 좋아질 점·궁금한 점을 글로 적어요.\n" +
      "내가 쓴 평가는 발표자에게 보이지 않고 선생님만 봐요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "_l8_peereval_criteria",
    phase: "build",
    label: "③ 평가 기준 (1) 친구 평가",
    hint: "점수는 잘함 3 · 보통 2 · 아쉬움 1 이에요.\n'건설적 피드백·질문' 칸에는 잘한 점, 더 좋아질 점, 궁금한 점을 적어요.",
    kind: "note",
    imageUrl: PEER_CRITERIA_TABLE,
    maxLength: 0,
  },
  {
    key: "_l8_teachereval_criteria",
    phase: "build",
    label: "③ 평가 기준 (2) 선생님 평가",
    hint: "선생님은 아래 기준으로 발표를 봐요.",
    kind: "note",
    imageUrl: TEACHER_CRITERIA_TABLE,
    maxLength: 0,
  },
  {
    key: "_l8_presenter",
    phase: "build",
    label: "④ 발표자라면 - 내 앱을 열어 두세요",
    hint:
      "아래 '내 앱 링크'를 눌러 새 탭에 열어 두세요.\n" +
      "앱 이름, 해결한 문제, 핵심 기능 하나를 순서대로 보여 주면 충분해요.\n" +
      "링크가 안 열리면 캔바에서 [게시]를 눌러 나온 링크를 다시 내거나, 손을 들어 선생님께 알려요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "_l8_my_materials",
    phase: "build",
    label: "내 발표 자료",
    hint: "",
    kind: "echo",
    echoKeys: [
      { key: "build_url", label: "내 앱 링크 (이걸 열어 발표해요)" },
      { key: "script", label: "발표 대본 (있으면 참고)" },
    ],
    maxLength: 0,
  },
  {
    // 발표 진행 화면이 대신 그린다. 대시보드 단계 버튼이 뜨려면 문항이 하나는 있어야 한다
    key: "_l8_present_intro",
    phase: "grill",
    label: "발표 진행",
    hint:
      "선생님이 발표 순서를 뽑으면 이 화면에 순서가 떠요.\n" +
      "발표가 시작되면 지금 발표자와 평가 창이 나타나요.\n" +
      "궁금한 점은 평가 창의 '건설적 피드백·질문' 칸에 글로 적어요.",
    kind: "note",
    maxLength: 0,
  },
];

const empty = { heading: "", body: "", url: "" };

const plan = {
  lessonNo: 108.5,
  title: TITLE,
  groups: [{ key: "hai-tue-2", label: "화요일 2기", classNo: 2 }],
  moodCheckEnabled: true,
  // 대기 = 마음 체크인만 (대기 게임·앱 리허설 화면 없음)
  game: empty,
  gameExplainer: empty,
  // 「오늘 할 일」 없음 (1기 108 교사 메모)
  progress: empty,
  assessment: empty,
  video: empty,
  // 마지막 수업 = 한 학기 수업 설문 (12/22 교사 지시). 기존 성찰 칸을 설문으로 쓴다
  reflectionQuestions: [
    "[수업 설문 1] 한 학기 진로탐색 「인간과 인공지능」 수업은 5점 만점에 몇 점인가요?\n점수와 그 이유를 한 줄로 적어 주세요. (예: 4점, 내 앱을 직접 만들어 봐서)",
    "[수업 설문 2] 가장 인상 깊었거나 기억에 남는 활동은 무엇인가요? 왜 그런가요?",
    "[수업 설문 3] 어렵거나 아쉬웠던 점, 다음 후배들을 위해 바뀌면 좋겠는 점을 적어 주세요.",
    "[수업 설문 4] 앱을 만들고 발표하면서 나에게 생긴 변화나, 앞으로 AI로 해 보고 싶은 것을 적어 주세요.",
  ],
  reflectionPublic: false,
  freeNavigation: true,
  phaseOrder: ["mood", "build", "grill", "reflection", "done"],
  phaseLabels: {
    build: "발표 안내",
    grill: "발표 진행",
    reflection: "수업 설문",
  },
  presentationPhase: "grill",
  presentPrimary: "app",
  focusExempt: ["mood", "build", "grill", "worksheet"],
  activity: {
    activityId: "hai-2026-1기",
    places: [],
    year: 2026,
    sourcesEnabled: false,
    worksheet,
    // 동료평가를 발표자에게 노출하지 않으려면 꺼 둬야 한다 (서버가 갤러리 조회를 거절)
    galleryEnabled: false,
  },
};

async function main(): Promise<void> {
  const dump = JSON.stringify(plan);
  if (new RegExp("[" + String.fromCharCode(0x2014, 0x2013) + "]").test(dump)) {
    console.error("✗ 긴 대쉬가 남아 있습니다.");
    process.exit(1);
  }
  const now = Date.now();
  const ref = db.collection("lessonPlans").doc(PLAN_ID);
  const before = await ref.get();
  await ref.set({ ...plan, createdAt: before.exists ? before.data()?.createdAt ?? now : now, updatedAt: now });
  console.log(`✓ 계획 ${PLAN_ID} (${plan.lessonNo}) ${TITLE}`);
  console.log(`  단계 ${plan.phaseOrder.join(" → ")} · 되돌아가기 켬 · 대기=마음 체크인만`);
  console.log("  세션은 open-hai8-tue2.ts 로 연다 (이미 열린 세션은 --force 로 스냅샷만 갱신).");
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});
