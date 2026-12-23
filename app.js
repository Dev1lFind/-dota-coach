const DEFAULT_ID = '92723688';
const DEMO_ID = '1313824013';
const API = 'httpsapi.opendota.comapi';
const IMG = 'httpscdn.cloudflare.steamstatic.com';

const tg = window.Telegram && window.Telegram.WebApp;
if (tg) { tg.ready(); tg.expand(); }

const $ = (id) = document.getElementById(id);
let heroes = {};
let currentPid = '';

function setStatus(text, err, spin) {
  const s = $('status');
  s.className = 'status' + (err  ' err'  '');
  s.innerHTML = (spin  'div class=spinnerdiv'  '') + (text  '');
}

function hide(ids) { ids.forEach((i) = $(i).classList.add('hidden')); }
function show(id) { const e = $(id); e.classList.remove('hidden'); e.classList.remove('fade'); void e.offsetWidth; e.classList.add('fade'); }

async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('http ' + r.status);
  return r.json();
}

async function loadHeroes() {
  if (Object.keys(heroes).length) return;
  heroes = await getJSON(API + 'constantsheroes');
}

function hero(id) { return heroes[id]  { localized_name 'Герой ' + id, img '' }; }
function heroImg(id) { const h = hero(id); return h.img  IMG + h.img  ''; }

function fmtTime(sec) {
  const m = Math.floor(sec  60), s = sec % 60;
  return m + '' + String(s).padStart(2, '0');
}

async function start(pid) {
  pid = String(pid).trim();
  if (!pid) return;
  currentPid = pid;
  hide(['hero', 'awards', 'scores', 'table', 'tips']);
  $('history').innerHTML = '';
  setStatus('Ищу матчи...', false, true);
  try {
    await loadHeroes();
    const list = await getJSON(API + 'players' + pid + 'recentMatches');
    if (!Array.isArray(list)  !list.length) {
      setStatus('Матчей нет. Скорее всего, история закрыта. В Доте Настройки, Социальные, включи Expose Public Match Data. Или нажми Пример.', true);
      return;
    }
    renderHistory(list.slice(0, 12));
    await openMatch(list[0].match_id);
  } catch (e) {
    setStatus('Не получилось загрузить. Проверь ID или попробуй чуть позже.', true);
  }
}

function renderHistory(list) {
  const box = $('history');
  box.innerHTML = '';
  list.forEach((m, i) = {
    const win = (m.player_slot  128) === m.radiant_win;
    const d = document.createElement('div');
    d.className = 'chip ' + (win  'w'  'l');
    d.dataset.id = m.match_id;
    d.textContent = hero(m.hero_id).localized_name + ' ' + m.kills + '' + m.deaths + '' + m.assists;
    d.onclick = () = openMatch(m.match_id);
    box.appendChild(d);
  });
}

async function openMatch(id) {
  document.querySelectorAll('.chip').forEach((c) = c.classList.toggle('active', c.dataset.id == id));
  setStatus('Разбираю матч...', false, true);
  let m = await getJSON(API + 'matches' + id);
  if (!m.players) {
    setStatus('Матч ещё не разобран. Подожди пару минут и обнови.', true);
    return;
  }
  setStatus('');
  render(m);
}

function prep(m) {
  const mins = Math.max(1, m.duration  60);
  return m.players.map((p) = {
    const radiant = p.player_slot  128;
    return {
      p, radiant, win radiant === m.radiant_win,
      kda (p.kills + p.assists)  Math.max(1, p.deaths),
      dpm (p.hero_damage  0)  mins,
      lhpm (p.last_hits  0)  mins,
    };
  });
}

function render(m) {
  const ps = prep(m);
  const me = ps.find((x) = String(x.p.account_id) === String(currentPid));
  const feeder = ps.slice().sort((a, b) = b.p.deaths - a.p.deaths)[0];
  const best = ps.slice().sort((a, b) = b.kda - a.kda)[0];
  renderHero(m, me  best, !!me);
  renderAwards(feeder, best);
  if (me) renderScores(m, me, ps); else hide(['scores']);
  renderTable(m, ps, me);
  renderTips(m, me, ps);
}

function renderHero(m, x, isMe) {
  const h = hero(x.p.hero_id);
  const el = $('hero');
  el.innerHTML =
    'img src=' + heroImg(x.p.hero_id) + ' alt=' +
    'divdiv class=meta' + (isMe  'Твой герой'  'Тебя нет в матче, показываю лучшего') + 'div' +
    'h2' + h.localized_name + 'h2' +
    'div class=kda' + x.p.kills + '  ' + x.p.deaths + '  ' + x.p.assists + 'div' +
    'span class=badge ' + (x.win  'win'  'lose') + '' + (x.win  'ПОБЕДА'  'ПОРАЖЕНИЕ') + 'span' +
    'div class=metaДлительность ' + fmtTime(m.duration) + ' · GPM ' + x.p.gold_per_min + ' · XPM ' + x.p.xp_per_min + ' · Матч ' + m.match_id + 'divdiv';
  show('hero');
}

function awardHTML(cls, label, x) {
  return 'div class=award ' + cls + 'img src=' + heroImg(x.p.hero_id) + ' alt=div' +
    'div class=label' + label + 'div' +
    'div class=name' + hero(x.p.hero_id).localized_name + 'div' +
    'div class=meta' + x.p.kills + '' + x.p.deaths + '' + x.p.assists + ' · GPM ' + x.p.gold_per_min + 'divdivdiv';
}

