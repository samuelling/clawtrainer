import './invisible-hands.js';
import R from 'rapier';
import { Sim, FORMATS, fillCount, CAB } from './sim.js';
import { Renderer, VIEWS } from './render.js';
import { PRESETS, MODES, Engine, monteCarlo, mk } from './payout.js';
import { PRIZES, PRIZE_KEYS, SIZES, CATEGORIES } from './specs.js';
import { Sound, STYLES } from './audio.js';
import { seedLuck, freeLuck } from './rng.js';

{
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (v) => isFinite(v) ? '$' + (v >= 100 ? v.toFixed(0) : v.toFixed(2)) : '—';

let sim, ren, eng, cur, preset, reveal = false, haul = [];
const input = { x: 0, z: 0, drop: false, hold: false };
const keys = new Set();
let lastPlay = null, crowdLog = [];
let payHud = false; try { payHud = localStorage.getItem('ct-payout-hud') === '1'; } catch {}
let payoutT = 0;

// ---------------- sound (all synthesised, see audio.js) ----------------
const snd = new Sound();
function audio() { snd.unlock(); }

// ---------------- machine lifecycle ----------------
// fill level picked in the Machines pane: null = as the operator stocked it
const FILLS = [[null, 'As stocked'], [0.3, 'Sparse'], [0.6, 'Half full'], [1, 'Full'], [2, 'Stuffed']];
let fillPick = null; try { const v = localStorage.getItem('ct-fill'); fillPick = v === null || v === 'null' ? null : +v; } catch {}
function loadMachine(m, meta, { forRanked = false } = {}) {
  if (!forRanked) voidRanked('You changed the machine.');
  cur = JSON.parse(JSON.stringify(m)); preset = meta;
  if (fillPick != null && cur.format !== 'ufo' && !forRanked) cur.prize.fill = fillPick;
  sim.build(cur);
  ren.buildClaw(sim); ren.setCabinet(cur); ren.setMarquee(meta.name.replace(/^Custom: /, '')); ren.setDecor(themeOf(cur)); ren.setNeighbors(place); ren.clearPlush();
  for (const p of sim.plush) ren.addPlush(p);
  eng = new Engine(cur.payout);
  snd.setStyle(cur.music || 'arcade');
  haul = []; crowdLog = []; lastPlay = null;
  $('mName').textContent = meta.name; $('mTag').textContent = meta.tag;
  document.querySelectorAll('.card').forEach(c => c.classList.toggle('on', c.dataset.id === meta.id));
  const one = cur.controls === 'oneshot';
  $('pad').style.display = one ? 'none' : ''; $('shot').style.display = one ? 'flex' : 'none';
  buildTune(); renderStats(); setAct(); showFill(); tagHands(); rankedUI(); loadBoard();
  $('crowdNote').textContent = '';
  try { localStorage.setItem('ct-machine', meta.id); } catch {}
}

function showFill() {
  document.querySelectorAll('#fill button').forEach(b => b.classList.toggle('on', b.dataset.f === String(fillPick)));
  const cm = (v) => Math.round(v * 100), tall = (CAB.TOP + 0.67 + 0.3).toFixed(1);
  $('fillNote').textContent = `Glass box ${cm(CAB.W)} × ${cm(CAB.D)} cm and ${cm(CAB.TOP)} cm tall; the whole cabinet stands about ${tall} m. ` + (cur.format === 'ufo' ? 'A bridge machine always holds one box.' : `It holds ${sim.targetCount()} prizes.`);
}
function coin() {
  if (sim.phase !== 'idle') return;
  if (ranked && ranked.plays.length >= RANKED_PLAYS) return;
  audio();
  if (ranked) { if (ranked.t0 == null) ranked.t0 = performance.now(); ranked.won = 0; }
  if (sim.aliveCount() < Math.ceil(sim.targetCount() * 0.6)) sim.restock();
  const play = eng.decide();
  lastPlay = play;
  sim.coin(play);
  snd.coin();
  setAct();
}

function act() {
  if (sim.phase === 'idle') coin();
  else if (sim.phase === 'aim') { input.drop = true; snd.beep(660); }
}

function setAct() {
  const b = $('act'), ph = sim?.phase || 'idle';
  const cost = cur ? cur.payout.playCost : 1;
  if (ph === 'idle') { b.className = 'big coin'; b.innerHTML = 'INSERT<br>' + esc(money(cost).replace('.00', '')); b.disabled = false; }
  else if (ph === 'aim') { b.className = 'big'; b.textContent = 'DROP'; b.disabled = false; }
  else if (ph === 'shotX' || ph === 'shotZ') { b.className = 'big'; b.textContent = ph === 'shotX' ? 'HOLD ▶' : 'HOLD ▲'; b.disabled = true; }
  else { b.className = 'big'; b.textContent = '…'; b.disabled = true; }
}

const PHASE = { idle: 'Insert coin', aim: 'Aim', shotX: 'Hold ▶ once', shotZ: 'Hold ▲ once', drop: 'Dropping', close: 'Grabbing', rise: 'Lifting', carry: 'To the chute', release: 'Release', settle: '…' };

let toastT = 0;
function toast(title, body, ms = 3400) {
  const t = $('toast'); t.innerHTML = `<h3>${esc(title)}</h3>${body}`; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms);
}

function handleEvents() {
  for (const e of sim.events.splice(0)) {
    if (e.type === 'phase') { setAct(); rankedUI(); if (e.data === 'close') { snd.thump(); snd.clack(); payoutBanner(); } if (e.data === 'release') snd.release(); }
    else if (e.type === 'spawn') ren.addPlush(e.data);
    else if (e.type === 'win') { if (ranked) ranked.won++; winPulse = performance.now() + 600; ren.flash(); haul.push(e.data.type); snd.prize(); }
    else if (e.type === 'slip') { const d = e.data; lastSlip = { cap: d.cap, need: d.need }; }
    else if (e.type === 'end') endPlay(e.data);
  }
}
let lastSlip = null, idleT = 0;

function endPlay(res) {
  eng.settle(res);
  const pl = lastPlay || {};
  const v = sim.voltages ? null : null;
  const kind = cur.payout.mode === 'fair' ? 'Fair grip' : cur.payout.mode === 'auto' ? `Claw power ×${pl.vMul?.toFixed(2)}` : pl.strong ? 'This was a STRONG play' : 'This was a weak play';
  const volts = pl.strong ? `${cur.strongV}V all the way` : `${Math.round(Math.min(48, cur.pickupV * (pl.vMul || 1)))}V grab → ${Math.round(Math.min(48, cur.carryV * (pl.vMul || 1)))}V carry`;
  if (res.outcome === 'win') toast('Winner!', `${esc(kind)} · ${esc(volts)}`);
  else if (res.outcome === 'dropped') toast('Dropped it', `${esc(kind)} · ${esc(volts)}${lastSlip ? `<br>Slipped: grip ${lastSlip.cap.toFixed(2)} N &lt; load ${lastSlip.need.toFixed(2)} N` : ''}`);
  else toast('Missed', `${esc(kind)} · ${esc(volts)}<br>Nothing got lifted. Check depth from the side.`);
  if (res.outcome !== 'win') snd.lose(res.outcome === 'dropped');
  clearTimeout(idleT); idleT = setTimeout(() => { if (sim.phase === 'idle') snd.idle(); }, 6000);
  lastSlip = null; lastPlay = null;
  clearTimeout(payoutT); payoutT = setTimeout(() => $('payout').classList.remove('on'), 1400);
  if (ranked) { ranked.plays.push({ won: ranked.won, strong: !!pl.strong }); ranked.prizes += ranked.won; if (ranked.plays.length >= RANKED_PLAYS) finishRanked(); }
  rankedUI(); renderStats(); setAct();
}


