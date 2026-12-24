import test from 'node:test';
import assert from 'node:assert/strict';
import { split, result, josa, shareText } from '../src/render.mjs';

const box = (min, max) => ({ min, max, age: 6, minutes: [15, 15] });
const games = [
  { name: '할리갈리', slug: '할리갈리', box: box(2, 6), named: 200, said: [{ min: 2, max: 6, n: 15 }, { min: 2, max: 4, n: 1 }], sibs: ['할리갈리 딜럭스'] },
  { name: '할리갈리 딜럭스', slug: '할리갈리-딜럭스', box: box(2, 7), named: 19, said: [{ min: 2, max: 7, n: 3 }], sibs: ['할리갈리'] },
  { name: '보난자', slug: '보난자', box: box(3, 5), named: 3, said: [{ min: 2, max: 7, n: 1 }], sibs: [] },
  { name: '코드네임', slug: '코드네임', box: null, named: 30, said: [{ min: 4, max: 8, n: 3 }], sibs: [] },
  { name: '햄버거 타이쿤', slug: '햄버거-타이쿤', box: null, named: 12, said: [{ min: 2, max: null, n: 1 }], sibs: [] },
];
const names = (list) => list.map((x) => (x.g || x).name);

test('7명: 상자에 들어가는 게임, 이름만 보면 안 되는 게임, 상자를 못 본 게임', () => {
  const r = split(games, 7);
  assert.deepEqual(names(r.yes), ['할리갈리 딜럭스']);
  assert.deepEqual(names(r.yes[0].others), ['할리갈리']); // 본판은 6명까지라고 알려 준다
  assert.deepEqual(names(r.near), ['할리갈리', '보난자']);
  assert.deepEqual(names(r.near[0].instead), ['할리갈리 딜럭스']);
  assert.equal(r.near[1].differ[0].max, 7); // AI는 7명도 된다고 했다
  assert.deepEqual(names(r.ai), ['코드네임']); // "2명 이상"만으로는 싣지 않는다
});

test('5명: AI가 4명까지라고 한 답을 알려 준다', () => {
  const r = split(games, 5);
  assert.deepEqual(names(r.yes), ['할리갈리', '할리갈리 딜럭스', '보난자']);
  assert.deepEqual(r.yes[0].differ.map((c) => c.max), [4]);
});

test('그린 결과', () => {
  const html = result(games, 7, '/b/', 527);
  assert.match(html, /<b class="num">7<\/b>명이 한 판에 할 수 있는 게임 <b class="num">1<\/b>개/);
  assert.match(html, /두 판으로 나눠 앉으면 <a href="\/b\/n\/4\/">4명이 하는 게임<\/a>과 <a href="\/b\/n\/3\/">3명/);
  assert.match(html, /할리갈리는 2~6명이라 7명은 안 됩니다/);
  assert.ok(!/undefined|NaN/.test(html));
  assert.match(result(games, 12, '/b/', 527), /찾지 못했습니다/);
});

test('조사와 보내는 글', () => {
  assert.equal(josa('우노', '은', '는'), '우노는');
  assert.equal(josa('딕싯', '은', '는'), '딕싯은');
  assert.equal(josa('로보77', '은', '는'), '로보77은');
  assert.equal(josa('우봉고 3D', '을', '를'), '우봉고 3D를');
  assert.equal(shareText(games, 7), '7명이 한 판에 할 수 있는 보드게임: 할리갈리 딜럭스');
});
