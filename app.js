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

var tg = window.Telegram ? window.Telegram.WebApp : null;
if (tg) { tg.ready(); tg.expand(); }

var heroes = {};
var currentPid = '';
var currentMatch = null;
var matchList = [];
var metaCache = null;
var metaMode = 'pro';

function byId(id) { return document.getElementById(id); }
function cat() { return Array.prototype.join.call(arguments, ''); }
function tag(name, attrs, inner) {
  var a = '';
  for (var k in attrs) { a = cat(a, ' ', k, '=', Q, attrs[k], Q); }
  return cat(LT, name, a, GT, inner, LT, SL, name, GT);
}
function num(v) { return Number(v) ? Number(v) : 0; }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function div(cls, inner) { return tag('div', { 'class': cls }, inner); }

function setStatus(text, err, spin) {
  var s = byId('status');
  s.className = err ? 'status err' : 'status';
  var sp = spin ? div('spinner', '') : '';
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
function imgTag(id, cls) {
  var c = cls ? cat(' class=', Q, cls, Q) : '';
  return cat(LT, 'img', c, ' src=', Q, heroImg(id), Q, ' alt=', Q, Q, GT);
}
function nickOf(p) {
  if (p.personaname) { return p.personaname; }
  if (p.name) { return p.name; }
  return 'Аноним';
}
function fmtTime(sec) {
  var m = Math.floor(sec / 60);
  var s = sec % 60;
  return cat(m, COLON, String(s).padStart(2, '0'));
}
function kdaStr(p) { return cat(p.kills, SL, p.deaths, SL, p.assists); }

/* ---------- вкладки ---------- */
function openTab(name) {
  var tabs = ['review', 'history', 'meta', 'map'];
  for (var i = 0; i !== tabs.length; i = i + 1) {
    var el = byId(cat('tab-', tabs[i]));
    if (tabs[i] === name) { el.classList.remove('hidden'); } else { el.classList.add('hidden'); }
  }
  var btns = document.querySelectorAll('.nav button');
  for (var j = 0; j !== btns.length; j = j + 1) {
    btns[j].classList.toggle('on', btns[j].dataset.tab === name);
  }
  if (name === 'meta') { loadMeta(); }
  window.scrollTo(0, 0);
}

/* ---------- загрузка матчей ---------- */
function start(pid) {
  pid = String(pid).trim();
  if (pid === '') { return; }
  currentPid = pid;
  hide(['hero', 'awards', 'roast', 'scores', 'tips', 'table']);
  byId('history').innerHTML = '';
  byId('map').innerHTML = '';
  setStatus('Ищу матчи...', false, true);
  openTab('review');
  loadHeroes().then(function () {
    return getJSON(cat(API, SL, 'players', SL, pid, SL, 'recentMatches'));
  }).then(function (list) {
    if (!Array.isArray(list) || list.length === 0) {
      setStatus('Матчей нет. Скорее всего, история закрыта. В Доте: Настройки, Социальные, включи Expose Public Match Data. Или нажми Пример.', true, false);
      return;
    }
    matchList = list.slice(0, 15);
    renderHistory();
    return openMatch(matchList[0].match_id);
  }).catch(function () {
    setStatus('Не получилось загрузить. Проверь ID или попробуй чуть позже.', true, false);
  });
}

function renderHistory() {
  var html = '';
  matchList.forEach(function (m) {
    var win = (m.player_slot < 128) === m.radiant_win;
    var res = win ? div('r w', 'Победа') : div('r l', 'Поражение');
    var info = div('', cat(div('t', hero(m.hero_id).localized_name), div('s', cat(kdaStr(m), ' · ', fmtTime(m.duration)))));
    html = cat(html, tag('div', { 'class': 'mrow', 'data-id': m.match_id }, cat(imgTag(m.hero_id, ''), info, res)));
  });
  var box = byId('history');
  box.innerHTML = html;
  var rows = box.querySelectorAll('.mrow');
  for (var i = 0; i !== rows.length; i = i + 1) {
    rows[i].addEventListener('click', function () {
      openTab('review');
      openMatch(this.dataset.id);
    });
  }
}

function openMatch(id) {
  var rows = document.querySelectorAll('.mrow');
  for (var i = 0; i !== rows.length; i = i + 1) {
    rows[i].classList.toggle('on', rows[i].dataset.id === String(id));
  }
  setStatus('Разбираю матч...', false, true);
  return getJSON(cat(API, SL, 'matches', SL, id)).then(function (m) {
    if (!m.players) {
      setStatus('Матч ещё не разобран. Подожди пару минут и обнови.', true, false);
      return;
    }
    setStatus('', false, false);
    currentMatch = m;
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
function teamKillsOf(ps, me) {
  var total = 0;
  ps.forEach(function (x) { if (x.radiant === me.radiant) { total = total + x.p.kills; } });
  return Math.max(1, total);
}

function render(m) {
  var ps = prep(m);
  var me = ps.find(function (x) { return String(x.p.account_id) === String(currentPid); });
  var feeder = ps.slice().sort(function (a, b) { return b.p.deaths - a.p.deaths; })[0];
  var best = ps.slice().sort(function (a, b) { return b.kda - a.kda; })[0];
  renderHero(m, me ? me : best, !!me);
  renderAwards(feeder, best);
  if (me) {
    renderRoast(m, me, ps);
    renderScores(me, ps);
    renderTips(me, ps);
  } else {
    hide(['roast', 'scores']);
    byId('tips').innerHTML = div('card', 'Тебя нет в этом матче. Проверь свой Dota ID, это число из клиента под ником.');
    show('tips');
  }
  renderTable(ps, me);
  renderMap(m, me);
}

/* ---------- шапка, награды, таблица ---------- */
function renderHero(m, x, isMe) {
  var res = x.win ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ';
  var who = isMe ? '' : cat(div('meta', 'Тебя нет в матче, показываю лучшего'));
  var info = cat('Длительность ', fmtTime(m.duration), ' · GPM ', x.p.gold_per_min, ' · XPM ', x.p.xp_per_min, ' · Матч ', m.match_id);
  var inner = cat(
    who,
    div('nick', nickOf(x.p)),
    div('sub', hero(x.p.hero_id).localized_name),
    div('kda', cat(x.p.kills, ' ', SL, ' ', x.p.deaths, ' ', SL, ' ', x.p.assists)),
    tag('span', { 'class': x.win ? 'badge win' : 'badge lose' }, res),
    div('meta', info)
  );
  byId('hero').innerHTML = div('herocard', cat(imgTag(x.p.hero_id, 'bg'), div('shade', ''), div('in', inner)));
  show('hero');
}

function awardHTML(cls, label, x) {
  var inner = cat(
    div('tag', label),
    div('nm', nickOf(x.p)),
    div('hn', hero(x.p.hero_id).localized_name),
    div('st', cat(kdaStr(x.p), ' · GPM ', x.p.gold_per_min))
  );
  return div(cat('award ', cls), cat(imgTag(x.p.hero_id, 'bg'), div('shade', ''), div('in', inner)));
}
function renderAwards(feeder, best) {
  byId('awards').innerHTML = div('pair', cat(awardHTML('feeder', 'Главный фидер', feeder), awardHTML('best', 'Лучший по матчу', best)));
  show('awards');
}

function maxOf(ps, key) {
  var mx = 1;
  ps.forEach(function (x) { if (num(x.p[key]) > mx) { mx = num(x.p[key]); } });
  return mx;
}
function renderTable(ps, me) {
  var maxD = maxOf(ps, 'hero_damage');
  var maxG = maxOf(ps, 'gold_per_min');
  function row(x) {
    var isMe = me && x === me;
    var name = cat(imgTag(x.p.hero_id, ''), nickOf(x.p), tag('small', {}, hero(x.p.hero_id).localized_name));
    var gBar = div('mini gold', '');
    gBar = cat(LT, 'div class=', Q, 'mini gold', Q, ' style=', Q, 'width', COLON, (num(x.p.gold_per_min) / maxG) * 100, '%', Q, GT, LT, SL, 'div', GT);
    var dBar = cat(LT, 'div class=', Q, 'mini', Q, ' style=', Q, 'width', COLON, (num(x.p.hero_damage) / maxD) * 100, '%', Q, GT, LT, SL, 'div', GT);
    var cells = cat(
      tag('td', {}, name),
      tag('td', {}, kdaStr(x.p)),
      tag('td', {}, x.p.last_hits),
      tag('td', {}, cat(x.p.gold_per_min, gBar)),
      tag('td', {}, cat(num(x.p.hero_damage), dBar))
    );
    return tag('tr', { 'class': isMe ? 'me' : '' }, cells);
  }
  var rad = ps.filter(function (x) { return x.radiant; });
  var dire = ps.filter(function (x) { return !x.radiant; });
  var head = tag('thead', {}, tag('tr', {}, cat(tag('th', {}, 'Игрок'), tag('th', {}, cat('K', SL, 'D', SL, 'A')), tag('th', {}, 'LH'), tag('th', {}, 'GPM'), tag('th', {}, 'Урон'))));
  var sep = tag('tr', { 'class': 'sep' }, tag('td', { 'colspan': '5' }, ''));
  var body = tag('tbody', {}, cat(rad.map(row).join(''), sep, dire.map(row).join('')));
  byId('table').innerHTML = div('tablewrap', tag('table', {}, cat(head, body)));
  show('table');
}

/* ---------- оценки ---------- */
function pct(v, lo, hi) {
  return Math.max(4, Math.min(100, Math.round(((v - lo) / (hi - lo)) * 100)));
}
function renderScores(me, ps) {
  var part = (me.p.kills + me.p.assists) / teamKillsOf(ps, me);
  var rows = [
    ['Фарм (GPM)', pct(me.p.gold_per_min, 200, 750), me.p.gold_per_min],
    ['Ластхиты в минуту', pct(me.lhpm, 1, 9), me.lhpm.toFixed(1)],
    ['Урон в минуту', pct(me.dpm, 150, 1100), Math.round(me.dpm)],
    ['Участие в драках', pct(part, 0.1, 0.8), cat(Math.round(part * 100), '%')],
    ['Выживание', pct(10 - me.p.deaths, 0, 10), cat(me.p.deaths, ' смертей')]
  ];
  var html = div('label', 'Твоя игра');
  var inner = '';
  rows.forEach(function (r) {
    var bar = div('bar', tag('i', { 'data-w': r[1] }, ''));
    inner = cat(inner, div('score-row', cat(tag('span', {}, r[0]), bar, tag('b', {}, r[2]))));
  });
  byId('scores').innerHTML = cat(html, div('card', inner));
  show('scores');
  setTimeout(function () {
    var bars = document.querySelectorAll('.bar i');
    for (var i = 0; i !== bars.length; i = i + 1) { bars[i].style.width = cat(bars[i].dataset.w, '%'); }
  }, 80);
}

/* ---------- дерзкие комментарии ---------- */
function renderRoast(m, me, ps) {
  var p = me.p;
  var part = (p.kills + p.assists) / teamKillsOf(ps, me);
  var lines = [];
  if (p.deaths > 11) {
    lines.push(cat(p.deaths, ' смертей. Ты не играл, ты раздавал золото. Враги тебе должны процент.'));
    lines.push(cat(p.deaths, ' раз сдох. Фонтан тебя уже узнаёт в лицо и здоровается.'));
    lines.push('Дал врагам столько золота, что можно было открывать им второй Рошан. Ты не фидер, ты спонсор.');
  } else if (p.deaths > 7) {
    lines.push(cat(p.deaths, ' смертей. Ты вообще в курсе, что за них очки не дают?'));
    lines.push('Умирал так часто, что таймер возрождения надо было сделать твоим вторым рабочим столом.');
  }
  if (p.gold_per_min < 330) {
    lines.push(cat('GPM ', p.gold_per_min, '. Саппорт на двенадцати танго фармит и то бодрее. Лес для тебя, видимо, мифическая карта.'));
    lines.push('Крипы шли мимо тебя строем, а ты даже не обернулся. Фарм уровня «забыл включить мышку».');
  }
  if (me.lhpm < 3) {
    lines.push('Ластхитов как у героя, который купил лавку и ушёл смотреть ютуб.');
  }
  if (me.dpm < 350) {
    lines.push('Урона по героям столько, будто ты бил врагов подушкой. Стальной лимит, а не персонаж.');
  }
  if (part < 0.3) {
    lines.push('Драки были, а тебя в них не было. Ходил по карте как турист с аудиогидом.');
  }
  if (p.deaths < 4 && p.gold_per_min > 520) {
    lines.push('Ничего себе. Живой, богатый и злой. Скажи честно, ты точно не смурф?');
    lines.push('Умер раз-два, фармил как бог. Команде повезло, что ты не забил на катку.');
  }
  if (!me.win && p.deaths < 5 && p.gold_per_min > 450) {
    lines.push('Сам сыграл нормально, а команда слила. Классика, сочувствую, у тебя на борту сидели танго-спамеры.');
  }
  if (lines.length === 0) {
    lines.push('Игра как овсянка: не вкусно, не противно, не запомнилось. Хоть раз сделай что-то безумное, например купи Рошана.');
    lines.push('Всё ровно, как кардиограмма мертвеца. Ни фида, ни подвигов. Рискни хоть раз.');
  }
  var small = 'Дальше идут нормальные советы, без шуток.';
  byId('roast').innerHTML = div('card roast', cat(div('big', pick(lines)), div('small', small)));
  show('roast');
}

/* ---------- советы ---------- */
function renderTips(me, ps) {
  var tips = [];
  function add(cls, title, text) {
    tips.push(div(cat('tip ', cls), cat(tag('b', {}, title), tag('span', {}, text))));
  }
  var p = me.p;
  var part = (p.kills + p.assists) / teamKillsOf(ps, me);
  if (p.deaths > 8) { add('bad', cat('Слишком много смертей (', p.deaths, ')'), 'Перед каждым выходом вперёд смотри на миникарту. Не видишь троих врагов, не лезь без вижна.'); }
  else if (p.deaths < 4) { add('good', 'Мало смертей', 'Ты хорошо живёшь. Теперь можно играть смелее и чаще заходить в драки.'); }
  if (p.gold_per_min < 350) { add('bad', cat('Низкий фарм (', p.gold_per_min, ' GPM)'), 'Не пропускай волны крипов и забирай соседние лагеря, пока команда дерётся.'); }
  else if (p.gold_per_min > 549) { add('good', cat('Сильный фарм (', p.gold_per_min, ' GPM)'), 'Превращай золото в преимущество: бери Рошана и пуши вышки сразу после драки.'); }
  if (me.lhpm < 4) { add('bad', 'Мало ластхитов', 'Потренируй добивание в режиме с ботами. Цель на старте: 50 ластхитов к десятой минуте.'); }
  if (me.dpm < 450) { add('bad', 'Мало урона по героям', 'Заходи в драки раньше и не стой без дела. Урон считается, только когда ты в бою.'); }
  else if (me.dpm > 799) { add('good', 'Много урона', 'Ты тащишь драки уроном. Береги себя перед ключевыми схватками.'); }
  if (part < 0.4) { add('bad', 'Мало участия в драках', 'Двигайся к союзникам, когда видишь, что драка начинается.'); }
  if (!me.win && p.deaths > p.kills + p.assists) { add('bad', 'Смертей больше, чем убийств и ассистов', 'В следующей игре цель: умирать не больше пяти раз.'); }
  if (tips.length === 0) { add('', 'Игра ровная', 'Явных провалов нет. Попробуй раньше брать башни после выигранной драки.'); }
  byId('tips').innerHTML = cat(div('label', 'Что улучшить в следующей игре'), div('card', tips.join('')));
  show('tips');
}

/* ---------- карта ---------- */
function renderMap(m, me) {
  var box = byId('map');
  if (!me) {
    box.innerHTML = div('card', 'Карта показывается, когда твой ID есть в матче.');
    return;
  }
  var p = me.p;
  var dots = '';
  var deaths = p.deaths_log ? p.deaths_log : [];
  var wards = p.obs_log ? p.obs_log : [];
  var found = 0;
  function place(x, y, cls) {
    if (x === undefined || y === undefined) { return ''; }
    found = found + 1;
    var left = ((x - 64) / 128) * 100;
    var top = 100 - ((y - 64) / 128) * 100;
    return cat(LT, 'div class=', Q, 'dot ', cls, Q, ' style=', Q, 'left', COLON, left, '%', COLON, 'top', COLON, top, '%', Q, GT, LT, SL, 'div', GT);
  }
  var pos = p.lane_pos ? p.lane_pos : null;
  wards.forEach(function (w) { dots = cat(dots, place(w.x, w.y, 'w')); });
  var killed = p.killed_by ? p.killed_by : null;
  var logs = p.deaths_pos ? p.deaths_pos : null;
  if (logs) {
    for (var kx in logs) {
      for (var ky in logs[kx]) {
        for (var n = 0; n !== logs[kx][ky]; n = n + 1) { dots = cat(dots, place(Number(kx), Number(ky), 'd')); }
      }
    }
  }
  if (found === 0) {
    box.innerHTML = div('card', 'У этого матча нет данных о позициях. OpenDota отдаёт их только для полностью разобранных игр. Попробуй другой матч из истории или подожди, пока матч разберут.');
    return;
  }
  var mapUrl = cat(HTTPS, 'cdn.cloudflare.steamstatic.com', SL, 'apps', SL, 'dota2', SL, 'images', SL, 'dota_react', SL, 'minimap', SL, 'minimap.png');
  var image = cat(LT, 'img src=', Q, mapUrl, Q, ' alt=', Q, Q, GT);
  var legend = div('legend', cat(tag('span', {}, 'Красные: где ты умирал'), tag('span', {}, 'Жёлтые: твои варды')));
  box.innerHTML = cat(div('mapbox', cat(image, dots)), legend);
}

/* ---------- мета ---------- */
function loadMeta() {
  if (metaCache) { renderMeta(); return; }
  byId('meta').innerHTML = div('status', 'Загружаю мету...');
  getJSON(cat(API, SL, 'heroStats')).then(function (d) {
    metaCache = d;
    renderMeta();
  }).catch(function () {
    byId('meta').innerHTML = div('status err', 'Не получилось загрузить мету.');
  });
}
function winrate(h) {
  var w = 0;
  var pk = 0;
  if (metaMode === 'pro') {
    w = num(h.pro_win);
    pk = num(h.pro_pick);
  } else {
    w = num(h['7_win']) + num(h['8_win']);
    pk = num(h['7_pick']) + num(h['8_pick']);
  }
  return { rate: pk > 0 ? (w / pk) * 100 : 0, picks: pk };
}
function renderMeta() {
  var roles = [
    ['Carry', 'Керри'],
    ['Nuker', 'Магический урон'],
    ['Initiator', 'Инициаторы'],
    ['Support', 'Саппорты'],
    ['Durable', 'Танки'],
    ['Escape', 'Мобильные']
  ];
  var html = '';
  var minPicks = metaMode === 'pro' ? 15 : 800;
  roles.forEach(function (r) {
    var list = metaCache.filter(function (h) {
      return h.roles.indexOf(r[0]) !== -1 && winrate(h).picks > minPicks;
    });
    list.sort(function (a, b) { return winrate(b).rate - winrate(a).rate; });
    list = list.slice(0, 5);
    var rows = '';
    list.forEach(function (h) {
      var w = winrate(h);
      var imgUrl = cat(IMG, h.img);
      var im = cat(LT, 'img src=', Q, imgUrl, Q, ' alt=', Q, Q, GT);
      var nm = div('', cat(div('', h.localized_name), div('pk', cat(w.picks, ' игр'))));
      rows = cat(rows, div('mhero', cat(im, nm, div('pc', cat(w.rate.toFixed(1), '%')))));
    });
    if (rows !== '') { html = cat(html, div('mcard', cat(div('mt', r[1]), rows))); }
  });
  if (html === '') { html = div('status', 'Пока мало данных для меты.'); }
  byId('meta').innerHTML = html;
}

/* ---------- события ---------- */
byId('form').addEventListener('submit', function (e) {
  e.preventDefault();
  localStorage.setItem('pid', byId('pid').value);
  start(byId('pid').value);
});
byId('demo').addEventListener('click', function () {
  byId('pid').value = DEMO_ID;
  start(DEMO_ID);
});
var navBtns = document.querySelectorAll('.nav button');
for (var nb = 0; nb !== navBtns.length; nb = nb + 1) {
  navBtns[nb].addEventListener('click', function () { openTab(this.dataset.tab); });
}
byId('meta-pro').addEventListener('click', function () {
  metaMode = 'pro';
  byId('meta-pro').classList.add('on');
  byId('meta-pub').classList.remove('on');
  if (metaCache) { renderMeta(); }
});
byId('meta-pub').addEventListener('click', function () {
  metaMode = 'pub';
  byId('meta-pub').classList.add('on');
  byId('meta-pro').classList.remove('on');
  if (metaCache) { renderMeta(); }
});

var saved = localStorage.getItem('pid');
byId('pid').value = saved ? saved : DEFAULT_ID;
start(byId('pid').value);