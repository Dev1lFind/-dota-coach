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
var itemsById = {};
var itemsLoaded = false;
var pendingMeta = null;
var currentPid = '';
var currentMatch = null;
var matchList = [];
var metaCache = null;
var metaMode = 'pro';
var activeTab = 'home';
var searchEpoch = 0;
var matchEpoch = 0;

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
function escapeHTML(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) {
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}
function nickOf(p) {
  if (p.personaname) { return escapeHTML(p.personaname); }
  if (p.name) { return escapeHTML(p.name); }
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
  if (!byId('tab-' + name)) { return; }
  activeTab = name;
  document.querySelectorAll('main .tab').forEach(function (el) {
    el.classList.toggle('hidden', el.id !== 'tab-' + name);
  });
  document.querySelectorAll('.nav button').forEach(function (btn) {
    var selected = btn.dataset.tab === name;
    btn.classList.toggle('on', selected);
    btn.setAttribute('aria-current', selected ? 'page' : 'false');
  });
  if (name === 'meta') { loadMeta(); }
  if (name === 'home') { renderHome(); fetchMeta().then(function(){if(activeTab==='home'){renderHome();}}).catch(function(){}); }
  if (name === 'game') { renderChallenge(); }
  animatePage(byId('tab-'+name));
  window.scrollTo(0, 0);
}

function renderHome() {
  var list = matchList;
  var wins = list.filter(function (m) { return (m.player_slot < 128) === m.radiant_win; }).length;
  var me = currentMatch && currentMatch.players && currentMatch.players.find(function(p){return String(p.account_id)===currentPid;});
  var html = div('card home-welcome', '<h2>'+(me?nickOf(me):'Твой Dota Coach')+'</h2><p>Разбирай катки, проверяй мету и крути рулетку челленджей.</p>');
  if (currentPid) {
    html += div('label', 'Dota ID ' + escapeHTML(currentPid));
    if (list.length) {
      html += div('stats', div('stat', '<b>' + list.length + '</b><span>матчей</span>') +
        div('stat', '<b>' + wins + '</b><span>побед</span>') +
        div('stat', '<b>' + Math.round(wins * 100 / list.length) + '%</b><span>винрейт</span>'));
      var firstWin=(list[0].player_slot<128)===list[0].radiant_win;
      var streak=0; for(var i=0;i<list.length;i++){if(((list[i].player_slot<128)===list[i].radiant_win)!==firstWin){break;}streak++;}
      html+=div('card streak',div('big',(firstWin?'🔥 Серия побед: ':'💀 Серия поражений: ')+streak)+div('small',firstWin?'Пока Гейб на твоей стороне.':'Не вини курьера. Следующая катка — новый шанс.'));
      html+=div('label','Последняя игра')+'<button class="mrow home-last" id="home-last" type="button">'+imgTag(list[0].hero_id,'')+
        div('',div('t',escapeHTML(hero(list[0].hero_id).localized_name))+div('s',kdaStr(list[0])+' · '+fmtTime(list[0].duration)))+
        div('r '+(firstWin?'w':'l'),firstWin?'Победа':'Поражение')+'</button>';
    } else { html += div('card muted', 'История пока не загружена. Проверь свой Dota ID.'); }
  }
  html += '<button class="spin-button" type="button" id="home-fun">🎲 Крутить челлендж</button>';
  if(Array.isArray(metaCache)){
    var top=metaCache.filter(function(h){return num(h.pro_pick)>=15;}).slice().sort(function(a,b){return proRate(b)-proRate(a);}).slice(0,3);
    if(top.length){html+=div('label','Топ про-сцены')+div('mcard',top.map(function(h){return div('mhero','<img alt="" src="'+escapeHTML(IMG+String(h.img||''))+'">'+div('',escapeHTML(h.localized_name))+div('pc',proRate(h).toFixed(1)+'%'));}).join(''));}
  }
  byId('home').innerHTML = html;
  byId('home-fun').addEventListener('click', function () { openTab('game'); showFun('challenge'); });
  if(byId('home-last')){byId('home-last').addEventListener('click',function(){openTab('review');openMatch(list[0].match_id);});}
}
function validPid(pid) { return /^\d{1,10}$/.test(pid) && Number(pid) > 0 && Number(pid) <= 4294967295; }

