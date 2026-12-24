// 만든 dist/를 검사한다. `npm run build` 뒤에 돌린다(CI는 test → build 순서라 dist가 없으면 건너뛴다).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';

const dist = new URL('../dist/', import.meta.url);
const walk = (dir) => readdirSync(dir).flatMap((f) => { const u = new URL(f + (statSync(new URL(f, dir)).isDirectory() ? '/' : ''), dir); return u.pathname.endsWith('/') ? walk(u) : [u]; });
const skip = !existsSync(dist) && 'dist가 없습니다';
const files = skip ? [] : walk(dist);
const html = files.filter((f) => f.pathname.endsWith('.html')).map((f) => ({ f: decodeURIComponent(f.pathname.split('/dist/')[1]), t: readFileSync(f, 'utf8') }));
const data = JSON.parse(readFileSync(new URL('../data/genrank.json', import.meta.url), 'utf8'));

test('화면마다 출처, 제목, 설명, 공유 그림이 있고 빈 값이 없다', { skip }, () => {
  assert.ok(html.length > 90);
  for (const { f, t } of html) {
    assert.ok(t.includes('출처: GenRank.com'), f + ' 출처');
    assert.match(t, /<title>[^<]{8,}<\/title>/, f + ' 제목');
    assert.match(t, /<meta name="description" content="[^"]{40,}"/, f + ' 설명');
    const og = t.match(/og:image" content="[^"]*\/(og\/[^"]+)"/)[1];
    assert.ok(existsSync(new URL(og, dist)), f + ' 공유 그림 ' + og);
    assert.ok(!/undefined|NaN|\[object/.test(t.replace(/<script[\s\S]*?<\/script>/g, '')), f + ' 빈 값');
  }
});

test('API 키와 답변 전문은 싣지 않는다', { skip }, () => {
  for (const f of files.filter((u) => /\.(html|js|mjs|json|txt|xml|webmanifest)$/.test(u.pathname))) {
    const t = readFileSync(f, 'utf8');
    assert.ok(!/grk_[A-Za-z0-9]{8,}/.test(t), f.pathname + ' 키');
    assert.ok(!t.includes('response_text'), f.pathname + ' 답변 전문');
  }
});

test('첫 화면: 세는 판과 결과가 첫 HTML에 있다', { skip }, () => {
  const t = html.find((h) => h.f === 'index.html').t;
  assert.match(t, /id="pad" data-n="4"/);
  assert.match(t, /<b class="num">4<\/b>명이 할 수 있는 게임 <b class="num">\d+<\/b>개/);
  assert.ok(t.includes(`측정 기간 ${data.weeks[0].slice(0, 4)}년 ${+data.weeks[0].slice(5, 7)}월`));
});

test('인원 화면 12개, 사이트맵과 404', { skip }, () => {
  for (let n = 1; n <= 12; n++) assert.ok(html.some((h) => h.f === `n/${n}/index.html`), `n/${n}`);
  const map = readFileSync(new URL('sitemap.xml', dist), 'utf8');
  assert.equal(map.match(/<loc>/g).length, html.length - 1);
  assert.match(html.find((h) => h.f === '404.html').t, /noindex/);
});

test('미리 저장하는 파일이 모두 있다', { skip }, () => {
  const sw = readFileSync(new URL('sw.js', dist), 'utf8');
  const shell = JSON.parse(sw.match(/SHELL = (\[.*?\]);/)[1]);
  const base = sw.match(/BASE = '([^']+)'/)[1];
  for (const p of shell) { const rel = p.slice(base.length).split('?')[0]; assert.ok(existsSync(new URL(rel === '' || rel.endsWith('/') ? rel + 'index.html' : rel, dist)), p); }
});