// ---------------- ranked runs ----------------
// A ranked run is RANKED_PLAYS plays on a machine exactly as it ships (its factory settings, stocked as the operator
// left it), with stock and payout luck seeded from the UTC day and the machine: everyone who plays it that day faces
// the same pile and the same strong plays. Score = prizes won; ties go to the faster run. Anything that changes the
// machine mid-run ends it without a score. Bests stay in this browser; the worldwide board is a small Worker.
const RANKED_PLAYS = 10;
const BOARD = (() => { try { const q = new URLSearchParams(location.search).get('board'); if (q && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(q)) return q; } catch {} return 'https://megaclaw-board.samuelling.workers.dev'; })();
let ranked = null, boardState = { m: null, data: null, err: null }, lastResult = null;
const utcDay = () => new Date().toISOString().slice(0, 10);
const baseId = () => (preset && (preset.base || preset.id)) || 'trainer';
const basePreset = () => PRESETS.find(p => p.id === baseId());
const fmtMs = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const bests = () => { try { return JSON.parse(localStorage.getItem('ct-best') || '{}'); } catch { return {}; } };
const better = (a, b) => !b || a.prizes > b.prizes || (a.prizes === b.prizes && a.ms < b.ms);
async function api(path, body) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(BOARD + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal } : { signal: ctl.signal });
    const j = await r.json().catch(() => ({ error: 'no answer' }));
    return r.ok ? j : { error: j.error || 'no answer' };
  } catch { return { error: 'offline' }; } finally { clearTimeout(t); }
}
async function startRanked() {
  if (!sim || sim.phase !== 'idle') return;
  const p = basePreset(); if (!p) return;
  $('rkStart').disabled = true;
  const r = await api('/start', { m: p.id });
  const day = r.day || utcDay();
  voidRanked();
  seedLuck(day + ':' + p.id);
  loadMachine(p.m, p, { forRanked: true });
  ranked = { m: p.id, run: r.run || null, day, t0: null, won: 0, prizes: 0, plays: [], online: !!r.run };
  $('rkStart').disabled = false;
  rankedUI();
  toast('Ranked run', `${RANKED_PLAYS} plays on ${esc(p.name)} as it ships. Same pile and same luck for everyone today.${ranked.online ? '' : '<br>The board isn\'t answering, so this counts toward your own best only.'}`);
  $('stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function voidRanked(reason) {
  if (!ranked) return;
  const had = ranked.plays.length || ranked.t0 != null;
  ranked = null; freeLuck(); rankedUI();
  if (reason && had) toast('Ranked run ended', esc(reason) + ' Ranked runs only count on the machine as it ships.');
}
function finishRanked() {
  const r = ranked; ranked = null; freeLuck();
  const res = { m: r.m, run: r.run, day: r.day, prizes: r.prizes, ms: Math.round(performance.now() - r.t0), plays: r.plays, online: r.online };
  const all = bests(), prev = all[r.m], mine = { prizes: res.prizes, ms: res.ms, day: res.day };
  res.newBest = better(mine, prev);
  if (res.newBest) { all[r.m] = mine; try { localStorage.setItem('ct-best', JSON.stringify(all)); } catch {} }
  lastResult = res; markCards(); rankedUI();
  showDone();
}
function showDone(msg = '') {
  const r = lastResult, d = $('rkDone'), p = PRESETS.find(x => x.id === r.m);
  $('rkScore').textContent = r.prizes;
  $('rkLine').textContent = `${r.prizes === 1 ? 'prize' : 'prizes'} in ${RANKED_PLAYS} plays on ${p.name} · ${fmtMs(r.ms)}${r.newBest ? ' · your new best here' : ''}`;
  const canSend = r.online && r.run && !r.sent;
  $('rkSend').hidden = !canSend; $('rkInit').closest('label').hidden = !canSend;
  $('rkMsg').innerHTML = msg || (r.sent ? '' : r.online ? 'Put your initials on the board.' : 'The worldwide board wasn\'t answering when this run started, so it only counts toward your own best.');
  try { $('rkInit').value = localStorage.getItem('ct-initials') || ''; } catch {}
  if (!d.open) d.showModal();
}
async function sendScore() {
  const r = lastResult, name = $('rkInit').value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
  if (name.length !== 3) { $('rkMsg').textContent = 'Three letters, like the old machines.'; return; }
  try { localStorage.setItem('ct-initials', name); } catch {}
  $('rkSend').disabled = true;
  const j = await api('/finish', { run: r.run, prizes: r.prizes, ms: r.ms, plays: r.plays, name });
  $('rkSend').disabled = false;
  if (j.error) { $('rkMsg').textContent = j.error === 'offline' ? 'Couldn\'t reach the board. Try again in a moment.' : 'The board said: ' + j.error + '.'; return; }
  r.sent = true; boardState = { m: r.m, data: j, err: null }; renderBoard();
  showDone(`<b>#${j.rankToday}</b> today · <b>#${j.rankAll}</b> all time on this machine.`);
}
function rankedUI() {
  const b = $('rkBadge'); if (!b) return;
  if (ranked) { const live = sim && sim.phase !== 'idle', done = ranked.plays.length, left = RANKED_PLAYS - done; b.hidden = false;
    b.textContent = live ? `RANKED · play ${done + 1} of ${RANKED_PLAYS} · ${ranked.prizes + ranked.won} won` : `RANKED · ${left} ${left === 1 ? 'play' : 'plays'} left · ${ranked.prizes} won`; }
  else b.hidden = true;
  const p = basePreset(); if (!p || !$('rkName')) return;
  $('rkName').textContent = p.name;
  $('rkStart').textContent = ranked ? 'Restart the ranked run' : `Start a ranked run on ${p.name}`;
  const best = bests()[p.id];
  $('rkBest').textContent = best ? `Your best here: ${best.prizes} ${best.prizes === 1 ? 'prize' : 'prizes'} in ${fmtMs(best.ms)} (${best.day}).` : 'No ranked run on this machine yet.';
}
async function loadBoard(force) {
  const m = baseId();
  if (!force && boardState.m === m && boardState.data) { renderBoard(); return; }
  boardState = { m, data: null, err: null }; renderBoard();
  const j = await api('/board?m=' + encodeURIComponent(m));
  if (boardState.m !== m) return;
  boardState = j.error ? { m, data: null, err: j.error } : { m, data: j, err: null }; renderBoard();
}
function renderBoard() {
  const el = $('rkBoard'); if (!el) return;
  const { data, err } = boardState;
  if (err) { el.innerHTML = '<p class="cap">The worldwide board isn\'t answering right now. Ranked runs still count toward your own best.</p>'; return; }
  if (!data) { el.innerHTML = '<p class="cap">Fetching the board…</p>'; return; }
  const tab = (rows, title) => `<h3>${esc(title)}</h3>` + (rows.length ? `<ol class="board">${rows.map(r => `<li><b>${esc(r.name)}</b><span>${esc(r.prizes)} ${r.prizes === 1 ? 'prize' : 'prizes'}</span><span>${esc(fmtMs(r.ms))}</span>${title.startsWith('All') ? `<span class="d">${esc(r.day)}</span>` : ''}</li>`).join('')}</ol>` : '<p class="cap">Nobody yet. Be first.</p>');
  el.innerHTML = tab(data.today, `Today (${data.day}, UTC)`) + tab(data.all, 'All time');
}
function markCards() {
  const all = bests();
  document.querySelectorAll('.card').forEach(c => { let t = c.querySelector('.best'); const b = all[c.dataset.id];
    if (!b) { t?.remove(); return; } if (!t) { t = document.createElement('span'); t.className = 'best'; c.querySelector('b').after(t); }
    t.textContent = `Best ${b.prizes}/${RANKED_PLAYS}`; });
}

// ---------------- HUD ----------------
function hud() {
  const tl = ['aim', 'shotX', 'shotZ'].includes(sim.phase) ? Math.max(0, Math.ceil(sim.timeLeft)) : 0;
  ren.setLCD(String(tl).padStart(2, '0'), 'CR ' + (sim.phase === 'idle' ? 0 : 1));
  if (ren.renderer.xr.isPresenting) {
    const hot = $('payout').classList.contains('on');
    const l1 = hot ? $('payout').textContent : (PHASE[sim.phase] || sim.phase) + (tl ? '  ' + tl + 's' : '');
    const l2 = payHud ? `${$('tFail').textContent} failed in a row · ${$('tSince').textContent} since payout` : sim.phase === 'idle' ? 'Trigger or quick pinch: coin' : 'Stick or pinch-drag: move · trigger: drop';
    ren.setBoard(l1, l2, hot);
  }
  $('phase').textContent = PHASE[sim.phase] || sim.phase;
  $('timer').textContent = ['aim', 'shotX', 'shotZ'].includes(sim.phase) ? Math.max(0, sim.timeLeft).toFixed(0) + 's' : '';
  if (!reveal) return;
  const o = eng.nextOdds();
  $('hOdds').textContent = cur.payout.mode === 'fair' ? 'n/a (fair)' : o == null ? `power ×${eng.vMul.toFixed(2)}` : (o * 100).toFixed(0) + '%';
  $('hThis').textContent = lastPlay ? (cur.payout.mode === 'auto' ? `×${lastPlay.vMul.toFixed(2)}` : lastPlay.strong ? 'STRONG' : 'weak') : '–';
  $('hSince').textContent = eng.since + (eng.armed ? ' (armed)' : '');
  $('hBankRow').style.display = cur.payout.mode === 'profit' ? '' : 'none';
  $('hBank').textContent = `${money(eng.bank)} / ${money(cur.payout.prizeCost)}`;
  $('hVolt').textContent = sim.volt ? sim.volt.toFixed(0) + ' V' : 'off';
  const g = sim.gripInfo;
  if (g && g.cap) {
    const scale = Math.max(g.cap, g.load, 0.5) * 1.15;
    $('gCap').style.width = (g.cap / scale * 100) + '%'; $('gLoad').style.left = (Math.min(g.load, scale) / scale * 100) + '%';
    $('hGrip').textContent = `${g.cap.toFixed(2)} N vs ${g.load.toFixed(2)} N ${g.state === 'slipping' ? '· slipping' : ''}`;
  } else { $('gCap').style.width = '0'; $('gLoad').style.left = '0'; $('hGrip').textContent = ''; }
}

// ---------------- payout HUD ----------------
// "Payout grab" = a play the board chose to give full strength (or, on adaptive boards, a boosted one).
const isPayout = (h) => cur.payout.mode === 'auto' ? (h.vMul || 1) >= 1.05 : !!h.strong;
function payoutBanner() {
  if (!payHud || !lastPlay || cur.payout.mode === 'fair') return;
  if (!isPayout(lastPlay)) return;
  const b = $('payout');
  b.textContent = cur.payout.mode === 'auto' ? `BOOSTED GRAB ×${lastPlay.vMul.toFixed(2)}` : 'PAYOUT GRAB';
  clearTimeout(payoutT); b.classList.add('on');
  snd.payout();
}
function renderTally() {
  $('tally').classList.toggle('on', payHud);
  $('payBtn').textContent = 'Payout HUD: ' + (payHud ? 'on' : 'off');
  if (!payHud) return;
  const H = eng.hist;
  let fail = 0, total = 0;
  for (let i = H.length - 1; i >= 0; i--) { if (H[i].ghost) continue; if (H[i].won) break; fail++; }
  for (const h of H) if (!h.ghost && !h.won) total++;
  $('tFail').textContent = fail;
  $('tFailL').textContent = `failed grab${fail === 1 ? '' : 's'} in a row · ${total} total`;
  if (cur.payout.mode === 'fair') { $('tSince').textContent = '–'; $('tSinceL').textContent = 'no payout logic on this machine'; return; }
  let k = 0, seen = false;
  for (let i = H.length - 1; i >= 0; i--) { if (isPayout(H[i])) { seen = true; break; } k++; }
  $('tSince').textContent = k;
  $('tSinceL').textContent = seen ? `play${k === 1 ? '' : 's'} since the last payout grab` : `play${k === 1 ? '' : 's'}, no payout grab yet`;
}
function togglePay() {
  payHud = !payHud;
  try { localStorage.setItem('ct-payout-hud', payHud ? '1' : '0'); } catch {}
  if (!payHud) $('payout').classList.remove('on');
  renderTally();
}

// ---------------- stats ----------------
function renderStats() {
  renderTally();
  const mine = eng.hist.filter(h => !h.ghost);
  const plays = mine.length, wins = mine.reduce((a, h) => a + (h.won || 0), 0), strong = mine.filter(h => h.strong).length;
  const spent = plays * cur.payout.playCost;
  const sw = mine.filter(h => h.strong && h.won).length;
  const cells = [
    [plays, 'plays'], [money(spent), 'spent'], [wins, 'prizes won'],
    [wins ? money(spent / wins) : '—', 'cost per prize'],
    [cur.payout.mode === 'fair' || cur.payout.mode === 'auto' ? '—' : strong, 'strong plays you got'],
    [strong ? Math.round(sw / strong * 100) + '%' : '—', 'strong plays converted'],
  ];
  $('stats').innerHTML = cells.map(([v, l]) => `<div class="stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
  $('strip').innerHTML = eng.hist.slice(-80).map(h => `<i class="${h.strong ? 's ' : ''}${h.won ? 'w' : h.outcome === 'dropped' ? 'l' : ''}${h.ghost ? ' g' : ''}" title="${h.ghost ? 'stranger · ' : ''}${h.strong ? 'strong' : 'weak'} · ${esc(h.outcome)}"></i>`).join('') || '<span class="cap">No plays yet.</span>';
}

function crowd(n) {
  if (sim.phase !== 'idle') return;
  if (ranked) { toast('Not during a ranked run', 'Strangers playing would use up the machine\'s luck. Finish the run first.'); return; }
  const seen = [];
  for (let i = 0; i < n; i++) {
    const d = eng.decide();
    const strong = cur.payout.mode === 'fair' ? true : cur.payout.mode === 'auto' ? eng.vMul > 1.05 : d.strong;
    const won = Math.random() < (strong ? 0.4 : 0.03) ? 1 : 0;
    eng.settle({ won, outcome: won ? 'win' : strong ? 'dropped' : 'miss', ghost: true });
    seen.push(strong ? (won ? 'strong grip, WON' : 'strong grip, fumbled') : (won ? 'weak grip, lucky win' : 'weak grip'));
  }
  // what a bystander can count: plays since the last strong-looking grip
  let k = 0; for (let i = eng.hist.length - 1; i >= 0 && !eng.hist[i].strong; i--) k++;
  $('crowdNote').textContent = `You saw: ${seen.join(' · ')}. Plays since the last strong-looking grip: ${k}.`;
  renderStats();
}

// ---------------- lab ----------------
function chart(el, data, { xlab, ylab, fmt = (v) => v.toFixed(2), ref = null, color = '#ff3ea5' }) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); el.innerHTML = ''; el.appendChild(s);
  const draw = () => {
    const W = s.clientWidth, H = s.clientHeight, L = 40, B = 30, T = 12, Rr = 10;
    if (W < 80 || H < 80) return;
    const vals = data.map(d => d.v).filter(v => v != null && isFinite(v));
    const max = Math.max(ref ?? 0, ...vals, 1e-6) * 1.1;
    const bw = (W - L - Rr) / data.length;
    let h = '';
    for (let i = 0; i <= 4; i++) { const y = T + (H - T - B) * (1 - i / 4); h += `<line x1="${L}" x2="${W - Rr}" y1="${y}" y2="${y}" stroke="#33214a"/><text x="${L - 6}" y="${y + 4}" fill="#b7a6cf" font-size="11" text-anchor="end">${esc(fmt(max * i / 4))}</text>`; }
    data.forEach((d, i) => {
      if (d.v == null || !isFinite(d.v)) return;
      const hh = (H - T - B) * d.v / max, x = L + i * bw + 1;
      h += `<rect x="${x}" y="${H - B - hh}" width="${Math.max(1, bw - 2)}" height="${hh}" rx="2" fill="${d.c || color}"/>`;
    });
    const step = Math.ceil(data.length / (W < 420 ? 6 : 12));
    data.forEach((d, i) => { if (i % step === 0) h += `<text x="${L + i * bw + bw / 2}" y="${H - B + 15}" fill="#b7a6cf" font-size="11" text-anchor="middle">${esc(d.x)}</text>`; });
    if (ref != null) { const y = T + (H - T - B) * (1 - ref / max); h += `<line x1="${L}" x2="${W - Rr}" y1="${y}" y2="${y}" stroke="#ffd23f" stroke-dasharray="4 4"/>`; }
    h += `<text x="${W - Rr}" y="${H - 2}" fill="#b7a6cf" font-size="11" text-anchor="end">${esc(xlab)}</text><text x="${L}" y="10" fill="#b7a6cf" font-size="11">${esc(ylab)}</text>`;
    s.innerHTML = h;
  };
  new ResizeObserver(draw).observe(s);
}

function runLab() {
  const pay = cur.payout;
  const skill = +$('labSkill').value / 100, luck = +$('labLuck').value / 100;
  const base = monteCarlo(pay, { skill, luck });
  const hz = base.hazard.slice(0, 31).map((v, k) => ({ x: k, v }));
  const gmax = 40, gh = new Array(gmax + 1).fill(0);
  for (const g of base.gaps) gh[Math.min(gmax, g)]++;
  const gaps = gh.map((n, i) => ({ x: i === gmax ? gmax + '+' : i, v: base.gaps.length ? n / base.gaps.length : 0 }));
  const strat = [];
  for (let k = 0; k <= 15; k++) { const r = monteCarlo(pay, { skill, luck, waitK: k, plays: 20000 }); strat.push({ x: k, v: r.strategy.costPerWin, c: k === 0 ? '#2ff3dc' : '#ff3ea5' }); }
  const best = strat.reduce((a, b) => (b.v < a.v ? b : a));
  $('labOut').innerHTML = `
    <div class="stats"><div class="stat"><b>${esc(money(base.costPerWin))}</b><span>cost per prize</span></div><div class="stat"><b>${esc((base.payout * 100).toFixed(0))}%</b><span>of revenue paid out</span></div><div class="stat"><b>${esc(best.x)}</b><span>best plays to wait</span></div></div>
    <h3>Chance the next play is strong, after k plays without one</h3><div class="fig" id="f1"></div>
    <p class="cap">Flat means independent draws: streaks tell you nothing. Rising means a counter or cycle: misses build toward a strong play. A wall at N means fixed.</p>
    <h3>Gaps between strong plays</h3><div class="fig" id="f2"></div>
    <p class="cap">A spike means a metronome (counter). A smear across 1..N means a shuffled cycle. A long decaying tail means dice.</p>
    <h3>Your cost per prize if you only step in after k non-strong plays</h3><div class="fig" id="f3"></div>
    <p class="cap">Teal is playing blind (k = 0). This is the operator's "watch for losing streaks" advice, priced out. It assumes you can see strangers' grips and only pay for your own plays.</p>`;
  chart($('f1'), hz, { xlab: 'plays since last strong', ylab: 'P(strong next)', fmt: v => (v * 100).toFixed(0) + '%' });
  chart($('f2'), gaps, { xlab: 'plays between strong grips', ylab: 'share', fmt: v => (v * 100).toFixed(0) + '%', color: '#2ff3dc' });
  chart($('f3'), strat, { xlab: 'k (plays you wait)', ylab: '$ per prize', fmt: v => '$' + v.toFixed(0) });
}

// ---------------- tune UI ----------------
const rng = (id, label, min, max, step, val, unit = '') => `<label class="f">${esc(label)} <output id="o-${id}">${esc(val)}${esc(unit)}</output><input type="range" id="t-${id}" min="${min}" max="${max}" step="${step}" value="${val}" data-unit="${unit}"></label>`;
const sel = (id, label, opts, val) => `<label class="f">${esc(label)}<select id="t-${id}">${opts.map(([v, t]) => `<option value="${esc(v)}" ${v == val ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
function buildTune() {
  const P = cur.payout;
  $('tunePay').innerHTML = sel('mode', 'Mode', Object.entries(MODES).map(([k, v]) => [k, v.label]), P.mode)
    + rng('N', 'N (cycle / 1-in-N)', 2, 30, 1, P.N)
    + rng('guarantee', 'Guarantee after', 5, 50, 1, P.guarantee)
    + rng('playCost', 'Price per play', 0.25, 5, 0.25, P.playCost, '$')
    + rng('prizeCost', 'Prize cost', 0.5, 20, 0.5, P.prizeCost, '$')
    + rng('payoutPct', 'Payout target', 5, 60, 1, P.payoutPct, '%')
    + sel('resetOn', 'Counter resets when', [['strong', 'a strong play is given'], ['prize', 'a prize is detected']], P.resetOn);
  $('tuneVolt').innerHTML = rng('pickupV', 'Pickup (grab)', 5, 48, 1, cur.pickupV, 'V') + rng('carryV', 'Carry', 5, 48, 1, cur.carryV, 'V')
    + rng('strongV', 'Strong / bonus', 5, 48, 1, cur.strongV, 'V') + rng('holdTime', 'Strength time', 0, 3, 0.1, cur.holdTime, 's');
  $('tunePhys').innerHTML = sel('format', 'Cabinet', Object.entries(FORMATS).map(([k, v]) => [k, v.label]), cur.format || 'standard')
    + rng('clawScale', 'Claw size', 0.5, 9, 0.05, cur.clawScale ?? 1, '×')
    + sel('prongs', 'Claw', [[3, '3-prong'], [2, '2-prong']], cur.prongs) + sel('tips', 'Finger tips', [['', 'Hooked wire'], ['pad', 'Flat rubber pads']], cur.tips || '')
    + rng('torque48', 'Coil strength at 48 V', 0.01, 120, 0.01, cur.torque48, ' N·m')
    + rng('openAngle', 'Claw opening', 0.6, 1.2, 0.05, cur.openAngle, ' rad') + rng('prongLen', 'Prong length', 0.7, 6, 0.05, cur.prongLen, '×')
    + rng('dropLimit', 'Drop-depth limit', 0.3, 3, 0.01, cur.dropLimit, ' m') + rng('gantrySpeed', 'Gantry speed', 0.08, 0.4, 0.01, cur.gantrySpeed, ' m/s')
    + rng('gantryAccel', 'Gantry jerk', 0.5, 6, 0.1, cur.gantryAccel, ' m/s²') + rng('chuteLip', 'Chute guard', 0.01, 0.18, 0.01, cur.chuteLip, ' m')
    + rng('fabricGrip', 'Fabric grip', 0.3, 1.5, 0.05, cur.fabricGrip, '×') + rng('timer', 'Game timer', 5, 60, 1, cur.timer, 's')
    + sel('controls', 'Controls', [['joystick', 'Joystick'], ['oneshot', 'Two-button one-shot']], cur.controls)
    + sel('shelf', 'Display shelf', [['', 'none'], ['1', 'yes']], cur.shelf ? '1' : '')
    + sel('music', 'Cabinet music', Object.entries(STYLES).map(([k, v]) => [k, v.label]), cur.music || 'arcade');
  $('tuneTypes').innerHTML = CATEGORIES.map(c => `<div class="cat"><b>${esc(c)}</b>` + PRIZE_KEYS.filter(k => PRIZES[k].cat === c).map(k => `<label title="${esc(PRIZES[k].note)}"><input type="checkbox" value="${k}" ${cur.prize.types.includes(k) ? 'checked' : ''}> ${esc(PRIZES[k].label)}</label>`).join('') + '</div>').join('');
  const SZ = { S: 'S (small)', M: 'M (standard)', L: 'L (large)', XL: 'XL (big)', J: 'J (jumbo)' };
  const fill0 = cur.prize.fill ?? +(sim.targetCount() / fillCount({ ...cur, prize: { ...cur.prize, fill: 1 } })).toFixed(2);
  $('tunePrize').innerHTML = sel('size', 'Size', Object.keys(SIZES).map(k => [k, SZ[k] || k]), cur.prize.size) + rng('fill', 'Fill level', 0.1, 3, 0.05, fill0, '')
    + sel('packing', 'Packing', [['loose', 'Loose'], ['tight', 'Tight-packed']], cur.prize.packing);
  document.querySelectorAll('#p-tune input[type=range]').forEach(i => i.addEventListener('input', () => { $('o-' + i.id.slice(2)).textContent = i.value + i.dataset.unit; }));
  // fill: show it as a percentage of one full layer, and the prize count it works out to
  const fillOut = () => { let types = [...document.querySelectorAll('#tuneTypes input:checked')].map(i => i.value);
    if (types.length && types.every(t => cur.prize.types.includes(t)) && cur.prize.types.every(t => types.includes(t))) types = cur.prize.types; // keep the stocked mix's weights
    const f = +$('t-fill').value, n = fillCount({ ...cur, prize: { ...cur.prize, types: types.length ? types : ['bear'], size: $('t-size').value, fill: f } });
    $('o-fill').textContent = `${Math.round(f * 100)}% · ${n} prize${n === 1 ? '' : 's'}${f > 1.05 ? ' (piled)' : ''}`; };
  $('t-fill').addEventListener('input', fillOut); $('t-size').addEventListener('change', fillOut); $('tuneTypes').addEventListener('change', fillOut); fillOut();
  // picking a cabinet suggests a claw that fits it (you can still override)
  const FIT = { standard: [1, 1.45, 0.06, 0.78], mini: [0.55, 0.9, 0.0045, 0.36], jumbo: [2.4, 3.1, 6, 1.42], giant: [4, 5.2, 60, 2.2], human: [8.3, 3.9, 6, 2.75], ufo: [1, 1.22, 0.3, 0.84] };
  $('t-format').addEventListener('change', () => { const f = FIT[$('t-format').value]; if (!f) return;
    for (const [id, val] of [['clawScale', f[0]], ['prongLen', f[1]], ['torque48', f[2]], ['dropLimit', f[3]]]) { $('t-' + id).value = val; $('t-' + id).dispatchEvent(new Event('input')); } });
  const mn = () => { $('modeNote').textContent = MODES[$('t-mode').value].short; };
  $('t-mode').addEventListener('change', mn); mn();
}
function readTune() {
  const v = (id) => $('t-' + id).value, n = (id) => +v(id);
  const m = mk({});
  Object.assign(m, cur);
  m.payout = { ...cur.payout, mode: v('mode'), N: n('N'), guarantee: n('guarantee'), playCost: n('playCost'), prizeCost: n('prizeCost'), payoutPct: n('payoutPct'), resetOn: v('resetOn') };
  for (const k of ['pickupV', 'carryV', 'strongV', 'holdTime', 'openAngle', 'prongLen', 'dropLimit', 'gantrySpeed', 'gantryAccel', 'chuteLip', 'fabricGrip', 'timer', 'clawScale', 'torque48']) m[k] = n(k);
  m.format = v('format'); m.tips = v('tips') || undefined; m.dropLimit = Math.min(m.dropLimit, FORMATS[m.format].TOP - 0.02);
  m.prongs = n('prongs'); m.controls = v('controls'); m.shelf = !!v('shelf'); m.music = v('music');
  const types = [...document.querySelectorAll('#tuneTypes input:checked')].map(i => i.value);
  m.prize = { types: types.length ? types : ['bear'], size: v('size'), fill: n('fill'), packing: v('packing') };
  m.prize.count = fillCount(m); // fallback if the fill override is later cleared
  return m;
}

// ---------------- input ----------------
function bindInput() {
  const pad = $('pad'), knob = $('knob');
  let pid = null;
  const setPad = (e) => {
    const r = pad.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2);
    const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    padV = { x: Math.abs(dx) > 0.2 ? dx : 0, z: Math.abs(dy) > 0.2 ? dy : 0 };
    knob.style.transform = `translate(${dx * 32}px,${dy * 32}px)`;
  };
  pad.addEventListener('pointerdown', (e) => { pid = e.pointerId; pad.setPointerCapture(pid); setPad(e); audio(); e.preventDefault(); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === pid) setPad(e); });
  const up = (e) => { if (e.pointerId !== pid) return; pid = null; padV = { x: 0, z: 0 }; knob.style.transform = ''; };
  pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  for (const id of ['shotX', 'shotZ']) {
    const b = $(id);
    b.addEventListener('pointerdown', (e) => { audio(); if (sim.phase === 'idle') coin(); shotHeld = id; b.setPointerCapture(e.pointerId); e.preventDefault(); });
    const rel = () => { shotHeld = null; };
    b.addEventListener('pointerup', rel); b.addEventListener('pointercancel', rel);
  }
  $('act').addEventListener('click', act);
  addEventListener('keydown', (e) => {
    if (e.target.closest('input,select')) return;
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'enter') { e.preventDefault(); if (!e.repeat) { if (cur.controls === 'oneshot' && ['shotX', 'shotZ'].includes(sim.phase)) keys.add('hold'); else act(); } if (cur.controls === 'oneshot') keys.add('hold'); return; }
    if (k === 'c') coin();
    if (k === 'h') toggleReveal();
    if (k === 'p') togglePay();
    if (k === 'v') cycleStereo();
    if (k === 'g') cycleStereo(ren.stereoMode === 'anaglyph' ? 'off' : 'anaglyph');
    if (k === 'm') $('sndBtn').click();
    if (k === 'b') setPlace(PLACES[(PLACES.findIndex(p => p[0] === place) + 1) % PLACES.length][0]);
    if ('12345'.includes(k)) view(Object.keys(VIEWS)[+k - 1]);
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'w', 'a', 's', 'd'].includes(k)) { e.preventDefault(); keys.add(k); }
  });
  addEventListener('keyup', (e) => { keys.delete(e.key.toLowerCase()); if (e.key === ' ' || e.key === 'Enter') keys.delete('hold'); });
}
let padV = { x: 0, z: 0 }, shotHeld = null;
const remote = { x: 0.5, z: 0.5 }; // Invisible Hands joystick, 0.5 = centred
function readInput() {
  let x = padV.x, z = padV.z;
  if (keys.has('arrowleft') || keys.has('a')) x = -1;
  if (keys.has('arrowright') || keys.has('d')) x = 1;
  if (keys.has('arrowup') || keys.has('w')) z = -1;
  if (keys.has('arrowdown') || keys.has('s')) z = 1;
  const xr = ren.renderer.xr.isPresenting ? xrInput() : null;
  if (xr && (xr.x || xr.z)) { x = xr.x; z = xr.z; }
  if (!x && Math.abs(remote.x - 0.5) > 0.04) x = (remote.x - 0.5) * 2; // a remote stick only counts while yours is centred
  if (!z && Math.abs(remote.z - 0.5) > 0.04) z = (remote.z - 0.5) * 2;
  input.x = x; input.z = z;
  input.hold = cur.controls === 'oneshot' && (keys.has('hold') || (shotHeld === 'shotX' && sim.phase === 'shotX') || (shotHeld === 'shotZ' && sim.phase === 'shotZ'));
  sim.input.x = x; sim.input.z = z; sim.input.hold = input.hold;
  if (input.drop) { sim.input.drop = true; input.drop = false; }
}

function view(name) {
  const blocked = ren.view(name);
  document.querySelectorAll('#views button').forEach(b => b.classList.toggle('on', b.dataset.v === name));
  if (blocked) toast('Blocked', 'The next machine is in the way. This is as far as you can lean.', 2200);
}
// cabinet placement: alone, or flush against neighbours (which blocks walking round that side)
const PLACES = [['none', 'Alone'], ['left', 'Machine on the left'], ['right', 'Machine on the right'], ['both', 'Middle of a row']];
let place = 'none'; try { place = localStorage.getItem('ct-place') || 'none'; } catch {}
function setPlace(mode) {
  place = mode; ren.setNeighbors(mode); ren.setReach(mode);
  document.querySelectorAll('#place button').forEach(b => b.classList.toggle('on', b.dataset.p === mode));
  document.querySelectorAll('#views button').forEach(b => { const bl = (b.dataset.v === 'left' && (mode === 'left' || mode === 'both')) || (b.dataset.v === 'right' && (mode === 'right' || mode === 'both')); b.textContent = VIEWS[b.dataset.v].label.replace('side', bl ? 'lean' : 'side').replace('Left lean', 'Lean left').replace('Right lean', 'Lean right'); });
  try { localStorage.setItem('ct-place', mode); } catch {}
}
function toggleReveal() { reveal = !reveal; $('hand').classList.toggle('on', reveal); $('revealBtn').textContent = reveal ? "Hide the machine's hand" : "Show the machine's hand"; }

// ---------------- VR / stereo ----------------
const STEREO = ['off', 'sbs', 'cross', 'anaglyph'], STL = { off: 'off', sbs: 'side-by-side', cross: 'cross-eyed', anaglyph: 'red-cyan' };
function cycleStereo(to) {
  const m = typeof to === 'string' ? to : STEREO[(STEREO.indexOf(ren.stereoMode) + 1) % STEREO.length];
  ren.setStereo(m);
  $('agBtn').classList.toggle('on', m === 'anaglyph'); $('agPanel').hidden = m !== 'anaglyph';
  $('stBtn').textContent = 'Stereo: ' + STL[m];
  $('stage').classList.toggle('st', m !== 'off');
  $('gyBtn').hidden = m === 'off' || !('DeviceOrientationEvent' in window) || !matchMedia('(pointer:coarse)').matches;
  if (m === 'off' && ren.gyro) { ren.setGyro(false); $('gyBtn').textContent = 'Gyro look: off'; }
}
// coloured 3D glasses: settings persist
let AG = { glasses: 'dubois', depth: 1.2, plane: 'claw', swap: false };
try { Object.assign(AG, JSON.parse(localStorage.getItem('ct-anaglyph') || '{}')); } catch {}
function setupGlasses() {
  $('agType').value = AG.glasses; $('agDepth').value = AG.depth; $('agDepthO').textContent = AG.depth + '×'; $('agPlane').value = AG.plane; $('agSwap').checked = AG.swap;
  ren.setAnaglyph(AG);
  const upd = () => {
    AG = { glasses: $('agType').value, depth: +$('agDepth').value, plane: $('agPlane').value, swap: $('agSwap').checked };
    $('agDepthO').textContent = AG.depth + '×'; ren.setAnaglyph(AG); if (hands) hands.recenter('depth3d');
    try { localStorage.setItem('ct-anaglyph', JSON.stringify(AG)); } catch {}
  };
  for (const id of ['agType', 'agDepth', 'agPlane', 'agSwap']) $(id).addEventListener('input', upd);
  $('agBtn').addEventListener('click', () => cycleStereo(ren.stereoMode === 'anaglyph' ? 'off' : 'anaglyph'));
}
async function toggleGyro() {
  if (ren.gyro) { ren.setGyro(false); $('gyBtn').textContent = 'Gyro look: off'; return; }
  try { if (typeof DeviceOrientationEvent.requestPermission === 'function' && (await DeviceOrientationEvent.requestPermission()) !== 'granted') throw 0; }
  catch { toast('No motion access', 'This view can\'t read the phone\'s motion sensors here. Open it at linglab.org/clawtrainer in Safari.'); return; }
  ren.setGyro(true); $('gyBtn').textContent = 'Gyro look: on';
}
async function setupVR() {
  if (!navigator.xr) return;
  let ok = false; try { ok = await navigator.xr.isSessionSupported('immersive-vr'); } catch {}
  if (!ok) return;
  const b = $('vrBtn'); b.hidden = false;
  b.addEventListener('click', async () => {
    if (ren.renderer.xr.isPresenting) { ren.renderer.xr.getSession()?.end(); return; }
    audio();
    try {
      const sess = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking'] });
      await ren.renderer.xr.setSession(sess);
      b.textContent = 'Exit VR';
      sess.addEventListener('end', () => { b.textContent = 'Enter VR'; });
    } catch (err) { toast('VR unavailable', esc(err.message || err)); }
  });
  // pinch-and-drag (hands / transient pointers) and trigger taps
  for (let i = 0; i < 2; i++) {
    const c = ren.renderer.xr.getController(i); ren.rig.add(c);
    c.addEventListener('selectstart', () => { xrPinch[i] = { x: c.position.x, z: c.position.z, t: performance.now(), moved: 0 }; });
    c.addEventListener('selectend', () => { const p = xrPinch[i]; xrPinch[i] = null; if (p && p.moved < 0.02 && performance.now() - p.t < 450) act(); });
    xrCtl[i] = c;
  }
}
const xrPinch = [null, null], xrCtl = [], xrPrev = { trig: [false, false], turn: false };
function xrInput() {
  const sess = ren.renderer.xr.getSession(); if (!sess) return null;
  let x = 0, z = 0;
  let k = 0;
  for (const src of sess.inputSources) {
    const gp = src.gamepad; const i = k++;
    if (gp) {
      const ax = gp.axes.length >= 4 ? [gp.axes[2], gp.axes[3]] : [gp.axes[0] || 0, gp.axes[1] || 0];
      if (src.handedness === 'right' && Math.abs(ax[0]) > 0.75 && Math.abs(ax[1]) < 0.5) { // snap-turn around the cabinet
        if (!xrPrev.turn) { const a = -Math.sign(ax[0]) * Math.PI / 6, r = ren.rig, cx = 0, cz = 0, dx = r.position.x - cx, dz = r.position.z - cz;
          r.position.x = cx + dx * Math.cos(a) + dz * Math.sin(a); r.position.z = cz - dx * Math.sin(a) + dz * Math.cos(a); r.rotation.y += a; xrPrev.turn = true; }
      } else {
        if (src.handedness === 'right') xrPrev.turn = false;
        if (Math.abs(ax[0]) > 0.15 || Math.abs(ax[1]) > 0.15) { x = ax[0]; z = ax[1]; }
      }
      const trig = !!gp.buttons[0]?.pressed;
      if (trig && !xrPrev.trig[i % 2] && src.targetRayMode !== 'transient-pointer') act();
      xrPrev.trig[i % 2] = trig;
    }
  }
  xrPinch.forEach((p, i) => { // drag a pinch: hand movement steers the gantry
    if (!p) return; const c = xrCtl[i]; const dx = c.position.x - p.x, dz = c.position.z - p.z; p.moved = Math.max(p.moved, Math.hypot(dx, dz));
    const cs = Math.cos(-ren.rig.rotation.y), sn = Math.sin(-ren.rig.rotation.y);
    const wx = dx * cs - dz * sn, wz = dx * sn + dz * cs;
    if (Math.hypot(wx, wz) > 0.012) { x = Math.max(-1, Math.min(1, wx / 0.05)); z = Math.max(-1, Math.min(1, wz / 0.05)); }
  });
  return { x, z };
}

// ---------------- boot ----------------
// ---- Invisible Hands: other apps (or a friend with the console or MEGA·CV) can move this machine ----
let hands = null, winPulse = 0;
const lin = (v, lo, hi) => lo + v * (hi - lo), unlin = (x, lo, hi) => Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
function syncSlider(id, val, digits = 1) { // keep the Tune tab honest when a remote hand moves a value
  const el = $('t-' + id), o = $('o-' + id); if (!el) return;
  el.value = val; if (o) o.textContent = (+val).toFixed(digits) + (el.dataset.unit || '');
}
function setupHands() {
  if (!globalThis.InvisibleHands) return;
  const volt = (k, label) => ({ id: k, label, get: () => unlin(cur[k], 0, 48), set: v => { voidRanked('A remote hand changed the coil.'); cur[k] = sim.m[k] = lin(v, 0, 48); syncSlider(k, cur[k]); } });
  hands = InvisibleHands.create({
    app: 'clawtrainer', name: 'MEGAclaw',
    params: [
      { id: 'stickX', label: 'Joystick left–right', get: () => remote.x, set: v => { remote.x = v; } },
      { id: 'stickZ', label: 'Joystick back–front', get: () => remote.z, set: v => { remote.z = v; } },
      { id: 'coin', label: 'Insert coin', kind: 'trig', get: () => 0, set: v => { if (v > 0.5 && sim.phase === 'idle') coin(); } },
      { id: 'drop', label: 'Drop the claw', kind: 'trig', get: () => 0, set: v => { if (v > 0.5 && sim.phase === 'aim') act(); } },
      volt('pickupV', 'Pickup volts (weak play)'),
      volt('carryV', 'Carry volts (weak play)'),
      volt('strongV', 'Payout-play volts'),
      { id: 'forceStrong', label: "Operator's thumb: make this play strong", kind: 'trig', get: () => 0,
        set: v => { if (v > 0.5 && sim.play && sim.phase !== 'idle') { voidRanked("The operator's thumb made a play strong."); sim.play.strong = true; } } },
      { id: 'gantrySpeed', label: 'Gantry speed', get: () => unlin(cur.gantrySpeed, 0.08, 0.4), set: v => { voidRanked('A remote hand changed the gantry speed.'); cur.gantrySpeed = sim.m.gantrySpeed = lin(v, 0.08, 0.4); syncSlider('gantrySpeed', cur.gantrySpeed, 2); } },
      { id: 'bump', label: 'Bump the cabinet', kind: 'trig', get: () => 0, set: v => { if (v > 0.5) { voidRanked('Someone bumped the cabinet.'); bumpCabinet(); } } },
      { id: 'orbit', label: 'Camera swing', get: () => orbitGet(), set: v => orbitSet(v) },
      { id: 'music', label: 'Music volume', get: () => snd.set.music, set: v => { snd.set.music = v; snd.apply(); const el = $('mix-music'); if (el) el.value = Math.round(v * 100); } },
      { id: 'depth3d', label: '3D-glasses depth', get: () => unlin(AG.depth, 0.3, 3), set: v => { AG.depth = +lin(v, 0.3, 3).toFixed(2); ren.setAnaglyph(AG); $('agDepth').value = AG.depth; $('agDepthO').textContent = AG.depth.toFixed(1) + '×'; } },
    ],
    outs: [
      { id: 'clawX', label: 'Claw left–right', get: () => unlin(sim.gpos.x, -CABW() / 2, CABW() / 2) },
      { id: 'clawZ', label: 'Claw back–front', get: () => unlin(sim.gpos.z, -CABD() / 2, CABD() / 2) },
      { id: 'clawDepth', label: 'Claw depth', get: () => Math.max(0, Math.min(1, sim.depth() / (cur.dropLimit || 1))) },
      { id: 'coil', label: 'Coil voltage', get: () => Math.max(0, Math.min(1, (sim.volt || 0) / 48)) },
      { id: 'strong', label: 'Payout play', get: () => (sim.play && sim.phase !== 'idle' && sim.play.strong ? 1 : 0) },
      { id: 'win', label: 'Win', get: () => (performance.now() < winPulse ? 1 : 0) },
      { id: 'stock', label: 'Prizes left', get: () => Math.max(0, Math.min(1, sim.aliveCount() / Math.max(1, sim.targetCount()))) },
    ],
  });
  $('handsBox').append(hands.panel());
  $('handsBadge').append(hands.badge());
  tagHands();
}
const CABW = () => CAB.W, CABD = () => CAB.D;
// put the Invisible Hands mark beside each control a remote hand can move (Tune is rebuilt per machine)
function tagHands() {
  if (!hands) return;
  for (const id of ['pickupV', 'carryV', 'strongV', 'gantrySpeed']) { const o = $('o-' + id); if (o && !o.parentNode.querySelector('.ih-tag-slot')) { const sp = document.createElement('span'); sp.className = 'ih-tag-slot'; sp.append(hands.tag(id)); o.before(sp); } }
  for (const [id, el] of [['depth3d', $('agDepthO')], ['music', $('mix-music')]]) if (el && !el.parentNode.querySelector('.ih-tag-slot')) { const sp = document.createElement('span'); sp.className = 'ih-tag-slot'; sp.append(hands.tag(id)); el.before(sp); }
}
function bumpCabinet() { // a shove from outside: every prize gets a small random kick
  for (const p of sim.plush) if (p.alive) { const m = p.body.mass(); p.body.applyImpulse({ x: (Math.random() - 0.5) * 0.25 * m, y: 0.35 * m, z: (Math.random() - 0.5) * 0.25 * m }, true); }
  snd.thump && snd.thump(0.6);
}
function orbitGet() {
  const c = ren.camera.position, t = ren.controls.target; return unlin(Math.atan2(c.x - t.x, c.z - t.z), -1.2, 1.2);
}
function orbitSet(v) {
  if (ren.renderer.xr.isPresenting) return;
  const t = ren.controls.target, c = ren.camera.position, a = lin(v, -1.2, 1.2), r = Math.hypot(c.x - t.x, c.z - t.z);
  c.x = t.x + Math.sin(a) * r; c.z = t.z + Math.cos(a) * r;
}

// back-wall decor follows the machine's kind (its music tells us which)
function themeOf(m) {
  if (m.human) return 'space';
  if (m.format === 'ufo') return 'ufo';
  return { arcade: 'arcade', kawaii: 'kawaii', carnival: 'carnival', cpop: 'cpop', eurodance: 'eurodance', lounge: 'casino', gacha: 'gacha', ragtime: 'vintage', darkwave: 'shark' }[m.music] || 'arcade';
}

// ---- mirror mode: your face in the circle on the back wall. The camera stays in this page; nothing is sent anywhere. ----
let mirror = null; // { stream, video, timer, det }
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3';
async function faceDetector() {
  if ('FaceDetector' in globalThis) { try { const fd = new globalThis.FaceDetector({ fastMode: true, maxDetectedFaces: 1 }); return { detect: async (v) => { const f = (await fd.detect(v))[0]; return f && f.boundingBox; } }; } catch {} }
  try {
    const { FilesetResolver, FaceDetector } = await import(MP + '/vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks(MP + '/wasm');
    const fd = await FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite', delegate: 'GPU' }, runningMode: 'VIDEO', minDetectionConfidence: 0.5 });
    return { detect: async (v) => { const d = fd.detectForVideo(v, performance.now()).detections[0]; if (!d) return null; const b = d.boundingBox; return { x: b.originX, y: b.originY, width: b.width, height: b.height }; } };
  } catch (e) { console.warn('no face detector', e); return null; }
}
async function toggleMirror() {
  const btn = $('mirBtn');
  if (mirror) { clearInterval(mirror.timer); mirror.stream.getTracks().forEach(t => t.stop()); mirror = null; ren.setMirror(null); btn.textContent = 'Mirror: off'; btn.classList.remove('on'); return; }
  btn.textContent = 'Mirror: asking…';
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); }
  catch { btn.textContent = 'Mirror: off'; toast('No camera', 'Mirror mode needs camera access. The circle keeps its decor.'); return; }
  const video = Object.assign(document.createElement('video'), { srcObject: stream, muted: true, playsInline: true }); await video.play();
  mirror = { stream, video, det: null, c: { x: 0.5, y: 0.45, s: 0.9 } };
  ren.setMirror(video); btn.textContent = 'Mirror: on'; btn.classList.add('on');
  mirror.det = await faceDetector();
  if (!mirror) return;
  if (!mirror.det) toast('Mirror on', 'Face tracking isn\'t available in this browser, so the mirror shows the middle of the camera.');
  let busy = false;
  mirror.timer = setInterval(async () => {
    if (!mirror || busy || video.readyState < 2) return; busy = true;
    try {
      const b = mirror.det && await mirror.det.detect(video), c = mirror.c, vw = video.videoWidth, vh = video.videoHeight;
      if (b) { // aim at the face, a little above centre, framed to about 1.8 face-heights
        const tx = (b.x + b.width / 2) / vw, ty = (b.y + b.height * 0.45) / vh, ts = Math.min(1, (b.height * 1.8) / vh);
        c.x += (tx - c.x) * 0.25; c.y += (ty - c.y) * 0.25; c.s += (ts - c.s) * 0.2;
      }
      ren.setMirrorCrop(c.x, c.y, c.s);
    } catch {} busy = false;
  }, 90);
}

async function boot() {
  await R.init();
  ren = new Renderer($('gl'));
  sim = new Sim(R);
  const stage = $('stage');
  const fit = () => ren.resize(stage.clientWidth, stage.clientHeight);
  new ResizeObserver(fit).observe(stage); fit();
  $('views').innerHTML = Object.entries(VIEWS).map(([k, v], i) => `<button data-v="${k}" class="${i ? '' : 'on'}">${esc(v.label)}</button>`).join('');
  $('views').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) view(b.dataset.v); });
  $('cards').innerHTML = PRESETS.map(p => `<button class="card" data-id="${p.id}"><b>${esc(p.name)}</b><span class="tag">${esc(p.tag)}</span><p>${esc(p.blurb)}</p></button>`).join('');
  markCards();
  $('cards').addEventListener('click', (e) => { const c = e.target.closest('.card'); if (!c || sim.phase !== 'idle') return; const p = PRESETS.find(x => x.id === c.dataset.id); loadMachine(p.m, p); $('stage').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  // up-front: these are games of chance on top of skill (first visit, then from the header button)
  const intro = $('intro'), closeIntro = () => { intro.close(); try { localStorage.setItem('ct-intro', '1'); } catch {} };
  $('introBtn').addEventListener('click', () => intro.showModal());
  $('introPlay').addEventListener('click', closeIntro);
  $('introHud').addEventListener('click', () => { if (!payHud) togglePay(); if (!reveal) toggleReveal(); closeIntro(); });
  $('introMore').addEventListener('click', () => { closeIntro(); document.querySelector('#tabs button[data-t="how"]').click(); $('p-how').scrollIntoView({ behavior: 'smooth' }); });
  intro.addEventListener('cancel', () => { try { localStorage.setItem('ct-intro', '1'); } catch {} });
  let seen = false; try { seen = localStorage.getItem('ct-intro') === '1'; } catch {}
  if (!seen && !/[?&]nointro/.test(location.search)) intro.showModal();
  $('tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b)); document.querySelectorAll('.pane').forEach(p => p.classList.toggle('on', p.id === 'p-' + b.dataset.t)); if (b.dataset.t === 'ranked') loadBoard(true); });
  $('rkStart').addEventListener('click', startRanked); $('rkSend').addEventListener('click', sendScore);
  $('rkInit').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3); });
  $('rkInit').addEventListener('keydown', (e) => { if (e.key === 'Enter') sendScore(); e.stopPropagation(); });
  $('rkAgain').addEventListener('click', () => { $('rkDone').close(); startRanked(); });
  $('rkClose').addEventListener('click', () => { $('rkDone').close(); rankedUI(); loadBoard(true); });
  $('apply').addEventListener('click', () => { if (sim.phase !== 'idle') return; fillPick = null; try { localStorage.setItem('ct-fill', 'null'); } catch {} loadMachine(readTune(), { id: 'custom', base: baseId(), name: 'Custom: ' + preset.name.replace(/^Custom: /, ''), tag: MODES[$('t-mode').value].label }); });
  $('revealBtn').addEventListener('click', toggleReveal);
  $('payBtn').addEventListener('click', togglePay);
  $('stBtn').addEventListener('click', () => cycleStereo()); setupGlasses(); $('mirBtn').addEventListener('click', toggleMirror);
  { let on = true; try { on = localStorage.getItem('ct-sizeref') !== '0'; } catch {} $('sizeRef').checked = on; ren.setSizeRefs(on);
    $('sizeRef').addEventListener('change', (e) => { ren.setSizeRefs(e.target.checked); try { localStorage.setItem('ct-sizeref', e.target.checked ? '1' : '0'); } catch {} }); }
  // sound: unlock on the first gesture anywhere; mute button + mixer
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, audio, { once: true, capture: true });
  const sb = () => { $('sndBtn').textContent = 'Sound: ' + (snd.set.on ? 'on' : 'off'); };
  $('sndBtn').addEventListener('click', () => { audio(); snd.set.on = !snd.set.on; snd.apply(); snd.save(); sb(); }); sb();
  for (const k of ['music', 'sfx', 'amb']) { const el = $('mix-' + k); el.value = Math.round(snd.set[k] * 100); el.addEventListener('input', () => { audio(); snd.set[k] = el.value / 100; snd.apply(); snd.save(); if (k === 'music' && hands) hands.recenter('music'); }); }
  $('mix-voice').checked = snd.set.voice; $('mix-voice').addEventListener('change', (e) => { snd.set.voice = e.target.checked; snd.save(); if (e.target.checked) { audio(); snd.say('Good luck!'); } });
  $('gyBtn').addEventListener('click', toggleGyro);
  setupVR();
  $('crowd5').addEventListener('click', () => crowd(5)); $('crowd1').addEventListener('click', () => crowd(1));
  $('labIn').innerHTML = rng('Skill', 'Skill: P(win | strong grip)', 5, 100, 1, 55, '%').replace(/t-Skill/g, 'labSkill').replace('o-Skill', 'o-labSkill') + rng('Luck', 'Luck: P(win | weak grip)', 0, 30, 1, 3, '%').replace(/t-Luck/g, 'labLuck').replace('o-Luck', 'o-labLuck');
  for (const id of ['labSkill', 'labLuck']) $(id).addEventListener('input', () => { $('o-' + id).textContent = $(id).value + '%'; });
  $('runLab').addEventListener('click', runLab);
  $('fill').innerHTML = FILLS.map(([v, l]) => `<button data-f="${v}">${esc(l)}</button>`).join('');
  $('fill').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || sim.phase !== 'idle') return;
    fillPick = b.dataset.f === 'null' ? null : +b.dataset.f;
    try { localStorage.setItem('ct-fill', String(fillPick)); } catch {}
    const m = JSON.parse(JSON.stringify(cur)); delete m.prize.fill; if (preset.m) Object.assign(m.prize, { fill: preset.m.prize.fill, count: preset.m.prize.count });
    loadMachine(m, preset); });
  $('place').innerHTML = PLACES.map(([k, l]) => `<button data-p="${k}">${esc(l)}</button>`).join('');
  $('place').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setPlace(b.dataset.p); });
  bindInput();
  let startId = 'trainer'; try { startId = localStorage.getItem('ct-machine') || 'trainer'; } catch {}
  const p0 = PRESETS.find(p => p.id === startId) || PRESETS[0];
  loadMachine(p0.m, p0);
  setPlace(place);
  setupHands();
  $('loading').remove();
  let last = performance.now();
  const loop = (now = performance.now()) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    readInput();
    sim.step(dt);
    handleEvents();
    ren.sync(sim, input);
    hud();
    ren.frame();
    const gi = sim.gripInfo;
    snd.update({ speed: Math.hypot(sim.gv.x, sim.gv.z), winch: sim.phase === 'drop' ? -1 : sim.phase === 'rise' ? 1 : 0,
      load: gi && gi.state === 'holding' ? gi.weight : 0, volt: sim.volt, timeLeft: sim.timeLeft ?? 99, phase: sim.phase, cam: ren.camera });
  };
  ren.renderer.setAnimationLoop(loop); // drives both normal frames and XR frames
  window.__ct = { sim, ren, get eng() { return eng; }, coin, act, view, runLab, crowd, PRESETS, loadMachine, setPlace, get hands() { return hands; }, rk: { get ranked() { return ranked; }, finish: finishRanked } };
}
boot().catch(err => { const l = $('loading'); if (l) l.innerHTML = `<div>Couldn't start<small>${esc(err.message || err)}</small></div>`; console.error(err); });
}
