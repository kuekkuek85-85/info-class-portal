/* eslint-disable @typescript-eslint/no-explicit-any -- Firestore 원자료를 그대로 읽는 일회성 스크립트 */
/**
 * 나만의 마음 요정 카드 그리기 (정보 나의 정보 일기, 12/27 교사). 내용 규칙은 src/lib/fairy-card.ts.
 *
 * 학생마다: 마음 체크인으로 동물을 정하고(화면과 같은 계산), 활동 기록의 짧은 값으로 소품 2~3개를 정해
 * 기본 동물 그림(public/fairies/<동물>.webp)을 참조해 그린다.
 *
 *   미리 보기(DB·public 안 씀):
 *     node --env-file=.env.local scripts/gen-fairy-cards.ts --class 2 --preview 3 <출력폴더>
 *   정식은 두 단계 (그림이 배포된 뒤에만 DB 를 쓴다. 먼저 쓰면 배포 전까지 경로가 깨진다):
 *     1) 그림:  node --env-file=.env.local scripts/gen-fairy-cards.ts --class 2 --images [--limit N]
 *        > public/fairies/s/*.webp 커밋 > push > 배포 확인
 *     2) DB:    node --env-file=.env.local scripts/gen-fairy-cards.ts --class 2 --db
 *        (origin/main 에 그 그림이 있는 학생만 fairyCards 에 쓴다)
 *
 * - OpenAI 로 가는 것: 활동 값(값당 30자 이내, 걸러서)과 동물 그림뿐. 마음 이유·성찰·감정 글·학번·이름은 안 보낸다.
 * - 그림 단계는 public/fairies/s/<무작위ID>.webp 와 _workspace/fairy-cards/class-N.json(학번 > 카드, 깃 제외)을 쓴다.
 * - DB 단계는 그 목록을 fairyCards/{학번} 에 쓴다. 이미 그림이 있는 학생은 그림 단계에서 건너뛴다 (--force 로 다시).
 * - 출력에 학번·이름을 찍지 않는다 (순번만).
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

import { checkCrisis } from "../src/lib/crisis.ts";
import { cleanActivityValue, genericCase, randomCardId, validProps, type ActivitySource, type FairyCard } from "../src/lib/fairy-card.ts";
import { buildDiary, isClassmateSeat, type DiaryLine } from "../src/lib/info-diary.ts";
import { getMood } from "../src/lib/mood.ts";
import { SESSIONS_43D } from "./lesson43d-plan.ts";

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const CLASS = Number(arg("--class"));
const PREVIEW = arg("--preview") ? Number(arg("--preview")) : 0;
const PREVIEW_DIR = PREVIEW ? process.argv[process.argv.indexOf("--preview") + 2] : "";
const IMAGES = process.argv.includes("--images");
const DB_ONLY = process.argv.includes("--db");
const FORCE = process.argv.includes("--force");
/** 한 장만 다시 그리기: --redo <카드ID> (학번 대신 무작위 카드 ID 로 고른다) */
const REDO = arg("--redo");
const LIMIT = Number(arg("--limit") ?? 999);
if (![1, 2, 3, 4].includes(CLASS)) throw new Error("--class 1~4 를 주세요");
if (!IMAGES && !DB_ONLY && !PREVIEW) throw new Error("--preview N <폴더>, --images, --db 중 하나를 주세요");
/** 그림 단계 결과(학번 > 카드). 공개 폴더가 아닌 _workspace(깃 제외)에 둔다 */
const MANIFEST = path.join(process.cwd(), "_workspace", "fairy-cards", `class-${CLASS}.json`);
const readManifest = (): Record<string, FairyCard> => (existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : {});
if (PREVIEW && !PREVIEW_DIR) throw new Error("--preview N 다음에 출력 폴더를 주세요");

