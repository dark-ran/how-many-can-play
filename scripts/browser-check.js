// 브라우저 회귀 시험. Playwright의 page를 받는 함수 하나입니다(Playwright MCP의 run_code나 page를 넘기는 스크립트로 실행).
// 배포 주소나 `npm start`로 띄운 주소를 BASE에 적습니다. 돌려주는 글의 마지막 줄이 "실패 0"이어야 합니다.
// 손가락은 크롬 개발자 도구 규약(Input.dispatchTouchEvent)으로 여러 점을 동시에 눌러 흉내 냅니다. 잰 값은 docs/phone-check.md.
async (page) => {
  const BASE = 'https://dark-ran.github.io/how-many-can-play'; // 로컬은 http://127.0.0.1:4174/how-many-can-play
  const fail = [], note = [];
  const check = (ok, what) => { if (!ok) fail.push(what); };
  page.on('pageerror', (e) => fail.push('자바스크립트 오류: ' + e));
  const cdp = await page.context().newCDPSession(page);
  const fresh = async (on) => { await cdp.send('Network.setCacheDisabled', { cacheDisabled: on }); await cdp.send('Network.setBypassServiceWorker', { bypass: on }); };
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 10 });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await fresh(true);
  await page.goto(BASE + '/');
  await page.evaluate(async () => { localStorage.clear(); for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); });

  // 1. 폭마다: 가로 넘침, 글자 크기, 누름 높이, 결과 제목이 첫 화면 안, 출처
  const pages = ['/', '/n/7/', '/n/12/', '/game/할리갈리/', '/game/코드네임/', '/games/', '/found/', '/q/board-games-families-kids-ko/', '/nope/'];
  for (const [w, h] of [[320, 568], [360, 640], [390, 664], [412, 760], [768, 900], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const p of pages) {
      const r = await page.goto(BASE + p, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      const m = await page.evaluate(() => {
        const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
        let font = 99, tap = 999;
        for (const e of document.querySelectorAll('body *')) if (vis(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) font = Math.min(font, parseFloat(getComputedStyle(e).fontSize));
        for (const e of document.querySelectorAll('button, summary, .top nav a, label.own, label.switch, .ns a')) if (vis(e)) tap = Math.min(tap, e.getBoundingClientRect().height);
        const pad = document.querySelector('#pad'), h2 = document.querySelector('#h-yes');
        const wide = [...document.querySelectorAll('.scroll')].filter((e) => vis(e) && e.scrollWidth > e.clientWidth + 1).length;
        return { wide, over: document.documentElement.scrollWidth > document.documentElement.clientWidth, font, tap,
          first: pad ? pad.getBoundingClientRect().bottom <= innerHeight && h2.getBoundingClientRect().bottom <= innerHeight : true,
          src: document.body.textContent.includes('출처: GenRank.com'), bad: /undefined|NaN/.test(document.body.innerText) };
      });
      const at = `${w}px ${p}`;
      check(r.status() === (p === '/nope/' ? 404 : 200), at + ' 상태 ' + r.status());
      check(!m.over, at + ' 가로 넘침'); check(w > 480 || !m.wide, at + ' 표가 칸 밖으로 나감 ' + m.wide + '개'); check(m.font >= 12, at + ' 글자 ' + m.font); check(m.tap >= 44, at + ' 누름 높이 ' + m.tap);
      check(m.first, at + ' 세는 판이나 결과 제목이 첫 화면 밖'); check(m.src, at + ' 출처 없음'); check(!m.bad, at + ' undefined·NaN');
    }
  }

  // 2. 단추로 인원 바꾸기: 숫자, 제목, 주소, 목록이 함께 바뀐다
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  const state = () => page.evaluate(() => { const t = (q) => document.querySelector(q)?.textContent ?? `(${q} 없음: ${document.title})`; return { n: t('#n'), h2: t('#h-yes'), rows: document.querySelectorAll('#result > .games > li, #result > details:first-of-type .games > li').length,
    path: decodeURIComponent(location.pathname), ask: t('#ask'), rings: document.querySelectorAll('#pad .ring').length, text: document.querySelector('#result')?.innerText || '' }; });
  let s = await state();
  check(s.n === '4' && /^4명이 할 수 있는 게임 \d+개$/.test(s.h2), '첫 화면 4명: ' + s.h2);
  await page.click('#more');
  s = await state();
  check(s.n === '5' && s.h2.startsWith('5명') && s.path.endsWith('/n/5/'), '+ 단추: ' + JSON.stringify([s.n, s.h2, s.path]));
  for (let i = 0; i < 6; i++) await page.click('#less');
  s = await state();
  check(s.n === '1' && s.path.endsWith('/n/1/'), '− 단추는 1명에서 멈춘다: ' + s.n);

  // 3. 손가락 일곱 개를 올리면 7명
  let box;
  const aim = async () => { await page.evaluate(() => scrollTo(0, 0)); box = await page.locator('#pad').boundingBox(); }; // 손을 떼면 결과로 화면이 내려가므로 누르기 전에 판 위치를 다시 잰다
  await aim();
  const pts = (k) => Array.from({ length: k }, (_, i) => ({ x: Math.round(box.x + 40 + (i % 4) * 85), y: Math.round(box.y + 110 + Math.floor(i / 4) * 110), id: i }));
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  for (let k = 1; k <= 7; k++) await touch('touchStart', pts(k)); // 한 사람씩 차례로 올린다
  await page.waitForTimeout(100);
  s = await state();
  check(s.n === '7' && s.rings === 7, `손가락 7개: 숫자 ${s.n}, 고리 ${s.rings}`);
  check(s.h2.startsWith('7명') && s.path.endsWith('/n/7/'), '손가락 7개 뒤 제목·주소: ' + s.h2 + ' ' + s.path);
  check(/할리갈리 딜럭스/.test(s.text) && /할리갈리는 2~6명이라 7명은 안 됩니다|7명은 안 됩니다/.test(s.text), '7명 결과에 할리갈리 딜럭스와 본판 안내');
  await touch('touchEnd', []);
  await page.waitForTimeout(100);
  s = await state();
  check(s.n === '7' && s.ask.startsWith('7명으로 셌습니다'), '손을 떼도 7명 유지: ' + s.n + ' / ' + s.ask);
  note.push(`손가락 7개 → ${s.h2}`);

  // 4. 스친 한 손가락은 세지 않고, 0.4초 넘게 올리면 1명
  await aim();
  await touch('touchStart', pts(1)); await page.waitForTimeout(80); await touch('touchEnd', []);
  await page.waitForTimeout(500);
  check((await state()).n === '7', '스친 손가락이 인원을 바꿈');
  await aim();
  await touch('touchStart', pts(1)); await page.waitForTimeout(600); await touch('touchEnd', []);
  check((await state()).n === '1', '한 손가락을 올리고 있으면 1명');

  // 5. 집에 있는 게임: 표시, 새로 열어도 남음, 집에 있는 게임만 보기
  await page.goto(BASE + '/n/6/', { waitUntil: 'load' });
  const first = await page.locator('#result .games li').first().getAttribute('data-game');
  await page.locator('#result .games li .own').first().click();
  await page.reload({ waitUntil: 'load' });
  check(await page.locator('#result .games li input').first().isChecked(), '집에 있음 표시가 새로 열면 사라짐');
  await page.locator('#choose').click();
  check(await page.evaluate(() => { const c = document.querySelectorAll('#result li.chosen'); return c.length === 1 && c[0].classList.contains('owned'); }), '하나만 골라 주기: 집에 있는 게임을 고르지 않음');
  check((await page.locator('#choose').innerText()).includes('이것뿐'), '집에 있는 게임이 하나일 때 골라 주기 단추 글');
  // 상자를 확인하지 못한 게임을 집에 있음으로 두면 안내가 따로 센다
  const tick = () => page.evaluate(() => document.querySelector('#result li.a input[data-own]')?.click());
  if (await page.locator('#result li.a').count()) { await tick(); check(/AI 답변으로는 됩니다/.test(await page.locator('#own-note').innerText()), '상자 미확인 게임의 집에 있음 안내'); await tick(); }
  await page.locator('label.switch').click();
  const shown = await page.evaluate(() => [...document.querySelectorAll('#result .games li')].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.dataset.game));
  check(shown.length === 1 && shown[0] === first, '집에 있는 게임만 보기: ' + shown.join(','));
  check(/1개 가운데 이 인원이 되는 것은 1개/.test(await page.locator('#own-note').innerText()), '집에 있는 게임 수 안내');
  check(await page.evaluate(() => [...document.querySelectorAll('#result h3')].every((h) => h.getBoundingClientRect().height === 0 || h.parentElement.querySelector('li.owned'))), '집에 있는 게임만 볼 때 빈 구역 제목이 남음');
  await page.goto(BASE + `/game/${encodeURIComponent(first.replace(/[:\s]+/g, '-'))}/`, { waitUntil: 'load' });
  check(await page.locator('.own.solo input').isChecked(), '게임 화면에 집에 있음이 이어지지 않음');

  // 6. 먼저 할 사람 뽑기: 세 손가락을 올리고 2초 뒤 한 고리만 남는다
  await page.goto(BASE + '/n/3/', { waitUntil: 'load' });
  await page.click('#pick');
  const b2 = await page.locator('#pad').boundingBox();
  await touch('touchStart', [0, 1, 2].map((i) => ({ x: Math.round(b2.x + 60 + i * 110), y: Math.round(b2.y + 150), id: i })));
  await page.waitForTimeout(2400);
  const picked = await page.evaluate(() => [document.querySelectorAll('.ring.first').length, document.querySelectorAll('.ring.rest').length, document.querySelector('#n').textContent]);
  check(picked[0] === 1 && picked[1] === 2 && picked[2] === '3', '뽑기: ' + picked.join('/'));
  // 뽑은 뒤 손을 든 채 한 손가락을 더 올려도 인원이 바뀌지 않는다
  const four = [0, 1, 2, 3].map((i) => ({ x: Math.round(b2.x + 40 + i * 80), y: Math.round(b2.y + 150), id: i }));
  await touch('touchStart', four);
  check(await page.textContent('#n') === '3', '뽑기 뒤 손가락을 더 올리자 인원이 바뀜: ' + await page.textContent('#n'));
  await touch('touchEnd', []);
  // 한 손가락만 올려 뽑지 못한 뒤에는 다시 손가락 세기로 돌아온다
  await page.click('#pick');
  await touch('touchStart', four.slice(0, 1));
  await page.waitForTimeout(2200);
  await touch('touchEnd', []);
  await touch('touchStart', four);
  check(await page.textContent('#n') === '4', '뽑기에 실패한 뒤 손가락 세기가 안 됨: ' + await page.textContent('#n'));
  await touch('touchEnd', []);
  // 뽑기 중에 손을 다 떼고 다시 눌러도 앞선 2초가 새 뽑기를 끊지 않는다
  await page.click('#pick');
  await touch('touchStart', four.slice(0, 3));
  await page.waitForTimeout(300);
  await touch('touchEnd', []);
  await page.click('#pick');
  await page.waitForTimeout(2200);
  check(await page.evaluate(() => document.querySelector('#pad').classList.contains('picking') && document.querySelector('#ask').textContent.includes('2초')), '다시 누른 뽑기가 앞선 타이머로 끝남');
  // − +를 누르면 뽑기를 그만두고 다시 센다
  await page.click('#pick');
  await page.click('#more');
  await touch('touchStart', four.slice(0, 2));
  check(await page.textContent('#n') === '2', '뽑기 중 +를 누른 뒤 손가락 세기가 안 됨: ' + await page.textContent('#n'));
  await touch('touchEnd', []);
  await page.click('#more');

  // 7. 결과 보내기(공유 창이 없는 브라우저는 복사)
  await page.evaluate(() => { delete Navigator.prototype.share; });
  await page.click('#share');
  await page.waitForTimeout(200);
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  check(/^3명이 한 판에 할 수 있는 보드게임: .+\nhttps?:\/\/.+\/n\/3\/$/.test(clip), '복사한 글: ' + clip);

  // 8. 근거와 링크: 게임 화면의 GenRank.com 링크, 발매사 링크, 상자와 다른 문장
  await page.goto(BASE + '/game/할리갈리/', { waitUntil: 'load' });
  const links = await page.evaluate(() => [...document.querySelectorAll('main a')].map((a) => a.href));
  check(links.some((h) => h.startsWith('https://www.genrank.com/ko-kr/q/')) && links.some((h) => h.startsWith('https://www.genrank.com/ko-kr/e/')) && links.some((h) => h.startsWith('https://www.genrank.com/ko-kr/c/')), '게임 화면에 GenRank.com 질문·엔티티·카테고리 링크');
  check(links.some((h) => h.startsWith('https://www.koreaboardgames.com/product/detail')), '게임 화면에 발매사 상품 페이지 링크');
  await page.goto(BASE + '/found/', { waitUntil: 'load' });
  const off = await page.locator('#h-off').innerText();
  check(+off.match(/(\d+)개/)[1] === await page.locator('#h-off ~ .quotes li, #h-off ~ details .quotes li').count(), '찾은 사실: 제목의 개수와 실은 문장 수가 다름 (' + off + ')');

  // 9. 전파 없이: 저장분으로 첫 화면이 열리고 손가락도 센다. 저장 안 된 인원 주소는 첫 화면이 대신 열려 그 인원을 그린다.
  await fresh(false);
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(1500);
  await page.reload({ waitUntil: 'load' });
  await page.context().setOffline(true);
  try {
    await page.goto(BASE + '/', { waitUntil: 'load' });
    const b3 = await page.locator('#pad').boundingBox();
    await touch('touchStart', [0, 1, 2, 3, 4].map((i) => ({ x: Math.round(b3.x + 40 + i * 65), y: Math.round(b3.y + 160), id: i })));
    await page.waitForTimeout(150);
    await touch('touchEnd', []);
    s = await state();
    check(s.n === '5' && s.rows > 0, `전파 없이 손가락 5개: ${s.n}, 목록 ${s.rows}줄`);
    await page.goto(BASE + '/n/9/', { waitUntil: 'load' });
    s = await state();
    check(s.n === '9' && s.h2.startsWith('9명'), '전파 없이 저장 안 된 인원 주소: ' + s.h2);
    note.push('전파 없이 열림: 첫 화면, /n/9/');
  } catch (e) { fail.push('전파 없이 열기 실패: ' + e.message.split('\n')[0]); }
  await page.context().setOffline(false);

  return [...note, ...fail.map((f) => '실패: ' + f), `실패 ${fail.length}`].join('\n');
}
