/**
 * 「디지털 마음 톡톡」 목요일 2기 전용 마지막 두 수업 계획 (2026-12-17 교사 확정).
 *  · 7번째(211) 관계와 나: 캘리그래피, 감상, 뇌구조, 행복, 인생 그래프, 자가진단, OX, 마음일기
 *  · 8번째(212) 마무리: 실천 방법과 도움 요청, 지난 수업 돌아보기, 전체 후기 (교사 지시로 이 셋만)
 *
 * 활동은 206(캘리그래피)·208(나머지)에서 가져왔다. 두 계획은 다른 분반도 쓰므로 고치지 않고 여기에 따로 둔다.
 * 등록은 seed-mt-thu2-final.ts, 열기는 open-mt-thu2-final.ts. 이 파일은 DB 를 건드리지 않는다.
 *
 * -- 프라이버시 ------------------------------------------------------
 *  · 뇌구조는 208 처럼 AI 이미지다(12/24 교사 결정). 뇌구조 칸의 글만 Gemini 로 가고, 그 밖의
 *    감정 글은 AI 로 안 보낸다.
 *  · 7번째는 캘리그래피 감상 때문에 갤러리를 켠다. 나가는 칸은 a4_calli_image 하나뿐이고, 같은 통에
 *    저장되는 뇌구조 손그림은 galleryHideDrawing 으로 서버가 뺀다. 인생 그래프는 슬롯(::graph)이라 따로다.
 *  · 8번째는 갤러리를 끈다. 돌아보기는 본인 기록만 보여 준다.
 *
 * -- 활동 통 ---------------------------------------------------------
 *  돌아보기는 '지금 수업과 같은 통'을 빼므로, 8번째가 7번째 기록을 보여 주려면 통이 달라야 한다.
 */

export const GROUP_KEY = "mt-thu-2";
export const GROUP_LABEL = "목요일 2기";
export const CLASS_NO = 4;

const EMPTY = { heading: "", body: "", url: "" };
const PRIVATE = "이 칸은 나와 선생님만 봐요.";

/* ───────────── 7번째 관계와 나 ───────────── */

