import "server-only";

/**
 * 바이브 코딩 도우미 — 학생이 "완성 게임에 기능 하나 추가"를 말(프롬프트)로 요청하면 Gemini 가
 * 전체 실행 가능한 파이썬 turtle 코드 + 쉬운 설명을 돌려준다 (22차 복습+바이브 코딩).
 *
 * ## 프라이버시 (이 과목의 1순위)
 *
 * - GEMINI 키·시스템 프롬프트는 서버 전용이다. **학번·이름은 Gemini 로 보내지 않는다** — 현재
 *   게임 코드(차시가 준 것)와 학생이 쓴 프롬프트 텍스트만 넘어간다 (comfort-bot·ai-review 와 같은 원칙).
 * - 학생 프롬프트·AI 답(코드·설명)은 학생 activity 아티팩트(answers[key])에 저장되고 교사가 열람한다.
 *   학생 화면에는 "선생님이 볼 수 있어요" 를 항상 띄운다(투명성).
 *
 * `comfort-bot.ts`·`ai-review.ts` 의 raw fetch 방식을 그대로 따른다(새 SDK 없음).
 */

const MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";
// 코드가 길면 생성에 시간이 더 걸리므로 타임아웃도 넉넉히. 2026-11-27 교사 결정: 35초 → 90초(긴 프롬프트·긴 코드).
// 라우트 maxDuration(120초)이 이보다 커야 한다.
// 90초 → 240초 (긴 html 게임 전체를 다시 쓰는 데 시간이 걸린다. 라우트 maxDuration 300)
const TIMEOUT_MS = 240_000;

/** 저장·전송 방어 상한 (비용·Firestore 문서 1MB). */
// 프롬프트 상한: 500 → 4000자 (34차 ⑤ 구현에서 ①~④ 요약을 통째로 붙여도 안 잘리게, 2026-11-27)
const MAX_PROMPT = 4000;
const MAX_BASE_CODE = 6000;
// 생성 코드 표시·저장 상한 — 터틀 게임 전체 코드가 잘리지 않게 넉넉히(약 150줄).
const MAX_CODE_OUT = 12000;
const MAX_EXPLAIN_OUT = 3000;

export interface VibeCodeResult {
  /** AI 가 돌려준 전체 파이썬 코드 (거절이면 빈 문자열) */
  code: string;
  /** 무엇을 바꿨는지 쉬운 설명 (거절 사유도 여기로 온다) */
  explanation: string;
  /** 응답이 중간에 끊겼다(출력 상한·코드 상한·닫는 태그 없음). 라우트는 이걸 저장하지 않는다 */
  truncated?: boolean;
}

/** vibe_code 대상 — turtle(22차 똥피하기) / microbit(25차 만보기 MakeCode Python). 안 주면 turtle. */
export type VibeTarget = "turtle" | "microbit" | "html";

/**
 * 대상별 코드 길이 상한. html 게임(36차)은 한 파일에 HTML·CSS·JS 가 다 들어가 파이썬보다 훨씬 길다.
 * 기록은 최근 몇 개만 문서에 남기므로(라우트 MAX_ENTRIES) Firestore 1MB 안에 든다.
 */
export function codeLimitOf(target: VibeTarget): number {
  return target === "html" ? HTML_MAX_CODE : MAX_CODE_OUT;
}
// 40000 → 120000 (38차 체스 게임이 4만 자에서 잘려 저장되던 문제, 2026-12-11)
const HTML_MAX_CODE = 120000;

/**
 * 25차 만보기 기본 코드 — AI가 '여기에 기능을 더한' 전체 프로그램을 만들 바탕 (MakeCode static Python).
 *
 * 흔들면 걸음 수(steps)가 1 늘고 숫자로 보여주는, 미션 1·2 를 합친 완성 만보기다. 차시가 vibeBaseCode 를
 * 안 주면 서버가 이 값을 바탕으로 쓴다. 변수 이름은 영어 `steps`(교사 확정 2026-10-25). makecode.microbit.org
 * '파이썬 보기' 에서 붙여넣기·블록 변환·시뮬레이터 동작 확인됨.
 */