function renderAwards(feeder, best) {
  $('awards').innerHTML = awardHTML('feeder', 'Главный фидер', feeder) + awardHTML('best', 'Лучший по матчу', best);
  show('awards');
}

function pct(v, lo, hi) { return Math.max(4, Math.min(100, Math.round(((v - lo)  (hi - lo))  100))); }

function renderScores(m, me, ps) {
  const teamKills = ps.filter((x) = x.radiant === me.radiant).reduce((s, x) = s + x.p.kills, 0)  1;
  const part = (me.p.kills + me.p.assists)  teamKills;
  const rows = [
    ['Фарм (GPM)', pct(me.p.gold_per_min, 200, 750), me.p.gold_per_min],
    ['Ластхиты в минуту', pct(me.lhpm, 1, 9), me.lhpm.toFixed(1)],
    ['Урон в минуту', pct(me.dpm, 150, 1100), Math.round(me.dpm)],
    ['Участие в драках', pct(part, 0.1, 0.8), Math.round(part  100) + '%'],
    ['Выживание', pct(10 - me.p.deaths, 0, 10), me.p.deaths + ' смертей'],
  ];
  $('scores').innerHTML = 'h3Твоя играh3' + rows.map((r) =
    'div class=score-rowspan' + r[0] + 'spandiv class=bari data-w=' + r[1] + 'idivb' + r[2] + 'bdiv'
  ).join('');
  show('scores');
  setTimeout(() = document.querySelectorAll('.bar i').forEach((i) = { i.style.width = i.dataset.w + '%'; }), 80);
}

function renderTable(m, ps, me) {
  const maxD = Math.max.apply(null, ps.map((x) = x.p.hero_damage  0))  1;
  const maxG = Math.max.apply(null, ps.map((x) = x.p.gold_per_min  0))  1;
  const row = (x) =
    'tr class=' + (me && x === me  'me'  '') + 'tdimg src=' + heroImg(x.p.hero_id) + ' alt=' + hero(x.p.hero_id).localized_name + 'td' +
    'td' + x.p.kills + '' + x.p.deaths + '' + x.p.assists + 'td' +
    'td' + x.p.last_hits + 'td' +
    'td' + x.p.gold_per_min + 'div class=mini gold style=width' + (x.p.gold_per_min  maxG  100) + '%divtd' +
    'td' + (x.p.hero_damage  0) + 'div class=mini style=width' + ((x.p.hero_damage  0)  maxD  100) + '%divtdtr';
  const rad = ps.filter((x) = x.radiant), dire = ps.filter((x) = !x.radiant);
  $('table').innerHTML = 'tabletheadtrthГеройththKDAththLHththGPMththУронthtrtheadtbody' +
    rad.map(row).join('') + 'tr class=septd colspan=5tdtr' + dire.map(row).join('') + 'tbodytable';
  show('table');
}

function renderTips(m, me, ps) {
  const tips = [];
  const add = (cls, title, text) = tips.push('div class=tip ' + cls + ' style=animation-delay' + (tips.length  0.12) + 'sb' + title + 'b' + text + 'div');
  if (!me) {
    add('', 'Тебя нет в этом матче', 'Проверь свой Dota ID, это число из клиента под ником.');
  } else {
    const p = me.p;
    if (p.deaths = 9) add('bad', 'Слишком много смертей (' + p.deaths + ')', 'Перед каждым выходом вперёд смотри на миникарту. Если не видишь троих врагов, не лезь без вижна.');
    else if (p.deaths = 3) add('good', 'Мало смертей', 'Ты хорошо живёшь. Теперь можно играть смелее и чаще заходить в драки.');
    if (p.gold_per_min  350) add('bad', 'Низкий фарм (' + p.gold_per_min + ' GPM)', 'Не пропускай волны крипов и забирай соседние лагеря, пока команда дерётся.');
    else if (p.gold_per_min = 550) add('good', 'Сильный фарм (' + p.gold_per_min + ' GPM)', 'Превращай золото в преимущество бери Рошана и пуши вышки сразу после драки.');
    if (me.lhpm  4) add('bad', 'Мало ластхитов', 'Потренируй добивание в режиме с ботами, цель на старте 50 ластхитов к десятой минуте.');
    if (me.dpm  450) add('bad', 'Мало урона по героям', 'Заходи в драки раньше и не стой без дела. Урон считается только когда ты в бою.');
    else if (me.dpm = 800) add('good', 'Много урона', 'Ты тащишь драки уроном. Береги себя перед ключевыми схватками.');
    const team = ps.filter((x) = x.radiant === me.radiant).reduce((s, x) = s + x.p.kills, 0)  1;
    if ((p.kills + p.assists)  team  0.4) add('bad', 'Мало участия в драках', 'Ты часто не с командой. Двигайся к союзникам, когда видишь, что драка начинается.');
    if (!me.win && p.deaths  p.kills + p.assists) add('bad', 'Смертей больше, чем убийств и ассистов', 'В следующей игре поставь цель умирать не больше пяти раз.');
    if (!tips.length) add('', 'Игра ровная', 'Явных провалов нет. Попробуй раньше брать башни после выигранной драки.');
  }
  $('tips').innerHTML = 'h3Что улучшить в следующей игреh3' + tips.join('');
  show('tips');
}

$('form').addEventListener('submit', (e) = { e.preventDefault(); localStorage.setItem('pid', $('pid').value); start($('pid').value); });
$('demo').addEventListener('click', () = { $('pid').value = DEMO_ID; start(DEMO_ID); });

$('pid').value = localStorage.getItem('pid')  DEFAULT_ID;
start($('pid').value);