const RELATION_WORKSHEET = [
  // ① 관계 캘리그래피 (206 mvp)
  {
    key: "_a4_calli_login",
    phase: "mvp",
    label: "관계 캘리그래피, Canva 열기",
    hint: "친구 관계에서 중요한 덕목을 하나 골라, Canva 로 멋글씨 작품을 만들어요.\n아래 단추를 눌러 새 창에서 열어요.",
    kind: "note",
    // 분반 토큰은 .env.local 에만 있다. 세션을 만들 때 목2기 것만 linkUrl 로 남기고 표는 지운다.
    linkUrl: "",
    linkUrlByGroup: { [GROUP_KEY]: process.env.CANVA_INVITE_MT_THU_2 ?? "" },
    linkLabel: "Canva 열기 (새 창)",
    maxLength: 0,
  },
  {
    key: "_a4_calli_howto",
    phase: "mvp",
    label: "덕목 하나를 골라 멋글씨로",
    hint:
      "예) 존중, 경청, 신뢰, 배려, 정직, 공감\n" +
      "글자 모양과 색으로 그 덕목의 느낌을 살려 봐요.\n" +
      "작품에는 이름이나 개인정보를 쓰지 않아요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "a4_virtue",
    phase: "mvp",
    label: "내가 고른 덕목과 그 이유",
    hint:
      "덕목 이름을 맨 앞에 써요. 예) 경청: 잘 들어 주면 존중받는다고 느끼니까.\n" +
      "맨 앞 덕목 이름은 감상할 때 묶음 이름으로 보이고, 이유는 나와 선생님만 봐요.",
    kind: "long",
    maxLength: 200,
  },
  {
    key: "a4_calli_image",
    phase: "mvp",
    label: "내 캘리그래피 작품",
    hint:
      "화면을 캡처(Win+Shift+S)해서 아래에 Ctrl+V 로 붙여 넣어요. [사진 고르기]로 올려도 돼요.\n" +
      "이 그림은 친구들과 이름 없이 함께 감상해요.",
    kind: "image",
    maxLength: 280000,
  },
  // ② 나의 뇌구조 (208 worksheet, 손그림판)
  {
    key: "brain_emotions",
    phase: "worksheet",
    label: "요즘 내 머릿속을 차지하는 일 (한 줄에 하나씩)",
    hint:
      "어떤 일, 그때 감정, 색, 마음 크기(%)를 적어요. 친구 이름은 ○○ 로 써요.\n" +
      "예) 시험 망침, 슬픔, 회색, 40% / ○○랑 화해, 기쁨, 하늘, 30%\n" +
      "다 쓰면 위의 [그림 그리기]에서 AI 그림을 만들어요. " + PRIVATE,
    kind: "rows",
    maxRows: 6,
    rowColumns: [
      { key: "content", label: "어떤 일", placeholder: "예) 시험 망침, ○○랑 화해" },
      { key: "emotion", label: "그때 감정", placeholder: "예) 슬픔, 긴장됨" },
      {
        key: "color",
        label: "색",
        emojis: ["빨강(분노)", "하늘(기쁨)", "노랑(설렘)", "회색(슬픔)", "초록(편안)", "주황(불안)", "기타"],
        otherOption: "기타",
        placeholder: "직접 색 이름을 적어요 (예: 보라색)",
      },
      { key: "size", label: "마음 크기(%)", placeholder: "예) 40%" },
    ],
    maxLength: 2000,
  },
  // ③ 나의 행복 (208 problem, 영상은 video 단계)
  {
    key: "_happy_intro",
    phase: "problem",
    label: "나의 행복은 무엇일까?",
    hint: "영상을 보고, 돈 말고 나에게 행복은 무엇일지 생각해 봐요.\n정답은 없어요. 지금 내 생각을 솔직하게 적어요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "happy_values",
    phase: "problem",
    label: "내가 중요하게 생각하는 가치",
    hint: "두세 개 적어도 좋아요.\n예) 좋은 친구, 건강, 배우는 즐거움, 자유로움, 가족",
    kind: "long",
    maxLength: 250,
    examples: ["우정", "건강", "가족", "성취·배움", "자유", "재미·즐거움", "정직", "도전", "안정", "배려"],
    examplesNote: { heading: "이런 가치들이 있어요 (골라도 되고 내 말로 써도 돼요)", hint: "" },
  },
  {
    key: "happy_life",
    phase: "problem",
    label: "내가 생각하는 '행복한 삶'은 어떤 모습인가요?",
    hint: "한두 문장으로 적어 봐요.\n예) 좋아하는 일을 하면서 가까운 사람들과 자주 웃는 삶",
    kind: "long",
    maxLength: 300,
  },
  {
    key: "happy_efforts",
    phase: "problem",
    label: "더 행복해지기 위해 내가 노력할 것들",
    hint: "작고 구체적인 것이 좋아요. [+ 칸 추가]로 늘려요.\n예) 하루 10분 산책하기 / 고마운 사람에게 먼저 말 걸기",
    kind: "list",
    minItems: 2,
    maxItems: 5,
    itemPlaceholder: "예) 자기 전에 휴대폰 10분 덜 보기",
    maxLength: 1000,
  },
  {
    key: "happy_cheer",
    phase: "problem",
    label: "지금의 나에게 보내는 응원 한마디",
    hint: "힘들 때 다시 꺼내 볼 말을 적어 봐요.\n예) 느려도 괜찮아. 지금도 충분히 잘하고 있어.",
    kind: "long",
    maxLength: 200,
  },
  // ④ 인생 그래프 돌아보기 (208 build, 그리기는 wrapheal 의 secondDraw)
  {
    key: "lifegraph_crisis",
    phase: "build",
    label: "그래프에서 가장 힘들었던 때를 어떻게 지나왔나요?",
    hint:
      "무엇이, 누가 도움이 됐는지도 적어 봐요. 다음에 힘들 때 힌트가 돼요.\n" +
      "예) ○○랑 멀어졌을 때. 가족이랑 이야기하고 시간이 지나니 괜찮아졌다.\n" +
      "쓰고 싶은 만큼만 써도 괜찮아요. " + PRIVATE,
    kind: "long",
    maxLength: 400,
  },
  // ⑤ AI 과의존 자가진단 (화2기 12/15 의 새 안내: 먼저 고르기, 검사만 하기, 다 못 해도 됨)
  {
    key: "_selftest_intro",
    phase: "grill",
    label: "AI 과의존 자가진단, 나와 스마트폰·AI 사이의 거리",
    hint:
      "맨 위 성별·연령대·지역을 먼저 골라요. 안 고르면 결과가 안 나와요.\n" +
      "오늘은 검사만 해요. 상담 신청 칸(이름·전화번호)에는 아무것도 쓰지 않아요.\n" +
      "결과는 나만 보고 포털에 저장되지 않아요. 다 못 해도 괜찮아요.",
    kind: "note",
    linkUrl: "https://www.maum-sopoong.or.kr/ai-overdependency-self-diagnosis-test",
    linkLabel: "AI 과의존 자가진단 열기 (새 탭)",
    maxLength: 0,
  },
  {
    key: "selftest_feel",
    phase: "grill",
    label: "자가진단을 해 본 소감을 한 줄로",
    hint: "점수나 결과는 적지 않아요. 해 보니 어땠는지 느낌만 편하게.\n예) 생각보다 괜찮았다 / 좀 신경 쓰이는 게 있었다. " + PRIVATE,
    kind: "text",
    maxLength: 120,
  },
];

