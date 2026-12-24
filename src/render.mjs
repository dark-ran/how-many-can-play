// 인원 n에 맞는 결과를 HTML로 그린다. 빌드(첫 HTML)와 브라우저(손가락 수가 바뀔 때)가 같은 코드를 쓴다.
// games: [{ name, slug, box:{min,max,age,minutes}|null, named, said:[{min,max,n}], sibs:[name] }]

export const MAX_N = 12;
export const fits = (c, n) => (c.min ?? 1) <= n && n <= (c.max ?? 99);
export const label = (c) => c.min === c.max ? `${c.min}명` : c.min == null ? `최대 ${c.max}명` : c.max == null ? `${c.min}명 이상` : `${c.min}~${c.max}명`;
export const minutes = (m) => m[0] === m[1] ? `${m[0]}분` : `${m[0]}~${m[1]}분`;
// 받침에 따라 조사를 고른다: josa('우노', '은', '는') → '우노는'. 숫자·영문으로 끝나면 읽는 소리로 본다.
const BATCHIM = { 0: 1, 1: 1, 3: 1, 6: 1, 7: 1, 8: 1, l: 1, m: 1, n: 1, L: 1, M: 1, N: 1 };
export const josa = (w, yes, no) => { const c = w.charCodeAt(w.length - 1); return w + ((c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : BATCHIM[w.at(-1)]) ? yes : no); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 자리 열 개. 채운 자리가 그 게임을 할 수 있는 인원이고, 고리가 지금 모인 인원이다.
export function seats(range, n, cls = '') {
  let s = '';
  for (let i = 1; i <= 10; i++) s += `<i class="${range && fits(range, i) ? 'on' : ''}${i === n ? ' me' : ''}"></i>`;
  return `<span class="seats ${cls}" aria-hidden="true">${s}</span>`;
}

// AI가 n명을 두고 뭐라고 했나: 된다(true), 안 된다(false), 말하지 않았다(null).
// "4명 이상"은 위쪽 끝을, "최대 8명"은 아래쪽 끝을 말하지 않은 것이므로 말하지 않은 쪽은 판단하지 않는다.
export function says(c, n, box) {
  if (c.min != null && c.max != null) return fits(c, n);
  if (c.max == null) return n < c.min ? false : null;
  return n > c.max ? false : n >= box.min ? true : null;
}

export function split(games, n) {
  const byName = Object.fromEntries(games.map((g) => [g.name, g]));
  const top = (g) => g.said[0]; // 가장 많은 답이 말한 인원
  const yes = [], near = [], ai = [];
  for (const g of games) {
    if (!g.box) { if (g.said.length && top(g).max != null && fits(top(g), n)) ai.push(g); continue; } // "2명 이상"처럼 위쪽 끝이 없는 말로는 된다고 하지 않는다
    const sibs = g.sibs.map((s) => byName[s]).filter((s) => s.box);
    const differ = g.said.filter((c) => { const s = says(c, n, g.box); return s != null && s !== fits(g.box, n); }); // n명을 두고 상자와 다르게 말한 답
    if (fits(g.box, n)) yes.push({ g, differ, others: sibs.filter((s) => !fits(s.box, n)) });
    else {
      const instead = sibs.filter((s) => fits(s.box, n));
      if (differ.length || instead.length) near.push({ g, differ, instead });
    }
  }
  const order = (a, b) => (b.g || b).named - (a.g || a).named;
  return { yes: yes.sort(order), near: near.sort(order), ai: ai.sort(order) };
}

const facts = (b) => `상자 ${label(b)} · 만 ${b.age}세부터 · ${minutes(b.minutes)}`;
const own = (g) => `<label class="own"><input type="checkbox" data-own="${esc(g.name)}"><span>집에 있음</span></label>`;
const link = (g, base) => `<a class="name" href="${base}game/${encodeURIComponent(g.slug)}/">${esc(g.name)}</a>`;
const count = (list) => list.reduce((s, c) => s + c.n, 0);
const by = (g) => `<span class="by">${g.gr ? `<a href="${esc(g.gr)}">GenRank.com</a> ` : ''}AI 답변 ${g.named}편에 나옴</span>`;

export function result(games, n, base, total) {
  const { yes, near, ai } = split(games, n);
  const row = ({ g, differ, others }) => `<li class="y" data-game="${esc(g.name)}">
${link(g, base)}${seats(g.box, n)}
<span class="facts">${facts(g.box)}</span>${by(g)}
${differ.length ? `<span class="warn">AI 답변 ${count(differ)}편은 ${differ.map(label).join(', ')}이라고 했지만 상자는 ${label(g.box)}이라 ${n}명이 됩니다.</span>` : ''}${others.length ? `<span class="warn">이름이 비슷한 ${others.map((s) => `${esc(s.name)}(${label(s.box)})`).join(', ')}${josa(others.at(-1).name, '은', '는').slice(others.at(-1).name.length)} ${n}명이 안 됩니다. 상자에 적힌 이름을 확인하세요.</span>` : ''}
${own(g)}</li>`;
  const nearRow = ({ g, differ, instead }) => `<li data-game="${esc(g.name)}">
${link(g, base)}${seats(g.box, n, 'out')}
<span class="facts">상자 ${label(g.box)} · ${n}명은 안 됩니다</span>
${instead.length ? `<span class="warn">이름이 비슷한 ${instead.map((s) => `<a href="${base}game/${encodeURIComponent(s.slug)}/">${esc(s.name)}</a>(${label(s.box)})`).join(', ')}${josa(instead.at(-1).name, '은', '는').slice(instead.at(-1).name.length)} ${n}명이 됩니다.</span>` : ''}${differ.length ? `<span class="warn">AI 답변 ${count(differ)}편은 ${differ.map(label).join(', ')}이라고 했지만 상자는 ${label(g.box)}입니다.</span>` : ''}
</li>`;
  const aiRow = (g) => `<li class="a" data-game="${esc(g.name)}">
${link(g, base)}${seats(g.said[0], n, 'said')}
<span class="facts">AI 답변 ${g.said[0].n}편이 ${label(g.said[0])}이라고 했습니다</span>${by(g)}
${own(g)}</li>`;
  const a = Math.ceil(n / 2), b = n - a;
  const SHOW = 8;
  const list = (rows) => rows.length <= SHOW ? `<ul class="games">${rows.join('')}</ul>`
    : `<ul class="games">${rows.slice(0, SHOW).join('')}</ul><details class="more"><summary>${rows.length - SHOW}개 더 보기</summary><ul class="games">${rows.slice(SHOW).join('')}</ul></details>`;
  return `<h2 id="h-yes" tabindex="-1"><b class="num">${n}</b>명이 할 수 있는 게임 <b class="num">${yes.length}</b>개</h2>
<p class="how">아이·가족 보드게임을 주로 물은 AI 답변 ${total}편에 나온 게임 가운데 한국어판 상자 인원에 ${n}명이 들어가는 게임입니다. 답변에 많이 나온 순서입니다. 줄 끝의 점 열 개는 1~10명이고, 까만 점이 그 게임을 할 수 있는 인원, 초록 고리가 지금 인원입니다.${n > 10 ? ' 점은 10명까지만 그립니다.' : ''}</p>
${yes.length > 1 ? '<button type="button" id="choose">하나 골라 주기</button>' : ''}
${yes.length ? list(yes.map(row)) : `<p class="none">상자 인원에 ${n}명이 들어가는 게임을 찾지 못했습니다.</p>`}
${yes.length < 3 && n >= 4 ? `<p class="halve">두 판으로 나눠 앉으면 <a href="${base}n/${a}/">${a}명이 하는 게임</a>${a !== b ? `과 <a href="${base}n/${b}/">${b}명이 하는 게임</a>` : ''}을 할 수 있습니다.</p>` : ''}
${near.length ? `<section class="grp"><h3>${n}명은 안 되지만 헷갈리기 쉬운 게임</h3>\n${list(near.map(nearRow))}</section>` : ''}
${ai.length ? `<section class="grp"><h3>상자는 확인하지 못했고 AI 답변에는 ${n}명도 된다고 나온 게임</h3>
<p class="how">코리아보드게임즈 상품 페이지에서 인원을 찾지 못한 게임입니다. 아래 인원과 점선 동그라미는 AI 답변에 적힌 것이니 상자 옆면을 직접 보세요.</p>
${list(ai.map(aiRow))}</section>` : ''}`;
}

// 세는 판 안에 바로 보이는 한 줄: 그 인원이 되는 게임 가운데 AI 답변에 가장 많이 나온 셋
export const tops = (games, n) => { const y = split(games, n).yes; return y.length ? `${y.slice(0, 3).map(({ g }) => g.name).join(' · ')}${y.length > 3 ? ` 등 ${y.length}개` : ''}` : '상자 인원이 맞는 게임 없음'; };
export const title = (n) => `${n}명이 할 수 있는 보드게임`;
export const shareText = (games, n) => {
  const names = split(games, n).yes.slice(0, 6).map(({ g }) => g.name);
  return names.length ? `${n}명이 한 판에 할 수 있는 보드게임: ${names.join(', ')}` : `${n}명이 한 판에 할 수 있는 보드게임은 찾지 못했습니다`;
};