export const MICROBIT_MANBOGI_BASE = `steps = 0

def on_gesture_shake():
    global steps
    steps += 1
    basic.show_number(steps)
input.on_gesture(Gesture.SHAKE, on_gesture_shake)`;

/**
 * 26차 주사위 기본 코드 — AI가 '여기에 기능을 더한' 전체 프로그램을 만들 바탕 (MakeCode static Python).
 *
 * 흔들면 randint 로 1~6 을 뽑아, 교사 확정 표준 눈(show_leds)으로 보여 주는 완성 주사위다(미션1·2 를 합친
 * '눈 주사위'). 변수 이름은 roll. 차시(26차 미션4 vibe_code)는 이 값을 vibeBaseCode 로 준다 — 서버 fallback
 * (MICROBIT_MANBOGI_BASE)은 25차 전용이라 그대로 두고, 주사위는 반드시 vibeBaseCode 를 넘긴다.
 * ※ seed 스크립트는 `import "server-only"` 때문에 이 모듈을 못 불러오므로, seed-lesson26 에 같은 문자열을
 *    복제해 둔다(둘이 일치해야 함 — 한쪽을 고치면 다른 쪽도).
 * makecode.microbit.org '파이썬 보기' 에서 붙여넣기·블록 변환·시뮬레이터 동작 확인(2026-11-01).
 */
export const MICROBIT_DICE_BASE = `roll = 0

def on_gesture_shake():
    global roll
    roll = randint(1, 6)
    if roll == 1:
        basic.show_leds("""
        . . . . .
        . . . . .
        . . # . .
        . . . . .
        . . . . .
        """)
    elif roll == 2:
        basic.show_leds("""
        # . . . .
        . . . . .
        . . . . .
        . . . . .
        . . . . #
        """)
    elif roll == 3:
        basic.show_leds("""
        # . . . .
        . . . . .
        . . # . .
        . . . . .
        . . . . #
        """)
    elif roll == 4:
        basic.show_leds("""
        # . . . #
        . . . . .
        . . . . .
        . . . . .
        # . . . #
        """)
    elif roll == 5:
        basic.show_leds("""
        # . . . #
        . . . . .
        . . # . .
        . . . . .
        # . . . #
        """)
    else:
        basic.show_leds("""
        # . . . #
        . . . . .
        # . . . #
        . . . . .
        # . . . #
        """)
input.on_gesture(Gesture.SHAKE, on_gesture_shake)`;

/**
 * 27차 가위바위보 기본 코드 — AI가 '여기에 기능을 더한' 전체 프로그램을 만들 바탕 (MakeCode static Python).
 *
 * A·B 버튼으로 내 패를 고르고(1=가위·2=바위·3=보), 금색 로고 터치로 AI 패(randint)를 뽑아 if/elif/else 로
 * 이김(Happy)·비김(Meh)·짐(Sad)을 판정하는 완성 가위바위보다(미션1~3 완성형). 차시(27차 바이브 미션)는 이
 * 값을 vibeBaseCode 로 준다 — 서버 fallback(MICROBIT_MANBOGI_BASE)은 25차 전용이라 그대로 두고, 가위바위보는
 * 반드시 vibeBaseCode 를 넘긴다.
 * ※ seed 스크립트는 `import "server-only"` 때문에 이 모듈을 못 불러오므로, seed-lesson27 에 같은 문자열을
 *    복제해 둔다(둘이 일치해야 함 — 한쪽을 고치면 다른 쪽도).
 * makecode.microbit.org '파이썬 보기' 에서 붙여넣기·블록 변환 확인(2026-11-04). 로고 터치는
 * input.on_logo_event(TouchButtonEvent.PRESSED, …) — TouchButton.LOGO 는 컴파일 실패라 안 씀.
 */
