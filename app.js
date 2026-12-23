var DEFAULT_ID = '92723688';
var DEMO_ID = '1313824013';
var SL = String.fromCharCode(47);
var COLON = String.fromCharCode(58);
var LT = String.fromCharCode(60);
var GT = String.fromCharCode(62);
var Q = String.fromCharCode(34);
var HTTPS = 'https' + COLON + SL + SL;
var API = HTTPS + 'api.opendota.com' + SL + 'api';
var IMG = HTTPS + 'cdn.cloudflare.steamstatic.com';

var heroes = {};
var currentPid = '';

function byId(id) { return document.getElementById(id); }
function cat() { return Array.prototype.join.call(arguments, ''); }
function tag(name, attrs, inner) {
  var a = '';
  for (var k in attrs) { a = cat(a, ' ', k, '=', Q, attrs[k], Q); }
  return cat(LT, name, a, GT, inner, LT, SL, name, GT);
}
function num(v) { return Number(v) ? Number(v) : 0; }
function isMore(a, b) { return a > b; }

function setStatus(text, err, spin) {
  var s = byId('status');
  s.className = err ? 'status err' : 'status';
  var sp = spin ? tag('div', { 'class': 'spinner' }, '') : '';
  s.innerHTML = cat(sp, text);
}

function hide(ids) {
  for (var i = 0; i !== ids.length; i = i + 1) { byId(ids[i]).classList.add('hidden'); }
}
function show(id) {
  var e = byId(id);
  e.classList.remove('hidden');
  e.classList.remove('fade');
  void e.offsetWidth;
  e.classList.add('fade');
}

function getJSON(url) {
  return fetch(url).then(function (r) {
    if (!r.ok) { throw new Error('http ' + r.status); }
    return r.json();
  });
}

function loadHeroes() {
  if (Object.keys(heroes).length !== 0) { return Promise.resolve(); }
  return getJSON(cat(API, SL, 'constants', SL, 'heroes')).then(function (d) { heroes = d; });
}

function hero(id) {
  var h = heroes[id];
  if (h) { return h; }
  return { localized_name: cat('Hero ', id), img: '' };
}
function heroImg(id) {
  var h = hero(id);
  if (h.img) { return cat(IMG, h.img); }
  return '';
}
function imgTag(id) {
  return cat(LT, 'img src=', Q, heroImg(id), Q, ' alt=', Q, Q, GT);
}

function fmtTime(sec) {
  var m = Math.floor(sec / 60);
  var s = sec % 60;
  return cat(m, COLON, String(s).padStart(2, '0'));
}

function start(pid) {
  pid = String(pid).trim();
  if (pid === '') { return; }
  currentPid = pid;
  hide(['hero', 'awards', 'scores', 'table', 'tips']);
  byId('history').innerHTML = '';
  setStatus('Ищу матчи...', false, true);
  loadHeroes().then(function () {
    return getJSON(cat(API, SL, 'players', SL, pid, SL, 'recentMatches'));
  }).then(function (list) {
    if (!Array.isArray(list) || list.length === 0) {
      setStatus('Матчей нет. Скорее всего, история закрыта. В Доте: Настройки, Социальные, включи Expose Public Match Data. Или нажми Пример.', true, false);
      return;
    }
    renderHistory(list.slice(0, 12));
    return openMatch(list[0].match_id);
  }).catch(function () {
    setStatus('Не получилось загрузить. Проверь ID или попробуй чуть позже.', true, false);
  });
}

function renderHistory(list) {
  var box = byId('history');
  box.innerHTML = '';
  list.forEach(function (m) {
    var radiantSide = m.player_slot < 128;
    var win = radiantSide === m.radiant_win;
    var d = document.createElement('div');
    d.className = win ? 'chip w' : 'chip l';
    d.dataset.id = m.match_id;
    d.textContent = cat(hero(m.hero_id).localized_name, ' ', m.kills, SL, m.deaths, SL, m.assists);
    d.onclick = function () { openMatch(m.match_id); };
    box.appendChild(d);
  });
}

function openMatch(id) {
  var chips = document.querySelectorAll('.chip');
  for (var i = 0; i !== chips.length; i = i + 1) {
    chips[i].classList.toggle('active', chips[i].dataset.id === String(id));
  }
  setStatus('Разбираю матч...', false, true);
  return getJSON(cat(API, SL, 'matches', SL, id)).then(function (m) {
    if (!m.players) {
      setStatus('Матч ещё не разобран. Подожди пару минут и обнови.', true, false);
      return;
    }
    setStatus('', false, false);
    render(m);
  });
}

