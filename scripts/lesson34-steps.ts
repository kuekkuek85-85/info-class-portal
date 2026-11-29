/**
 * 34차 ⑤ 구현 문항 - 34차와 35차가 같이 쓴다 (같은 키 mb34_* 라 34차 답이 35차에 그대로 불러와진다).
 */
import type { WorksheetQuestion } from "../src/lib/types.ts";

/** 빈 출발 코드(빈 함수엔 pass) */
export const EMPTY_START = `def on_forever():
    pass
basic.forever(on_forever)`;

/* ── ⑤ 구현 (worksheet 단계) ── */
export const STEP5: WorksheetQuestion[] = [
  {
    key: "_mb34_impl_note",
    phase: "worksheet",
    label: "⑤ 구현 - 바이브 코딩으로 만들기",
    hint:
      "①~④ 에 쓴 내용을 보며 프롬프트를 직접 써서 바이브 코딩해요.\n" +
      "받은 코드는 MakeCode 'Python' 에 붙여 돌려 봐요. 실물(마이크로비트)로도 확인할 수 있습니다.\n" +
      "다 되면 MakeCode 에서 '공유' 를 눌러 링크를 아래에 붙여넣어요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "_mb34_recap",
    phase: "worksheet",
    label: "①~④ 에 쓴 내용 (앞 단계를 고치면 여기도 바뀌어요)",
    hint: "",
    kind: "echo",
    echoCompact: true,
    echoKeys: [
      { key: "mb33_summary", label: "한 줄 소개" },
      { key: "mb33_who", label: "누가" },
      { key: "mb33_when", label: "어떤 상황에서" },
      { key: "mb33_what", label: "무엇이 불편" },
      { key: "mb33_state_now", label: "초기 상태" },
      { key: "mb33_state_goal", label: "목표 상태" },
      { key: "mb33_in", label: "입력(센서)" },
      { key: "mb33_out", label: "출력(액추에이터)" },
      { key: "mb33_func", label: "꼭 필요한 기능" },
      { key: "mb33_algo", label: "알고리즘" },
    ],
    maxLength: 0,
  },
  {
    key: "mb34_vibe",
    phase: "worksheet",
    label: "바이브 코딩",
    hint: "한 번에 하나씩 부탁해도 되고, 알고리즘을 통째로 부탁해도 돼요.",
    kind: "vibe_code",
    vibeTarget: "microbit",
    vibeBaseCode: EMPTY_START,
    vibeContinue: true,
    vibeNoun: "내 프로젝트",
    vibePromptLabel: "프롬프트 - 무엇을 만들어 달라고 할까요?",
    vibeSendLabel: "바이브 코딩 하기",
    vibePlaceholder: "전 단계의 내용들을 참고하여 직접 프롬프트를 작성하세요.",
    maxLength: 0,
  },
  {
    key: "mb34_link",
    phase: "worksheet",
    label: "MakeCode 공유 링크 (필수)",
    hint: "MakeCode 오른쪽 위 '공유' → 링크 복사 → 여기에 붙여넣어요.",
    kind: "text",
    maxLength: 300,
  },
  {
    key: "mb34_impl",
    phase: "worksheet",
    label: "오늘 구현한 내용과 수정한 내용 (필수)",
    hint: "바이브 코딩으로 무엇을 부탁했고, 돌려 보고 무엇을 고쳤는지 내 말로 써요.",
    kind: "long",
    maxLength: 1000,
  },
  {
    key: "mb34_missed",
    phase: "worksheet",
    label: "구현하지 못한 내용 (선택)",
    hint: "아이디어나 알고리즘에는 있었는데 구현이 안 된 것, 시간이 부족해 못한 것을 적어요.\n다 구현했다면 비워 둬도 돼요.",
    kind: "long",
    maxLength: 1000,
  },
];
