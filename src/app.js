// 손가락 수를 세어 결과를 다시 그린다. 첫 HTML에 이미 결과가 들어 있으므로 이 코드가 없어도 읽을 수 있다.
import { result, title, tops, shareText, MAX_N } from './render.mjs';

const $ = (id) => document.getElementById(id);
const base = document.body.dataset.base, total = +document.body.dataset.total;
const pad = $('pad');
const live = (msg) => { const el = $('live'); if (el) { el.textContent = msg; el.hidden = !msg; } };

// ---------- 집에 있는 게임 (이 전화기에만 저장) ----------
const load = () => { try { return new Set(JSON.parse(localStorage.getItem('own') || '[]')); } catch { return new Set(); } };
let owned = load();
const ownHelp = $('own-note')?.textContent;
function markOwned() {
  for (const box of document.querySelectorAll('[data-own]')) box.checked = owned.has(box.dataset.own);
  for (const li of document.querySelectorAll('li[data-game]')) li.classList.toggle('owned', owned.has(li.dataset.game)); // 안 되는 게임 줄에도 표시한다
  const only = $('only-own');
  if (!only) return;
  const mine = document.querySelectorAll('#result li.y.owned').length; // 상자 인원으로 된다고 확인한 줄만 센다
  const maybe = document.querySelectorAll('#result li.a.owned').length; // 상자는 못 봤고 AI 답변으로는 되는 줄
  $('result').classList.toggle('only-own', only.checked);
  $('own-note').textContent = !owned.size ? ownHelp : (!mine && !maybe ? '집에 있다고 표시한 게임 가운데 이 인원이 되는 것이 없습니다.' : `집에 있다고 표시한 게임 ${owned.size}개 가운데 이 인원이 되는 것은 ${mine}개입니다.`) + (maybe ? ` 상자를 확인하지 못한 ${maybe}개는 AI 답변으로는 됩니다.` : '');
}
document.addEventListener('change', (e) => {
  const name = e.target.dataset?.own;
  if (name) {
    e.target.checked ? owned.add(name) : owned.delete(name);
    try { localStorage.setItem('own', JSON.stringify([...owned])); } catch { live('이 브라우저는 저장을 막아 두어서, 창을 닫으면 표시가 사라집니다.'); }
  }
  if (name || e.target.id === 'only-own') markOwned();
});
markOwned();

// ---------- 하나만 골라 주기: 집에 있는 게임이 있으면 그중에서 ----------
document.addEventListener('click', (e) => {
  if (e.target.id !== 'choose') return;
  const all = [...document.querySelectorAll('#result li.y')], mine = all.filter((li) => li.classList.contains('owned')), from = mine.length ? mine : $('only-own')?.checked ? [] : all;
  if (!from.length) { live($('own-note').textContent); return; }
  const pool = from.filter((li) => !li.classList.contains('chosen'));
  const li = pool[Math.floor(Math.random() * pool.length)] || from[0];
  for (const x of all) x.classList.toggle('chosen', x === li);
  li.closest('details')?.setAttribute('open', '');
  e.target.textContent = from.length === 1 ? '집에 있는 게임 가운데 되는 것은 이것뿐입니다' : mine.length ? '집에 있는 게임 중에서 다시 고르기' : '다른 게임으로 다시 고르기';
  li.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  li.querySelector('a').focus({ preventScroll: true });
});