/* ---------- загрузка матчей ---------- */
function start(pid, stayHome) {
  pid = String(pid).trim();
  if (!validPid(pid)) { setStatus('Введи числовой Dota ID (не SteamID64).', true, false); return; }
  var epoch = ++searchEpoch;
  ++matchEpoch;
  currentPid = pid;
  challengeMessage = ''; challengeTone = '';
  currentMatch = null;
  matchList = [];
  hide(['hero', 'awards', 'roast', 'items', 'scores', 'tips', 'table']);
  byId('history').innerHTML = '';
  setStatus('Ищу матчи...', false, true);
  openTab(stayHome ? 'home' : 'review');
  renderChallenge();
  Promise.all([loadHeroes(),loadItems()]).then(function () {
    return getJSON(cat(API, SL, 'players', SL, pid, SL, 'recentMatches'));
  }).then(function (list) {
    if (epoch !== searchEpoch) { return; }
    if (!Array.isArray(list) || list.length === 0) {
      setStatus('Матчей нет. Возможно, история закрыта. В Dota включи Expose Public Match Data или попробуй пример.', true, false);
      renderHome();
      return;
    }
    matchList = list.slice(0, 15);
    renderHistory();
    renderHome();
    if (activeTab === 'review' || stayHome) { return openMatch(matchList[0].match_id, epoch); }
    setStatus('', false, false);
  }).catch(function () {
    if (epoch === searchEpoch) { setStatus('Не получилось загрузить. Проверь ID или попробуй чуть позже.', true, false); }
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

function openMatch(id, search) {
  var playerEpoch = search === undefined ? searchEpoch : search;
  var request = ++matchEpoch;
  var rows = document.querySelectorAll('.mrow');
  for (var i = 0; i !== rows.length; i = i + 1) {
    rows[i].classList.toggle('on', rows[i].dataset.id === String(id));
  }
  setStatus('Разбираю матч...', false, true);
  return getJSON(cat(API, SL, 'matches', SL, id)).then(function (m) {
    if (request !== matchEpoch || playerEpoch !== searchEpoch) { return; }
    if (!Array.isArray(m.players) || !m.players.length) {
      setStatus('Матч пока недоступен. Попробуй чуть позже.', true, false);
      return;
    }
    setStatus('', false, false);
    currentMatch = m;
    render(m);
    renderHome();
  }).catch(function () {
    if (request === matchEpoch && playerEpoch === searchEpoch) { setStatus('Матч не загрузился. Попробуй снова.', true, false); }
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
  renderAwards(feeder, best, ps);
  if (me) {
    renderRoast(m, me, ps);
    renderScores(me, ps);
    renderTips(me, ps);
  } else {
    hide(['roast', 'scores']);
    byId('tips').innerHTML = div('card', 'Тебя нет в этом матче. Проверь свой Dota ID, это число из клиента под ником.');
    show('tips');
  }
  renderItems(me);
  renderTable(ps, me);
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
function renderAwards(feeder, best, ps) {
  var specs=[['feeder','Спонсор врагов','deaths'],['best','Убийца','kills'],['best','Ассистент','assists'],['best','Золотой магнат','gold_per_min'],['best','Машина урона','hero_damage'],['best','Прораб','tower_damage'],['best','Доктор','hero_healing'],['best','Крипожор','last_hits'],['best','Саппорт','observer_uses']];
  var cards=specs.filter(function(s){return ps.some(function(x){return Number.isFinite(x.p[s[2]]) && x.p[s[2]]>0;});}).map(function(s){var x=ps.slice().sort(function(a,b){return num(b.p[s[2]])-num(a.p[s[2]]);})[0];return awardHTML(s[0],s[1]+' · '+x.p[s[2]],x);});
  byId('awards').innerHTML=div('label','Номинации матча')+div('award-strip',awardHTML('best','Лучший KDA',best)+cards.join(''));show('awards');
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
    var name = cat(imgTag(x.p.hero_id, 'hi'), nickOf(x.p), tag('small', {}, hero(x.p.hero_id).localized_name), itemSlots(x.p,true));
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
  if(true){
    lines=[];
    if(p.deaths>7) lines.push('Блядь, '+p.deaths+' смертей! Ты, сука, тестировал респавн? Нахуя лезть без вижна?');
    if(p.gold_per_min<330) lines.push('Ебать, '+p.gold_per_min+' GPM. Ты, блядь, крипов уговаривал сдохнуть? Не пропускай волны, сука.');
    if(part<.3) lines.push('Пиздец, в драках тебя хуй найдёшь. Нахуя команда дерётся вчетвером? Следи за союзниками.');
    if(!me.win && p.gold_per_min>600) lines.push('Ебать, финансовый гений. Столько золота, а трон проебали. Нахуй бесконечный фарм — дави вышки.');
    if(!lines.length) lines.push(me.win?'Ебать, победа! Вот это, сука, дело. Не проеби форму.':'Блядь, катку проебали. Разбери ошибки, а не еби мозги курьеру.');
  }
  var small = 'Ниже — конкретные советы по статистике.';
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

/* ---------- предметы ---------- */
function loadItems(){
  if(itemsLoaded){return Promise.resolve();}
  return getJSON(API+'/constants/items').then(function(data){
    Object.keys(data).forEach(function(key){var item=data[key]; if(item && Number(item.id)>0){itemsById[item.id]=item;}});
    itemsLoaded=true;
  }).catch(function(){});
}
function itemSlots(p,small){
  if(!p || !Object.prototype.hasOwnProperty.call(p,'item_0')){return '';}
  var slots='';
  for(var k=0;k<6;k++){
    var id=Number(p['item_'+k])||0, it=itemsById[id];
    var img=it&&it.img?'<img loading="lazy" alt="'+escapeHTML(it.dname||'Предмет')+'" title="'+escapeHTML(it.dname||'Предмет')+'" src="'+escapeHTML(IMG+it.img)+'">':'';
    var content=img|| (id?'<span title="Предмет '+id+'">#'+id+'</span>':'');
    slots+=small?(img||'<span class="e">'+content+'</span>'):'<div class="slot'+(!id?' empty':'')+'">'+content+'</div>';
  }
  return div(small?'mini-items':'itemrow',slots);
}
function renderItems(me){
  if(!me || !Object.prototype.hasOwnProperty.call(me.p,'item_0')){hide(['items']);return;}
  byId('items').innerHTML=div('label','Твои предметы')+div('card',itemSlots(me.p,false));
  show('items');
}
/* ---------- мета ---------- */
function fetchMeta(){
  if(metaCache){return Promise.resolve(metaCache);}
  if(!pendingMeta){
    pendingMeta=getJSON(API+'/heroStats').then(function(d){
      if(!Array.isArray(d)){throw Error('stats');}
      metaCache=d; return d;
    }).finally(function(){pendingMeta=null;});
  }
  return pendingMeta;
}
function loadMeta() {
  if (metaCache) { renderMeta(); return; }
  byId('meta').innerHTML = div('status', 'Загружаю мету...');
  fetchMeta().then(renderMeta).catch(function () {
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
      return Array.isArray(h.roles) && h.roles.indexOf(r[0]) !== -1 && winrate(h).picks > minPicks;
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

/* ---------- локальные игровые задания и мини-игра ---------- */
var funMode = 'ranked';
var challengeBusy = false;
var challengeMessage = '';
var challengeTone = '';
var quizPool = [];
var quizPair = null;
var quizScore = 0;
var quizAnswered = false;
var funChallenges = [
  {id:'demolition', mode:'ranked', rarity:'common', title:'🔨 Прораб Антон', description:'Не гоняйся за фрагами: нанеси минимум 1500 урона строениям и выиграй матч.', xp:70},
  {id:'ambulance', mode:'ranked', rarity:'rare', title:'🚑 Скорая из таверны', description:'Вылечи союзников минимум на 2000 за матч. Выбери подходящего героя или предметы.', xp:100},
  {id:'detective', mode:'ranked', rarity:'rare', title:'🔎 Детектив Гейба', description:'Сними хотя бы 2 вражеских варда и выиграй матч.', xp:110},
  {id:'courier', mode:'ranked', rarity:'rare', title:'📦 Посылка не дошла', description:'Убей вражеского курьера хотя бы один раз. Не рискуй командой ради задания.', xp:100},
  {id:'vision', mode:'ranked', rarity:'common', title:'👁️ Большой брат', description:'Поставь минимум 3 Observer Ward и 3 Sentry Ward за матч, если это подходит твоей роли.', xp:80},
  {id:'smoke', mode:'ranked', rarity:'rare', title:'💨 Дымовая завеса', description:'Используй Smoke of Deceit и Dust of Appearance хотя бы по одному разу за игру.', xp:110},
  {id:'comeback', mode:'ranked', rarity:'legendary', title:'💀 Бессмертный прораб', description:'Выиграй матч, ни разу не умерев, и нанеси минимум 1000 урона строениям.', xp:180},
  {id:'midas_rapier', mode:'chaos', rarity:'legendary', title:'💸 Волк с Уолл-стрит', description:'Купи Hand of Midas и Divine Rapier за одну игру.', xp:180},
  {id:'two_boots', mode:'chaos', rarity:'common', title:'👟 Обувной магнат', description:'Купи Phase Boots И Tranquil Boots в одной катке. Кто сказал, что нужны только одни?', xp:70},
  {id:'dagon_mek', mode:'chaos', rarity:'rare', title:'⚡ Доктор Зло', description:'Собери Dagon и Mekansm за одну игру: лечишь своих, удаляешь чужих.', xp:110},
  {id:'blink_force', mode:'chaos', rarity:'rare', title:'🛸 Телепорт на минималках', description:'Купи Blink Dagger, Force Staff и Eul’s Scepter в одной катке.', xp:120},
  {id:'midas_blink', mode:'chaos', rarity:'common', title:'🪙 Инвестор без плана', description:'Купи Hand of Midas и Blink Dagger в одной игре.', xp:70},
  {id:'rapier_win', mode:'chaos', rarity:'legendary', title:'🎰 Ва-банк', description:'Купи Divine Rapier и закончи матч победой. Только в согласованной игре с друзьями.', xp:200}
];
funChallenges.push(...[{"id": "v4_kills_8", "mode": "ranked", "rarity": "common", "title": "Охотник I", "description": "Набери минимум 8 убийств за матч.", "xp": 70, "field": "kills", "threshold": 8}, {"id": "v4_kills_12", "mode": "ranked", "rarity": "rare", "title": "Охотник II", "description": "Набери минимум 12 убийств за матч.", "xp": 110, "field": "kills", "threshold": 12}, {"id": "v4_kills_16", "mode": "ranked", "rarity": "legendary", "title": "Охотник III", "description": "Набери минимум 16 убийств за матч.", "xp": 180, "field": "kills", "threshold": 16}, {"id": "v4_assists_12", "mode": "ranked", "rarity": "common", "title": "Командный игрок I", "description": "Набери минимум 12 ассистов за матч.", "xp": 70, "field": "assists", "threshold": 12}, {"id": "v4_assists_18", "mode": "ranked", "rarity": "rare", "title": "Командный игрок II", "description": "Набери минимум 18 ассистов за матч.", "xp": 110, "field": "assists", "threshold": 18}, {"id": "v4_assists_25", "mode": "ranked", "rarity": "legendary", "title": "Командный игрок III", "description": "Набери минимум 25 ассистов за матч.", "xp": 180, "field": "assists", "threshold": 25}, {"id": "v4_tower_damage_2500", "mode": "ranked", "rarity": "common", "title": "Разрушитель I", "description": "Набери минимум 2500 урона строениям за матч.", "xp": 70, "field": "tower_damage", "threshold": 2500}, {"id": "v4_tower_damage_4000", "mode": "ranked", "rarity": "rare", "title": "Разрушитель II", "description": "Набери минимум 4000 урона строениям за матч.", "xp": 110, "field": "tower_damage", "threshold": 4000}, {"id": "v4_tower_damage_6000", "mode": "ranked", "rarity": "legendary", "title": "Разрушитель III", "description": "Набери минимум 6000 урона строениям за матч.", "xp": 180, "field": "tower_damage", "threshold": 6000}, {"id": "v4_hero_healing_3000", "mode": "ranked", "rarity": "common", "title": "Медик I", "description": "Набери минимум 3000 лечения за матч.", "xp": 70, "field": "hero_healing", "threshold": 3000}, {"id": "v4_hero_healing_5000", "mode": "ranked", "rarity": "rare", "title": "Медик II", "description": "Набери минимум 5000 лечения за матч.", "xp": 110, "field": "hero_healing", "threshold": 5000}, {"id": "v4_hero_healing_8000", "mode": "ranked", "rarity": "legendary", "title": "Медик III", "description": "Набери минимум 8000 лечения за матч.", "xp": 180, "field": "hero_healing", "threshold": 8000}, {"id": "v4_gold_per_min_500", "mode": "ranked", "rarity": "common", "title": "Финансист I", "description": "Набери минимум 500 GPM за матч.", "xp": 70, "field": "gold_per_min", "threshold": 500}, {"id": "v4_gold_per_min_650", "mode": "ranked", "rarity": "rare", "title": "Финансист II", "description": "Набери минимум 650 GPM за матч.", "xp": 110, "field": "gold_per_min", "threshold": 650}, {"id": "v4_gold_per_min_800", "mode": "ranked", "rarity": "legendary", "title": "Финансист III", "description": "Набери минимум 800 GPM за матч.", "xp": 180, "field": "gold_per_min", "threshold": 800}, {"id": "v4_hero_damage_20000", "mode": "ranked", "rarity": "common", "title": "Артиллерист I", "description": "Набери минимум 20000 урона героям за матч.", "xp": 70, "field": "hero_damage", "threshold": 20000}, {"id": "v4_hero_damage_35000", "mode": "ranked", "rarity": "rare", "title": "Артиллерист II", "description": "Набери минимум 35000 урона героям за матч.", "xp": 110, "field": "hero_damage", "threshold": 35000}, {"id": "v4_hero_damage_50000", "mode": "ranked", "rarity": "legendary", "title": "Артиллерист III", "description": "Набери минимум 50000 урона героям за матч.", "xp": 180, "field": "hero_damage", "threshold": 50000}, {"id": "v4_last_hits_150", "mode": "ranked", "rarity": "common", "title": "Фермер I", "description": "Набери минимум 150 ластхитов за матч.", "xp": 70, "field": "last_hits", "threshold": 150}, {"id": "v4_last_hits_250", "mode": "ranked", "rarity": "rare", "title": "Фермер II", "description": "Набери минимум 250 ластхитов за матч.", "xp": 110, "field": "last_hits", "threshold": 250}, {"id": "v4_last_hits_350", "mode": "ranked", "rarity": "legendary", "title": "Фермер III", "description": "Набери минимум 350 ластхитов за матч.", "xp": 180, "field": "last_hits", "threshold": 350}, {"id": "v4_observer_uses_4", "mode": "ranked", "rarity": "common", "title": "Разведчик I", "description": "Набери минимум 4 Observer Ward за матч.", "xp": 70, "field": "observer_uses", "threshold": 4}, {"id": "v4_observer_uses_6", "mode": "ranked", "rarity": "rare", "title": "Разведчик II", "description": "Набери минимум 6 Observer Ward за матч.", "xp": 110, "field": "observer_uses", "threshold": 6}, {"id": "v4_observer_uses_8", "mode": "ranked", "rarity": "legendary", "title": "Разведчик III", "description": "Набери минимум 8 Observer Ward за матч.", "xp": 180, "field": "observer_uses", "threshold": 8}, {"id": "v4_chaos_0", "mode": "chaos", "rarity": "rare", "title": "Башня из сапог", "description": "Собери три разных вида ботинок. Только в дружеском лобби.", "xp": 110}, {"id": "v4_chaos_1", "mode": "chaos", "rarity": "rare", "title": "Двойной удар", "description": "Купи два разных критических предмета. Только в дружеском лобби.", "xp": 110}, {"id": "v4_chaos_2", "mode": "chaos", "rarity": "rare", "title": "Маг на максималках", "description": "Собери Dagon пятого уровня. Только в дружеском лобби.", "xp": 110}, {"id": "v4_chaos_3", "mode": "chaos", "rarity": "rare", "title": "Ледяной огонь", "description": "Собери Shiva’s Guard и Radiance. Только в дружеском лобби.", "xp": 110}, {"id": "v4_chaos_4", "mode": "chaos", "rarity": "rare", "title": "Карусель", "description": "Собери Eul и Wind Waker. Только в дружеском лобби.", "xp": 110}, {"id": "v4_chaos_5", "mode": "chaos", "rarity": "rare", "title": "Танк без тормозов", "description": "Собери Heart и Assault Cuirass. Только в дружеском лобби.", "xp": 110}, {"id": "v4_chaos_6", "mode": "chaos", "rarity": "rare", "title": "Зоопарк", "description": "Собери Helm of the Overlord и Manta. Только в дружеском лобби.", "xp": 110}, {"id": "v4_chaos_7", "mode": "chaos", "rarity": "rare", "title": "Невидимка", "description": "Собери Shadow Blade и Glimmer Cape. Только в дружеском лобби.", "xp": 110}, {"id": "v4_chaos_8", "mode": "chaos", "rarity": "rare", "title": "Мана-машина", "description": "Собери Arcane Boots и Bloodstone. Только в дружеском лобби.", "xp": 110}, {"id": "v4_chaos_9", "mode": "chaos", "rarity": "rare", "title": "Рандом судьбы", "description": "Сыграй на герое из генератора случайных сборок. Только в дружеском лобби.", "xp": 110}]);
function readValue(key) { try { return localStorage.getItem(key); } catch(e) { return null; } }
function storeValue(key, value) { try { localStorage.setItem(key, value); return true; } catch(e) { return false; } }
function challengeKey(pid) { return 'dota-coach.challenge.v1.' + pid; }
function challengeState(pid) {
  try {
    var s = JSON.parse(readValue(challengeKey(pid)) || 'null');
    if (s && Array.isArray(s.history) && Number.isFinite(s.points)) { return s; }
  } catch(e) {}
  return {points:0, active:null, history:[]};
}
function writeChallenge(pid, state) { return storeValue(challengeKey(pid), JSON.stringify(state)); }
function byChallenge(id) { return funChallenges.find(function(c) { return c.id === id; }); }
function flag(id, visible) { byId(id).classList.toggle('hidden', !visible); }
function textAt(id, value) { byId(id).textContent = value; }
function messageChallenge(text, tone) {
  challengeMessage = text || ''; challengeTone = tone || '';
  textAt('challenge-status', challengeMessage);
  byId('challenge-status').className = 'challenge-status ' + challengeTone;
}
function setFunMode(mode) {
  funMode = mode;
  challengeMessage = ''; challengeTone = '';
  renderChallenge();
}
function rarityLabel(r) { return {common:'ОБЫЧНОЕ', rare:'РЕДКОЕ', legendary:'ЛЕГЕНДАРНОЕ'}[r] || ''; }
function showChallengeCard(c) {
  byId('challenge-rarity').dataset.rarity = c ? c.rarity : '';
  textAt('challenge-rarity', c ? rarityLabel(c.rarity) : 'СУДЬБА ЖДЁТ');
  textAt('challenge-title', c ? c.title : 'Крути рулетку');
  textAt('challenge-description', c ? c.description : 'Получишь случайную миссию на следующую игру.');
  textAt('challenge-reward', c ? '+' + c.xp + ' XP за выполнение' : '');
}
function renderChallenge() {
  if (!byId('challenge-title')) { return; }
  var pid = currentPid;
  var state = challengeState(pid);
  var active = state.active;
  var c = active && byChallenge(active.id);
  var mode = c ? c.mode : funMode;
  textAt('challenge-account', pid ? 'Dota ID: ' + pid + (pid === DEMO_ID ? ' · пример' : '') : 'Сначала введи свой Dota ID сверху.');
  textAt('challenge-points', state.points + ' XP');
  byId('challenge-ranked').classList.toggle('on', mode === 'ranked');
  byId('challenge-chaos').classList.toggle('on', mode === 'chaos');
  byId('challenge-ranked').disabled = !!c || challengeBusy;
  byId('challenge-chaos').disabled = !!c || challengeBusy;
  showChallengeCard(c);
  flag('challenge-spin', !c);
  byId('challenge-spin').disabled = !validPid(pid) || challengeBusy;
  flag('challenge-check', !!c && mode === 'ranked');
  flag('challenge-manual', !!c && mode === 'chaos');
  flag('challenge-cancel', !!c);
  byId('challenge-check').disabled = challengeBusy;
  byId('challenge-manual').disabled = challengeBusy;
  byId('challenge-cancel').disabled = challengeBusy;
  var fallback = c ? (mode === 'chaos' ? 'Только лобби с согласия друзей. После игры отметь результат вручную.' :
    'Задание сохранено. Сыграй новый публичный матч и нажми «Проверить матч».') :
    (mode === 'chaos' ? 'Хаос для согласованного дружеского лобби. XP условные, ставок и денег нет.' : 'Рулетка без ставок. Задания проверяются по данным OpenDota.');
  textAt('challenge-status', challengeMessage || fallback);
  byId('challenge-status').className = 'challenge-status ' + challengeTone;
  var html = '<div class="label" style="margin-top:0">История заданий</div>';
  if (!state.history.length) { html += div('muted','Пока пусто. Первый челлендж впереди.'); }
  state.history.slice(0,8).forEach(function(h) {
    var task = byChallenge(h.id);
    var result = h.result === 'success' ? '+' + h.xp + ' XP' : h.result === 'manual' ? '+' + h.xp + ' XP · вручную' : h.result === 'cancelled' ? 'Сброшено' : 'Не выполнено';
    html += div('challenge-history-row','<span>' + escapeHTML(task ? task.title : h.id) + '</span><span class="' +
      (h.result === 'success' || h.result === 'manual' ? 'good' : '') + '">' + result + '</span>');
  });
  byId('challenge-history').innerHTML = html;
}
function spinChallenge() {
  var pid = currentPid;
  if (!validPid(pid) || challengeBusy || challengeState(pid).active) { return; }
  var pool = funChallenges.filter(function(c) { return c.mode === funMode; });
  var r = Math.random();
  var rarity = r < .62 ? 'common' : r < .9 ? 'rare' : 'legendary';
  var candidates = pool.filter(function(c) { return c.rarity === rarity; });
  var selected = pick(candidates.length ? candidates : pool);
  var state = challengeState(pid);
  state.active = {id:selected.id, issuedAt:Math.ceil(Date.now()/1000), matchId:null};
  if (!writeChallenge(pid,state)) { messageChallenge('Не удалось сохранить задание. Разреши локальное хранилище приложения.', 'err'); return; }
  challengeBusy = true;
  messageChallenge('', '');
  renderChallenge();
  var roulette = document.querySelector('.roulette');
  roulette.classList.add('spinning');
  var count = 0;
  var timer = setInterval(function() {
    if (currentPid !== pid) { clearInterval(timer); roulette.classList.remove('spinning'); challengeBusy=false; renderChallenge(); return; }
    showChallengeCard(pick(pool));
    if (++count >= 9) {
      clearInterval(timer); roulette.classList.remove('spinning'); challengeBusy=false;
      renderChallenge();
    }
  }, 90);
}
function finiteField(o,k) { return o && typeof o[k] === 'number' && Number.isFinite(o[k]); }
function mapCount(o,k) { return o && typeof o === 'object' && !Array.isArray(o) ? (Number(o[k]) || 0) : null; }
function assessChallenge(c,p,m) {
  var win = typeof m.radiant_win === 'boolean' && Number.isFinite(p.player_slot) ? (p.player_slot < 128) === m.radiant_win : null;
  function data(ok,detail) { return {ok:ok, detail:detail}; }
  function fields(keys) { return keys.every(function(k) { return finiteField(p,k); }); }
  if(c.field){return fields([c.field])?data(p[c.field]>=c.threshold,String(p[c.field])+" / "+c.threshold):null;}
  switch(c.id) {
    case 'demolition': return fields(['tower_damage']) && win !== null ? data(p.tower_damage >= 1500 && win, p.tower_damage+' урона строениям · '+(win?'победа':'поражение')) : null;
    case 'ambulance': return fields(['hero_healing']) ? data(p.hero_healing >= 2000,p.hero_healing+' лечения') : null;
    case 'detective': return fields(['observer_kills','sentry_kills']) && win !== null ? data(p.observer_kills+p.sentry_kills >= 2 && win,(p.observer_kills+p.sentry_kills)+' вардов · '+(win?'победа':'поражение')) : null;
    case 'courier': return fields(['courier_kills']) ? data(p.courier_kills >= 1,p.courier_kills+' курьеров') : null;
    case 'vision': return fields(['observer_uses','sentry_uses']) ? data(p.observer_uses>=3 && p.sentry_uses>=3,p.observer_uses+' Observer · '+p.sentry_uses+' Sentry') : null;
    case 'smoke':
      var smoke=mapCount(p.item_uses,'smoke_of_deceit'), dust=mapCount(p.item_uses,'dust');
      return smoke!==null && dust!==null ? data(smoke>=1 && dust>=1,smoke+' Smoke · '+dust+' Dust') : null;
    case 'comeback': return fields(['deaths','tower_damage']) && win!==null ? data(p.deaths===0 && p.tower_damage>=1000 && win,p.deaths+' смертей · '+p.tower_damage+' урона строениям · '+(win?'победа':'поражение')) : null;
  }
  return null;
}
function finalizeChallenge(pid,state,c,result,detail,matchId) {
  if (!state.active || state.active.id !== c.id) { return false; }
  var xp = result === 'success' || result === 'manual' ? c.xp : 0;
  state.points += xp;
  state.history.unshift({id:c.id,result:result,xp:xp,detail:detail,matchId:matchId||null,at:Date.now()});
  state.history = state.history.slice(0,50);
  state.active = null;
  if (!writeChallenge(pid,state)) { messageChallenge('Не удалось сохранить результат. Попробуй ещё раз.', 'err'); return false; }
  messageChallenge((result==='success'?'ЧЕЛЛЕНДЖ ВЫПОЛНЕН! +'+xp+' XP. ':result==='manual'?'Отмечено вручную: +'+xp+' XP. ':result==='cancelled'?'Задание сброшено. ':'Не выполнено. ')+detail,
    xp?'good':result==='cancelled'?'':'err');
  renderChallenge();
  return true;
}
async function checkChallenge() {
  var pid = currentPid;
  var state = challengeState(pid), active=state.active, c=active && byChallenge(active.id);
  if (!c || c.mode !== 'ranked' || challengeBusy) { return; }
  challengeBusy=true; messageChallenge('Проверяю историю OpenDota...', ''); renderChallenge();
  try {
    if (!active.matchId) {
      var list = await getJSON(API+'/players/'+pid+'/recentMatches');
      if (!Array.isArray(list)) { throw Error('invalid'); }
      var candidates = list.filter(function(m) {
        return Number(m.start_time)>=active.issuedAt && Number(m.match_id)>0 && (m.lobby_type===undefined || m.lobby_type===0 || m.lobby_type===7);
      }).sort(function(a,b) { return a.start_time-b.start_time || a.match_id-b.match_id; });
      if (!candidates.length) { if (currentPid===pid) { messageChallenge('Нового публичного матча пока нет. Если уже сыграл, подожди обновления OpenDota.', ''); } return; }
      if (list.length>=20 && list.every(function(m){return Number(m.start_time)>=active.issuedAt;})) {
        if (currentPid===pid) { messageChallenge('За это время сыграно много матчей. Самый первый может уже не быть в недавней истории. Сбрось задание и начни новое.', 'err'); } return;
      }
      active.matchId=String(candidates[0].match_id); active.slot=candidates[0].player_slot;
      if (!writeChallenge(pid,state)) { throw Error('storage'); }
    }
    var match = await getJSON(API+'/matches/'+active.matchId);
    if (!Array.isArray(match.players)) { if(currentPid===pid){messageChallenge('Матч пока недоступен; попробуй позже.','');} return; }
    var p=match.players.find(function(x){return String(x.account_id)===pid;});
    if (!p && active.slot!==undefined) { p=match.players.find(function(x){return x.player_slot===active.slot;}); }
    if (!p || !Number.isFinite(Number(match.start_time)) || Number(match.start_time)<active.issuedAt) { throw Error('match'); }
    var result=assessChallenge(c,p,match);
    if (!result) { if(currentPid===pid){messageChallenge('Матч найден, но нужные поля статистики ещё отсутствуют. Проверь позже.','');} return; }
    var latest=challengeState(pid);
    if (!latest.active || latest.active.id!==active.id || latest.active.issuedAt!==active.issuedAt) { return; }
    if (currentPid===pid) { finalizeChallenge(pid,latest,c,result.ok?'success':'failed',result.detail,active.matchId); }
  } catch(e) {
    if(currentPid===pid){messageChallenge('Не удалось проверить матч. Повтори чуть позже.','err');}
  } finally { challengeBusy=false; renderChallenge(); }
}
function cancelChallenge() {
  if(challengeBusy){return;} var pid=currentPid,state=challengeState(pid),c=state.active&&byChallenge(state.active.id);
  if(c && window.confirm('Сбросить текущий челлендж без XP?')) { finalizeChallenge(pid,state,c,'cancelled','',null); }
}
function manualChallenge() {
  if(challengeBusy){return;} var pid=currentPid,state=challengeState(pid),c=state.active&&byChallenge(state.active.id);
  if(c && c.mode==='chaos' && window.confirm('Подтверждаешь, что выполнил задание в согласованной игре с друзьями?')) { finalizeChallenge(pid,state,c,'manual','Проверка игроком, не OpenDota.',null); }
}
function showFun(part) {
  var isQuiz=part==='quiz'; var isBuild=part==='build'; flag('build-panel',isBuild); byId('fun-build').classList.toggle('on',isBuild); if(isBuild){animatePage(byId('build-panel'));}
  flag('challenge-panel',!isQuiz&&!isBuild); flag('quiz-panel',isQuiz);
  byId('fun-challenge').classList.toggle('on',!isQuiz&&!isBuild); byId('fun-quiz').classList.toggle('on',isQuiz);
  if(!isQuiz){renderChallenge();}
}
function proRate(h){return num(h.pro_pick)>0 ? num(h.pro_win)*100/num(h.pro_pick):0;}
function quizBest(){return Number(readValue('dota-coach.quiz-best')||0)||0;}
function quizNext(){
  if(quizPool.length<2){return;}
  var a=pick(quizPool), other=quizPool.filter(function(h){return h.id!==a.id&&Math.abs(proRate(h)-proRate(a))>=0.15;});
  if(!other.length){byId('game').textContent='Недостаточно различающихся данных.';flag('quiz-start',true);return;}
  quizPair=[a,pick(other)]; quizAnswered=false; renderQuiz(); flag('quiz-start',false);
}
function renderQuiz(){
  if(!quizPair){return;}
  var cards=quizPair.map(function(h,i){
    var rate=quizAnswered||i===0?proRate(h).toFixed(1)+'%':'?';
    var url=IMG+String(h.img||'');
    return '<button type="button" class="gcard" data-choice="'+i+'" '+(quizAnswered?'disabled':'')+'><img class="bg" alt="" src="'+escapeHTML(url)+'"><span class="shade"></span><span class="in"><span class="gn">'+escapeHTML(h.localized_name)+'</span><span class="gp">'+rate+'</span></span></button>';
  }).join('');
  byId('game').innerHTML='<div class="gscore"><span>Серия: <b>'+quizScore+'</b></span><span>Рекорд: <b>'+quizBest()+'</b></span></div><div class="gq">У кого выше винрейт на про-сцене?</div><div class="gpair">'+cards+'</div><div class="gmsg" id="quiz-feedback"></div>';
  byId('game').querySelectorAll('[data-choice]').forEach(function(btn){btn.addEventListener('click',function(){quizAnswer(Number(btn.dataset.choice));});});
}
function quizAnswer(index){
  if(quizAnswered||!quizPair){return;} quizAnswered=true;
  var best=proRate(quizPair[0])>proRate(quizPair[1])?0:1;
  var correct=index===best;
  if(correct){quizScore++;if(quizScore>quizBest()){storeValue('dota-coach.quiz-best',String(quizScore));}}
  else{quizScore=0;}
  renderQuiz();
  var counter=byId('game').querySelector('[data-choice="1"] .gp');
  if(counter){var target=proRate(quizPair[1]), begin=performance.now();function tick(t){var f=Math.min(1,(t-begin)/750);counter.textContent=(target*(1-Math.pow(1-f,3))).toFixed(1)+'%';if(f<1&&counter.isConnected)requestAnimationFrame(tick);}requestAnimationFrame(tick);}
  byId('game').querySelector('[data-choice="'+best+'"]').classList.add('ok');
  if(!correct){byId('game').querySelector('[data-choice="'+index+'"]').classList.add('no');}
  var feedback=byId('quiz-feedback');feedback.textContent=correct?'В точку!':'Не угадал. Серия сброшена.';feedback.classList.add(correct?'ok':'no');
  var b=document.createElement('button');b.className='gnext';b.type='button';b.textContent='Следующая пара';b.addEventListener('click',quizNext);byId('game').appendChild(b);
}
async function startQuiz(){
  var button=byId('quiz-start');button.disabled=true;byId('game').textContent='Загружаю мету...';
  try{var list=await fetchMeta();if(!Array.isArray(list)){throw Error('stats');}metaCache=list;quizPool=list.filter(function(h){return num(h.pro_pick)>=15&&h.img;});if(quizPool.length<2){throw Error('few');}quizScore=0;quizNext();}
  catch(e){byId('game').textContent='Данных пока недостаточно. Попробуй позже.';flag('quiz-start',true);}
  finally{button.disabled=false;}
}
function animatePage(el){if(!el)return;el.classList.remove('page-enter');void el.offsetWidth;el.classList.add('page-enter');}
function loadBuildHeroes(){var select=byId('build-hero');if(select.options.length)return;loadHeroes().then(function(){Object.keys(heroes).sort(function(a,b){return hero(a).localized_name.localeCompare(hero(b).localized_name);}).forEach(function(id){var o=document.createElement('option');o.value=id;o.textContent=hero(id).localized_name;select.appendChild(o);});}).catch(function(){byId('build-result').textContent='Не удалось загрузить героев.';});}
async function generateBuild(){
 var out=byId('build-result'), btn=byId('build-chaos'); if(btn.disabled)return;btn.disabled=true;
 try{
 await Promise.all([loadHeroes(),loadItems()]);
 var hs=Object.keys(heroes).filter(id=>hero(id).img);
 var pool=Object.values(itemsById).filter(i=>i.img&&i.dname&&Number(i.cost)>0&&!/recipe|tango|salve|clarity|ward|smoke|dust|teleport scroll|mango|lotus|moon shard|cheese|bottle refill|blood grenade|faerie fire/i.test(i.dname)&&!i.neutral&&!i.is_neutral&&!i.consumable);
 if(!hs.length||pool.length<6)throw Error('data');
 var id=pick(hs), chosen=[];while(chosen.length<6)chosen.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
 var wait=ms=>new Promise(r=>setTimeout(r,ms));
 for(var j=0;j<14;j++){var preview=pick(hs);out.innerHTML=imgTag(preview,'build-portrait')+div('label',escapeHTML(hero(preview).localized_name));await wait(45+j*12);}
 out.innerHTML=imgTag(id,'build-portrait')+div('label',escapeHTML(hero(id).localized_name))+'<div class="build-grid" id="build-slots"></div>';
 for(var item of chosen){await wait(240);byId('build-slots').insertAdjacentHTML('beforeend',div('build-item reveal-item','<img src="'+escapeHTML(IMG+item.img)+'" alt="">'+escapeHTML(item.dname)));}
 out.insertAdjacentHTML('beforeend',div('reward','Стоимость: '+chosen.reduce((s,i)=>s+Number(i.cost),0)+' золота'));
 }catch(e){out.textContent='Не удалось загрузить героев или предметы. Попробуй снова.';}finally{btn.disabled=false;}
}
function initFun() {
  byId('fun-build').addEventListener('click',function(){showFun('build');});
  byId('build-chaos').addEventListener('click',function(){generateBuild(true);});


  byId('fun-challenge').addEventListener('click',function(){showFun('challenge');});
  byId('fun-quiz').addEventListener('click',function(){showFun('quiz');});
  byId('challenge-ranked').addEventListener('click',function(){setFunMode('ranked');});
  byId('challenge-chaos').addEventListener('click',function(){setFunMode('chaos');});
  byId('challenge-spin').addEventListener('click',spinChallenge);
  byId('challenge-check').addEventListener('click',checkChallenge);
  byId('challenge-cancel').addEventListener('click',cancelChallenge);
  byId('challenge-manual').addEventListener('click',manualChallenge);
  byId('quiz-start').addEventListener('click',startQuiz);
}

/* ---------- события ---------- */
byId('form').addEventListener('submit', function (e) {
  e.preventDefault();
  if (validPid(byId('pid').value.trim())) { storeValue('pid', byId('pid').value.trim()); }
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

var saved = readValue('pid');
byId('pid').value = saved && validPid(saved) ? saved : DEFAULT_ID;
initFun();
if (byId('pid').value) { start(byId('pid').value, true); } else { openTab('home'); renderChallenge(); }