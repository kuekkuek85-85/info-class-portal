/**
 * 36차 감상·피드백 단계를 다음 차시로 미룬다 (2026-12-04 교사 요청, 세션 스냅샷만).
 *
 *   node --env-file=.env.local scripts/defer-gallery-36.ts 2026-12-04__5__1 2026-12-04__6__2
 *
 * 1-3 수업 후 메모: "3번 바이브 코딩 만드는 것까지 진도나감 갤러리 워크는 다음 차시에".
 * 계획(lessonPlans)은 그대로 두고, 고르는 세션만:
 *  - phaseOrder/phaseLabels 에서 gallery 를 빼고 마무리를 ⑤ 로
 *  - activity.galleryEnabled=false (gallery 가 phaseOrder 에 없으면 감상 탭이 모든 단계에 뜨므로)
 *  - 감상을 전제한 성찰 문항·④ 안내를 "다음 시간" 문구로
 * status·phase(gallery 를 가리킬 때만 reflection 으로)·freeNavigation·출석·활동 id 는 건드리지 않는다.
 */
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const pk = (process.env.FIREBASE_PRIVATE_KEY ?? "").replace(/^["']|["']$/g, "").replace(/\\n/g, "\n");
const db = getFirestore(
  initializeApp({
    credential: cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: pk,
    }),
  }),
);

const ids = process.argv.slice(2);
if (ids.length === 0) {
  console.error("세션 id 를 적어 주세요.");
  process.exit(1);
}

const REFLECTION = [
  "AI와 함께 게임을 만들며 내 기획이 그대로 된 점과 달라진 점은 무엇인가요?",
  "내 업그레이드에서 가장 잘된 점과, 다음 시간까지 고치고 싶은 점은 무엇인가요?",
];

type Q = { key: string; label: string; hint?: string };

for (const id of ids) {
  const ref = db.collection("classSessions").doc(id);
  const s = (await ref.get()).data();
  if (!s || s.lessonNo !== 36) {
    console.log(`✗ ${id} - 36차 세션이 아님, 건너뜀`);
    continue;
  }
  const phaseOrder = (s.phaseOrder as string[]).filter((p) => p !== "gallery");
  const phaseLabels = { ...(s.phaseLabels as Record<string, string>) };
  delete phaseLabels.gallery;
  phaseLabels.reflection = "⑤ 마무리";
  const worksheet = (s.activity.worksheet as Q[]).map((q) => {
    if (q.key === "_gu36_intro_note")
      return { ...q, hint: "③ 미리보기 칸에 넣은 게임을 다음 시간에 친구들이 해 봐요.\n무엇이 업그레이드됐고 어떻게 하는지 한 줄로 소개해요." };
    return q;
  });
  const update: Record<string, unknown> = {
    phaseOrder,
    phaseLabels,
    reflectionQuestions: REFLECTION,
    "activity.worksheet": worksheet,
    "activity.galleryEnabled": false,
  };
  if (s.phase === "gallery") update.phase = "reflection";
  await ref.update(update);
  console.log(`✓ ${id} (${s.status}, phase ${update.phase ?? s.phase}) → ${phaseOrder.map((p) => phaseLabels[p] ?? p).join(" → ")}`);
}
process.exit(0);
