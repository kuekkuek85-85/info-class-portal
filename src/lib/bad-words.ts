/**
 * 욕설·비하 표현 거르기 (38차 피드백 악플 막기, 교사 요청).
 *
 * 걸리면 저장을 막고 "바꿔서 써 주세요"라고 안내한다. 완벽하지 않다 - 흔한 욕과 비하, 그리고
 * 흔한 우회(자음만 쓰기, 띄어쓰기·숫자·기호 섞기)를 잡는 정도다. 나머지는 교사 승인·숨기기가 막는다.
 *
 * 비교는 공백·숫자·기호·영문을 모두 뺀 한글(완성형+자음)만 남긴 문자열로 한다.
 * "시 발", "시1발", "시.발" 이 모두 "시발" 이 된다.
 */

/** 완성형으로 쓰는 욕·비하 (정규화한 글에 들어 있으면 걸린다) */
const WORDS = [
  "시발", "씨발", "씨빨", "시빨", "씨팔", "시팔", "씨바", "씨벌", "씹", "좆", "존나", "졸라", "젼나",
  "병신", "븅신", "빙신", "병싄", "등신", "멍청이", "바보같", "찐따", "지랄", "개새", "개색", "개세끼", "새끼", "섀끼",
  "미친놈", "미친년", "미친새", "또라이", "돌아이", "닥쳐", "엿먹", "개같", "개똥같",
  "쓰레기게임", "노잼게임", "똥게임", "망겜", "개노잼", "애미", "애비", "느금", "엠창", "염병", "썅", "뒤질래",
  "죽을래", "장애인같", "틀딱", "김치녀", "급식충", "벌레같", "놈아",
];

/*
 * 성소수자 비하로 쓰이는 말 (12/11 게임 이름 칸에서 나옴). 띄어쓰기를 지우면 "빠르게 이동" 이
 * "빠르게이동" 이 되어 잘못 걸리므로, 이 말들은 띄어쓰기를 살린 글에서 붙어 있을 때만 잡는다.
 * 게이머·게이지 등은 ALLOW 로 살린다.
 */
const SPACED_WORDS = ["게이", "호모"];
// 일부러 뺀 말: "꺼져"(화면이 꺼져요), "닥치"(닥치는 대로), "쓰레기"(쓰레기 줍기 게임) - 오류 설명에 흔하다

/** 자음만으로 쓰는 우회 (정규화한 글에 들어 있으면 걸린다) */
const JAMO = ["ㅅㅂ", "ㅆㅂ", "ㅂㅅ", "ㅄ", "ㅈㄹ", "ㄲㅈ", "ㄷㅊ", "ㅈㄴ", "ㅁㅊ", "ㅅㄲ", "ㄱㅅㄲ"];

/** 걸리면 안 되는 평범한 말 (먼저 지운 뒤 검사한다) */
const ALLOW = [
  "시발점", "씹어", "씹는", "씹고", "새끼손가락", "새끼발가락",
  "게이머", "게이지", "게이트", "게이밍", "게이브", "호모사피엔스",
  // "무지개 같은" 이 띄어쓰기를 지우면 "개같" 이 된다
  "무지개",
];

/** 한글 완성형·자음·모음만 남긴다 (공백·숫자·기호·영문은 우회에 쓰이므로 버린다) */
export function normalizeForFilter(text: string): string {
  return text.normalize("NFC").replace(/[^가-힣ㄱ-ㅎㅏ-ㅣ]/g, "");
}

/** 걸린 표현을 돌려준다. 깨끗하면 null */
export function findBadWord(text: string): string | null {
  let flat = normalizeForFilter(text);
  for (const ok of ALLOW) flat = flat.split(ok).join("");
  for (const word of WORDS) if (flat.includes(word)) return word;
  let spaced = text.normalize("NFC").replace(/[^가-힣ㄱ-ㅎㅏ-ㅣ\s]/g, "");
  for (const ok of ALLOW) spaced = spaced.split(ok).join("");
  for (const word of SPACED_WORDS) if (spaced.includes(word)) return word;
  // 홀로 쓴 모음 'ㅗ' (손가락 욕)
  if (flat.includes("ㅗ")) return "ㅗ";
  // 자음 우회는 홀로 쓴 모음을 빼고 본다 ("ㅅ ㅂ", "ㅅ1ㅂ" 도 잡힌다)
  const jamoOnly = flat.replace(/[ㅏ-ㅣ]/g, "");
  for (const word of JAMO) if (jamoOnly.includes(word)) return word;
  return null;
}

export const BAD_WORD_MESSAGE = "친구가 기분 상할 수 있는 말이 있어요. 바꿔서 써 주세요.";
