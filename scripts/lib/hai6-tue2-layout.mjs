/**
 * 화요일 2기 6차시(106) 12/1 교사 피드백 레이아웃.
 * 세션 활동지 문항 배열을 받아 바꾼 배열을 돌려준다. open-hai6-tue2.ts 와 당일 세션 강제 반영이
 * 함께 쓴다. 링크 원문은 다루지 않는다(캔바 주소는 .env.local 에서 읽어 따로 넣는다).
 *
 *  - ① 캔바에 다시 들어가기(_l6_login), ② 확정된 앱 소개(final_pitch), ③ 개선점(fix6) 을 뺀다.
 *    답 칸은 화면에서만 뺀다(DB 답은 그대로). 재료 모음(echo)에서도 그 둘을 뺀다.
 *  - 남은 번호를 ①부터 다시 매기고, 손댄 제목의 긴 대쉬는 하이픈으로 바꾼다.
 *  - 친구 평가·선생님 평가를 표(SVG 그림, data: 주소)로, '앱 발표 슬라이드에 들어갈 항목' 표를
 *    발표 슬라이드 만들기 안에 붙인다 (설명 → 표 → 계정 복사칸 → 템플릿 버튼 순으로 그려진다).
 */

const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** 머리줄 + 행으로 된 간단한 표를 SVG data 주소로 만든다 */
export function tableSvg(headers, rows, widths, caption = "") {
  const W = widths.reduce((a, b) => a + b, 0);
  const H0 = 44;
  const RH = 44;
  const body = H0 + RH * rows.length;
  const H = body + (caption ? 36 : 0) + 2;
  const font = `font-family="'Noto Sans KR','Malgun Gothic','Apple SD Gothic Neo',sans-serif"`;
  let out = "";
  out += `<rect x="1" y="1" width="${W - 2}" height="${body - 1}" rx="10" fill="#ffffff" stroke="#d6cfc2"/>`;
  out += `<rect x="1" y="1" width="${W - 2}" height="${H0}" rx="10" fill="#f3ead8"/>`;
  out += `<rect x="1" y="${H0 - 10}" width="${W - 2}" height="10" fill="#f3ead8"/>`;
  let x = 0;
  widths.forEach((w, i) => {
    out += `<text x="${x + 14}" y="${H0 / 2 + 6}" ${font} font-size="16" font-weight="700" fill="#3b3327">${esc(headers[i])}</text>`;
    x += w;
  });
  rows.forEach((r, ri) => {
    const y = H0 + RH * ri;
    out += `<line x1="1" y1="${y}" x2="${W - 1}" y2="${y}" stroke="#e4ddd0"/>`;
    let cx = 0;
    r.forEach((cell, ci) => {
      const bold = ci === 0 ? ` font-weight="700"` : "";
      out += `<text x="${cx + 14}" y="${y + RH / 2 + 6}" ${font} font-size="15"${bold} fill="#2b2b2b">${esc(cell)}</text>`;
      cx += widths[ci];
    });
  });
  let vx = 0;
  widths.slice(0, -1).forEach((w) => {
    vx += w;
    out += `<line x1="${vx}" y1="1" x2="${vx}" y2="${body}" stroke="#e4ddd0"/>`;
  });
  if (caption) out += `<text x="4" y="${body + 24}" ${font} font-size="14" fill="#5b5346">${esc(caption)}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${out}</svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

export const SLIDE_ITEMS_SVG = tableSvg(
  ["순서", "슬라이드", "담을 내용"],
  [
    ["1", "표지", "앱 이름"],
    ["2", "문제 정의", "왜 만들었나?"],
    ["3", "해결 아이디어", "무엇을 하는가?"],
    ["4", "핵심 기능", "중요한 기능 2~3가지"],
    ["5", "시연", "앱 화면 캡처 2장 이상 + 설명 1줄"],
    ["6", "느낀 점/배운 점/개선점", "만들며 느낀 것, 배운 것, 더 고칠 점"],
  ],
  [70, 230, 420],
);

export const PEER_EVAL_SVG = tableSvg(
  ["평가 항목", "보는 것"],
  [
    ["유용성", "이 앱이 실제로 쓸모 있고, 문제를 잘 풀어 주나요?"],
    ["완성도", "앱이 실제로 잘 동작하고, 핵심 기능이 잘 보였나요?"],
  ],
  [150, 570],
  "점수: 잘함 3 / 보통 2 / 아쉬움 1 (배점은 선생님이 조정할 수 있어요)",
);

export const TEACHER_EVAL_SVG = tableSvg(
  ["평가 항목", "기준"],
  [
    ["전달력", "이해하기 쉬운 설명, 태도와 목소리"],
    ["내용 충실성", "발표 필수 요소(문제·해결·핵심 기능·시연·개선점·소감)를 담았는가"],
    ["문제·해결", "문제가 분명하고, 해결이 그에 맞고 새로운가 (적절성과 창의성)"],
    ["시연", "실제 앱·화면을 보여 주었는가"],
    ["피드백 반영", "5차 검토에서 받은 피드백을 반영해 개선한 점이 보이는가"],
  ],
  [150, 570],
  "항목별 배점·척도는 선생님이 조정할 수 있어요",
);

const RENUM = { "④": "①", "⑤": "②", "⑥": "③", "⑦": "④", "⑧": "⑤" };
const dash = (t) => String(t ?? "").replace(/\s*[\u2014\u2013]\s*/g, " - ");
const renum = (t) => dash(t).replace(/^[④⑤⑥⑦⑧]/, (m) => RENUM[m]);

export function applyLayout(worksheet) {
  const drop = new Set(["_l6_login", "final_pitch", "fix6"]);
  const copy =
    worksheet.find((q) => q.key === "_l6_login")?.copyText ??
    worksheet.find((q) => q.key === "_l6_slides_intro")?.copyText;
  // 12/1 교사: 발표자료 링크 칸(slides_url)을 템플릿 버튼 바로 아래로 (재료 모음보다 앞)
  const ordered = worksheet.filter((q) => q.key !== "slides_url");
  const slidesUrl = worksheet.find((q) => q.key === "slides_url");
  const at = ordered.findIndex((q) => q.key === "_l6_slides_intro");
  if (slidesUrl && at >= 0) ordered.splice(at + 1, 0, slidesUrl);
  else if (slidesUrl) ordered.push(slidesUrl);
  return ordered
    .filter((q) => !drop.has(q.key))
    .map((q) => {
      const n = { ...q };
      if (n.echoKeys) n.echoKeys = n.echoKeys.filter((e) => e.key !== "final_pitch" && e.key !== "fix6");
      if (/^[④⑤⑥⑦⑧]/.test(n.label ?? "") || /[\u2014\u2013]/.test(n.label ?? "")) n.label = renum(n.label);
      if (n.key === "_l6_peereval") {
        n.hint =
          "친구는 발표를 들으며 '앱' 만 보고, 아래 두 가지를 3점으로 매겨요. 전달력·태도는 선생님이 봐요.\n" +
          "잘한 점 하나, 더 좋아질 점 하나를 한 줄로 남겨 주면 친구에게 큰 도움이 돼요.";
        n.imageUrl = PEER_EVAL_SVG;
        n.imageAlt = "친구 평가 표: 유용성, 완성도를 잘함 3, 보통 2, 아쉬움 1 로 매김";
      }
      if (n.key === "_l6_teachereval") {
        n.hint = "발표 전달력과 전체 완성은 선생님이 아래 기준(루브릭)으로 봐요.";
        n.imageUrl = TEACHER_EVAL_SVG;
        n.imageAlt = "선생님 평가 표: 전달력, 내용 충실성, 문제·해결, 시연, 피드백 반영";
      }
      if (n.key === "_l6_slides_intro") {
        n.hint =
          "앱 발표 슬라이드에는 아래 표의 여섯 가지가 들어가요. 글씨는 크게, 한 장에 한 가지만.\n" +
          "[발표자료 템플릿 열기] 를 누르면 내 편집본이 새 탭에 떠요. 로그인은 학교 계정을 복사해 쓰세요.\n" +
          "아래 '담을 재료' 를 그대로 옮겨 넣어도 돼요.";
        n.imageUrl = SLIDE_ITEMS_SVG;
        n.imageAlt =
          "앱 발표 슬라이드에 들어갈 항목 표: 표지, 문제 정의, 해결 아이디어, 핵심 기능, 시연, 느낀 점/배운 점/개선점";
        if (copy) n.copyText = copy;
      }
      if (n.key === "slides_url") {
        n.label = "발표자료 링크";
        n.hint =
          "슬라이드를 다 만들면 오른쪽 위 [공유] > [공개 보기 링크] 를 눌러 링크를 만들어요.\n" +
          "링크를 복사해서 아래 칸에 붙여넣어요. 아직 만드는 중이면 비워 둬도 돼요.";
        n.maxLength = 1000;
        delete n.noPaste;
      }
      return n;
    });
}
