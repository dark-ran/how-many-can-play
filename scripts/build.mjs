// data/genrank.json(GenRank.com API 응답에서 뽑아 저장한 것)과 data/games.json(발매사 상자 인원)으로 정적 사이트를 dist/에 만든다.
// 모든 화면 내용이 첫 HTML에 들어 있고, 브라우저 쪽 코드는 손가락 수가 바뀔 때만 같은 함수(src/render.mjs)로 다시 그린다.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { result, seats, fits, label, minutes, josa, tops, title as nTitle, MAX_N } from '../src/render.mjs';

const root = new URL('../', import.meta.url);
const SITE = (process.env.SITE_URL || 'https://dark-ran.github.io').replace(/\/$/, '');
const BASE = process.env.BASE_PATH || '/how-many-can-play/';
const REPO = 'https://github.com/dark-ran/how-many-can-play';
const GR = 'https://www.genrank.com/ko-kr';
const NAME = '몇 명 돼요';
const DEFAULT_N = 4;
const read = (p) => readFileSync(new URL(p, root), 'utf8');

const data = JSON.parse(read('data/genrank.json'));
const catalog = JSON.parse(read('data/games.json'));
const status = existsSync(new URL('data/status.json', root)) ? JSON.parse(read('data/status.json')) : { ok: true };