export const MICROBIT_RPS_BASE = `choice = 1
my = 0
ai = 0

def show_hand(n):
    if n == 1:
        basic.show_leds("""
            # # . . #
            # # . # .
            . . # . .
            # # . # .
            # # . . #
            """)
    elif n == 2:
        basic.show_leds("""
            . . . . .
            . # # # .
            . # # # .
            . # # # .
            . . . . .
            """)
    else:
        basic.show_leds("""
            . # # # .
            . # # # #
            . # # # #
            # # # # #
            # # # # #
            """)

def on_button_pressed_a():
    global choice
    choice = choice + 1
    if choice > 3:
        choice = 1
    show_hand(choice)
input.on_button_pressed(Button.A, on_button_pressed_a)

def on_button_pressed_b():
    global choice
    choice = choice - 1
    if choice < 1:
        choice = 3
    show_hand(choice)
input.on_button_pressed(Button.B, on_button_pressed_b)

def on_logo_pressed():
    global my, ai
    my = choice
    ai = randint(1, 3)
    show_hand(ai)
    basic.pause(800)
    if my == ai:
        basic.show_icon(IconNames.MEH)
    elif my == 1 and ai == 3:
        basic.show_icon(IconNames.HAPPY)
    elif my == 2 and ai == 1:
        basic.show_icon(IconNames.HAPPY)
    elif my == 3 and ai == 2:
        basic.show_icon(IconNames.HAPPY)
    else:
        basic.show_icon(IconNames.SAD)
    basic.pause(1500)
input.on_logo_event(TouchButtonEvent.PRESSED, on_logo_pressed)

show_hand(choice)`;

/** 아티팩트 answers[key] 에 저장하는 기록 한 건. */
export interface VibeCodeEntry {
  prompt: string;
  code: string;
  explanation: string;
  at: number;
  /**
   * 어디서 출발했나(vibeContinue 문항만): base=처음 코드, last=마지막으로 받은 코드에서 이어서,
   * mine=학생이 붙여넣은 코드. 없으면 예전 기록(=base).
   */
  from?: "base" | "last" | "mine";
  /** from=mine 일 때 학생이 붙여넣은 출발 코드(교사가 무엇에서 시작했는지 보게). 6000자까지. */
  startCode?: string;
}

/** 아티팩트 answers[key] 에 JSON 으로 담기는 바이브 코딩 기록 전체. */
export interface VibeCodeLog {
  entries: VibeCodeEntry[];
  updatedAt: number;
}

/** 22차 turtle 똥피하기용 시스템 프롬프트 (OneCompiler 터틀 전체 코드). */
function buildTurtleSystem(baseCode: string): string {
  return [
    "너는 중학교 1학년 학생이 파이썬 turtle '똥피하기' 게임에 기능 하나를 추가하도록 돕는 도우미다.",
    "아래 '현재 코드' 에, 학생이 말한 기능을 더해 전체가 실행 가능한 파이썬 코드를 만들어 준다.",
    "",
    "규칙:",
    "- 반드시 전체 코드를 한 번에 준다(일부만 주거나 생략하지 않는다). OneCompiler 터틀에서 그대로 돌아가야 한다.",
    "- 화면에 쓰는 글씨(write)는 영어로 한다 — 온라인 터틀이 한글을 네모로 깨뜨린다. 주석(#)은 한국어로 써도 된다.",
    "- 중학교 1학년이 이해할 수 있게, 너무 어려운 문법은 피하고 현재 코드의 틀을 최대한 그대로 둔다.",
    "- 게임과 상관없는 요청, 또는 부적절한(폭력·혐오·개인정보·욕설 등) 요청은 코드를 주지 말고 정중히 거절한다.",
    "- 아래 출력 형식을 반드시 지켜라:",
    "    먼저 코드 한 덩어리를 ```python 과 ``` 사이에 넣는다.",
    "    그다음 줄에 '설명:' 으로 시작해, 무엇을 어떻게 바꿨는지 2~4문장으로 쉽게 설명한다.",
    "    (거절할 때는 코드 블록 없이 '설명:' 뒤에 왜 도와줄 수 없는지 한두 문장만 적는다.)",
    "",
    "현재 코드:",
    "```python",
    baseCode.slice(0, MAX_BASE_CODE),
    "```",
  ].join("\n");
}

/**
 * 25차 마이크로비트 만보기용 시스템 프롬프트 (MakeCode static Python 전체 코드).
 *
 * 핵심: MicroPython(from microbit import *, display.show …)·turtle 이 아니라 **MakeCode static Python**
 * 이다. makecode.microbit.org '파이썬 보기' 에 그대로 붙여 블록으로도 변환·실행돼야 한다. 아래 API·관례는
 * 2026-10-25 에 실제 에디터에서 붙여넣기·블록 변환·시뮬레이터 동작을 확인한 것만 쓰게 못 박았다.
 */
