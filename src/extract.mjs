// AI 답변 원문에서 "게임 이름 옆에 적힌 인원"을 뽑는다. 빌드와 시험이 함께 쓴다.
// 규칙으로 고르는 것이라 놓치는 문장이 있다. 잘못 붙이는 것보다 놓치는 쪽을 택했고,
// 고른 문장은 그대로 함께 남겨 화면에서 보여 준다.

const SEP = '(?:[~\\-–—∼〜·]|에서|부터|이상,?)\\s*(?:최대\\s*)?';
const RANGE = new RegExp(`(?:최소\\s*)?(\\d{1,2})\\s*(?:명|인)?\\s*${SEP}(\\d{1,2})\\s*(?:명|인|players|people)(?!분)`, 'gi');
const MAX = /최대\s*(\d{1,2})\s*(?:명|인)(?!분)/g;
const MIN = /(\d{1,2})\s*(?:명|인)\s*(?:이상|부터)/g;
const ONLY = /(\d{1,2})\s*(?:인용|인\s*전용|명\s*전용)/g;
// "4명 이상이면 우노", "2~4인 가족", "3~6명이 할 때 가장" 같은 말은 상자 인원이 아니다
const NOT_CAPACITY = /려면|라면|이면|다면|모였|모이|모일|때|자주|파티|가족|맞대결|베스트|추천|적합|이서|버전|좋|맞/;
// 한 줄이 여러 게임을 묶어 말할 때
const GROUP = /모두|대부분|각각|세 제품|일부|선택할 수|추천해요|추천합니다|추천드/;
const LIST = /[,·、/]|[와과및랑나]\s|그리고/;
// 이름 뒤에 붙으면 다른 판이다. 따로 등록한 판(할리갈리 딜럭스 등)은 긴 이름이 먼저 맞는다.
const OTHER_EDITION = /^\s*(딜럭스|디럭스|듀오|듀얼|대결|주니어|키즈|미니|포켓몬|동물원|익스트림|플립|트래블|플러스|확장|3D|엑스트라|XL|해리포터|디즈니|스페셜|에디션|포켓)/;
const LABEL = /인원|연령|나이|시간|특징|가격|추천|장점|단점|효과|난이도|스펙|포인트|이유|구성|장르|방식|규칙|대상|팁|참고|링크|구매/;
const B = '\u0001'; // 굵은 글씨 자리 표시

const latin = (s) => /^[\x20-\x7e]+$/.test(s);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function matcher(games) {
  return games.flatMap((g) => g.aliases.map((a) => ({ name: g.name, alias: a })))
    .sort((a, b) => b.alias.length - a.alias.length)
    .map(({ name, alias }) => ({ name, re: new RegExp(latin(alias) ? `\\b${esc(alias)}(?![a-z])` : esc(alias).replace(/ /g, '\\s*'), 'gi') }));
}

// 줄 안의 게임 이름. 긴 이름 먼저, 다른 판으로 보이면 name을 null로 둔다.
export function gamesIn(line, m) {
  const found = [];
  for (const { name, re } of m) {
    for (const hit of line.matchAll(re)) {
      const at = hit.index, end = at + hit[0].length;
      if (found.some((f) => at < f.end && end > f.at)) continue;
      found.push({ name: OTHER_EDITION.test(line.slice(end).replaceAll(B, '')) ? null : name, at, end });
    }
  }
  return found.sort((a, b) => a.at - b.at);
}

// ok가 false면 인원처럼 생겼지만 상자 인원을 말한 것이 아닌 표기다 (조건·권장)
export function spans(line) {
  const out = [], taken = [];
  const add = (hit, min, max) => {
    const at = hit.index, end = at + hit[0].length;
    if (taken.some(([a, b]) => at < b && end > a)) return;
    if ((min ?? 1) < 1 || (max ?? 20) > 20 || (min ?? 1) > (max ?? 20)) return;
    taken.push([at, end]);
    out.push({ min, max, at, end, ok: !NOT_CAPACITY.test(line.slice(end, end + 14)) });
  };
  for (const h of line.matchAll(RANGE)) add(h, +h[1], +h[2]);
  for (const h of line.matchAll(ONLY)) add(h, +h[1], +h[1]);
  for (const h of line.matchAll(MAX)) add(h, null, +h[1]);
  // "10명 이상까지"는 위쪽 끝을 말한 것이다
  for (const h of line.matchAll(MIN)) /^\s*까지/.test(line.slice(h.index + h[0].length)) ? add(h, null, +h[1]) : add(h, +h[1], null);
  return out.sort((a, b) => a.at - b.at);
}

export const players = (line) => spans(line).filter((p) => p.ok);

export const fits = (c, n) => (c.min ?? 1) <= n && n <= (c.max ?? 99);
export const label = (c) => c.min === c.max ? `${c.min}명` : c.min == null ? `최대 ${c.max}명` : c.max == null ? `${c.min}명 이상` : `${c.min}~${c.max}명`;