/** ⑥ 마음 건강 OX (208 과 같은 5문항) */
const OX = {
  label: "마음 건강 OX",
  questions: [
    { prompt: "충분한 잠과 휴식은 마음 건강에도 도움이 된다.", answerIndex: 0, nowText: "맞아요. 잠이 부족하면 감정 조절이 더 어려워져요. 몸과 마음은 이어져 있어요." },
    { prompt: "힘든 감정은 무조건 참고 혼자 버티는 것이 가장 좋다.", answerIndex: 1, nowText: "아니에요. 믿을 만한 사람에게 이야기하면 마음이 가벼워져요. 참기만 하면 더 커지기도 해요." },
    { prompt: "몸이 아프면 병원에 가듯, 마음이 아플 때도 도움을 받을 수 있다.", answerIndex: 0, nowText: "맞아요. 상담도 치료처럼 도움을 받는 일이에요. 부끄러운 일이 아니에요." },
    { prompt: "다른 사람과 나를 자주 비교할수록 마음이 더 건강해진다.", answerIndex: 1, nowText: "아니에요. 비교는 나를 작게 느끼게 만들기 쉬워요. 어제의 나와 비교하는 게 더 좋아요." },
    {
      prompt: "친구가 '죽고 싶다' 같은 말을 하면, 비밀로 지켜 주는 것이 친구를 위한 것이다.",
      answerIndex: 1,
      nowText: "아니에요. 그럴 때는 꼭 어른(선생님·부모님)에게 알려 함께 도와야 해요. 알리는 건 친구를 지키는 일이에요. (1388·109)",
    },
  ].map((q) => ({ ...q, choices: ["⭕ 맞아요", "❌ 아니에요"], stickers: [], group: "quiz" })),
};

/* ───────────── 8번째 마무리 ───────────── */