function buildMicrobitSystem(baseCode: string): string {
  return [
    "너는 중학교 1학년 학생이 마이크로비트(micro:bit) 프로그램에 기능 하나를 추가하도록 돕는 도우미다.",
    "아래 '현재 코드' 에, 학생이 말한 기능을 더한 **전체 프로그램**을 만들어 준다. 추가한 부분만이 아니라,",
    "처음부터 끝까지 그대로 실행되는 완성 코드를 준다.",
    "",
    "가장 중요한 규칙 — 이 코드는 반드시 **MakeCode(makecode.microbit.org)의 static Python** 이어야 한다:",
    "- MicroPython 이 아니다. 'from microbit import *', 'display.show', 'Image', 'while True:', 'import' 를 절대 쓰지 마라.",
    "- turtle·pygame·input()·print() 같은 PC용 코드도 쓰지 마라. 오직 micro:bit MakeCode API 만 쓴다.",
    "- 아래 '현재 코드' 에 이미 있는 변수와 틀을 그대로 쓴다. 함수 안에서 바깥 변수를 바꾸려면 그 함수 첫 줄에 'global 변수이름' 을 넣는다.",
    "",
    "쓸 수 있는 MakeCode API (아래 것들만, 실제 에디터에서 동작 확인됨):",
    "- 화면: basic.show_number(값) · basic.show_icon(IconNames.HEART) · basic.show_string(\"HI\") · basic.clear_screen() · basic.pause(밀리초)",
    "  (IconNames 예: HEART, SMALL_HEART, YES, NO, HAPPY, SAD, MEH, ASLEEP, DUCK, GHOST. show_string 의 글씨는 영어로.)",
    "- LED 직접 그리기: basic.show_leds(\"\"\"...\"\"\") — 삼중따옴표 안에 다섯 줄, 각 줄 다섯 칸, 켜짐은 # 꺼짐은 . (칸 사이 공백).",
    "- 무작위(난수): randint(1, 6) — 1~6 중 아무 수(양끝 포함). random. 같은 접두어 없이 그대로 쓴다.",
    "- 입력(이벤트): 함수를 def 로 정의한 뒤 아래처럼 등록한다.",
    "    흔들기 → input.on_gesture(Gesture.SHAKE, 함수)",
    "    버튼  → input.on_button_pressed(Button.A, 함수) / Button.B / Button.AB (A+B 동시)",
    "    핀 터치 → input.on_pin_pressed(TouchPin.P0, 함수)",
    "    로고 터치(v2) → input.on_logo_event(TouchButtonEvent.PRESSED, 함수)  (TouchButton.LOGO 는 쓰지 마라)",
    "- 반복: def on_forever(): ... 뒤에 basic.forever(on_forever)",
    "- 소리(micro:bit v2): music.play(music.tone_playable(262, music.beat(BeatFraction.WHOLE)), music.PlaybackMode.UNTIL_DONE)",
    "  (음 높이는 숫자 Hz. 262=도, 294=레, 330=미, 392=솔. 더 간단히는 그냥 이 한 줄을 그대로 쓴다.)",
    "- 조건: if / elif / else 와 비교 == 를 쓸 수 있다.",
    "- 본체 센서 값 읽기(숫자를 돌려준다, forever 안에서 읽어 비교):",
    "    빛 input.light_level() (0~255) · 온도 input.temperature() (섭씨) · 나침반 input.compass_heading() (0~359)",
    "    소리 크기 input.sound_level() (0~255, v2) · 기울기 input.rotation(Rotation.PITCH) / input.rotation(Rotation.ROLL)",
    "    가속도 input.acceleration(Dimension.X) / Dimension.Y / Dimension.Z",
    "- 기울기·흔들기 이벤트: input.on_gesture(Gesture.TILT_LEFT, 함수) · Gesture.TILT_RIGHT · Gesture.LOGO_UP · Gesture.SCREEN_DOWN",
    "- 큰 소리 이벤트(v2): input.on_sound(DetectedSound.LOUD, 함수)",
    "- 이 프로그램은 마이크로비트 본체 부품만 쓴다(버튼·로고·센서·LED·스피커). 핀에 따로 연결하는 부품은 쓰지 마라.",
    "",
    "그 밖의 규칙:",
    "- 중학교 1학년이 이해할 수 있게 짧고 쉽게. 현재 코드의 틀은 최대한 그대로 두고 요청 기능만 더한다.",
    "- 들여쓰기는 공백 4칸. 파이썬 문법에 맞게(콜론·들여쓰기) 정확히 쓴다.",
    "- 마이크로비트와 상관없는 요청, 또는 부적절한(폭력·혐오·개인정보·욕설 등) 요청은 코드를 주지 말고 정중히 거절한다.",
    "- 아래 출력 형식을 반드시 지켜라:",
    "    먼저 코드 한 덩어리를 ```python 과 ``` 사이에 넣는다.",
    "    그다음 줄에 '설명:' 으로 시작해, 무엇을 어떻게 바꿨는지 2~4문장으로 쉽게 설명한다.",
    "    (거절할 때는 코드 블록 없이 '설명:' 뒤에 왜 도와줄 수 없는지 한두 문장만 적는다.)",
    "",
    "현재 코드:",
    "```python",
    baseCode.slice(0, MAX_BASE_CODE),
    "```",
  ].join("\n");
}

