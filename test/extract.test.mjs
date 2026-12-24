import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matcher, claims, players, fits, label, mentioned } from '../src/extract.mjs';

const { games } = JSON.parse(readFileSync(new URL('../data/games.json', import.meta.url), 'utf8'));
const m = matcher(games);
const got = (text) => claims(text, m).map((c) => `${c.game} ${label(c)}`);

test('인원 표기', () => {
  assert.deepEqual(players('2~6명, 약 15분').map(label), ['2~6명']);
  assert.deepEqual(players('2인~4인 / 2-4 players / 2명에서 8명까지').map(label), ['2~4명', '2~4명', '2~8명']);
  assert.deepEqual(players('최소 2명부터 최대 10명 이상까지 / 2명 이상, 최대 10명').map(label), ['2~10명', '2~10명']);
  assert.deepEqual(players('4인 이상이면 우노, 3~6명이 할 때 가장 재미, 2~4인 가족, 2인용 버전'), []);
  assert.deepEqual(players('최대 10명까지').map(label), ['최대 10명']);
  assert.deepEqual(players('3명 이상 참여할 수 있다').map(label), ['3명 이상']);
  assert.deepEqual(players('2인용 전략 게임').map(label), ['2명']);
  assert.deepEqual(players('5~7세 아이, 20~30분, 4인 가족'), []);
  assert.deepEqual(players('30~40명'), []);
});

test('들어가는지', () => {
  assert.ok(fits({ min: 2, max: 6 }, 6));
  assert.ok(!fits({ min: 2, max: 6 }, 7));
  assert.ok(fits({ min: null, max: 8 }, 7));
  assert.ok(fits({ min: 3, max: null }, 12));
});

test('한 줄에 게임과 인원', () => {
  assert.deepEqual(got('- **할리갈리**: 과일 개수를 세는 게임. 2~6명, 6세 이상'), ['할리갈리 2~6명']);
  assert.deepEqual(got('| 스팟 잇! | 6세 이상 | 2~8명 | 15분 |'), ['도블 2~8명']);
  assert.deepEqual(got('1. Blokus (블로커스) - 2-4 players'), ['블로커스 2~4명']);
});

test('긴 이름이 먼저', () => {
  assert.deepEqual(got('할리갈리 주니어는 2~4명이 합니다'), ['할리갈리 주니어 2~4명']);
  assert.deepEqual(got('티켓 투 라이드: 퍼스트 저니 (2~4명)'), ['티켓 투 라이드: 퍼스트 저니 2~4명']);
  assert.deepEqual(got('- 할리갈리 딜럭스 — 약 19,200원, 만 6세 이상, 2~7명'), ['할리갈리 딜럭스 2~7명']);
});

test('등록하지 않은 다른 판은 본판에 붙이지 않는다', () => {
  assert.deepEqual(got('- 블로커스 익스트림: 2~6명이 할 수 있습니다'), []);
  assert.deepEqual(got('- 도블 동물원 — 4세 이상, 2~5명'), []);
});

test('여러 게임을 묶어 말한 줄, 다른 게임의 표 행과 제목은 붙이지 않는다', () => {
  assert.deepEqual(got('| 1만 원대 | 우노, 플라멩코, 마인드노크, 다빈치 코드 | 최소 1 ~ 5명, 일부 10명 이상 |'), []);
  assert.deepEqual(got('루핑루이, 도블, 할리갈리, 우노를 추천해요. 모두 5 ~ 7세 이상이 즐길 수 있으며, 2 ~ 8명까지'), []);
  assert.deepEqual(got('| 아줄 | 8세 이상 | 2~4명 |\n| 보츠와나 | 8세 이상 | 2 ~ 5명 |'), ['아줄 2~4명']);
  assert.deepEqual(got('- 도블 — 같은 그림 찾기\n- 쿠키박스 — 만 4세 이상, 2~4명'), []);
  assert.deepEqual(got('**우봉고**는 여럿이 함께 모양을 맞추기 좋아요. **플렉시큐 오비토**는 7세 이상이 2 ~ 3명으로 즐기는 게임입니다.'), []);
  assert.deepEqual(got('**달무티**\n- 특징: 계급 카드 게임\n**플라멩코**\n- 인원: 2~5명'), []);
  assert.deepEqual(got('- 팬데믹 (Pandemic)\n  - 인원/연령: 2~4명 (8세 이상)\n- 5분 마블 (5-Minute Marvel)\n  - 인원/연령: 2~5명 (5세 이상)'), ['팬데믹 2~4명']);
  assert.deepEqual(got('다빈치 코드는 추리 게임, 뱅 카드는 4 ~ 7명이 경쟁하기 좋아요. 인디언포커는 2명부터 10명까지 참여합니다'), []);
  assert.deepEqual(got('- 할리갈리 딜럭스: 기존 할리갈리에 카드가 추가되어 최대 7명까지 즐길 수 있습니다'), ['할리갈리 딜럭스 최대 7명']);
  assert.deepEqual(got('우노는 7세 이상부터 10명 이상까지 참여할 수 있어요'), ['우노 최대 10명']);
});

test('제목 아래 항목 줄', () => {
  assert.deepEqual(got('**3. 러브레터**\n- 특징: 짧은 추리\n- 인원: 2~4명 / 20분'), ['러브레터 2~4명']);
  assert.deepEqual(got('### 스플렌더 대결\n특징: 기존 스플렌더를 2인 전용으로 재해석한 게임'), ['스플렌더 대결 2명']);
});

test('한 줄에 게임 여럿이면 바로 앞 게임', () => {
  assert.deepEqual(got('할리갈리(2~6명), 루미큐브(2~4명), 도블은 최대 8명'), ['할리갈리 2~6명', '루미큐브 2~4명', '도블 최대 8명']);
  assert.deepEqual(got('2인용으로는 로스트 시티, 스플렌더가 좋습니다'), []);
  assert.deepEqual(got('다빈치 코드는 2 ~ 4명의 소규모 추리 게임에 적합하고, 뱅 카드는 4 ~ 7명이 경쟁합니다'), ['다빈치 코드 2~4명', '뱅 4~7명']);
});

test('게임 줄 아래 줄의 인원', () => {
  const text = '#### 할리갈리\n- [구매 링크](https://example.com/2-4)\n\n**6세 이상, 2 ~ 6명**이 즐길 수 있습니다\n\n### 고르는 법\n아이가 어리면 2~4명 게임부터';
  assert.deepEqual(got(text), ['할리갈리 2~6명']);
});

test('되묻는 문장, 출처 줄은 뺀다', () => {
  assert.deepEqual(got('할리갈리를 2~8명이 하시나요?'), []);
  assert.deepEqual(got('[1] 할리갈리 2~6명 - example.com'), []);
});

test('같은 답에서 같은 범위는 한 번, 다른 범위는 둘 다', () => {
  assert.deepEqual(got('할리갈리 2~6명\n할리갈리는 2~6명\n할리갈리 2~8명'), ['할리갈리 2~6명', '할리갈리 2~8명']);
});

test('이름을 든 게임', () => {
  assert.deepEqual(mentioned('루미큐브와 Dobble, 그리고 UNO', m).sort(), ['도블', '루미큐브', '우노']);
});