function prep(m) {
  var mins = Math.max(1, m.duration / 60);
  return m.players.map(function (p) {
    var radiant = p.player_slot < 128;
    return {
      p: p,
      radiant: radiant,
      win: radiant === m.radiant_win,
      kda: (p.kills + p.assists) / Math.max(1, p.deaths),
      dpm: num(p.hero_damage) / mins,
      lhpm: num(p.last_hits) / mins
    };
  });
}

function render(m) {
  var ps = prep(m);
  var me = ps.find(function (x) { return String(x.p.account_id) === String(currentPid); });
  var feeder = ps.slice().sort(function (a, b) { return b.p.deaths - a.p.deaths; })[0];
  var best = ps.slice().sort(function (a, b) { return b.kda - a.kda; })[0];
  renderHero(m, me ? me : best, !!me);
  renderAwards(feeder, best);
  if (me) { renderScores(m, me, ps); } else { hide(['scores']); }
  renderTable(m, ps, me);
  renderTips(m, me, ps);
}

function renderHero(m, x, isMe) {
  var h = hero(x.p.hero_id);
  var who = isMe ? 'Твой герой' : 'Тебя нет в матче, показываю лучшего';
  var res = x.win ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ';
  var kda = cat(x.p.kills, ' ', SL, ' ', x.p.deaths, ' ', SL, ' ', x.p.assists);
  var info = cat('Длительность ', fmtTime(m.duration), ' · GPM ', x.p.gold_per_min, ' · XPM ', x.p.xp_per_min, ' · Матч ', m.match_id);
  var inner = cat(
    tag('div', { 'class': 'meta' }, who),
    tag('h2', {}, h.localized_name),
    tag('div', { 'class': 'kda' }, kda),
    tag('span', { 'class': x.win ? 'badge win' : 'badge lose' }, res),
    tag('div', { 'class': 'meta' }, info)
  );
  byId('hero').innerHTML = cat(imgTag(x.p.hero_id), tag('div', {}, inner));
  show('hero');
}

function awardHTML(cls, label, x) {
  var line = cat(x.p.kills, SL, x.p.deaths, SL, x.p.assists, ' · GPM ', x.p.gold_per_min);
  var inner = cat(
    tag('div', { 'class': 'label' }, label),
    tag('div', { 'class': 'name' }, hero(x.p.hero_id).localized_name),
    tag('div', { 'class': 'meta' }, line)
  );
  return tag('div', { 'class': cat('award ', cls) }, cat(imgTag(x.p.hero_id), tag('div', {}, inner)));
}

function renderAwards(feeder, best) {
  byId('awards').innerHTML = cat(awardHTML('feeder', 'Главный фидер', feeder), awardHTML('best', 'Лучший по матчу', best));
  show('awards');
}

function pct(v, lo, hi) {
  return Math.max(4, Math.min(100, Math.round(((v - lo) / (hi - lo)) * 100)));
}

function teamKillsOf(ps, me) {
  var total = 0;
  ps.forEach(function (x) { if (x.radiant === me.radiant) { total = total + x.p.kills; } });
  return Math.max(1, total);
}

function renderScores(m, me, ps) {
  var part = (me.p.kills + me.p.assists) / teamKillsOf(ps, me);
  var rows = [
    ['Фарм (GPM)', pct(me.p.gold_per_min, 200, 750), me.p.gold_per_min],
    ['Ластхиты в минуту', pct(me.lhpm, 1, 9), me.lhpm.toFixed(1)],
    ['Урон в минуту', pct(me.dpm, 150, 1100), Math.round(me.dpm)],
    ['Участие в драках', pct(part, 0.1, 0.8), cat(Math.round(part * 100), '%')],
    ['Выживание', pct(10 - me.p.deaths, 0, 10), cat(me.p.deaths, ' смертей')]
  ];
  var html = tag('h3', {}, 'Твоя игра');
  rows.forEach(function (r) {
    var bar = tag('div', { 'class': 'bar' }, tag('i', { 'data-w': r[1] }, ''));
    html = cat(html, tag('div', { 'class': 'score-row' }, cat(tag('span', {}, r[0]), bar, tag('b', {}, r[2]))));
  });
  byId('scores').innerHTML = html;
  show('scores');
  setTimeout(function () {
    var bars = document.querySelectorAll('.bar i');
    for (var i = 0; i !== bars.length; i = i + 1) { bars[i].style.width = cat(bars[i].dataset.w, '%'); }
  }, 80);
}

function maxOf(ps, key) {
  var mx = 1;
  ps.forEach(function (x) { if (num(x.p[key]) > mx) { mx = num(x.p[key]); } });
  return mx;
}