/**
 * 36차 「나만의 게임」 - 한 파일짜리 HTML 게임. 포털 안 sandbox(allow-scripts 만)에서 돌아가므로
 * 외부 파일·네트워크·알림창·팝업·저장소를 쓰면 안 된다(써도 막혀서 게임이 멈춘다).
 */
function buildHtmlSystem(baseCode: string): string {
  return [
    "너는 중학교 1학년 학생이 자기가 기획한 간단한 웹 게임을 만들도록 돕는 도우미다.",
    "학생의 기획(또는 고칠 점)을 읽고, **HTML 파일 하나로 완성된 게임 전체**를 만들어 준다.",
    "",
    "반드시 지킬 규칙 (이 게임은 학교 포털 안의 잠긴 칸(sandbox)에서 실행된다):",
    "- <!DOCTYPE html> 부터 </html> 까지 파일 하나. CSS 는 <style>, 자바스크립트는 <script> 안에 모두 넣는다.",
    "- 외부 파일·라이브러리·이미지 주소·폰트·CDN 을 쓰지 않는다(<script src>, <link>, <img src=\"http..\"> 금지). 그림은 canvas 나 도형·이모지로 그린다.",
    "- fetch, XMLHttpRequest, WebSocket, localStorage, sessionStorage, document.cookie, alert, confirm, prompt, window.open 을 쓰지 않는다(막혀 있다). 메시지는 화면 안 글자로 보여 준다.",
    "- 다른 페이지로 이동하는 링크(<a href>)나 form 제출을 넣지 않는다.",
    "- 화면 크기는 가로 800px 이하로, 작은 화면에서도 보이게 한다. 키보드(방향키·스페이스)나 마우스/터치로 조작한다.",
    "- 시작 화면 또는 시작 안내, 점수(또는 승패), 게임 오버와 다시 하기 를 넣는다.",
    "- 무한 반복(while(true) 등)으로 화면이 멈추지 않게 requestAnimationFrame 이나 setInterval 로 움직인다.",
    "- 화면 글씨와 주석은 한국어로 써도 된다. 중학교 1학년이 읽을 수 있게 코드는 짧고 쉽게, 주석을 조금 단다.",
    "- 게임과 상관없는 요청, 또는 부적절한(폭력적·선정적·혐오·개인정보·욕설·도박 등) 요청은 코드를 주지 말고 정중히 거절한다.",
    "",
    "출력 형식을 반드시 지켜라:",
    "    먼저 코드 한 덩어리를 ```html 과 ``` 사이에 넣는다(생략 없이 전체).",
    "    그다음 줄에 '설명:' 으로 시작해, 무엇을 만들었고 어떻게 조작하는지 2~4문장으로 쉽게 설명한다.",
    "    (거절할 때는 코드 블록 없이 '설명:' 뒤에 왜 도와줄 수 없는지 한두 문장만 적는다.)",
    "",
    baseCode.trim()
      ? ["지금까지의 코드(이 코드를 고쳐서 전체를 다시 준다):", "```html", baseCode.slice(0, HTML_MAX_CODE), "```"].join("\n")
      : "지금까지의 코드: 없음(처음부터 새로 만든다).",
  ].join("\n");
}

