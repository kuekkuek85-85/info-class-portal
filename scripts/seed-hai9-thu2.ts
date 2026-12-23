/**
 * 「인간과 인공지능」 마지막 시간 - 수업 설문과 자유시간 · 목요일 2기 (hai109-thu-2).
 *
 *   npx tsx --env-file=.env.local scripts/seed-hai9-thu2.ts             (설문 + 자유시간)
 *   npx tsx --env-file=.env.local scripts/seed-hai9-thu2.ts --present   (남은 발표 단계를 설문 앞에 넣는다)
 *
 * 12/29(화, 목요일 시간표)가 목2기 마지막 시간이다. 교사 지시: "설문하고 자유시간 줄 것".
 *   - 단계: 마음 체크인 → 수업 설문(회고 칸 4문항, 화2기 마지막 시간과 같은 문항) → 자유시간
 *   - 자유시간(wrapmap 단계) = 반 친구들 앱 둘러보기. 친구 앱 링크 단추를 **돌릴 때 DB 에서 읽어** 만든다.
 *     학생 이름·링크를 이 파일에 적지 않는다(공개 저장소). 12/24 수업 뒤 링크가 바뀌었을 수 있으니
 *     수업 전에 이 스크립트를 다시 돌리고 open-hai9-thu2.ts --force 로 세션에 싣는다.
 *   - --present: 12/24 에 발표를 못 끝낸 학생이 있으면 발표 단계(grill)를 설문 앞에 넣는다.
 *     빼려면 --present 없이 다시 돌리고 --force 로 다시 싣는다.
 *   - 30분 수업(12/24 교사 공지): 체크인 4분 · 설문 8분 · 자유시간 나머지. --present 면 발표 한 사람 약 2분.
 *   - 대기 = 마음 체크인만, 되돌아가기 켬 (인간과AI 예외), 긴 대쉬 없음, 학생 글 블록당 3줄 이내.
 */

import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

import { bestAppLink, collectAppLinks, keyDatesFrom, resolveShortLinks } from "../src/lib/app-links.ts";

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

const PLAN_ID = "hai109-thu-2";
const TITLE = "인간과 인공지능 마지막 시간 - 수업 설문과 자유시간";
const GROUP_KEY = "hai-thu-2";
const ACTIVITY_ID = "hai-2026-1기";
const WITH_PRESENT = process.argv.includes("--present");

/** 앱 제목: 게시 사이트의 <title>. 못 읽으면 "" */
async function titleOf(url: string): Promise<string> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return "";
    const html = await res.text();
    const t = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() ?? "";
    // 캔바가 낯선 접속에 주는 안내 제목은 쓰지 않는다
    return /canva/i.test(t) ? "" : t.slice(0, 30);
  } catch {
    return "";
  }
}

