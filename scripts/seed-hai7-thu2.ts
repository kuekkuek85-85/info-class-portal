/**
 * 「인간과 인공지능」 7차시 발표 (1) - 목요일 2기 분반 복제 계획 (hai107-thu-2).
 *
 *   node --env-file=.env.local scripts/seed-hai7-thu2.ts
 *
 * 12/15 화요일 2기 7차시(seed-hai7-tue2) 방식을 그대로 목요일 2기에 쓴다(12/15 교사 확정).
 * 목요일 2기는 6차시(발표 준비)를 건너뛰고 바로 발표로 간다: 22명 모두 게시 링크가 있고,
 * 최종 링크 확인은 「내 앱 최종 확인」 팝업(open 스크립트가 세션에 appLinkConfirm 을 켠다)이 맡는다.
 * 원래 설명: 1기용 공용 계획(seed-hai7, lessonNo 107)을 분반에 맞춰 복제했다. 공용 계획을
 * 고치면 1기 기록과 섞이므로 분반 전용 문서로 따로 둔다. 다른 점:
 *   - 대기 = 마음 체크인만 (1기 계획의 대기 '앱 리허설' 화면은 뺐다, 11/3 교사 표준)
 *   - 되돌아가기 켬 (인간과AI 예외, 11/24 교사 확정)
 *   - 긴 대쉬 없음, 학생 글 블록당 3줄 이내
 *   - 「오늘 할 일」(progress) 없음, 「확정된 앱 소개」 칸 없음 (12/1 에 뺐다)
 *   - 앱 링크가 아직 없는 학생은 다음 시간(8차)에 발표한다고 안내 (낙인 없는 문구)
 *
 * lessonNo 는 107.6 다(화요일 2기 107.5 와 안 겹치게). 107 로 두면 seed-hai7/open-hai7-* 의 `where(lessonNo == 107)` 가
 * 이 문서를 집을 수 있다. 세션의 lessonNo 는 107 로 둔다(open-hai7-thu2).
 *
 * 발표 진행(grill)은 presentationPhase 라이브 화면이 대신 그린다. 교사가 대시보드에서
 * [추첨]을 누르면 접속 학생 절반이 랜덤 순서로 뽑히고, [다음]으로 넘긴다.
 * 동료평가는 평가한 학생 본인 활동지에만 남는다(galleryEnabled false, 발표자 비노출).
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

const PLAN_ID = "hai107-thu-2";
const TITLE = "인간과 인공지능 7차시 - 발표 (1)";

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
    key: "_l7_today",
    phase: "build",
    label: "① 오늘 순서",
    hint:
      "오늘은 그동안 만든 앱을 발표해요. 오늘 절반, 나머지는 다음 시간에 발표해요.\n" +
      "발표 순서는 선생님이 랜덤으로 뽑아요. 한 사람당 약 3분, 내 앱 링크를 열어 직접 보여 주며 설명해요.\n" +
      "질문은 말 대신 평가 창에 글로 적고, 바로 다음 발표자로 넘어가요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "_l7_run",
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
    key: "_l7_peereval_criteria",
    phase: "build",
    label: "③ 평가 기준 (1) 친구 평가",
    hint: "점수는 잘함 3 · 보통 2 · 아쉬움 1 이에요.\n'건설적 피드백·질문' 칸에는 잘한 점, 더 좋아질 점, 궁금한 점을 적어요.",
    kind: "note",
    imageUrl: PEER_CRITERIA_TABLE,
    maxLength: 0,
  },
  {
    key: "_l7_teachereval_criteria",
    phase: "build",
    label: "③ 평가 기준 (2) 선생님 평가",
    hint: "선생님은 아래 기준으로 발표를 봐요.",
    kind: "note",
    imageUrl: TEACHER_CRITERIA_TABLE,
    maxLength: 0,
  },
  {
    key: "_l7_presenter",
    phase: "build",
    label: "④ 발표자라면 - 내 앱을 열어 두세요",
    hint:
      "아래 '내 앱 링크'를 눌러 새 탭에 열어 두세요.\n" +
      "발표는 내 앱을 직접 보여 주며 설명해요. 대본이 있으면 한 번 훑어보세요.\n" +
      "앱 링크가 아직 없으면 오늘은 친구 발표를 듣고, 다음 시간에 발표해요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "_l7_my_materials",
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
    key: "_l7_present_intro",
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
  lessonNo: 107.6,
  title: TITLE,
  groups: [{ key: "hai-thu-2", label: "목요일 2기", classNo: 4 }],
  moodCheckEnabled: true,
  // 대기 = 마음 체크인만 (대기 게임·앱 리허설 화면 없음)
  game: empty,
  gameExplainer: empty,
  // 「오늘 할 일」 없음 (1기 108 교사 메모)
  progress: empty,
  assessment: empty,
  video: empty,
  reflectionQuestions: [
    "오늘 친구들의 발표를 들으며 새로 배운 점이나 인상 깊었던 점을 적어 보세요.",
    "내가 발표했다면 잘된 점과 다음에 고치고 싶은 점을 한 가지씩 적어 보세요.\n다음 시간에 발표한다면 각오를 적어도 좋아요.",
  ],
  reflectionPublic: false,
  freeNavigation: true,
  phaseOrder: ["mood", "build", "grill", "reflection", "done"],
  phaseLabels: {
    build: "발표 안내",
    grill: "발표 진행",
    reflection: "회고",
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
  console.log("  세션은 open-hai7-thu2.ts 로 연다 (이미 열린 세션은 --force 로 스냅샷만 갱신).");
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});