// 화2기 마지막 회기(open-mt-tue2-final.ts)가 실천·도움 요청 문항을 그대로 가져다 쓴다
export const CLOSING_WORKSHEET = [
  // ① 실천 방법과 도움 요청 (208 grill)
  {
    key: "_practice_intro",
    phase: "grill",
    label: "마음 건강을 지키는 나만의 실천 방법",
    hint: "마음 건강도 몸처럼 평소 습관으로 지켜요.\n내가 실제로 할 수 있는 작은 실천을 적어 봐요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "mh_practice",
    phase: "grill",
    label: "내가 실천할 마음 건강 방법들",
    hint: "[+ 칸 추가]로 늘려요.\n예) 잘 자기 / 햇빛 보며 걷기 / 힘들면 참지 말고 말하기 / 좋아하는 음악 듣기",
    kind: "list",
    minItems: 3,
    maxItems: 6,
    itemPlaceholder: "예) 자기 전에 오늘 좋았던 일 하나 떠올리기",
    maxLength: 1000,
  },
  {
    key: "_help_intro",
    phase: "grill",
    label: "마음이 힘들 때, 도움을 요청할 곳을 찾아봐요",
    hint:
      "도움을 청하는 건 용기 있는 일이에요. 학교·집·기관에서 한 곳씩 찾아 적어요.\n" +
      "친구가 '죽고 싶다' 같은 말을 하면, 비밀로 하지 말고 꼭 어른에게 알려요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "mh_help_research",
    phase: "grill",
    label: "도움을 요청할 곳 (학교·집·기관)",
    hint:
      "구분을 고르고, 도움받을 곳과 연락 방법을 적어요. [+ 줄 추가]로 늘려요.\n" +
      "예) 학교, Wee클래스 상담 선생님, 상담실 방문\n" +
      "예) 기관, 청소년상담복지센터, 전화",
    kind: "rows",
    maxRows: 6,
    rowColumns: [
      { key: "area", label: "구분", emojis: ["학교", "집", "기관"] },
      { key: "where", label: "도움받을 곳", placeholder: "예) 담임 선생님, Wee클래스" },
      { key: "how", label: "연락 방법", placeholder: "예) 상담실 방문, 전화·문자" },
    ],
    maxLength: 2000,
  },
  {
    // 번호와 거는 법은 공식 안내(성평등가족부 1388, 보건복지부 109)와 대조했다 (2026-12-17)
    key: "_help_safety",
    phase: "grill",
    label: "많이 힘들고 급할 땐, 바로 연락해요 (둘 다 24시간)",
    hint:
      "청소년상담 1388: 휴대전화는 지역번호를 먼저 누르고 1388, 문자는 1388 로 보내요.\n" +
      "자살예방상담전화 109: 전화도 문자도 109 로 해요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "mh_help_msg",
    phase: "grill",
    label: "도움을 요청하는 말을 한 문장 연습해 봐요",
    hint: "미리 한 문장 만들어 두면 힘들 때 꺼내기 쉬워요.\n예) \"선생님, 요즘 마음이 좀 힘든데 이야기해도 될까요?\"",
    kind: "text",
    maxLength: 150,
  },
  // ② 지난 수업 돌아보기 (208 wrapmap, 목2기가 실제로 한 수업 이름)
  {
    key: "portfolio",
    phase: "wrapmap",
    label: "기억에 남는 활동과 그때의 마음 (한 줄에 하나씩)",
    hint: "위에서 지난 수업을 펼쳐 보고, 기억에 남는 수업을 골라요.\n그때 마음과 기억에 남는 것을 적어요. [+ 줄 추가]로 늘려요.",
    kind: "rows",
    maxRows: 6,
    rowColumns: [
      {
        key: "activity",
        label: "수업",
        emojis: ["감정 알아차리기", "나 전달법·위로 챗봇", "실패를 노래로", "관점과 감정 읽기", "릴레이 그림·게임", "학교 규칙·퀴즈", "관계와 나"],
      },
      { key: "feel", label: "그때 마음", placeholder: "예) 쑥스러웠다, 후련했다" },
      { key: "memory", label: "기억에 남는 것", placeholder: "예) 친구도 나랑 비슷한 감정이었다" },
    ],
    maxLength: 2000,
  },
];

const COMMON = {
  groups: [{ key: GROUP_KEY, label: GROUP_LABEL, classNo: CLASS_NO }],
  // 표준: 대기=마음 체크인만, 체크인 관문 on, 되돌아가기 off, 마침 단추 숨김, 마음일기 비공개
  moodCheckEnabled: true,
  game: EMPTY,
  gameExplainer: EMPTY,
  progress: EMPTY,
  assessment: EMPTY,
  reflectionPublic: false,
  freeNavigation: false,
  hideDoneButton: true,
  strictPhaseOrder: true,
};