const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`환경변수 ${k} 가 없습니다 (--env-file=.env.local)`);
  return v;
};
const KEY = env("OPENAI_API_KEY");
const TEXT_MODEL = process.env.OPENAI_TEXT_MODEL ?? "gpt-5.4-mini";
const IMAGE_MODEL = process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-2";
const db = getFirestore(initializeApp({ credential: cert({ projectId: env("FIREBASE_PROJECT_ID"), clientEmail: env("FIREBASE_CLIENT_EMAIL"), privateKey: env("FIREBASE_PRIVATE_KEY").replace(/^["']|["']$/g, "").replace(/\\n/g, "\n") }) }));
const PUB = path.join(process.cwd(), "public", "fairies");

/** 활동 값: [출처 이름, 활동 통, 필드, 대신 쓸 필드] */
const SOURCES: [string, string, string, string?][] = [
  ["희망 직업", "career-plan", "job", "future-job:my_job"],
  ["마이크로비트 작품", "microbit-makecode", "mb33_summary", "microbit-makecode:mb33_what"],
  ["게임 업그레이드", "game-upgrade", "gu36_title", "game-upgrade:gu36_game"],
  ["미래 그리기", "future-2040", "place_year"],
  ["똥피하기 기능", "python-dodge-game", "dg22_share", "python-dodge-game:dg22_vibe_explain"],
  ["디지털 윤리 사례", "digital-ethics", "de11_case"],
];

// 대상 세션(일기 차시)과 날짜: 화면과 같은 "오늘까지"
const diarySessionId = SESSIONS_43D.find((id) => id.endsWith(`__${CLASS}`));
const diarySession = diarySessionId ? ((await db.collection("classSessions").doc(diarySessionId).get()).data() as any) : null;
const today = diarySession?.date ?? new Date().toISOString().slice(0, 10);
const sessions = new Map((await db.collection("classSessions").get()).docs.map((d) => [d.id, { id: d.id, ...(d.data() as any) }]));
// 일기 차시가 없는 반(1-3·1-4)은 그 반의 가장 최근 돌아보기 묶음 이름표를 쓴다 (동물 계산이 묶음에 기대므로)
const sections =
  diarySession?.activity?.portfolioSections ??
  [...sessions.values()].filter((s) => Number(s.classNo) === CLASS && !s.groupKey && !s.rehearsal && s.activity?.portfolioSections?.length).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0]?.activity?.portfolioSections ??
  [];
const inScope = (s: any) => Boolean(s && !s.groupKey && !s.rehearsal && Number(s.classNo) >= 1 && (s.date ?? "") <= today);

// 같은 반 학생 (1~29번) + 이름 (친구 이름이 든 값을 빼려고만 쓴다)
const prefix = `10${CLASS}`;
const students = (await db.collection("students").get()).docs.map((d) => d.data() as any).filter((s) => String(s.studentId).startsWith(prefix) && isClassmateSeat(s.studentId) && !s.temporary);
const names = students.flatMap((s) => {
  const n = String(s.name ?? "").trim();
  return n.length >= 3 ? [n, n.slice(1)] : n ? [n] : [];
});
const ids = students.map((s) => String(s.studentId)).sort();

const artifacts = new Map<string, any>();
for (const a of [...new Set(SOURCES.flatMap((s) => [s[1], s[3]?.split(":")[0]]).filter(Boolean))] as string[]) {
  for (const d of (await db.collection("artifacts").where("activityId", "==", a).get()).docs) {
    const x = d.data() as any;
    if (ids.includes(x.studentId) && !x.rehearsal) artifacts.set(`${a}__${x.studentId}`, x);
  }
}

function activityValues(studentId: string): ActivitySource[] {
  const out: ActivitySource[] = [];
  for (const [source, act, key, alt] of SOURCES) {
    const tryOne = (a: string, k: string) => cleanActivityValue(artifacts.get(`${a}__${studentId}`)?.answers?.[k], checkCrisis, names);
    let v = tryOne(act, key);
    if (!v && alt) v = tryOne(alt.split(":")[0], alt.split(":")[1]);
    if (v) out.push({ source, value: act === "digital-ethics" ? genericCase(v) : v });
  }
  return out;
}

async function animalOf(studentId: string): Promise<string> {
  const moods = (await db.collection("moodEntries").where("studentId", "==", studentId).get()).docs
    .map((d) => d.data() as any)
    .sort((a, b) => b.createdAt - a.createdAt);
  const lines = new Map<string, DiaryLine>();
  for (const m of moods) {
    const s = sessions.get(m.sessionId);
    if (!inScope(s) || lines.has(s.id)) continue;
    const o = getMood(m.mood);
    lines.set(s.id, { sessionId: s.id, date: s.date ?? "", lessonNo: s.lessonNo ?? 0, title: "", activityId: String(s.activity?.activityId ?? ""), mood: { label: o?.label ?? m.mood, color: "#ccc", valence: m.valence ?? 0, arousal: m.arousal ?? 0, reason: "" }, reflection: [] });
  }
  return buildDiary([...lines.values()], sections, { overall: {}, students: 0, byUnit: {} }, checkCrisis).animal.key;
}

async function pickProps(acts: ActivitySource[]) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: TEXT_MODEL,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: [
            "중학교 1학년의 2학기 정보 수업 활동 목록을 보고, 귀여운 요정 캐릭터가 들고 있을 작은 소품 3개를 정한다.",
            "- 서로 다른 활동에서 하나씩, 그 학생만의 활동이 드러나게 고른다. 활동이 2개뿐이면 2개.",
            "- 소품은 일반적인 물건으로만. 상표, 캐릭터, 게임·앱 이름, 글자가 적힌 물건은 쓰지 않는다.",
            "- ko: 한국어 소품 이름 8자 이내 (예: 청진기, 작은 전구, 계단 블록).",
            "- en: 그림용 영어 묘사, 작고 귀여운 물건 하나 (예: a tiny stethoscope).",
            "- basis: 근거 14자 이내, 다정하고 짧게 (예: 희망 직업 의사, 마이크로비트 조명).",
            '- JSON 만: {"props":[{"ko":"","en":"","basis":""}]}',
          ].join("\n"),
        },
        { role: "user", content: acts.map((a) => `${a.source}: ${a.value}`).join("\n") },
      ],
    }),
  });
  const j = (await res.json()) as any;
  if (!res.ok) throw new Error(`소품 정하기 실패 ${res.status} ${j.error?.message ?? ""}`);
  return validProps(JSON.parse(j.choices?.[0]?.message?.content ?? "{}").props ?? [], checkCrisis);
}