const mark = (l) => l.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, '').replace(/\*\*/g, B).replace(/[*_`#>|\\]+/g, ' ').replace(/\s+/g, ' ').trim();
const plain = (l) => l.replaceAll(B, ' ').replace(/\s+/g, ' ').trim();
const newSubject = (s) => new RegExp(`${B}[^${B}\\d]{2,30}${B}`).test(s); // 숫자 없는 굵은 글씨는 새 이름으로 본다
const lead = (l) => plain(l).replace(/^[-•]\s*/, '');
const isAttr = (l) => { const m = lead(l).match(/^([^:：]{1,16})[:：]/); return !!m && LABEL.test(m[1]); };
const isTitle = (l) => { const m = lead(l).match(/^([^:：—–(]{1,24}?)\s*(?:[:：—–(]|\s-\s|$)/); return !!m && !/\d/.test(m[1]) && !LABEL.test(m[1]); };
const onlyName = (l, here) => { let s = l; for (const g of [...here].reverse()) s = s.slice(0, g.at) + s.slice(g.end); return s.replace(new RegExp(`[\\s\\d.()!:,·${B}–—-]`, 'g'), '').length <= 2; };

// 답변 한 편에서 { game, min, max, quote } 목록을 돌려준다. 같은 게임·같은 범위는 한 번만.
export function claims(text, m) {
  const out = new Map();
  const put = (game, p, line) => {
    const q = plain(line), key = `${game} ${p.min} ${p.max}`;
    if (!out.has(key)) out.set(key, { game, min: p.min, max: p.max, quote: q.length > 200 ? '…' + plain(line.slice(Math.max(0, p.at - 110), p.end + 70)) + '…' : q });
  };
  let current = null, since = 0;
  for (const raw of text.split('\n')) {
    if (!raw.trim() || /^\s*\[\d+\]/.test(raw)) continue; // 빈 줄, 출처 목록 줄
    if (/^\s*\|/.test(raw)) { // 표의 한 행: 게임 이름만 든 칸이 하나일 때 그 행의 첫 인원
      current = null;
      const cells = raw.split('|').map(mark).filter(Boolean).map((c) => ({ c, here: gamesIn(c, m) }));
      const named = cells.filter((x) => x.here.length);
      const names = new Set(named.flatMap((x) => x.here.map((g) => g.name)));
      if (named.length !== 1 || names.size !== 1 || names.has(null) || !onlyName(named[0].c, named[0].here)) continue;
      for (const { c } of cells) { const p = players(c)[0]; if (p) { put([...names][0], p, cells.map((x) => x.c).join(' | ')); break; } }
      continue;
    }
    const line = mark(raw), indent = raw.search(/\S/), item = /^\s*([-•*]|\d+[.)])\s/.test(raw);
    if (/[?？]|알려\s*주/.test(line)) continue; // 되묻는 문장의 인원은 게임 정보가 아니다
    const attr = isAttr(line);
    const here = attr ? [] : gamesIn(line, m);
    if (here.length) {
      const names = new Set(here.map((g) => g.name));
      // "- 할리갈리 딜럭스: 기존 할리갈리에…"처럼 이름으로 시작하는 줄은 그 이름이 주어다
      const head = /^[-•\s\d.)]*$/.test(line.slice(0, here[0].at).replaceAll(B, '')) && here[0];
      const subject = head && (names.size === 1 || /^[\s)(!]*([:：—–]|\s-\s)/.test(line.slice(here.findLast((g) => g.name === head.name && g.at - head.end < 30).end).replaceAll(B, '')));
      current = (subject || names.size === 1) && here[0].name ? { name: here[0].name, title: onlyName(line, here), indent, item } : null;
      since = 0;
      const used = new Set();
      for (const p of spans(line)) {
        const i = subject ? 0 : here.findLastIndex((g) => g.at < p.at), g = here[i];
        if (!g?.name || g.at > p.at || used.has(g.name)) continue;
        used.add(g.name); // 게임마다 그 줄에서 처음 나온 인원만
        const gap = line.slice(g.end, p.at), prev = here[i - 1];
        if (!p.ok || gap.length > (subject ? 120 : 70) || GROUP.test(gap) || newSubject(gap)) continue;
        if (prev && prev.name !== g.name) { const between = line.slice(prev.end, g.at); if (between.length <= 40 && LIST.test(between) && !spans(between).length) continue; }
        put(g.name, p, line);
      }
      continue;
    }
    // 모르는 게임의 제목 줄을 만나면 앞 게임과의 연결을 끊는다
    const sibling = current && item && current.item && indent <= current.indent;
    if (/^\s*(#|-{3,}\s*$|\*{3,}\s*$|\d+[.)]\s)/.test(raw) || /^\s*\*\*[^*]+\*\*\s*$/.test(raw) || sibling || (!attr && isTitle(line))) { current = null; continue; }
    if (!current || ++since > 6) continue;
    const p = spans(line)[0];
    if (!p?.ok || newSubject(line.slice(0, p.at)) || GROUP.test(line.slice(0, p.at))) continue;
    // 게임 제목 아래의 "인원: 2~4명" 같은 항목 줄, 또는 제목만 있던 줄 바로 아래 설명 문단
    if (attr || (current.title && since <= 4 && !/^\s*[-•*]\s/.test(raw))) put(current.name, p, line);
  }
  return [...out.values()];
}

// 답변이 이름을 든 게임 (인원을 말했는지와 무관)
export const mentioned = (text, m) => [...new Set(gamesIn(mark(text.replace(/\n/g, ' ')), m).map((g) => g.name).filter(Boolean))];

// GenRank.com 엔티티 이름이 등록한 게임 하나만을 가리키면 그 게임 이름 ("Ubongo 3D"는 우봉고가 아니다)
export const exactGame = (name, m) => { const here = gamesIn(name, m); return here.length && new Set(here.map((g) => g.name)).size === 1 && here[0].name && onlyName(name, here) ? here[0].name : null; };