export const RELATION_PLAN = {
  ...COMMON,
  lessonNo: 211,
  title: "디지털 마음 톡톡 - 관계와 나 (목요일 2기)",
  video: {
    heading: "돈이 많으면 행복할까?",
    body: "영상을 보고, 나에게 행복은 무엇일지 생각해 봐요.",
    url: "https://www.youtube.com/embed/GxzF8iASY7E",
  },
  videoPrompts: ["돈이 많으면 정말 행복할까?", "나에게 행복이란 무엇일까?", "지금 나를 행복하게 하는 것은?"],
  reflectionQuestions: [
    "오늘 활동에서 마음에 남는 순간은 언제였나요? 무엇 때문에 그랬는지도 함께 적어 주세요.",
    "지금 내 기분은 어떤가요? 왜 그런 것 같나요?",
  ],
  // 12/24 수업 중 교사 결정: 인생 그래프 돌아보기로 끝. 자가진단·OX 는 8번째로 옮기고 마음일기는 뺐다.
  // (아래 grill·quiz 정의는 8번째가 가져다 쓴다)
  phaseOrder: ["waiting", "mvp", "gallery", "draw", "video", "problem", "wrapheal", "build"],
  phaseLabels: {
    mvp: "관계 캘리그래피",
    gallery: "캘리그래피 감상",
    draw: "나의 뇌구조",
    video: "나의 행복 (영상)",
    problem: "나의 행복",
    wrapheal: "인생 그래프 그리기",
    build: "인생 그래프 돌아보기",
    grill: "AI 과의존 자가진단",
    quiz: "마음 건강 OX",
    reflection: "마음일기",
  },
  focusExempt: ["mvp", "draw", "wrapheal"],
  quiz: OX,
  activity: {
    activityId: "mt-2026-8",
    year: 2026,
    sourcesEnabled: false,
    worksheet: RELATION_WORKSHEET,
    // 감상: 캘리그래피 그림 한 칸만. 같은 통의 뇌구조 손그림은 서버가 카드에서 뺀다.
    galleryEnabled: true,
    galleryAnswerKeys: ["a4_calli_image"],
    galleryOnly: true,
    galleryHideDrawing: true,
    galleryFacets: [{ key: "virtue", label: "덕목", answerKeys: ["a4_virtue"], firstToken: true }],
    feedbackPrompts: {
      found: { label: "이 작품에서 어떤 덕목이 느껴지나요?", placeholder: "예) 글씨가 단단해서 '신뢰'가 느껴져요" },
      question: { label: "작품을 만든 친구에게 남기고 싶은 말", placeholder: "예) 색이 참 잘 어울려요!" },
    },
    /*
     * 뇌구조는 AI 이미지 (12/24 수업 중 교사 결정, 감정 글이 Gemini 로 간다는 것을 알고 정함).
     * 208 과 같은 방식: 서버(/api/student/brain-image)가 brain_emotions 각 줄의 내용·감정·색·%만
     * 보낸다. 학번·이름은 안 보내고, 위기 신호는 호출 전에 막는다. 그림은 artifact.brainImage 에만
     * 저장돼 감상 카드로 나갈 길이 없다. places 는 '그리기가 있는 차시' 판정용이다.
     */
    places: ["요즘 전반적으로"],
    drawSkipPlace: true,
    brainImage: true,
    artifactTitle: "나의 뇌구조",
    worksheetFirst: true,
    worksheetIntro: {
      heading: "나의 뇌구조 준비",
      body: "요즘 내 머릿속을 차지하는 일과 감정을 먼저 적어요. 그다음 [그림 그리기]에서 AI가 그림으로 만들어 줘요.",
    },
    drawPrompt: {
      heading: "나의 뇌구조 이미지 만들기",
      body:
        "활동지에 적은 일·감정·색·마음 크기로 AI가 '지금 내 머릿속'을 그려 줘요. 클수록 넓게 칠해져요.\n" +
        "마음에 안 들면 [다시 만들기]로 다시 그릴 수 있어요.\n" +
        "이 그림은 나와 선생님만 봐요.",
    },
    secondDraw: {
      heading: "나의 인생 그래프",
      body:
        "가운데에 가로선을 긋고 시작해요. 왼쪽이 어릴 때, 오른쪽이 지금이에요.\n" +
        "좋았던 때는 위로, 힘들었던 때는 아래로 선을 이어요. 중요한 때는 [글자]로 적어요.\n" +
        "적고 싶지 않은 일은 안 적어도 돼요. 나와 선생님만 봐요.",
      title: "나의 인생 그래프",
    },
  },
};