function renderTable(m, ps, me) {
  var maxD = maxOf(ps, 'hero_damage');
  var maxG = maxOf(ps, 'gold_per_min');
  function row(x) {
    var isMe = me && x === me;
    var name = cat(imgTag(x.p.hero_id), hero(x.p.hero_id).localized_name);
    var kda = cat(x.p.kills, SL, x.p.deaths, SL, x.p.assists);
    var gBar = tag('div', { 'class': 'mini gold', 'style': cat('width', COLON, (num(x.p.gold_per_min) / maxG) * 100, '%') }, '');
    var dBar = tag('div', { 'class': 'mini', 'style': cat('width', COLON, (num(x.p.hero_damage) / maxD) * 100, '%') }, '');
    var cells = cat(
      tag('td', {}, name),
      tag('td', {}, kda),
      tag('td', {}, x.p.last_hits),
      tag('td', {}, cat(x.p.gold_per_min, gBar)),
      tag('td', {}, cat(num(x.p.hero_damage), dBar))
    );
    return tag('tr', { 'class': isMe ? 'me' : '' }, cells);
  }
  var rad = ps.filter(function (x) { return x.radiant; });
  var dire = ps.filter(function (x) { return !x.radiant; });
  var head = tag('thead', {}, tag('tr', {}, cat(tag('th', {}, 'Герой'), tag('th', {}, 'K' + SL + 'D' + SL + 'A'), tag('th', {}, 'LH'), tag('th', {}, 'GPM'), tag('th', {}, 'Урон'))));
  var sep = tag('tr', { 'class': 'sep' }, tag('td', { 'colspan': '5' }, ''));
  var body = tag('tbody', {}, cat(rad.map(row).join(''), sep, dire.map(row).join('')));
  byId('table').innerHTML = tag('table', {}, cat(head, body));
  show('table');
}

function renderTips(m, me, ps) {
  var tips = [];
  function add(cls, title, text) {
    var delay = cat(tips.length * 0.12, 's');
    tips.push(tag('div', { 'class': cat('tip ', cls), 'style': cat('animation-delay', COLON, delay) }, cat(tag('b', {}, title), text)));
  }
  if (!me) {
    add('', 'Тебя нет в этом матче', 'Проверь свой Dota ID, это число из клиента под ником.');
  } else {
    var p = me.p;
    if (p.deaths > 8) { add('bad', cat('Слишком много смертей (', p.deaths, ')'), 'Перед каждым выходом вперёд смотри на миникарту. Если не видишь троих врагов, не лезь без вижна.'); }
    else if (p.deaths < 4) { add('good', 'Мало смертей', 'Ты хорошо живёшь. Теперь можно играть смелее и чаще заходить в драки.'); }
    if (p.gold_per_min < 350) { add('bad', cat('Низкий фарм (', p.gold_per_min, ' GPM)'), 'Не пропускай волны крипов и забирай соседние лагеря, пока команда дерётся.'); }
    else if (p.gold_per_min > 549) { add('good', cat('Сильный фарм (', p.gold_per_min, ' GPM)'), 'Превращай золото в преимущество: бери Рошана и пуши вышки сразу после драки.'); }
    if (me.lhpm < 4) { add('bad', 'Мало ластхитов', 'Потренируй добивание в режиме с ботами, цель на старте 50 ластхитов к десятой минуте.'); }
    if (me.dpm < 450) { add('bad', 'Мало урона по героям', 'Заходи в драки раньше и не стой без дела. Урон считается только когда ты в бою.'); }
    else if (me.dpm > 799) { add('good', 'Много урона', 'Ты тащишь драки уроном. Береги себя перед ключевыми схватками.'); }
    var part = (p.kills + p.assists) / teamKillsOf(ps, me);
    if (part < 0.4) { add('bad', 'Мало участия в драках', 'Ты часто не с командой. Двигайся к союзникам, когда видишь, что драка начинается.'); }
    if (!me.win && p.deaths > p.kills + p.assists) { add('bad', 'Смертей больше, чем убийств и ассистов', 'В следующей игре поставь цель: умирать не больше пяти раз.'); }
    if (tips.length === 0) { add('', 'Игра ровная', 'Явных провалов нет. Попробуй раньше брать башни после выигранной драки.'); }
  }
  byId('tips').innerHTML = cat(tag('h3', {}, 'Что улучшить в следующей игре'), tips.join(''));
  show('tips');
}

byId('form').addEventListener('submit', function (e) {
  e.preventDefault();
  localStorage.setItem('pid', byId('pid').value);
  start(byId('pid').value);
});
byId('demo').addEventListener('click', function () {
  byId('pid').value = DEMO_ID;
  start(DEMO_ID);
});

var saved = localStorage.getItem('pid');
byId('pid').value = saved ? saved : DEFAULT_ID;
start(byId('pid').value);