if (pad) {
  const { default: games } = await import('./data.mjs');
  let n = +pad.dataset.n;

  function show(next, byTouch) {
    next = Math.max(1, Math.min(MAX_N, next));
    if (next === n) return;
    n = next;
    pad.dataset.n = n;
    pad.classList.add('counted');
    $('n').textContent = n;
    $('tops').textContent = tops(games, n);
    $('result').innerHTML = result(games, n, base, total);
    document.querySelector('h1').textContent = `${n}명이 한 판에 할 수 있는 보드게임`;
    document.title = `${title(n)} — 몇 명 돼요`;
    history.replaceState(null, '', `${base}n/${n}/`);
    for (const a of document.querySelectorAll('.ns a')) a.textContent === `${n}명` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
    markOwned();
    $('step-note').textContent = '−\u00a0+\u00a0단추로도 바꿀 수 있습니다';
    if (!byTouch) live('');
  }
  // 저장분으로 열린 첫 화면이 다른 인원 주소를 대신하고 있으면 주소의 인원으로 맞춘다
  const want = location.pathname.match(/\/n\/(\d+)\/?$/);
  if (want) show(+want[1]);

  // − +를 누르면 뽑기와 앞서 센 고리를 치운다
  const unpick = () => { picking = hold = false; clearTimeout(timer); fingers.clear(); pad.classList.remove('picking'); pad.querySelectorAll('.ring').forEach((r) => r.remove()); $('ask').textContent = '한 사람에 손가락 하나씩, 다 같이 올리세요'; };
  $('less').addEventListener('click', () => { unpick(); show(n - 1); });
  $('more').addEventListener('click', () => { unpick(); show(n + 1); });

  // ---------- 손가락 세기 ----------
  const fingers = new Map(); // pointerId → 고리
  let peak = 0, picking = false, settled = false, hold = false, timer;
  const limit = navigator.maxTouchPoints || 0;
  const place = (ring, e) => { const r = pad.getBoundingClientRect(); ring.style.left = `${e.clientX - r.left}px`; ring.style.top = `${e.clientY - r.top}px`; };

  function pickOne() {
    const rings = [...fingers.values()];
    picking = false;
    hold = rings.length > 0; // 뽑기가 끝난 뒤 손을 다 뗄 때까지는 인원을 다시 세지 않는다
    if (rings.length < 2) { pad.classList.remove('picking'); $('ask').textContent = '두 명 이상 올려야 뽑을 수 있습니다. 다시 하려면 「먼저 할 사람 뽑기」를 누르세요'; return; }
    const chosen = rings[Math.floor(Math.random() * rings.length)];
    for (const r of rings) r.classList.add(r === chosen ? 'first' : 'rest');
    navigator.vibrate?.([30, 60, 120]);
    $('ask').textContent = '흰 동그라미가 된 사람이 먼저 합니다';
  }

  pad.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') { live('마우스로는 손가락을 셀 수 없습니다. 아래 − + 단추로 인원을 바꾸세요.'); return; }
    e.preventDefault();
    if (fingers.has(e.pointerId) || hold) return;
    if (!fingers.size) { peak = 0; settled = false; pad.querySelectorAll('.ring').forEach((r) => r.remove()); }
    const ring = Object.assign(document.createElement('i'), { className: 'ring' });
    place(ring, e);
    pad.append(ring);
    fingers.set(e.pointerId, ring);
    navigator.vibrate?.(10);
    if (picking) { clearTimeout(timer); timer = setTimeout(pickOne, 2000); return; } // 마지막 손가락이 올라오고 2초 뒤에 뽑는다
    if (fingers.size > peak) {
      peak = fingers.size;
      // 한 손가락은 스치기만 해도 닿으므로, 0.4초 넘게 올리고 있을 때만 1명으로 센다
      clearTimeout(timer);
      if (peak > 1) { settled = true; show(peak, true); } else timer = setTimeout(() => { if (fingers.size === 1) { settled = true; show(1, true); } }, 400);
      $('ask').textContent = limit && peak >= limit && limit < MAX_N ? `이 전화기는 손가락 ${limit}개까지만 셉니다. 더 있으면 아래 +를 누르세요` : '다 올렸으면 손을 떼세요';
    }
  });
  pad.addEventListener('pointermove', (e) => { const ring = fingers.get(e.pointerId); if (ring) place(ring, e); });
  const lift = (e) => {
    const ring = fingers.get(e.pointerId);
    if (!ring) return;
    fingers.delete(e.pointerId);
    if (!fingers.size) hold = false;
    if (picking) { ring.remove(); if (!fingers.size) clearTimeout(timer); return; } // 다 떼면 뽑지 않고 기다린다
    if (!fingers.size) pad.classList.remove('picking');
    if (!fingers.size && peak && !settled) { clearTimeout(timer); ring.remove(); $('ask').textContent = '한 사람에 손가락 하나씩, 다 같이 올리세요'; return; } // 스치기만 한 손가락
    ring.classList.add('left'); // 뗀 자리는 흐리게 남겨 몇 명이 셌는지 보이게 한다
    if (!fingers.size && peak) {
      $('ask').textContent = `${n}명으로 셌습니다. 다시 세려면 다 같이 올리세요`;
      $('h-yes')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }
  };
  pad.addEventListener('pointerup', lift);
  pad.addEventListener('pointercancel', lift);
  pad.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- 먼저 할 사람 뽑기 ----------
  $('pick').addEventListener('click', () => {
    clearTimeout(timer); // 앞선 뽑기의 2초가 새 뽑기를 끊지 않게
    picking = true;
    hold = false;
    peak = 0;
    pad.classList.add('picking');
    pad.querySelectorAll('.ring').forEach((r) => r.remove());
    fingers.clear();
    $('ask').textContent = '다 같이 손가락을 올리고 2초만 기다리세요';
    pad.scrollIntoView({ behavior: 'auto', block: 'center' });
    if (!limit) live('터치 화면에서만 뽑을 수 있습니다.');
  });

  // ---------- 결과 보내기 ----------
  $('share').addEventListener('click', async () => {
    const text = shareText(games, n), url = `${location.origin}${base}n/${n}/`;
    try {
      if (navigator.share) await navigator.share({ title: title(n), text, url });
      else { await navigator.clipboard.writeText(`${text}\n${url}`); live('결과와 주소를 복사했습니다. 단톡방에 붙여 넣으세요.'); }
    } catch (err) {
      if (err.name !== 'AbortError') live(`보내지 못했습니다. 주소를 직접 복사하세요: ${url}`);
    }
  });
}

if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === '127.0.0.1') navigator.serviceWorker?.register(`${base}sw.js`, { scope: base }).catch(() => {});
