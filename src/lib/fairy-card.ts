/**
 * 나만의 마음 요정 카드 (정보 나의 정보 일기, 12/27 교사: 내 실제 2학기 활동으로 소품을 그린다).
 *
 * - 학생마다 1장. 요정이 그 학생의 활동을 상징하는 소품 2~3개를 들거나 곁에 둔다.
 * - 근거는 활동 기록의 짧은 값만 (희망 직업, 미래 그리기 제목, 마이크로비트 작품, 게임 이름, 디지털 윤리 사례, 파이썬 기능).
 *   마음 이유·성찰·감정 글·학번·이름은 쓰지 않는다. 교사가 활동 값은 OpenAI 로 보내도 된다고 했다.
 * - 저작권 캐릭터·상표, 가족·친구 이름, 장난 글, 위기 표현이 든 값은 빼고 보낸다 (cleanActivityValue).
 * - 그림은 public/fairies/s/<무작위ID>.webp. 학번과 ID 대응은 DB(fairyCards)에만 둔다.
 * 이 파일은 순수 함수만 둔다 (생성 스크립트와 라우트가 같이 쓴다).
 */

/** DB fairyCards/{학번} */
export interface FairyCard {
  /** 무작위 ID (그림 파일명) */
  id: string;
  /** 그릴 때의 동물. 지금 동물과 다르면 이 카드는 쓰지 않는다 */
  animal: string;
  /** 소품 2~3개 (한글 이름) */
  props: string[];
  /** 근거 한 줄. 예: "희망 직업 의사, 마이크로비트 조명 작품" */
  basis: string;
  image: string;
  createdAt: number;
}

export interface ActivitySource {
  /** 사람이 읽는 출처 이름 (근거 한 줄에도 쓰인다) */
  source: string;
  value: string;
}

/** 프롬프트에 넣지 않는 저작권 캐릭터·상표 (일반 소품으로 바꾸거나 다른 활동으로) */
const BRANDS =
  /스파이더|아이언맨|마블|디즈니|포켓몬|피카츄|마인크래프트|마크|minecraft|pokemon|pikachu|marvel|disney|마리오|mario|닌텐도|nintendo|로블록스|roblox|카카오|kakao|짱구|도라에몽|헬로키티|키티|산리오|티니핑|뽀로로|핑크퐁|아기상어|브롤|롤|리그 ?오브|배그|오버워치|포트나이트|fortnite|유튜브|youtube|틱톡|tiktok|인스타|instagram|애플|apple|삼성|samsung|아이폰|iphone|갤럭시|레고|lego|bts|블랙핑크|뉴진스|아이브|세븐틴|손흥민|메시|호날두|chatgpt|챗gpt|gpt|제미나이|gemini/i;
/** 가족·사람을 가리키는 말 (실명이나 집안 이야기가 섞이기 쉬워 뺀다) */
const PEOPLE = /엄마|아빠|어머니|아버지|할머니|할아버지|할매|할배|누나|언니|오빠|형|동생|삼촌|이모|고모|친구|선생님|쌤/;
/** 장난·무성의 */
const JOKE = /^(없음|없다|모름|몰라|ㅇ+|x+|\.+|-+|\?+)$|모르겠|모루겠|[ㅋㅎㅗㅜㅠ]|똥먹|시발|씨발|ㅅㅂ|병신|ㅂㅅ|존나|ㅈㄴ|개새|미친|섹스|야동|염전|노예|노동자/i;

/**
 * 활동 값 하나를 프롬프트에 넣어도 되는지 거르고 다듬는다. 안 되면 null.
 * names: 같은 반 학생 이름(성 포함 3자, 이름 2자 모두) - 친구 이름이 들어간 값은 뺀다.
 */
export function cleanActivityValue(raw: unknown, isCrisis: (t: string) => boolean, names: string[] = []): string | null {
  let v = String(raw ?? "").replace(/\s+/g, " ").trim();
  // 선택형 "② 카카오톡 감옥 - 설명" 꼴은 번호·설명을 떼고 이름만
  v = v.replace(/^[①-⑳\d]+[.)]?\s*/, "").split(/\s+[\u2014\u2013-]\s+/)[0].trim();
  if (v.length < 2) return null;
  if (JOKE.test(v) || PEOPLE.test(v) || isCrisis(v)) return null;
  if (names.some((n) => n.length >= 2 && v.includes(n))) return null;
  if (BRANDS.test(v)) return null;
  if (/https?:|www\./i.test(v)) return null;
  return v.length > 30 ? v.slice(0, 30) : v;
}

/** 디지털 윤리 사례처럼 상표가 들어간 선택형 이름은 일반 말로 바꿔 둔다 */
export function genericCase(v: string): string {
  // 사이버폭력 사례 이름이 소품으로 그려지지 않게 (데이터 "셔틀" > 우주선 같은 엉뚱한 소품) 지키는 쪽 말로 바꾼다
  return v
    .replace(/카카오톡|카톡/g, "단체 대화방")
    .replace(/데이터\s*셔틀/g, "내 데이터 지키기")
    .replace(/신상\s*유출/g, "개인정보 지키기")
    .replace(/단체 대화방\s*감옥/g, "단체 대화방 예절");
}

/** 받침 있나 */
function hasBatchim(word: string): boolean {
  const c = word.trim().at(-1)?.charCodeAt(0) ?? 0;
  if (c < 0xac00 || c > 0xd7a3) return false;
  return (c - 0xac00) % 28 !== 0;
}

/** "청진기", "작은 전구" → "청진기와 작은 전구를 든" */
export function propPhrase(props: string[]): string {
  const p = props.map((x) => x.trim()).filter(Boolean).slice(0, 3);
  if (p.length === 0) return "";
  const obj = (w: string) => `${w}${hasBatchim(w) ? "을" : "를"}`;
  if (p.length === 1) return `${obj(p[0])} 든`;
  const head = p.slice(0, -1);
  const last = p.at(-1)!;
  const joined = head.length === 1 ? `${head[0]}${hasBatchim(head[0]) ? "과" : "와"}` : `${head.slice(0, -1).join(", ")}, ${head.at(-1)}${hasBatchim(head.at(-1)!) ? "과" : "와"}`;
  return `${joined} ${obj(last)} 든`;
}

/** AI 가 돌려준 소품을 한 번 더 검사 (상표·글자·길이) */
export function validProps(props: { ko: string; en: string; basis: string }[], isCrisis: (t: string) => boolean) {
  return props
    .filter((p) => p && typeof p.ko === "string" && typeof p.en === "string")
    .map((p) => ({ ko: p.ko.trim().slice(0, 12), en: p.en.trim().slice(0, 60), basis: String(p.basis ?? "").trim().slice(0, 20) }))
    .filter((p) => p.ko.length >= 1 && p.en.length >= 2 && !BRANDS.test(`${p.ko} ${p.en} ${p.basis}`) && !PEOPLE.test(`${p.ko} ${p.basis}`) && !isCrisis(`${p.ko} ${p.basis}`) && !/[\u2014\u2013]/.test(`${p.ko}${p.basis}`))
    .slice(0, 3);
}

/** 무작위 ID (파일명). 학번에서 만들지 않는다 */
export function randomCardId(): string {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
}