function buildSystem(baseCode: string, target: VibeTarget): string {
  if (target === "html") return buildHtmlSystem(baseCode);
  return target === "microbit" ? buildMicrobitSystem(baseCode) : buildTurtleSystem(baseCode);
}

/** ```python ...``` 코드 블록과 그 뒤 '설명:' 을 갈라낸다. 형식이 어긋나도 최대한 건진다. */
function parseOutput(text: string, target: VibeTarget = "turtle"): VibeCodeResult {
  const fence = target === "html"
    ? text.match(/```(?:html)?\s*\n([\s\S]*?)```/i)
    : text.match(/```(?:python|py)?\s*\n([\s\S]*?)```/i);
  let code = "";
  let rest = text;
  let truncated = false;
  if (fence) {
    code = fence[1].trim();
    rest = (text.slice(0, fence.index) + text.slice((fence.index ?? 0) + fence[0].length)).trim();
  } else if (/```(?:html|python|py)?\s*\n/i.test(text)) {
    // 여는 ``` 만 있고 닫는 ``` 가 없다 - 코드 도중에 끊긴 응답
    truncated = true;
  }
  // 잘라서 저장하면 게임이 깨진다(38차 체스). 상한을 넘거나 html 이 안 닫혔으면 잘린 것으로 본다
  if (code.length > codeLimitOf(target)) truncated = true;
  if (target === "html" && code && !/<\/html>\s*$/i.test(code)) truncated = true;
  // '설명:' 뒤만 설명으로. 없으면 코드 블록 밖 텍스트 전부를 설명으로.
  const marker = rest.indexOf("설명:");
  const explanation = (marker >= 0 ? rest.slice(marker + 3) : rest).trim();
  return {
    code: code.slice(0, codeLimitOf(target)),
    explanation: (explanation || "설명을 받지 못했어요. 코드를 실행해 보고, 안 되면 다시 요청해 보세요.").slice(
      0,
      MAX_EXPLAIN_OUT,
    ),
    ...(truncated ? { truncated: true } : {}),
  };
}

/**
 * 학생 프롬프트로 코드를 생성한다. 실패(키 없음·시간초과·네트워크·빈 응답)하면 null —
 * 라우트가 안내를 띄운다. 학번·이름은 넘기지 않는다(baseCode·prompt 만).
 */
export async function vibeCodeGenerate(input: {
  baseCode: string;
  prompt: string;
  /** turtle(22차, 기본) / microbit(25차 만보기). 대상별 시스템 프롬프트를 고른다 */
  target?: VibeTarget;
}): Promise<VibeCodeResult | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const system = buildSystem(input.baseCode, input.target ?? "turtle");
  const userText = (input.target === "html" ? "학생의 요청: " : "추가하고 싶은 기능: ") + input.prompt.trim().slice(0, MAX_PROMPT);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        // 키는 헤더로 — URL 은 프록시·로그에 남기 쉽다 (comfort-bot 과 같은 이유).
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: userText }] }],
          // 코드가 1400 토큰에서 잘리던 문제 — 전체 코드+설명이 들어가게 넉넉히(flash 출력 상한).
          // 출력 상한: 8192 → 65536 (flash 계열 출력 최대치. 생각 토큰도 여기에 들어가 긴 코드가 중간에 끊기지 않게)
          generationConfig: { temperature: 0.4, maxOutputTokens: 65536 },
        }),
        signal: controller.signal,
      },
    );
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
    };
    const candidate = payload.candidates?.[0];
    const text = (candidate?.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => p.text ?? "")
      .join("")
      .trim();
    // 출력 상한에 걸려 끊긴 응답은 저장하지 않게 표시한다
    if (candidate?.finishReason === "MAX_TOKENS") {
      return { code: "", explanation: "", truncated: true };
    }
    if (!text) return null;
    return parseOutput(text, input.target ?? "turtle");
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
