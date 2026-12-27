/**
 * 「나의 마음 요정 카드」 그림 11장을 미리 만든다 (정보 12/28 나의 정보 일기).
 *
 * - 학생 데이터는 한 글자도 보내지 않는다. 프롬프트는 동물 + 화풍뿐이다.
 * - 특정 브랜드·캐릭터 이름은 넣지 않는다. 우리 반만의 오리지널 요정이다.
 * - 이미 있는 파일은 건너뛴다 (비용 아끼기). 다시 뽑으려면 그 파일을 지우고 돌린다.
 * - 키: .env.local 의 OPENAI_API_KEY. 값은 출력하지 않는다.
 *
 * 결과: public/fairies/<동물>.webp
 * 사용: node --env-file=.env.local scripts/gen-fairy-images.ts [동물키 ...]
 *   (동물키를 주면 그것만, 없으면 11종 모두)
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const OUT = path.join(process.cwd(), "public", "fairies");
const MODEL = process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-2";

const ANIMALS: Record<string, string> = {
  chick: "a baby chick",
  butterfly: "a butterfly",
  squirrel: "a squirrel",
  cat: "a kitten",
  dolphin: "a dolphin",
  panda: "a panda",
  puppy: "a puppy",
  turtle: "a turtle",
  koala: "a koala",
  lion: "a lion cub",
  hedgehog: "a hedgehog",
};

const STYLE =
  "cute original chibi fairy animal character, pastel colors, soft rounded shapes, sparkles, " +
  "trading-card portrait, plain soft background, no text";

async function main() {
  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    console.error("OPENAI_API_KEY 가 없습니다 (.env.local).");
    process.exit(1);
  }
  mkdirSync(OUT, { recursive: true });
  const only = process.argv.slice(2);
  const keys = only.length ? only.filter((k) => k in ANIMALS) : Object.keys(ANIMALS);

  for (const k of keys) {
    const file = path.join(OUT, `${k}.webp`);
    if (existsSync(file)) {
      console.log(`건너뜀 ${k} (이미 있음)`);
      continue;
    }
    const prompt = `${ANIMALS[k]} as a ${STYLE}`;
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      // 휴대폰에서 열리니 webp 로 작게 (한 장 300KB 이하 목표)
      body: JSON.stringify({ model: MODEL, prompt, size: "1024x1024", n: 1, quality: "medium", output_format: "webp", output_compression: 80 }),
    });
    const json = (await res.json()) as { data?: { b64_json?: string }[]; error?: { message?: string } };
    const b64 = json.data?.[0]?.b64_json;
    if (!res.ok || !b64) {
      console.error(`실패 ${k}: ${res.status} ${json.error?.message ?? ""}`);
      continue;
    }
    writeFileSync(file, Buffer.from(b64, "base64"));
    console.log(`만듦 ${k} -> public/fairies/${k}.webp`);
  }
}

void main();