export const CLOSING_PLAN = {
  ...COMMON,
  lessonNo: 212,
  title: "디지털 마음 톡톡 - 마무리 (목요일 2기)",
  video: EMPTY,
  videoPrompts: [],
  reflectionQuestions: [
    "'디지털 마음 톡톡' 수업 중 가장 기억에 남는 활동은 무엇인가요? 왜 그런지도 적어 주세요.",
    "이 수업을 하며 내 마음(감정)에 대해 새로 알게 되었거나 달라진 점이 있다면 무엇인가요?",
    "앞으로 마음이 힘들 때 나는 어떻게 하면 좋을까요? 오늘의 나에게 다짐 한마디를 적어 주세요.",
  ],
  phaseOrder: ["waiting", "grill", "wrapmap", "reflection"],
  phaseLabels: {
    grill: "마음 건강 실천 방법과 도움 요청",
    wrapmap: "지난 수업 돌아보기",
    reflection: "전체 후기",
  },
  // 도움받을 곳을 새 탭에서 찾아보는 단계라 이탈로 잡지 않는다
  focusExempt: ["grill"],
  activity: {
    activityId: "mt-2026-9-thu2",
    places: [],
    year: 2026,
    sourcesEnabled: false,
    worksheet: CLOSING_WORKSHEET,
    galleryEnabled: false,
    galleryAnswerKeys: [],
    portfolio: true,
    // 목2기가 실제로 한 수업 (날짜 기준). 앞 수업에서 못 하고 넘어간 활동이 생기면 여기와 위 활동 보기를 고친다.
    portfolioSections: [
      { activityId: "mt-2026-2", heading: "감정 알아차리기", subhead: "10월 29일, 11월 5일: 인사이드 아웃, 감정 캐릭터, 감정 지도, 힐링 스페이스" },
      { activityId: "mt-2026-6", heading: "나 전달법·위로 챗봇", subhead: "11월 5일: 나 전달법, 갈등 분석, 감정 대화, 위로 챗봇" },
      { activityId: "mt-2026-3", heading: "실패를 노래로", subhead: "11월 12일: 실패를 노래로 자랑하기" },
      { activityId: "mt-2026-5", heading: "관점과 감정 읽기", subhead: "11월 26일: 관점 차이, 문화마다 다른 감정 표현, 표정 AI" },
      { activityId: "mt-2026-7-thu", heading: "릴레이 그림·게임과 학교 규칙·퀴즈", subhead: "12월 3일, 12월 17일: 릴레이 그림, 죄수의 딜레마, STREAMS, 나의 강점, 학교 규칙" },
      { activityId: "mt-2026-8", heading: "관계와 나", subhead: "12월 24일: 캘리그래피, 뇌구조, 나의 행복, 인생 그래프" },
    ],
  },
};

/*
 * 8번째에 덧붙일 수 있는 두 단계 (교사 답 기다리는 중, 12/24 준비만).
 * 화2기 마지막 회기(open-mt-tue2-final.ts)와 같은 정의: 돌아보기 뒤 마음일기, 그 뒤 수업 설문.
 *  · 마음일기: 본인 체크인 리포트. Gemini 에는 기분 이름·숫자·회기 번호만 간다(글 본문은 안 감).
 *  · 수업 설문: 활동지 칸, 교사만 본다. AI 로 가는 길이 없다.
 * 켜려면: open-mt-thu2-final.ts --lesson=8 --date=2026-12-29 --update --extras
 */