async function draw(animal: string, en: string[]): Promise<Buffer> {
  const prompt =
    "Redraw this exact same fairy character card: identical character design, colors, art style, card frame and background. " +
    `Now the character holds or has right beside it these small cute props: ${en.join("; ")}. ` +
    "Keep the props small and generic. Cute original chibi fairy animal, pastel colors, soft rounded shapes, sparkles. No text, no letters, no numbers, no logos, no known characters.";
  const form = new FormData();
  form.append("model", IMAGE_MODEL);
  form.append("prompt", prompt);
  form.append("size", "1024x1024");
  form.append("quality", "medium");
  form.append("output_format", "webp");
  form.append("output_compression", "80");
  form.append("image", new Blob([readFileSync(path.join(PUB, `${animal}.webp`))], { type: "image/webp" }), `${animal}.webp`);
  const res = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${KEY}` }, body: form });
  const j = (await res.json()) as any;
  const b64 = j.data?.[0]?.b64_json;
  if (!res.ok || !b64) throw new Error(`그리기 실패 ${res.status} ${j.error?.message ?? ""}`);
  return Buffer.from(b64, "base64");
}

// DB 단계: 그림이 origin/main 에 올라간 학생만 쓴다
if (DB_ONLY) {
  const { execSync } = await import("node:child_process");
  execSync("git fetch -q origin main");
  const cards = readManifest();
  let written = 0;
  let missing = 0;
  for (const [studentId, card] of Object.entries(cards)) {
    try {
      execSync(`git cat-file -e origin/main:public${card.image}`, { stdio: "ignore" });
    } catch {
      missing += 1;
      continue;
    }
    await db.collection("fairyCards").doc(studentId).set(card);
    written += 1;
  }
  console.log(`${CLASS}반 fairyCards ${written}건 씀, 아직 push 안 된 그림 ${missing}건은 건너뜀`);
  process.exit(0);
}

// 대상 고르기
let targets = ids;
if (REDO) {
  const hit = Object.entries(readManifest()).find(([, c]) => c.id === REDO);
  if (!hit) throw new Error("그 카드 ID 가 목록에 없습니다");
  targets = [hit[0]];
}
if (PREVIEW) {
  // 활동 값이 3개 이상인 학생 중 무작위
  targets = ids.filter((id) => activityValues(id).length >= 3).sort(() => Math.random() - 0.5).slice(0, PREVIEW);
  mkdirSync(PREVIEW_DIR, { recursive: true });
} else {
  mkdirSync(path.join(PUB, "s"), { recursive: true });
  mkdirSync(path.dirname(MANIFEST), { recursive: true });
}
targets = targets.slice(0, LIMIT);
console.log(`${CLASS}반 대상 ${targets.length}명 (기준일 ${today})`);

const manifest = readManifest();
let n = 0;
async function one(studentId: string) {
  const no = ++n;
  try {
    const old = manifest[studentId];
    if (IMAGES && !FORCE && !REDO && old && existsSync(path.join(process.cwd(), "public", old.image))) {
      console.log(`#${no} 건너뜀 (이미 있음)`);
      return;
    }
    const acts = activityValues(studentId);
    const animal = await animalOf(studentId);
    if (acts.length === 0) {
      console.log(`#${no} ${animal}: 쓸 활동 값이 없어 기본 그림`);
      return;
    }
    const props = await pickProps(acts);
    if (props.length === 0) {
      console.log(`#${no} ${animal}: 소품을 못 정해 기본 그림`);
      return;
    }
    const img = await draw(animal, props.map((p) => p.en));
    const basis = props.map((p) => p.basis).filter(Boolean).join(", ");
    if (PREVIEW) {
      writeFileSync(path.join(PREVIEW_DIR, `preview-${no}-${animal}.webp`), img);
      console.log(`#${no} ${animal} | 소품 ${props.map((p) => p.ko).join(", ")} | 근거 ${basis} | 보낸 활동 ${acts.map((a) => a.source).join(", ")}`);
      return;
    }
    if (old && REDO) rmSync(path.join(process.cwd(), "public", old.image), { force: true });
    const id = randomCardId();
    writeFileSync(path.join(PUB, "s", `${id}.webp`), img);
    manifest[studentId] = { id, animal, props: props.map((p) => p.ko), basis, image: `/fairies/s/${id}.webp`, createdAt: Date.now() };
    writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1));
    console.log(`#${no} ${animal} | 소품 ${manifest[studentId].props.join(", ")} | 근거 ${basis} | 카드 ${id}`);
  } catch (e) {
    console.error(`#${no} 실패: ${(e as Error).message}`);
  }
}

// 3명씩 동시에
for (let i = 0; i < targets.length; i += 3) await Promise.all(targets.slice(i, i + 3).map(one));
if (IMAGES) console.log(`다음: public/fairies/s 커밋 > push > 배포 확인 > --class ${CLASS} --db`);
process.exit(0);