// ---------- 날짜·글자 ----------
const kst = new Date(Date.now() + 9 * 36e5);
const today = kst.toISOString().slice(0, 10);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const weekLabel = (w) => `${+w.slice(5, 7)}월 ${+w.slice(8, 10)}일 주`;
const weekFull = (w) => `${w.slice(0, 4)}년 ${weekLabel(w)}`;
const url = (path = '') => BASE + path.split('/').map(encodeURIComponent).join('/');
const abs = (path = '') => SITE + url(path);
const SERVICE = [
  ['openai/', 'ChatGPT'], ['anthropic/', 'Claude'], ['google/', 'Gemini'],
  ['serpapi/naver-ai-overview', '네이버 AI 브리핑'], ['serpapi/naver-ai-mode', '네이버 AI탭'],
  ['serpapi/google-ai-overview', '구글 AI 개요'], ['serpapi/google-ai-mode', '구글 AI 모드'], ['serpapi/bing-copilot', 'Copilot'],
];
const service = (id) => (SERVICE.find(([p]) => id.startsWith(p)) || [0, data.models[id] || id])[1];
// 화면에 보일 때만 다듬는다: 목록 표시, 출처 번호, 표의 칸 나눔, 물결표 둘레의 빈칸
const tidy = (t) => t.replace(/^[-•]\s*/, '').replace(/\s*\[[\d, ]+\]/g, '').replace(/\s*\|\s*/g, ' · ').replace(/\s*~\s*/g, '~').replace(/\s+([,.)])/g, '$1').replace(/\(\s+/g, '(').trim();

// ---------- 집계 ----------
const ok = data.answers.filter((a) => a.ok);
const total = ok.length;
const firstWeek = data.weeks[0], lastWeek = data.latest_week;
const period = `${weekFull(firstWeek)} ~ ${weekLabel(lastWeek)}, ${data.weeks.length}주`;
const qText = Object.fromEntries(data.questions.map((q) => [q.slug, q.text]));
const allClaims = ok.flatMap((a) => a.claims.map((c) => ({ ...c, model: a.model, week: a.week, q: a.q })));
const differs = (c, b) => (c.min != null && c.min !== b.min) || (c.max != null && c.max !== b.max);

const names = catalog.games.map((g) => g.name);
const rootOf = (n) => names.filter((x) => n.includes(x)).sort((a, b) => a.length - b.length)[0]; // 이름이 겹치는 가장 짧은 게임이 본판
const games = catalog.games.map((g) => {
  const claims = allClaims.filter((c) => c.game === g.name).sort((a, b) => b.week.localeCompare(a.week));
  const groups = new Map();
  for (const c of claims) {
    const k = label(c), x = groups.get(k) || groups.set(k, { min: c.min, max: c.max, n: 0, services: new Set() }).get(k);
    x.n++; x.services.add(service(c.model));
  }
  return {
    name: g.name, slug: g.name.replace(/[:\s]+/g, '-'), box: g.box || null, entity: data.entities[g.name],
    named: ok.filter((a) => a.names.includes(g.name)).length, claims,
    said: [...groups.values()].sort((a, b) => b.n - a.n),
    sibs: names.filter((n) => n !== g.name && rootOf(n) === rootOf(g.name)),
  };
}).filter((g) => g.named > 0).sort((a, b) => b.named - a.named); // AI 답변에 한 번도 안 나온 게임은 싣지 않는다
const bySlug = Object.fromEntries(games.map((g) => [g.name, g]));
const lite = games.map((g) => ({
  name: g.name, slug: g.slug, named: g.named, sibs: g.sibs.filter((s) => bySlug[s]), gr: g.entity && `${GR}/e/${encodeURIComponent(g.entity)}`,
  box: g.box && { min: g.box.min, max: g.box.max, age: g.box.age, minutes: g.box.minutes },
  said: g.said.map(({ min, max, n }) => ({ min, max, n })),
}));
const boxed = games.filter((g) => g.box);
const withSaid = ok.filter((a) => a.claims.length).length;
const onBoxed = allClaims.filter((c) => bySlug[c.game]?.box);
const wrong = onBoxed.filter((c) => differs(c, bySlug[c.game].box));
const anySaid = ok.filter((a) => a.any).length, noCount = total - anySaid; // 인원 표기가 글 어디에도 없는 답
const top10 = games.slice(0, 10), small = top10.filter((g) => g.box && g.box.max <= 4); // 가장 많이 나온 10개 중 4명까지인 게임
const editions = boxed.filter((g) => g.sibs.some((s) => bySlug[s]?.box && label(bySlug[s].box) !== label(g.box)) && rootOf(g.name) === g.name);

// ---------- 화면 조각 ----------
const VERSION = `${lastWeek}.${today}.${Date.now().toString(36)}`; // 만들 때마다 달라야 서비스 워커가 저장분을 새로 받는다
const banner = status.ok ? '' : `<p class="notice">GenRank.com에서 새 측정 주를 받지 못해 ${weekLabel(lastWeek)}까지 받아 둔 답변으로 보여 드립니다. (${esc(String(status.checked_at || '').slice(0, 10))} 확인)</p>\n`;
const src = (extra = '') => `<p class="src">출처: GenRank.com <a href="${GR}/c/${data.category.key}">${esc(data.category.name)} 카테고리</a> · 측정 기간 ${weekFull(firstWeek)} ~ ${weekLabel(lastWeek)}${extra}</p>`;
const gameLink = (g) => `<a href="${url(`game/${g.slug}/`)}">${esc(g.name)}</a>`;

function page({ path, title, desc, og, body, cls = '', ld }) {
  const base = { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description: desc, url: abs(path), inLanguage: 'ko', dateModified: lastWeek, isPartOf: { '@type': 'WebSite', name: NAME, url: abs('') }, isBasedOn: { '@type': 'Dataset', name: `GenRank.com ${data.category.name} 카테고리 AI 답변`, url: `${GR}/c/${data.category.key}` } };
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${abs(path)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${NAME}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${abs(path)}">
<meta property="og:image" content="${abs(`og/${og}.png`)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff">
<link rel="manifest" href="${url('manifest.webmanifest')}">
<link rel="icon" href="${url('icon.svg')}" type="image/svg+xml">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="${url('style.css')}?v=${VERSION}">
<script type="module" src="${url('js/app.js')}?v=${VERSION}"></script>
<script type="application/ld+json">${JSON.stringify(ld ? [base, ld] : base).replace(/</g, '\\u003c')}</script>
</head>
<body class="${cls}" data-base="${BASE}" data-version="${VERSION}" data-total="${total}">
<a class="skip" href="#main">본문으로 건너뛰기</a>
<header class="top">
  <a class="mark" href="${url()}"><svg viewBox="0 0 34 12" aria-hidden="true"><circle cx="6" cy="6" r="5"/><circle cx="17" cy="6" r="5"/><circle cx="28" cy="6" r="4" class="open"/></svg>${NAME}</a>
  <nav aria-label="주요 화면"><a href="${url('games/')}">게임 전체</a><a href="${url('found/')}">찾은 사실</a></nav>
</header>
${banner}<main id="main">
${body}
</main>
<footer class="foot">
  <p><strong>출처: GenRank.com</strong> · <a href="${GR}/c/${data.category.key}">${esc(data.category.name)} 카테고리</a> 질문 ${data.questions.length}개의 AI 답변 ${total}편(${period} 측정). 편수와 인원은 이 서비스가 답변에서 규칙으로 센 값이고 GenRank.com의 순위나 지수가 아닙니다.</p>
  <p>상자 인원은 한국어판을 낸 <a href="https://www.koreaboardgames.com/">코리아보드게임즈</a> 상품 페이지에서 ${esc(catalog.games.find((g) => g.box).box.checked)}에 확인했습니다. 판마다 다를 수 있으니 상자 옆면도 보세요.</p>
  <p><a href="${REPO}">GitHub 저장소</a> · <a href="${url('found/')}#h-how">세는 규칙</a> · 글꼴 <a href="${url('licenses/Pretendard-OFL.txt')}">Pretendard</a>, <a href="${url('licenses/Barlow-OFL.txt')}">Barlow Condensed</a>(SIL OFL 1.1)</p>
</footer>
</body>
</html>
`;
}

// 근거 문장. 여러 답변에 똑같이 나온 문장은 한 번만 보여 주고 몇 번인지 적는다.
function quoteRows(list, box) {
  const seen = new Map();
  for (const c of list) {
    const k = tidy(c.quote), g = seen.get(k) || seen.set(k, { ...c, n: 0, services: new Set() }).get(k);
    g.n++; g.services.add(service(c.model));
  }
  return [...seen.entries()].map(([text, c]) => `<li${box && differs(c, box) ? ' class="off"' : ''}>
<q>${esc(text)}</q>
<span class="who"><b>${label(c)}</b>${box ? (differs(c, box) ? ` · 상자(${label(box)})와 다름` : ' · 상자와 같음') : ''} · ${esc([...c.services].join(', '))}${c.n > 1 ? ` · ${c.n}번` : ''} · ${weekLabel(c.week)} · <a href="${GR}/q/${c.q}">GenRank.com에서 이 질문 보기</a></span>
</li>`);
}
const more = (rows, show, what) => rows.length <= show ? `<ul class="quotes">${rows.join('')}</ul>`
  : `<ul class="quotes">${rows.slice(0, show).join('')}</ul><details class="more"><summary>${what} ${rows.length - show}개 더 보기</summary><ul class="quotes">${rows.slice(show).join('')}</ul></details>`;

const pages = [];
const ogs = [];

// ---------- 첫 화면과 인원별 화면 ----------
function finder(n, home) {
  return `<h1>${home ? '“이거 일곱 명 돼?” 손가락으로 세는 보드게임' : `${n}명이 한 판에 할 수 있는 보드게임`}</h1>
<section class="count" aria-label="인원 세기">
  <div class="pad" id="pad" data-n="${n}">
    <p class="ask" id="ask">한 사람에 손가락 하나씩, 다 같이 올리세요</p>
    <p class="big"><output id="n" class="num" aria-live="polite">${n}</output><span>명</span></p>
    <p class="tops" id="tops">${esc(tops(lite, n))}</p>
  </div>
  <div class="step">
    <button type="button" id="less" aria-label="한 명 줄이기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg></button>
    <span id="step-note">${home ? `지금 ${n}명은 예시입니다. ` : ''}−&nbsp;+&nbsp;단추로도 바꿀 수 있습니다</span>
    <button type="button" id="more" aria-label="한 명 늘리기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg></button>
  </div>
</section>
<section class="result" id="result" aria-labelledby="h-yes">
${result(lite, n, BASE, total)}
</section>
<p class="tease">AI 답변 ${total}편 가운데 ${noCount}편은 몇 명이 하는 게임인지 적지 않았습니다. <a href="${url('found/')}">답변에서 찾은 사실 보기</a></p>
<section class="tools" aria-label="이어서 할 일">
  <label class="switch"><input type="checkbox" id="only-own"><span>집에 있는 게임만 보기</span></label>
  <p class="how" id="own-note">게임 옆 「집에 있음」을 한 번 눌러 두면 이 전화기에 기억해서, 다음에 모였을 때 집에 있는 게임 중에 되는 것만 볼 수 있습니다.</p>
  <div class="acts">
    <button type="button" id="pick">먼저 할 사람 뽑기</button>
    <button type="button" id="share">이 결과 보내기</button>
  </div>
  <p class="notice" id="live" role="status" hidden></p>
</section>
${src(` · 상자 인원은 코리아보드게임즈 상품 페이지 · <a href="${url('found/')}">세는 규칙</a>`)}
<nav class="ns" aria-label="인원별 화면">${Array.from({ length: 10 }, (_, i) => `<a href="${url(`n/${i + 1}/`)}"${i + 1 === n && !home ? ' aria-current="page"' : ''}>${i + 1}명</a>`).join('')}</nav>`;
}
const yesCount = (n) => boxed.filter((g) => fits(g.box, n)).length;
pages.push({
  path: '', og: 'index', cls: 'home',
  title: `${NAME} — 손가락을 올린 만큼, 같이 할 수 있는 보드게임`,
  desc: `모인 사람이 전화기에 손가락을 하나씩 올리면 그 인원을 세어, AI 답변 ${total}편에 나온 보드게임 가운데 한국어판 상자 인원에 맞는 게임을 보여 줍니다. 상자 인원을 확인한 게임은 ${boxed.length}개입니다. 출처: GenRank.com`,
  body: finder(DEFAULT_N, true),
});
ogs.push({ name: 'index', big: '손가락을 올린 만큼', line1: '같이 할 수 있는 보드게임만 남깁니다', line2: `AI 답변 ${total}편 × 상자에 적힌 인원`, range: { min: 1, max: 7 }, n: 7 });
for (let n = 1; n <= MAX_N; n++) {
  const k = yesCount(n), top = boxed.filter((g) => fits(g.box, n)).slice(0, 4).map((g) => g.name);
  pages.push({
    path: `n/${n}/`, og: `n${n}`,
    title: `${nTitle(n)} ${k}개 — ${NAME}`,
    desc: `${n}명이 한 판에 할 수 있는 보드게임 ${k}개${top.length ? `: ${top.join(', ')}${k > top.length ? ' 등' : ''}` : ''}. AI 답변 ${total}편에 나온 게임을 한국어판 상자 인원으로 걸렀습니다. 출처: GenRank.com`,
    body: finder(n, false),
  });
  ogs.push({ name: `n${n}`, big: `${n}명이 할 수 있는 보드게임`, line1: `상자 인원에 ${n}명이 들어가는 게임 ${k}개`, line2: top.slice(0, 3).join(' · '), range: { min: n, max: n }, n });
}

// ---------- 게임 화면 ----------
games.forEach((g, i) => {
  const b = g.box, top = g.said[0];
  const lead = b
    ? `상자에는 <strong>${label(b)}</strong>, 만 ${b.age}세부터, ${minutes(b.minutes)}이라고 적혀 있습니다.`
    : top ? `코리아보드게임즈 상품 페이지에서 인원을 찾지 못했습니다. AI 답변 ${top.n}편은 <strong>${label(top)}</strong>이라고 했습니다.`
      : '코리아보드게임즈 상품 페이지에서 인원을 찾지 못했고, AI 답변에도 인원이 적혀 있지 않았습니다.';
  const range = b || top;
  const off = b ? g.claims.filter((c) => differs(c, b)).length : 0;
  const perQ = data.questions.map((q) => ({ q, n: ok.filter((a) => a.q === q.slug && a.names.includes(g.name)).length })).filter((x) => x.n).sort((a, b2) => b2.n - a.n);
  const sibs = g.sibs.map((s) => bySlug[s]).filter(Boolean);
  pages.push({
    path: `game/${g.slug}/`, og: `g${i}`,
    title: `${g.name} 몇 명이 하나 — ${b ? `상자 ${label(b)}` : top ? `AI 답변 ${label(top)}` : '인원 확인 못 함'} · ${NAME}`,
    desc: `${josa(g.name, '은', '는')} ${b ? `상자에 ${label(b)}, 만 ${b.age}세부터, ${minutes(b.minutes)}으로 적혀 있습니다.` : '코리아보드게임즈 상품 페이지에서 인원을 찾지 못했습니다.'} AI 답변 ${total}편 중 ${g.named}편에 나왔고${g.claims.length ? `, 인원을 적은 문장 ${g.claims.length}개 가운데 ${b ? `상자와 다른 것은 ${off}개` : `가장 많은 것은 ${label(top)}`}입니다` : ' 인원을 적은 답은 없었습니다'}. 출처: GenRank.com`,
    ld: b && { '@context': 'https://schema.org', '@type': 'Game', name: g.name, numberOfPlayers: { '@type': 'QuantitativeValue', minValue: b.min, maxValue: b.max }, typicalAgeRange: `${b.age}-`, url: abs(`game/${g.slug}/`) },
    body: `<h1>${esc(g.name)}, 몇 명이 하나요</h1>
<p class="intro">${lead}</p>
${range ? `<div class="scale">${seats(range, null, b ? 'wide' : 'wide said')}<span class="ticks" aria-hidden="true">${Array.from({ length: 10 }, (_, k) => `<i>${k + 1}</i>`).join('')}</span></div>` : ''}
${b ? `<p class="src">상자 값 출처: 코리아보드게임즈 <a href="${esc(b.url)}">「${esc(b.product)}」 상품 페이지</a>의 상품 주요 정보 “${esc(b.line)}” · ${esc(b.checked)} 확인</p>` : ''}
<label class="own solo"><input type="checkbox" data-own="${esc(g.name)}"><span>집에 있음</span></label>
<section class="block" aria-labelledby="h-ai">
<h2 id="h-ai">AI는 몇 명이라고 했나</h2>
${g.claims.length ? `<p class="how">AI 답변 ${total}편 중 ${g.named}편이 ${esc(josa(g.name, '을', '를'))} 꼽았고, 그 가운데 인원을 적은 문장은 ${g.claims.length}개입니다.${b ? ` 상자와 다른 것은 ${off}개입니다.` : ''}</p>
<div class="scroll"><table><thead><tr><th scope="col">AI가 말한 인원</th><th scope="col">문장</th><th scope="col">AI 서비스</th>${b ? '<th scope="col">상자와</th>' : ''}</tr></thead>
<tbody>${g.said.map((s) => `<tr><th scope="row">${label(s)}</th><td>${s.n}개</td><td>${esc([...s.services].join(', '))}</td>${b ? `<td>${differs(s, b) ? '다름' : '같음'}</td>` : ''}</tr>`).join('')}</tbody></table></div>
${more(quoteRows(g.claims, b), 5, '고른 문장')}`
    : `<p class="how">AI 답변 ${total}편 중 ${g.named}편이 ${esc(josa(g.name, '을', '를'))} 꼽았지만, 이름 옆에 인원을 적은 문장은 없었습니다.</p>`}
${src(g.entity ? ` · <a href="${GR}/e/${encodeURIComponent(g.entity)}">GenRank.com에서 ${esc(g.name)} 보기</a>` : '')}
</section>
${sibs.length ? `<section class="block" aria-labelledby="h-sib">
<h2 id="h-sib">이름이 비슷한 다른 판</h2>
<p class="how">AI 답변에는 이름이 비슷한 다른 판이 함께 나옵니다. 판마다 인원이 다르니 상자 이름을 끝까지 읽으세요.</p>
<ul class="rows">${sibs.map((s) => `<li>${gameLink(s)}<span>${s.box ? `상자 ${label(s.box)}` : s.said[0] ? `AI 답변 ${label(s.said[0])}` : '인원 확인 못 함'}</span></li>`).join('')}</ul>
</section>` : ''}
${perQ.length ? `<section class="block" aria-labelledby="h-q">
<h2 id="h-q">어떤 질문에 나왔나</h2>
<ul class="rows">${perQ.map(({ q, n }) => `<li><a href="${url(`q/${q.slug}/`)}">${esc(q.text)}</a><span>답변 ${n}편</span></li>`).join('')}</ul>
</section>` : ''}
${range ? `<nav class="ns" aria-label="이 게임을 할 수 있는 인원">${Array.from({ length: 10 }, (_, k) => k + 1).filter((n) => fits(range, n)).map((n) => `<a href="${url(`n/${n}/`)}">${n}명이 하는 게임</a>`).join('')}</nav>` : ''}`,
  });
  ogs.push({ name: `g${i}`, big: g.name, line1: b ? `상자 ${label(b)} · 만 ${b.age}세부터 · ${minutes(b.minutes)}` : top ? `AI 답변 ${label(top)}` : '인원 확인 못 함', line2: `AI 답변 ${total}편 중 ${g.named}편에 나옴`, range });
});

// ---------- 게임 전체 ----------
pages.push({
  path: 'games/', og: 'games',
  title: `AI 답변에 나온 보드게임 ${games.length}개의 인원 — ${NAME}`,
  desc: `AI 답변 ${total}편에 나온 보드게임 ${games.length}개의 상자 인원과 AI가 말한 인원을 한 표로 봅니다. 상자 인원을 확인한 게임 ${boxed.length}개. 출처: GenRank.com`,
  body: `<h1>AI 답변에 나온 보드게임 ${games.length}개, 몇 명이 하나</h1>
<p class="intro">GenRank.com이 AI 서비스들에 물은 보드게임 질문 ${data.questions.length}개의 답변 ${total}편에 나온 게임 가운데 이 서비스가 이름을 등록해 둔 ${games.length}개입니다. 채운 자리가 상자에 적힌 인원(점선은 상자를 확인하지 못해 AI 답변에 적힌 인원)이고, AI 답변에 많이 나온 순서입니다.</p>
<ul class="games all">${games.map((g) => `<li>
<a class="name" href="${url(`game/${g.slug}/`)}">${esc(g.name)}</a>${seats(g.box || g.said[0], null, g.box ? '' : 'said')}
<span class="facts">${g.box ? `상자 ${label(g.box)} · 만 ${g.box.age}세부터 · ${minutes(g.box.minutes)}` : g.said[0] ? `상자 확인 못 함 · AI 답변 ${g.said[0].n}편이 ${label(g.said[0])}이라고 함` : '상자 확인 못 함 · AI 답변에도 인원 없음'}</span><span class="by">${g.entity ? `<a href="${GR}/e/${encodeURIComponent(g.entity)}">GenRank.com</a> ` : ''}AI 답변 ${g.named}편에 나옴</span>
</li>`).join('')}</ul>
${src(' · 몇 편에 나왔는지는 이 서비스가 답변 원문에서 이름을 찾아 센 값입니다')}`,
});
ogs.push({ name: 'games', big: `AI 답변에 나온 보드게임 ${games.length}개`, line1: '상자에 적힌 인원과 AI가 말한 인원', line2: `상자 인원을 확인한 게임 ${boxed.length}개`, range: { min: 2, max: 4 } });

// ---------- 질문 화면 ----------
for (const q of data.questions) {
  const rows = ok.filter((a) => a.q === q.slug);
  const cl = allClaims.filter((c) => c.q === q.slug);
  const top = games.map((g) => ({ g, n: rows.filter((a) => a.names.includes(g.name)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n);
  pages.push({
    path: `q/${q.slug}/`, og: 'found',
    title: `“${q.text}”에 AI가 꼽은 보드게임과 인원 — ${NAME}`,
    desc: `“${q.text}” 질문의 AI 답변 ${rows.length}편에 나온 보드게임 ${top.length}개와, 그 가운데 인원을 적은 문장 ${cl.length}개를 상자 인원과 맞대어 봤습니다. 출처: GenRank.com`,
    body: `<h1>“${esc(q.text)}”</h1>
<p class="intro">이 질문에 AI 서비스들이 한 답변 ${rows.length}편에서, 이 서비스가 이름을 알아본 보드게임은 ${top.length}개이고 게임 옆에 인원을 적은 답은 ${rows.filter((a) => a.claims.length).length}편입니다.</p>
${src(` · <a href="${GR}/q/${q.slug}">GenRank.com에서 이 질문 보기</a>`)}
<section class="block" aria-labelledby="h-g">
<h2 id="h-g">이 질문에 나온 게임</h2>
<ul class="rows">${top.slice(0, 20).map(({ g, n }) => `<li>${gameLink(g)}<span>${g.box ? `상자 ${label(g.box)}` : '상자 확인 못 함'} · 답변 ${n}편</span></li>`).join('')}</ul>
</section>
${cl.length ? `<section class="block" aria-labelledby="h-s">
<h2 id="h-s">인원을 적은 문장</h2>
${more(cl.map((c) => quoteRows([c], bySlug[c.game]?.box)[0].replace('<q>', `<b class="g">${esc(c.game)}</b> <q>`)), 6, '문장')}
</section>` : ''}`,
  });
}

// ---------- 찾은 사실 ----------
const svcRows = [...new Set(ok.map((a) => service(a.model)))].map((s) => {
  const rows = ok.filter((a) => service(a.model) === s);
  return { s, n: rows.length, said: rows.filter((a) => a.claims.length).length, off: wrong.filter((c) => service(c.model) === s).length };
}).sort((a, b) => b.said - a.said);
pages.push({
  path: 'found/', og: 'found',
  title: `AI는 보드게임을 권하며 몇 명이 하는지 말할까 — 답변 ${total}편에서 찾은 사실`,
  desc: `아이·가족 보드게임 질문 ${data.questions.length}개의 AI 답변 ${total}편 가운데 ${noCount}편에는 인원 표기가 없었습니다. 가장 많이 권한 게임 10개 중 ${small.length}개는 상자 인원이 4명까지였고, 인원을 적은 문장 ${onBoxed.length}개 중 상자와 다른 것은 ${wrong.length}개였습니다. 출처: GenRank.com`,
  body: `<h1>AI 답변 ${total}편 중 ${noCount}편은 몇 명이 하는 게임인지 적지 않았습니다</h1>
<p class="intro">GenRank.com이 ${period} 동안 AI 서비스들에 물은, 아이·가족 보드게임을 주로 다룬 질문 ${data.questions.length}개의 답변 ${total}편을 받아, 인원을 적었는지 세고 한국어판 상자 인원과 맞대어 봤습니다. 아래 숫자는 GenRank.com이 낸 결과가 아니라 이 서비스가 센 값입니다.</p>
<ul class="facts-list">
<li><b class="num">${noCount}</b><span>편. “2~4명”, “4인용” 같은 인원 표기가 글 어디에도 없는 답입니다(${total}편의 ${Math.round(noCount / total * 100)}%). 인원 표기가 있는 답은 ${anySaid}편이고, 그 가운데 게임 이름 옆에 붙여 적어 이 서비스가 셀 수 있었던 답은 ${withSaid}편입니다.</span></li>
<li><b class="num">${small.length}</b><span>개. AI 답변에 가장 많이 나온 게임 10개 가운데 상자 인원이 4명까지인 게임입니다(${small.map((g) => esc(g.name)).join(', ')}). 다섯 명이 모이면 이 게임들은 한 판에 못 합니다.</span></li>
<li><b class="num">${yesCount(7)}</b><span>개. 상자 인원을 확인한 게임 ${boxed.length}개 가운데 일곱 명이 한 판에 할 수 있는 게임입니다. 네 명일 때 ${yesCount(4)}개, 다섯 명일 때 ${yesCount(5)}개에서 줄어든 수입니다.</span></li>
<li><b class="num">${wrong.length}</b><span>개. 상자 인원을 확인한 게임에 대해 AI가 적은 인원 문장 ${onBoxed.length}개 가운데 상자와 다른 것입니다(한 답에 게임을 여럿 적기도 해서 문장 수는 답 ${withSaid}편보다 많습니다). 인원을 적었을 때는 대체로 맞았습니다. 다른 문장은 아래에 전부 실었습니다.</span></li>
<li><b class="num">${editions.length}</b><span>개. 이름이 비슷한 다른 판과 인원이 다른 게임입니다. 예를 들면 ${editions.slice(0, 3).map((g) => { const s = g.sibs.map((x) => bySlug[x]).find((x) => x?.box && label(x.box) !== label(g.box)); return `${esc(josa(g.name, '은', '는'))} ${label(g.box)}, ${esc(josa(s.name, '은', '는'))} ${label(s.box)}`; }).join('. ')}. 전체는 아래 표에 있습니다.</span></li>
</ul>
<section class="block" aria-labelledby="h-off">
<h2 id="h-off">상자와 다르게 말한 문장 ${wrong.length}개</h2>
${more(wrong.map((c) => quoteRows([c], bySlug[c.game].box)[0].replace('<q>', `${gameLink(bySlug[c.game])} <q>`)), 12, '문장')}
${src()}
</section>
<section class="block" aria-labelledby="h-ed">
<h2 id="h-ed">이름이 비슷한데 인원이 다른 판</h2>
<div class="scroll"><table><thead><tr><th scope="col">게임</th><th scope="col">상자 인원</th><th scope="col">비슷한 이름의 다른 판</th></tr></thead>
<tbody>${editions.map((g) => `<tr><th scope="row">${gameLink(g)}</th><td>${label(g.box)}</td><td>${g.sibs.map((s) => bySlug[s]).filter((s) => s?.box).map((s) => `${gameLink(s)} ${label(s.box)}`).join(', ')}</td></tr>`).join('')}</tbody></table></div>
<p class="src">상자 인원 출처: 코리아보드게임즈 상품 페이지의 상품 주요 정보 · ${esc(boxed[0].box.checked)} 확인 · 게임 이름을 누르면 상품 페이지 링크가 있습니다</p>
</section>
<section class="block" aria-labelledby="h-svc">
<h2 id="h-svc">AI 서비스마다</h2>
<div class="scroll"><table><thead><tr><th scope="col">AI 서비스</th><th scope="col">답변</th><th scope="col">게임 옆에 인원을 적은 답</th><th scope="col">상자와 다른 문장</th></tr></thead>
<tbody>${svcRows.map((r) => `<tr><th scope="row">${esc(r.s)}</th><td>${r.n}편</td><td>${r.said}편</td><td>${r.off}개</td></tr>`).join('')}
<tr class="sum"><th scope="row">합계</th><td>${total}편</td><td>${withSaid}편</td><td>${wrong.length}개</td></tr></tbody></table></div>
${src()}
</section>
<section class="block" aria-labelledby="h-qs">
<h2 id="h-qs">질문마다</h2>
<ul class="rows">${data.questions.map((q) => `<li><a href="${url(`q/${q.slug}/`)}">${esc(q.text)}</a><span>답변 ${ok.filter((a) => a.q === q.slug).length}편 · 게임 옆에 인원을 적은 답 ${ok.filter((a) => a.q === q.slug && a.claims.length).length}편</span></li>`).join('')}</ul>
</section>
<section class="block prose" aria-labelledby="h-how">
<h2 id="h-how">문장을 고르는 규칙</h2>
<p>답변은 GenRank.com API의 <code>/questions/{slug}/results</code>로 받았고, 화면에는 그 가운데 고른 문장만 보여 줍니다. 숫자는 지어내지 않고 정해 둔 규칙으로 문장을 골라 셉니다. 규칙과 시험은 <a href="${REPO}/blob/main/src/extract.mjs">저장소의 extract.mjs</a>에 있습니다.</p>
<ul>
<li>인원: “2~6명”, “2-4 players”, “최대 10명”, “3명 이상”, “2인용” 같은 표기. “4명 이상이면 우노”, “2~4인 가족”, “3~6명이 할 때 가장 재미있다”처럼 조건이나 권장을 말한 것은 뺍니다.</li>
<li>게임에 붙이기: 같은 줄에서 인원 바로 앞에 나온 게임에 붙입니다. 표는 게임 이름만 든 칸이 하나인 행만 씁니다. 게임 제목 아래의 “인원: 2~4명” 같은 줄은 그 제목의 게임에 붙이고, 모르는 게임 제목이 나오면 연결을 끊습니다.</li>
<li>“우노, 달무티, 도블을 추천해요. 모두 2~8명”처럼 여러 게임을 묶어 말한 문장은 버립니다.</li>
<li>판 가리기: “할리갈리 딜럭스”, “스플렌더 대결”처럼 이름 뒤에 다른 말이 붙으면 다른 게임으로 봅니다. 등록하지 않은 판은 어느 게임에도 붙이지 않습니다.</li>
</ul>
<p>잘못 붙이는 것보다 놓치는 쪽을 택한 규칙이라, 인원을 적었는데 세지 못한 답이 있습니다. 이름을 등록해 둔 게임은 ${catalog.games.length}개이고 그 밖의 게임은 세지 않았습니다. 잘못 붙은 문장을 보시면 <a href="${REPO}/issues">저장소에 알려 주세요</a>.</p>
</section>`,
});
ogs.push({ name: 'found', big: `AI 답변 ${total}편 중 ${noCount}편은 인원이 없습니다`, line1: `가장 많이 권한 게임 10개 중 ${small.length}개는 4명까지`, line2: '상자에 적힌 인원과 맞대어 봤습니다', range: { min: 2, max: 4 }, n: 5 });

// ---------- 쓰기 ----------
const dist = new URL('dist/', root);
rmSync(dist, { recursive: true, force: true });
const out = (path, content) => {
  const f = new URL(path, dist);
  mkdirSync(new URL('./', f), { recursive: true });
  writeFileSync(f, content);
};
for (const p of pages) out(`${p.path}index.html`, page(p));
out('404.html', page({
  path: '404.html', og: 'index', title: `없는 화면입니다 — ${NAME}`, desc: '찾는 화면이 없습니다. 게임 전체 목록에서 다시 고르거나 첫 화면에서 인원을 세어 보세요. 출처: GenRank.com',
  body: `<h1>이 주소에는 화면이 없습니다</h1><p class="intro">게임 이름이 바뀌었거나 주소가 잘못됐습니다. <a href="${url('games/')}">게임 전체</a>에서 다시 고르거나 <a href="${url()}">첫 화면</a>에서 인원을 세어 보세요.</p>`,
}).replace('<link rel="canonical"', '<meta name="robots" content="noindex"><link rel="canonical"'));

cpSync(new URL('src/style.css', root), new URL('style.css', dist));
mkdirSync(new URL('js/', dist), { recursive: true });
cpSync(new URL('src/render.mjs', root), new URL('js/render.mjs', dist));
// 화면과 서로 다른 판의 스크립트·자료가 섞이지 않게, 불러오는 주소에 판 번호를 붙인다
out('js/app.js', read('src/app.js').replace("'./render.mjs'", `'./render.mjs?v=${VERSION}'`).replace("'./data.mjs'", `'./data.mjs?v=${VERSION}'`));
out('js/data.mjs', `export default ${JSON.stringify(lite)};\n`);
cpSync(new URL('src/fonts/', root), new URL('fonts/', dist), { recursive: true });
cpSync(new URL('licenses/', root), new URL('licenses/', dist), { recursive: true }); // 글꼴을 함께 내보내므로 라이선스 전문도 함께 둔다
out('icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0b5a43"/><circle cx="20" cy="32" r="9" fill="#fff"/><circle cx="44" cy="32" r="7" fill="none" stroke="#fff" stroke-width="4"/></svg>`);
out('manifest.webmanifest', JSON.stringify({
  name: NAME, short_name: NAME, lang: 'ko', start_url: BASE, scope: BASE, display: 'standalone',
  background_color: '#ffffff', theme_color: '#ffffff', description: '손가락을 올린 만큼, 같이 할 수 있는 보드게임',
  icons: [{ src: `${BASE}icon.svg`, sizes: 'any', type: 'image/svg+xml' }],
}));
out('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${abs('sitemap.xml')}\n`);
out('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `<url><loc>${abs(p.path)}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
// 한 번 열면 전파 없이도 세고 거를 수 있게, 화면을 움직이는 파일을 모두 미리 저장한다
const shell = ['', 'games/', 'found/', `style.css?v=${VERSION}`, `js/app.js?v=${VERSION}`, `js/render.mjs?v=${VERSION}`, `js/data.mjs?v=${VERSION}`, 'fonts/barlow-condensed-600-latin.woff2'].map((p) => BASE + p);
out('sw.js', read('src/sw.js').replace('__VERSION__', VERSION).replace('__BASE__', BASE).replace('__SHELL__', JSON.stringify(shell)));
out('.nojekyll', '');

// 공유 그림(og:image) 1200x630. 자리 열 개에 인원을 채워 그린다.
const fontFiles = ['assets/Pretendard-SemiBold.otf', 'assets/Pretendard-Regular.otf'].map((f) => decodeURIComponent(new URL(f, root).pathname));
for (const o of ogs) {
  const size = o.big.length > 13 ? 64 : o.big.length > 9 ? 84 : 112;
  const dots = Array.from({ length: 10 }, (_, i) => {
    const k = i + 1, cx = 118 + i * 72, on = o.range && fits(o.range, k);
    return `<circle cx="${cx}" cy="456" r="24" fill="${on ? '#14171a' : 'none'}" stroke="${on ? '#14171a' : '#cfd4d9'}" stroke-width="3"/>${k === o.n ? `<circle cx="${cx}" cy="456" r="34" fill="none" stroke="#0b5a43" stroke-width="7"/>` : ''}`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="#fff"/>
<text x="90" y="${size === 112 ? 190 : 160}" font-family="Pretendard" font-weight="600" font-size="${size}" fill="#14171a">${esc(o.big)}</text>
<text x="90" y="270" font-family="Pretendard" font-weight="400" font-size="42" fill="#14171a">${esc(o.line1)}</text>
<text x="90" y="328" font-family="Pretendard" font-weight="400" font-size="42" fill="#0b5a43">${esc(o.line2)}</text>
${dots}
<path d="M90 530H1110" stroke="#14171a" stroke-width="2"/>
<text x="90" y="585" font-family="Pretendard" font-weight="600" font-size="30" fill="#14171a">${NAME}</text>
<text x="1110" y="585" text-anchor="end" font-family="Pretendard" font-weight="400" font-size="26" fill="#4a5057">출처: GenRank.com · ${weekLabel(lastWeek)} 측정</text>
</svg>`;
  out(`og/${o.name}.png`, new Resvg(svg, { font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Pretendard' } }).render().asPng());
}

console.log(`dist: 화면 ${pages.length + 1}개, 공유 그림 ${ogs.length}개, 측정 주 ${lastWeek}, 게임 ${games.length}개(상자 확인 ${boxed.length}개), 인원 문장 ${allClaims.length}개(상자와 다름 ${wrong.length}개)`);