const SURVEY_WORKSHEET = [
  {
    key: "_survey_intro",
    phase: "build",
    label: "한 학기 수업 설문",
    hint: "'디지털 마음 톡톡'을 마치며 솔직한 생각을 들려주세요.\n이름이 붙은 채로 선생님만 봐요. 친구에게는 안 보여요.\n다음 후배들 수업을 더 좋게 만드는 데 써요.",
    kind: "note",
    maxLength: 0,
  },
  {
    key: "survey_overall",
    phase: "build",
    label: "이 수업은 전체적으로 어땠나요?",
    hint: "",
    kind: "choice",
    choices: ["아주 좋았어요", "좋았어요", "보통이에요", "조금 아쉬웠어요", "많이 아쉬웠어요"],
    maxLength: 40,
  },
  {
    key: "survey_help",
    phase: "build",
    label: "내 마음(감정)을 알고 다루는 데 도움이 되었나요?",
    hint: "",
    kind: "choice",
    choices: ["많이 도움이 됐어요", "조금 도움이 됐어요", "잘 모르겠어요", "별로 도움이 안 됐어요"],
    maxLength: 40,
  },
  {
    key: "survey_best",
    phase: "build",
    label: "인상 깊었거나 기억에 남는 활동을 모두 골라요",
    hint: "여러 개 골라도 돼요.",
    kind: "multi",
    // 목2기가 실제로 한 활동 (화2기 보기에서 캘리그래피·뇌구조·인생 그래프를 목2기 차례에 맞췄다)
    choices: [
      "감정 낱말·감정 캐릭터",
      "인사이드 아웃·감정 지도",
      "나 전달법·위로 챗봇",
      "실패를 노래로 자랑하기",
      "관점 차이·표정 AI",
      "릴레이 그림·STREAMS",
      "학교 규칙 만들기",
      "밸런스 게임·집단지성 퀴즈",
      "관계 캘리그래피",
      "뇌구조·행복·인생 그래프",
      "마음 체크인·마음일기",
    ],
    maxLength: 400,
  },
  {
    key: "survey_good",
    phase: "build",
    label: "이 수업에서 좋았던 점 한 가지",
    hint: "예) 내 감정을 말로 꺼내 보는 게 생각보다 편했다.",
    kind: "text",
    maxLength: 150,
  },
  {
    key: "survey_wish",
    phase: "build",
    label: "바라는 점이나 바꿨으면 하는 점",
    hint: "후배들 수업에 반영할게요. 없으면 '없음'이라고 써도 돼요.\n예) 게임 시간이 조금 더 길었으면 좋겠다.",
    kind: "text",
    maxLength: 150,
  },
];

/*
 * 7번째에서 옮겨 온 자가진단·OX (12/24 교사 결정). 정의는 7번째 그대로다.
 * 8번째의 grill 은 실천·도움 요청이 쓰므로, 자가진단은 mvp 단계(208 과 같은 자리)로 옮겨 담는다.
 */
const SELFTEST_WORKSHEET = RELATION_WORKSHEET.filter((q) => q.key === "_selftest_intro" || q.key === "selftest_feel").map(
  (q) => ({ ...q, phase: "mvp" }),
);

/** CLOSING_PLAN 에 자가진단·OX·마음일기·수업 설문을 덧붙인 계획 (--extras) */
export const CLOSING_PLAN_WITH_EXTRAS = {
  ...CLOSING_PLAN,
  quiz: OX,
  // 자가진단 외부 사이트를 새 탭으로 여는 단계라 이탈로 잡지 않는다
  focusExempt: ["grill", "mvp"],
  // 화2기와 같게 2개. '가장 기억에 남는 활동'은 설문 3번과 겹쳐서 뺐다 (12/24 교사 확인)
  reflectionQuestions: [
    "'디지털 마음 톡톡'을 하며 내 마음(감정)에 대해 새로 알게 되었거나 달라진 점은 무엇인가요?",
    "앞으로 마음이 힘들 때 나는 어떻게 하면 좋을까요? 오늘의 나에게 다짐 한마디를 적어 주세요.",
  ],
  // 실천·도움 요청 > 자가진단 > OX: 마음 건강 주제로 이어 간다 (12/24)
  phaseOrder: ["waiting", "grill", "mvp", "quiz", "wrapmap", "mooddiary", "build", "reflection"],
  phaseLabels: {
    ...CLOSING_PLAN.phaseLabels,
    mvp: "AI 과의존 자가진단",
    quiz: "마음 건강 OX",
    mooddiary: "마음일기 (마음 체크인 리포트)",
    build: "수업 설문",
  },
  activity: {
    ...CLOSING_PLAN.activity,
    worksheet: [...CLOSING_WORKSHEET, ...SELFTEST_WORKSHEET, ...SURVEY_WORKSHEET],
    moodReport: true,
  },
};

/** 몇 번째 수업인가(날짜 기준) → 계획 문서 */
export const FINAL_PLANS = {
  "7": { planId: "mt-thu2-relation-211", plan: RELATION_PLAN },
  "8": { planId: "mt-thu2-closing-212", plan: CLOSING_PLAN },
} as const;