/** 반 친구 앱 링크 단추들 (이름 가나다순) */
async function friendApps(): Promise<{ name: string; url: string; title: string }[]> {
  const enr = await db.collection("enrollments").where("groupKey", "==", GROUP_KEY).get();
  const ids = enr.docs
    .map((d) => d.data() as { studentId?: string; active?: boolean })
    .filter((e) => e.active !== false && e.studentId)
    .map((e) => String(e.studentId));
  const out: { name: string; url: string; title: string }[] = [];
  for (const id of ids) {
    const student = (await db.collection("students").doc(id).get()).data() as { name?: string } | undefined;
    const answers = ((await db.collection("artifacts").doc(`${ACTIVITY_ID}__${id}`).get()).data()?.answers ?? {}) as Record<string, unknown>;
    const att = (await db.collection("attendance").where("studentId", "==", id).get()).docs
      .map((d) => d.data() as { sessionId?: string; date?: string; answeredKeys?: string[] })
      .filter((r) => String(r.sessionId).endsWith(`__${GROUP_KEY}`));
    const best = bestAppLink(await resolveShortLinks(collectAppLinks(answers, keyDatesFrom(att))));
    if (!best) continue;
    out.push({ name: student?.name ?? id, url: best.url, title: await titleOf(best.url) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "ko"));
}

const empty = { heading: "", body: "", url: "" };

async function main(): Promise<void> {
  const apps = await friendApps();

  const freeTime = [
    {
      key: "_l9_free_intro",
      phase: "wrapmap",
      label: "자유시간 - 친구 앱 둘러보기",
      hint:
        "설문을 낸 사람은 자유시간이에요. 아래에서 친구 앱을 눌러 자유롭게 둘러보세요.\n" +
        "앱은 새 탭에서 열려요. 발표 때 못 본 기능도 직접 눌러 보세요.",
      kind: "note",
      maxLength: 0,
    },
    ...apps.map((a, i) => ({
      key: `_l9_app_${String(i + 1).padStart(2, "0")}`,
      phase: "wrapmap",
      label: `${a.name}${a.title ? ` · ${a.title}` : ""}`,
      hint: "",
      kind: "note",
      linkUrl: a.url,
      linkLabel: "앱 열기 (새 탭)",
      maxLength: 0,
    })),
  ];

  const present = WITH_PRESENT
    ? [
        {
          key: "_l9_present_intro",
          phase: "grill",
          label: "발표 진행",
          hint:
            "지난 시간에 발표하지 못한 친구가 먼저 발표해요. 한 사람당 약 2분이에요.\n" +
            "발표가 시작되면 지금 발표자와 평가 창이 나타나요.\n" +
            "궁금한 점은 평가 창의 '건설적 피드백·질문' 칸에 글로 적어요.",
          kind: "note",
          maxLength: 0,
        },
      ]
    : [];

  const plan = {
    lessonNo: 109.6,
    title: TITLE,
    groups: [{ key: GROUP_KEY, label: "목요일 2기", classNo: 4 }],
    moodCheckEnabled: true,
    game: empty,
    gameExplainer: empty,
    progress: empty,
    assessment: empty,
    video: empty,
    // 화2기 마지막 시간(seed-hai8-tue2)과 같은 4문항
    reflectionQuestions: [
      "[수업 설문 1] 한 학기 진로탐색 「인간과 인공지능」 수업은 5점 만점에 몇 점인가요?\n점수와 그 이유를 한 줄로 적어 주세요. (예: 4점, 내 앱을 직접 만들어 봐서)",
      "[수업 설문 2] 가장 인상 깊었거나 기억에 남는 활동은 무엇인가요? 왜 그런가요?",
      "[수업 설문 3] 어렵거나 아쉬웠던 점, 다음 후배들을 위해 바뀌면 좋겠는 점을 적어 주세요.",
      "[수업 설문 4] 앱을 만들고 발표하면서 나에게 생긴 변화나, 앞으로 AI로 해 보고 싶은 것을 적어 주세요.",
    ],
    reflectionPublic: false,
    freeNavigation: true,
    phaseOrder: WITH_PRESENT
      ? ["mood", "grill", "reflection", "wrapmap", "done"]
      : ["mood", "reflection", "wrapmap", "done"],
    phaseLabels: {
      grill: "발표 진행",
      reflection: "수업 설문",
      wrapmap: "자유시간",
    },
    presentationPhase: WITH_PRESENT ? "grill" : null,
    presentPrimary: "app",
    // 자유시간은 친구 앱을 새 탭으로 여는 것이 활동이라 이탈로 세지 않는다
    focusExempt: ["mood", "grill", "wrapmap", "worksheet"],
    activity: {
      activityId: ACTIVITY_ID,
      places: [],
      year: 2026,
      sourcesEnabled: false,
      worksheet: [...present, ...freeTime],
      // 동료평가를 서로 못 보게 갤러리는 끈다
      galleryEnabled: false,
    },
  };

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
  console.log(`  단계 ${plan.phaseOrder.join(" → ")} · 발표 단계 ${WITH_PRESENT ? "있음" : "없음"}`);
  console.log(`  자유시간 친구 앱 ${apps.length}개 (제목 읽음 ${apps.filter((a) => a.title).length}개)`);
  console.log("  세션은 open-hai9-thu2.ts 로 연다 (이미 열린 세션은 --force 로 스냅샷만 갱신).");
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("✗ 실패:", error instanceof Error ? error.message : error);
  process.exit(1);
});
