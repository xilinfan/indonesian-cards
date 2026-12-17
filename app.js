// ---------- language ----------
// 中文 is the default when the page is opened as a local file; English when it is served from the web (e.g. GitHub Pages).
const LANG_KEY = 'fidget.lang';
let LANG = new URLSearchParams(location.search).get('lang') || localStorage.getItem(LANG_KEY) || 'zh';
if (!['zh','en'].includes(LANG)) LANG = 'zh';
const UI_EN = window.UI_EN || {};
const T = zh => LANG === 'en' ? (UI_EN[zh] ?? zh) : zh;
const Tf = (zh, v) => T(zh).replace(/\{(\w+)\}/g, (_, k) => v[k]);
const ENX = window.EN || {sentences:{}, lessons:{}};
const enS = (id, zh) => ENX.sentences[id] || zh;
function setLang(l){ LANG = l; localStorage.setItem(LANG_KEY, l); applyStaticText(); renderNav(); renderLessonBar(); render(); rotateTip(); }
function applyStaticText(){
  document.documentElement.lang = LANG === 'en' ? 'en' : 'zh';
  document.title = LANG === 'en' ? 'Indonesian Fidget Cards' : '印尼语摸鱼卡';
  const h = document.querySelector('h1'); if (h) h.textContent = LANG === 'en' ? '🌴 Indonesian Fidget Cards' : '🌴 印尼语摸鱼卡';
  const v = document.getElementById('voiceBtn'); if (v){ v.textContent = T('🗣 语音'); v.title = T('选择语音、语速'); }
  const l = document.getElementById('langBtn'); if (l){ l.textContent = LANG === 'en' ? '中文' : 'EN'; l.title = LANG === 'en' ? '切换到中文' : 'Switch to English'; }
}
// ---------- intensive course days (course.js) ----------
const COURSE = window.COURSE || {days:[]};
(COURSE.days || []).slice().sort((a,b) => a.day - b.day).forEach(d => {
  const id = 'd' + String(d.day).padStart(2,'0');
  if (LESSONS.some(l => l.id === id)) return;
  const mistakes = d.mistakes || [];
  LESSONS.push({id, course:true, day:d.day, date:d.date || '', title:'Day ' + d.day + (d.title ? ' · ' + d.title : ''), zh:d.zh || d.title || '',
    words:d.words || [], phrases:(d.phrases || []).concat(mistakes.map(m => [m[1], m[2] || ''])), mistakes, tips:d.tips || []});
});
const lessonOf = L => LESSONS.find(x => x.id === L);
const tagOf = L => { const l = lessonOf(L); return l && l.course ? 'Day ' + l.day : String(L).toUpperCase(); };
const chipOf = L => { const l = lessonOf(L); return l && l.course ? 'D' + l.day : String(L).toUpperCase(); };
// local dates (YYYY-MM-DD)
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const addDays = (k, n) => { const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); };

// ---------- state ----------
const LS = k => 'fidget.' + k;
const load = (k, d) => { try { const v = localStorage.getItem(LS(k)); return v == null ? d : JSON.parse(v); } catch { return d; } };
const save = (k, v) => Sync.save(k, v);   // sync.js: writes localStorage and notes what changed, for the cloud copy

const MODES = [
  ['today','今日15分钟'],['quiz','测验'],['flip','翻卡'],['drift','发呆'],['pairs','配对'],['pick','选择'],['build','造句'],['type','默写'],['book','错题本'],['stats','成绩']
];
let st = {
  mode: (m => m==='abjad' ? 'type' : m)(load('mode','flip')),
  lessons: load('lessons', LESSONS.map(l=>l.id)),
  dir: load('dir','id'),          // id: 印→中, zh: 中→印, mix
  sound: load('sound', true),
  en: load('en', false),
};
// new lessons added to lessons.js switch on automatically
const seenLessons = load('seenLessons', st.lessons);
LESSONS.forEach(l => { if (!seenLessons.includes(l.id) && !st.lessons.includes(l.id)) st.lessons.push(l.id); });
st.lessons = st.lessons.filter(id => LESSONS.some(l => l.id === id));
if (!st.lessons.length) st.lessons = LESSONS.map(l=>l.id);
save('seenLessons', LESSONS.map(l=>l.id)); save('lessons', st.lessons);
let known = new Set(load('known', []));   // words marked 熟 (or learned automatically)
let hideKnown = load('hideKnown', false);
let score = load('score', {});      // word -> number (higher = better known)
let today = load('today', {d:'', n:0});
const todayKey = ymd();
if (today.d !== todayKey) today = {d: todayKey, n: 0};

function persist(){ for (const k of ['mode','lessons','dir','sound','en']) save(k, st[k]); save('score',score); save('today',today); }
function tick(){ if (today.d !== ymd()) today = {d: ymd(), n: 0}; today.n++; save('today', today); renderStat(); }

// ---------- data ----------
function active(){ return LESSONS.filter(l => st.lessons.includes(l.id)); }
const EX2 = window.EX2 || {};
function words(){ return wordsOf(active()); }
function wordsOf(ls){ return ls.flatMap(l => l.words.map(w => { const e2 = EX2[l.id+':'+w[0]] || EX2[w[0]] || [];
  const en = LANG === 'en';
  return {id:w[0], zh: en ? (w[4]||w[1]) : w[1], ex:w[2]||'', exZh: en ? enS(w[2], w[3]||'') : (w[3]||''), en: en ? (w[1]||'') : (w[4]||''),
          ex2:e2[0]||'', ex2Zh: en ? enS(e2[0], e2[1]||'') : (e2[1]||''), L:l.id}; })); }
function phrases(){ return phrasesOf(active()); }
function phrasesOf(ls){ return ls.flatMap(l => (l.phrases||[]).map(p => ({id:p[0], zh: LANG === 'en' ? enS(p[0], p[1]) : p[1], L:l.id}))); }
function tips(){ return active().flatMap(l => LANG === 'en' ? ((ENX.lessons[l.id]||{}).tips || []) : (l.tips||[])); }
const rnd = a => a[Math.floor(Math.random()*a.length)];
const shuffle = a => { a = a.slice(); for (let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; };
// weighted pick: weak and new words come up often, known words rarely (or never)
const AUTO_KNOWN = 5;   // this many net 'right' answers = counts as known
const isKnown = id => known.has(id) || (score[id]||0) >= AUTO_KNOWN;
function weight(id){
  if (isKnown(id)) return hideKnown ? 0 : 0.04;
  const s = score[id];
  if (s == null) return 1.4;                       // never seen
  if (s < 0) return 3 + 2 * Math.min(3, -s);        // got it wrong: 5x to 9x more often
  return 1 / (1 + s) ** 1.5;
}
// a word you just missed comes back a few cards later (in every mode)
let retry = [], picks = 0;
function scheduleRetry(id){ retry = retry.filter(r => r.id !== id); retry.push({id, due: picks + 3 + Math.floor(Math.random()*3)}); }
let lastPicked = [];
let onlyWeak = load('onlyWeak', false);
const isWeak = id => (score[id]||0) < 0;
function pickWord(pool){
  pool = pool || words();
  picks++;
  const ids = new Set(pool.map(w => w.id));
  const due = retry.find(r => r.due <= picks && ids.has(r.id));
  if (due){ retry = retry.filter(r => r !== due); return remember(pool.find(w => w.id === due.id)); }
  if (onlyWeak){ const weak = pool.filter(w => isWeak(w.id)); if (weak.length >= 2) pool = weak; }
  let cand = pool.filter(w => !lastPicked.includes(w.id));
  if (!cand.length) cand = pool;
  const live = cand.filter(w => weight(w.id) > 0);
  const list = live.length ? live : cand;     // everything known and hidden: still show something
  const wts = list.map(w => weight(w.id) || 1);
  let r = Math.random() * wts.reduce((a,b)=>a+b,0);
  for (let i=0;i<list.length;i++){ r -= wts[i]; if (r<=0) return remember(list[i]); }
  return remember(list[list.length-1]);
}
function remember(w){ lastPicked.push(w.id); if (lastPicked.length > Math.min(8, words().length-1)) lastPicked.shift(); return w; }
// one score per word, shared by every mode: right +1, wrong -1 (a wrong answer on a positive score drops it to 0 or below)
function bump(id, d){
  let s = score[id] || 0;
  if (d < 0){ s = Math.min(s, 1) + d; scheduleRetry(id); if (known.has(id)){ known.delete(id); saveKnown(); } }
  else s += d;
  score[id] = Math.max(-3, Math.min(8, s)); save('score', score); renderWeakChip();
  srsUpdate(id, d > 0);
}
// spaced review: right when due -> next review 1, 2, 5, 12, 27 … days later; wrong -> back tomorrow (and into 错题本)
let srs = load('srs', {}), misslog = load('misses', {});
function srsUpdate(id, ok){
  const t = ymd(), r = srs[id];
  if (!ok){ srs[id] = {iv:1, due:addDays(t, 1)}; const m = misslog[id] || {n:0}; m.n++; m.last = t; misslog[id] = m; save('misses', misslog); }
  else if (!r || r.due <= t){ const iv = r ? Math.max(1, Math.round(r.iv * 2.3)) : 1; srs[id] = {iv, due:addDays(t, iv)}; }
  else return;
  save('srs', srs);
}
// vocabulary words that appear inside a sentence (for 造句 scoring)
function wordsIn(sentence){
  const t = ' ' + sentence.toLowerCase().replace(/[.,!?'"]/g,' ').replace(/\s+/g,' ') + ' ';
  return words().map(w => clean(w.id).toLowerCase()).filter(k => k.length > 2 && t.includes(' ' + k + ' '))
    .map(k => words().find(w => clean(w.id).toLowerCase() === k).id);
}
function saveKnown(){ save('known', [...known]); renderKnownChip(); }
function markKnown(id){ known.add(id); score[id] = Math.max(score[id]||0, AUTO_KNOWN); save('score', score); saveKnown(); }
function unmarkKnown(id){ known.delete(id); score[id] = Math.min(score[id]||0, 1); save('score', score); saveKnown(); }
function knownCount(){ return words().filter(w => isKnown(w.id)).length; }
const clean = s => s.replace(/\s*\/.*$/,'').replace(/[…?]/g,'').trim();

// ---------- speech ----------
// Chrome's built-in "Google Bahasa Indonesia" voice (the Google Translate voice,
// online) is the default. Only ever speak with a real Indonesian voice: falling
// back to an English/Chinese voice is what makes words sound wrong.
let idVoice = null, voiceWarned = false, idVoices = [];
let voicePref = load('voice2', ''), voiceRate = load('rate', 1);
const isGoogle = x => /google/i.test(x.name);
function findVoice(){
  idVoices = speechSynthesis.getVoices().filter(x => /^(id|in)([-_]|$)/i.test(x.lang) || /indonesia/i.test(x.name));
  // best first: Google (Chrome) > Premium/Enhanced > plain Damayanti
  const rank = x => (isGoogle(x)?10:0) + (/premium|enhanced|高品质|增强|优化/i.test(x.name)?6:0) + (/damayanti/i.test(x.name)?3:0);
  idVoices.sort((a,b) => rank(b) - rank(a));
  idVoice = idVoices.find(x => x.name === voicePref) || idVoices[0] || null;
  const b = document.getElementById('soundBtn'); if (b) b.title = idVoice ? T('朗读：') + idVoice.name + '（S）' : T('没有印尼语语音');
}
if ('speechSynthesis' in window){ findVoice(); speechSynthesis.onvoiceschanged = findVoice; }
// only Indonesian goes to the speech engine: no Chinese, no symbols, abbreviations spelled out
function speakable(t){
  return t.replace(/[\u3000-\u9fff\uff00-\uffef]+/g, ' ')
    .replace(/\(PP\)/g, '').replace(/\bHP\b/g, 'ha pe').replace(/\bRp\.?\s*/g, '')
    .replace(/^-/, '').replace(/\s*\/\s*/g, ', ').replace(/\.\.\.|…/g, ', ')
    .replace(/['"‘’“”()·]/g, ' ').replace(/\s+/g, ' ').replace(/\s*,\s*([?.!])/g, '$1').replace(/\s+([,?.!])/g, '$1').replace(/^[\s,]+|[\s,]+$/g, '').trim();
}
const TOUCH = matchMedia('(hover: none) and (pointer: coarse)').matches;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
function phoneVoiceHelp(){
  return isIOS ? T('🔇 这台设备还没有印尼语语音。在 iPhone「设置」里搜「朗读」，进入声音列表，下载「印尼语」，再重新打开这个页面。')
               : T('🔇 这台手机还没有印尼语语音。在手机「设置」里搜「文字转语音」，选 Google 语音服务，安装「印尼语」，再重新打开这个页面。');
}
function openVoice(){
  findVoice();
  const back = el('div','modal'); const box = el('div','box');
  box.innerHTML = TOUCH ? T('<b style="font-size:18px">语音</b><div class="sub" style="text-align:left;margin:6px 0 12px">用手机自带的印尼语语音朗读。</div>') : T('<b style="font-size:18px">语音</b><div class="sub" style="text-align:left;margin:6px 0 12px">用 Chrome 打开时，默认用 Chrome 自带的 <b>Google Bahasa Indonesia</b>（和谷歌翻译同一个声音，需联网）。断网时自动换成电脑自带的印尼语语音。</div>');
  box.appendChild(el('div','sub',T('<div style="text-align:left;margin-bottom:6px">印尼语语音：</div>')));
  const list = el('div'); list.style.display='grid'; list.style.gap='6px';
  if (!idVoices.length) list.innerHTML = T('<div class="sub" style="text-align:left">没有找到印尼语语音。</div>');
  idVoices.forEach(v => {
    const r = el('div','wrow', `<span><b>${esc(v.name)}</b> <small>${esc(v.lang)}${v.localService?'':T(' · 在线')}</small></span>`);
    r.style.border = '1px solid var(--line)'; r.style.borderRadius = '10px';
    if (idVoice && v.name === idVoice.name) r.style.borderColor = 'var(--accent)';
    const t = el('button','', T('试听')); t.onclick = e => { e.stopPropagation(); const keep = idVoice; idVoice = v; sayTTS('Selamat pagi. Nama saya Sari. Terima kasih, sama-sama.', true); idVoice = keep; };
    const u = el('button','', idVoice && v.name===idVoice.name ? T('✓ 在用') : T('用这个')); u.onclick = e => { e.stopPropagation(); voicePref = v.name; save('voice2', v.name); findVoice(); back.remove(); openVoice(); };
    r.append(t, u); list.appendChild(r);
  });
  box.appendChild(list);
  const rates = el('div','row'); rates.style.justifyContent='flex-start'; rates.style.margin='12px 0';
  rates.appendChild(el('span','stat',T('语速 ')));
  [[0.75,T('慢')],[0.9,T('稍慢')],[1,T('正常')]].forEach(([r,lab]) => { const c = el('button','chip small'+(voiceRate===r?' on':''), lab);
    c.onclick = () => { voiceRate = r; save('rate', r); [...rates.querySelectorAll('.chip')].forEach(x=>x.classList.remove('on')); c.classList.add('on'); say('Apa kabar, Mbak Sari?', true); }; rates.appendChild(c); });
  box.appendChild(rates);
  if (TOUCH){ if (!idVoices.length) box.appendChild(el('div','sub', phoneVoiceHelp())); }
  else if (!idVoices.some(isGoogle)) box.appendChild(el('div','sub', T('<div style="text-align:left;line-height:1.7">这里没有 Google Bahasa Indonesia：请用 <b>Chrome</b> 打开这个页面（右键 index.html › 打开方式 › Google Chrome），并保持联网。</div>')));
  const close = el('button','btn ghost',T('关闭')); close.style.marginTop='12px'; close.onclick = () => back.remove(); box.appendChild(close);
  back.onclick = e => { if (e.target===back) back.remove(); };
  back.appendChild(box); document.body.appendChild(back);
}
function voiceHelp(){
  const f = document.getElementById('tip');
  if (TOUCH){ f.innerHTML = phoneVoiceHelp(); return; }
  f.innerHTML = T('🔇 没有找到印尼语语音，所以先不朗读（避免读错）。请用 <b>Chrome</b> 打开这个页面并联网，就会用 Google Bahasa Indonesia 朗读。');
}
function say(text, force){ if (st.sound || force) sayTTS(text, force); }
function sayTTS(text, force, voice){
  if (!('speechSynthesis' in window)) return;
  if (!idVoice) findVoice();
  const v = voice || idVoice;
  if (!v){ if (force || !voiceWarned){ voiceWarned = true; voiceHelp(); } return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(speakable(text));
  u.voice = v; u.lang = v.lang; u.rate = voiceRate;
  // the Google voice needs internet: if it fails, say it again with a local Indonesian voice
  u.onerror = e => {
    if (/interrupted|canceled/.test(e.error) || v.localService) return;
    const local = idVoices.find(x => x.localService);
    if (local) sayTTS(text, force, local);
  };
  // Chrome on Mac can clip the start of a word spoken right after cancel(): wait a moment
  // (phones only allow speech straight from a tap, so no wait there)
  if (TOUCH) speechSynthesis.speak(u); else setTimeout(() => speechSynthesis.speak(u), 60);
}

// ---------- chrome ----------
const $ = s => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html!=null) e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

function renderNav(){
  const n = $('#modes'); n.innerHTML = '';
  MODES.forEach(([k,label],i) => { const b = el('button', st.mode===k?'on':'', T(label)); b.title = `${i+1}`; b.onclick = () => setMode(k); n.appendChild(b); });
  $('#soundBtn').textContent = st.sound ? '🔊' : '🔇';
}
function renderLessonBar(){
  const b = $('#lessonBar'); b.innerHTML = '';
  if (['today','book','quiz'].includes(st.mode)){
    b.appendChild(el('span','stat', st.mode==='today' ? T('自动安排：今天的新课 + 到期复习 + 错题，不用选课') : st.mode==='quiz' ? T('选一章开始；已归档的词自动跳过') : T('课堂上记下的错 + 练习里答错的词')));
    b.appendChild(el('span','stat',T(' · 今天 <b id="todayN">')+today.n+T('</b> 下'))); return;
  }
  const all = el('button','chip small'+(st.lessons.length===LESSONS.length?' on':''),T('全部'));
  all.onclick = () => { st.lessons = LESSONS.map(l=>l.id); persist(); renderLessonBar(); render(); }; b.appendChild(all);
  LESSONS.forEach((l, i) => {
    if (l.course && !(LESSONS[i-1] || {}).course) b.appendChild(el('span','stat',' │ '));
    const c = el('button', 'chip small' + (st.lessons.includes(l.id)?' on':''), esc(chipOf(l.id)));
    c.title = l.title + ' · ' + (LANG === 'en' ? ((ENX.lessons[l.id]||{}).sub || '') : l.zh);
    c.onclick = () => { const on = st.lessons.includes(l.id);
      // tapping a lesson while 全部 is on picks just that lesson
      if (st.lessons.length===LESSONS.length) st.lessons = [l.id];
      else { if (on && st.lessons.length===1) return; st.lessons = on ? st.lessons.filter(x=>x!==l.id) : [...st.lessons, l.id]; }
      persist(); renderLessonBar(); render(); };
    b.appendChild(c);
  });
  if (['flip','drift','pick','pairs'].includes(st.mode)){
    const sep = el('span','stat',' · '); b.appendChild(sep);
    [['id','印→中'],['zh','中→印'],['mix','混合']].forEach(([k,lab]) => {
      const c = el('button','chip small'+(st.dir===k?' on':''), T(lab));
      c.onclick = () => { st.dir = k; persist(); renderLessonBar(); render(); }; b.appendChild(c);
    });
  }
  if (['flip','drift'].includes(st.mode)){
    const c = el('button','chip small'+(st.en?' on':''), LANG === 'en' ? '中' : 'EN');
    c.title = T('显示英文小字'); c.onclick = () => { st.en = !st.en; persist(); renderLessonBar(); render(); }; b.appendChild(c);
  }
  const wc = el('button','chip small'+(onlyWeak?' on':'')); wc.id = 'weakChip'; wc.title = T('只练答错过的词');
  wc.onclick = () => { onlyWeak = !onlyWeak; save('onlyWeak', onlyWeak); renderLessonBar(); render(); }; b.appendChild(wc);
  const kc = el('button','chip small'); kc.id = 'knownChip'; kc.title = T('看看/管理已经会的词'); kc.onclick = openKnown; b.appendChild(kc); renderKnownChip(); renderWeakChip();
  b.appendChild(el('span','stat',T(' · 今天 <b id="todayN">')+today.n+T('</b> 下')));
}
// word state: 新 never seen · 错 missed (score < 0) · 学 learning · 熟 known
function stateOf(id){ if (isKnown(id)) return 'known'; const v = score[id]; if (v == null) return 'new'; return v < 0 ? 'weak' : 'learn'; }
const STATE = {new:['新','var(--soft)'], weak:['错','var(--again)'], learn:['学习中','var(--accent)'], known:['熟','var(--good)']};
function badge(id){ const [t0,c] = STATE[stateOf(id)]; const t = T(t0); const v = score[id];
  return `<span class="badge" style="color:${c};border-color:${c}">${t}${v==null||isKnown(id)?'':' '+(v>0?'+':'')+v}</span>`; }
function renderWeakChip(){ const c = $('#weakChip'); if (c) c.textContent = `${onlyWeak?T('只练'):''}${T('错词')} ${words().filter(w=>isWeak(w.id)).length}`; }
function renderKnownChip(){ const c = $('#knownChip'); if (c) c.textContent = `${T('熟词')} ${knownCount()}/${words().length}`; }
function openKnown(){
  const back = el('div','modal'); const box = el('div','box');
  const list = words().filter(w => isKnown(w.id));
  box.innerHTML = `<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b style="font-size:18px">${T('熟词')}</b><span class="stat">${Tf('{n} 个 · 点一下移回练习',{n:list.length})}</span></div>`;
  const opts = el('div','row'); opts.style.justifyContent='flex-start'; opts.style.marginBottom='10px';
  const rare = el('button','chip small'+(hideKnown?'':' on'),T('偶尔出现')), hide = el('button','chip small'+(hideKnown?' on':''),T('完全不出现'));
  rare.onclick = () => { hideKnown = false; save('hideKnown', false); rare.classList.add('on'); hide.classList.remove('on'); };
  hide.onclick = () => { hideKnown = true; save('hideKnown', true); hide.classList.add('on'); rare.classList.remove('on'); };
  opts.append(rare, hide); box.appendChild(opts);
  const wrap = el('div','klist');
  if (!list.length) wrap.innerHTML = T('<div class="sub">还没有。翻卡时按「熟 ✓」或 K，或者连续答对几次，词就会进来。</div>');
  list.forEach(w => { const t = el('span','word', `${esc(w.id)} <small style="color:var(--soft)">${esc(w.zh)}</small>`);
    t.onclick = () => { unmarkKnown(w.id); t.remove(); }; wrap.appendChild(t); });
  box.appendChild(wrap);
  const close = el('button','btn ghost',T('关闭')); close.style.marginTop='12px'; close.onclick = () => back.remove(); box.appendChild(close);
  back.onclick = e => { if (e.target===back) back.remove(); };
  back.appendChild(box); document.body.appendChild(back);
}
function renderStat(){ const n = $('#todayN'); if (n) n.textContent = today.n; }
let tipTimer;
function rotateTip(){ if (voiceWarned && !idVoice) return voiceHelp(); const t = tips(); $('#tip').textContent = t.length ? '💡 ' + rnd(t) : ''; }
function setMode(k){ st.mode = k; persist(); renderNav(); renderLessonBar(); render(); }
$('#voiceBtn').onclick = openVoice;
$('#langBtn').onclick = () => setLang(LANG === 'en' ? 'zh' : 'en');
applyStaticText();
$('#soundBtn').onclick = () => { st.sound = !st.sound; persist(); renderNav(); };

// ---------- modes ----------
let cleanup = () => {};
function render(){
  cleanup(); cleanup = () => {};
  const s = $('#stage'); s.innerHTML = '';
  ({today:Daily, quiz:Quiz, flip:Flip, drift:Drift, pairs:Pairs, pick:Pick, build:Build, type:Type, book:Book, stats:Stats})[st.mode](s);
}
const dirNow = () => st.dir === 'mix' ? (Math.random()<.5?'id':'zh') : st.dir;

function cardFace(w, side, d){
  // side 0 = prompt, 1 = answer
  const idHtml = `<div class="big">${esc(w.id)}</div>`;
  const zhHtml = `<div class="big zh">${esc(w.zh)}</div>`;
  if (side === 0) return (d==='id'?idHtml:zhHtml) + `<div class="hint">${T('点一下翻面 · 空格')}</div>`;
  return (d==='id' ? idHtml + `<div class="zh" style="margin-top:10px;font-size:24px">${esc(w.zh)}</div>`
                   : zhHtml + `<div class="big" style="margin-top:10px;font-size:32px">${esc(w.id)}</div>`)
    + (w.ex ? `<div class="ex"><b class="say" data-t="${esc(w.ex)}">${esc(w.ex)}</b><br>${esc(w.exZh)}</div>` : '')
    + (w.ex2 ? `<div class="ex" style="margin-top:8px"><b class="say" data-t="${esc(w.ex2)}">${esc(w.ex2)}</b><br>${esc(w.ex2Zh)}</div>` : '')
    + (st.en && w.en ? `<div class="en">${esc(w.en)}</div>` : '');
}

function Flip(s){
  let w, d, side;
  const card = el('div','card'); const row = el('div','row');
  const again = el('button','btn again',T('再来 ←')), spk = el('button','btn ghost','🔊'), good = el('button','btn good',T('记得 →')), kn = el('button','btn ghost',T('熟 ✓'));
  kn.title = T('我已经会了，少出现（K）');
  row.append(again, spk, good, kn); s.append(card, row);
  function next(){ w = pickWord(); d = dirNow(); side = 0; draw(); if (d==='id') say(w.id); }
  function draw(){ card.innerHTML = `<span class="tag">${tagOf(w.L)}</span><span class="tagr">${badge(w.id)}</span>` + cardFace(w, side, d); }
  function flip(){ side = 1 - side; draw(); card.classList.add('pop'); setTimeout(()=>card.classList.remove('pop'),350); if (side===1) say(w.id); tick(); }
  function rate(ok){ bump(w.id, ok?1:-1); card.classList.add(ok?'out-r':'out-l'); setTimeout(()=>{ card.classList.remove('out-r','out-l'); next(); }, 180); tick(); }
  function known_(){ markKnown(w.id); card.classList.add('out-r'); setTimeout(()=>{ card.classList.remove('out-r'); next(); }, 180); tick(); }
  kn.onclick = known_;
  const onCard = e => { const t = e.target.closest && e.target.closest('.say'); if (t && side===1){ say(t.dataset.t, true); return; } flip(); };
  card.onclick = onCard;
  again.onclick = () => rate(false); good.onclick = () => rate(true); spk.onclick = () => say(w.id, true);
  // swipe
  let x0=null; card.addEventListener('pointerdown', e => x0 = e.clientX);
  card.addEventListener('pointerup', e => { if (x0==null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 60){ e.stopPropagation(); rate(dx>0); card.onclick=null; setTimeout(()=>card.onclick=onCard,0);} });
  keys = e => { if (e.key===' '){ e.preventDefault(); flip(); } else if (e.key==='ArrowRight') rate(true); else if (e.key==='ArrowLeft') rate(false); else if (e.key==='Enter') say(w.id, true); else if (e.key==='k'||e.key==='K') known_(); };
  next();
}

function Drift(s){
  // hands-free: shows prompt, reveals answer, moves on. Tap to pause.
  const card = el('div','card'); const prog = el('div','progress','<i></i>');
  const row = el('div','row'); const sp = el('div','sub',T('点卡片暂停 · 滚动/点 ⏭ 下一个'));
  const slow = el('button','chip small',T('慢')), mid = el('button','chip small',T('中')), fast = el('button','chip small',T('快')), nxt = el('button','btn ghost','⏭'), kn = el('button','btn ghost',T('熟 ✓')), dk = el('button','btn ghost',T('不会 ✗'));
  let speed = load('driftSpeed', 1);
  const speeds = [1.6, 1, .65];
  [slow,mid,fast].forEach((b,i)=>{ b.onclick=()=>{ speed = speeds[i]; save('driftSpeed', speed); mark(); }; });
  function mark(){ [slow,mid,fast].forEach((b,i)=>b.classList.toggle('on', speeds[i]===speed)); }
  mark(); row.append(slow, mid, fast, nxt, dk, kn);
  dk.title = T('这个不会，多出现（X）'); s.append(prog, card, row, sp);
  let timers = [], paused = false, w, d;
  const bar = prog.querySelector('i');
  function clear(){ timers.forEach(clearTimeout); timers = []; }
  function step(){
    clear(); if (paused) return;
    w = pickWord(); d = dirNow();
    card.innerHTML = `<span class="tag">${tagOf(w.L)}</span>` + cardFace(w, 0, d).replace(/<div class="hint">.*?<\/div>/,'');
    if (d==='id') say(w.id);
    const t1 = 2600*speed, t2 = 4200*speed;
    bar.style.transition = 'none'; bar.style.width = '0'; void bar.offsetWidth;
    bar.style.transition = `width ${t1+t2}ms linear`; bar.style.width = '100%';
    timers.push(setTimeout(()=>{ card.innerHTML = `<span class="tag">${tagOf(w.L)}</span>` + cardFace(w,1,d); card.classList.add('pop'); if (d==='zh') say(w.id); tick(); }, t1));
    timers.push(setTimeout(step, t1+t2));
  }
  card.onclick = () => { paused = !paused; if (paused){ clear(); bar.style.transition='none'; sp.textContent = T('⏸ 已暂停 · 再点继续'); } else { sp.textContent = T('点卡片暂停 · 点 ⏭ 下一个'); step(); } };
  nxt.onclick = () => { paused = false; step(); };
  kn.onclick = () => { if (w) markKnown(w.id); paused = false; step(); };
  dk.onclick = () => { if (w) bump(w.id, -1); dk.classList.add('pop'); setTimeout(()=>dk.classList.remove('pop'),350); };
  keys = e => { if (e.key===' '){ e.preventDefault(); card.onclick(); } else if (e.key==='ArrowRight') nxt.onclick(); else if (e.key==='k'||e.key==='K') kn.onclick(); else if (e.key==='x'||e.key==='X') dk.onclick(); };
  cleanup = () => { clear(); speechSynthesis && speechSynthesis.cancel(); };
  step();
}

function Pairs(s){
  const N = Math.min(5, words().length);
  const info = el('div','sub'); const grid = el('div','grid'); s.append(info, grid);
  let round = 0, misses = 0, t0;
  function deal(){
    const pool = shuffle(words()); const set = [];
    while (set.length < N && pool.length){ const w = pickWord(pool); if (!set.some(x => x.id===w.id || confusable(x, w))) set.push(w); pool.splice(pool.indexOf(w),1); }
    const L = shuffle(set), R = shuffle(set); grid.innerHTML = ''; let sel = null, left = N; misses = 0; t0 = Date.now(); const missed = new Set();
    info.textContent = T('把印尼语和中文配成对');
    for (let i=0;i<N;i++){
      for (const [side, w] of [['id',L[i]],['zh',R[i]]]){
        const t = el('div','tile', esc(side==='id'? w.id : w.zh)); t.dataset.k = w.id; t.dataset.s = side;
        t.onclick = () => {
          if (side==='id') say(w.id);
          if (!sel || sel.dataset.s === side){ if (sel) sel.classList.remove('sel'); sel = t; t.classList.add('sel'); return; }
          const a = sel; sel = null; a.classList.remove('sel');
          if (a.dataset.k === t.dataset.k){ a.classList.add('ok'); t.classList.add('ok'); if (!missed.has(w.id)) bump(w.id, 1); tick();
            setTimeout(()=>{ a.classList.add('gone'); t.classList.add('gone'); }, 250);
            if (--left === 0){ round++; const sec = ((Date.now()-t0)/1000).toFixed(1);
              info.textContent = Tf('✨ {s} 秒 · 错 {m} 次 · 第 {r} 轮',{s:sec,m:misses,r:round}); setTimeout(deal, 1300); }
          } else { misses++; for (const k of [a.dataset.k, t.dataset.k]) if (!missed.has(k)){ missed.add(k); bump(k,-1); } a.classList.add('bad'); t.classList.add('bad'); setTimeout(()=>{a.classList.remove('bad');t.classList.remove('bad');}, 400); }
        };
        grid.appendChild(t);
      }
    }
  }
  keys = null; deal();
}

function Pick(s){
  let streak = 0, best = load('bestStreak', 0);
  const info = el('div','sub'); const q = el('div','q'); const ex = el('div','sub'); const grid = el('div','grid');
  const kn = el('button','btn ghost',T('熟 ✓ 下一个')); kn.style.visibility='hidden';
  s.append(info, q, grid, ex, kn); let cur, nextT;
  function next(){
    clearTimeout(nextT); kn.style.visibility='hidden';
    const all = words(); const w = pickWord(); const d = dirNow(); cur = w;
    const opts = shuffle([w, ...shuffle(all.filter(x=>x.id!==w.id && !confusable(w, x))).slice(0,3)]);
    info.innerHTML = Tf('连对 <b>{a}</b> · 最佳 {b}',{a:streak,b:best});
    q.textContent = d==='id' ? w.id : w.zh; ex.textContent = '';
    if (d==='id') say(w.id);
    grid.innerHTML = ''; let done = false;
    opts.forEach((o,i) => {
      const t = el('div','tile', `<span>${esc(d==='id'? o.zh : o.id)}</span>`); t.title = String(i+1);
      t.onclick = () => { if (done) return; done = true; tick();
        const ok = o.id===w.id; bump(w.id, ok?1:-1);
        t.classList.add(ok?'ok':'bad'); if (!ok) [...grid.children][opts.indexOf(w)].classList.add('ok');
        streak = ok ? streak+1 : 0; if (streak > best){ best = streak; save('bestStreak', best); }
        if (d==='zh') say(w.id);
        ex.innerHTML = [w.ex && `${esc(w.ex)} · ${esc(w.exZh)}`, w.ex2 && `${esc(w.ex2)} · ${esc(w.ex2Zh)}`].filter(Boolean).join('<br>');
        if (ok) kn.style.visibility='visible';
        nextT = setTimeout(next, ok ? 1500 : 2200);
      };
      grid.appendChild(t);
    });
  }
  kn.onclick = () => { markKnown(cur.id); next(); };
  cleanup = () => clearTimeout(nextT);
  keys = e => { const n = parseInt(e.key); if (n>=1 && n<=4) grid.children[n-1] && grid.children[n-1].click(); else if ((e.key==='k'||e.key==='K') && kn.style.visibility==='visible') kn.click(); };
  next();
}

function Build(s){
  const zh = el('div','q'); zh.style.fontSize='26px'; const built = el('div','built'); const bank = el('div','row');
  const row = el('div','row'); const hint = el('button','btn ghost',T('提示')), skip = el('button','btn ghost',T('跳过')), spk = el('button','btn ghost','🔊');
  const info = el('div','sub',T('点词语拼出句子')); row.append(hint, spk, skip); s.append(info, zh, built, bank, row);
  let p, target, picked, hinted = false;
  function next(){
    const ps = phrases(); if (!ps.length){ zh.textContent = T('这些课还没有句子'); return; }
    hinted = false; p = pickWord(ps); target = p.id.split(/\s+/); picked = [];
    zh.textContent = p.zh; built.innerHTML = ''; bank.innerHTML = ''; info.textContent = T('点词语拼出句子');
    shuffle(target.map((t,i)=>({t,i}))).forEach(o => {
      const b = el('span','word', esc(o.t)); b.onclick = () => add(b, o.t); bank.appendChild(b);
    });
  }
  function add(b, t){
    picked.push({b,t}); b.classList.add('used');
    const w = el('span','word', esc(t)); w.onclick = () => { const i = picked.findIndex(x=>x.b===b); picked.splice(i,1); b.classList.remove('used'); w.remove(); };
    built.appendChild(w);
    if (picked.length === target.length){
      const ok = picked.map(x=>x.t).join(' ') === target.join(' '); tick();
      if (ok){ bump(p.id, 1); if (!hinted) wordsIn(p.id).forEach(id => { if ((score[id]||0) < 0) bump(id, 1); }); built.classList.add('pop'); info.textContent = '✅ Bagus!'; say(p.id); setTimeout(()=>{built.classList.remove('pop'); next();}, 1800); }
      else { info.textContent = T('差一点，点上面的词可以退回'); }
    }
  }
  hint.onclick = () => { hinted = true; info.textContent = target.slice(0, Math.max(1, picked.length+1)).join(' ') + ' …'; };
  skip.onclick = () => { bump(p.id, -1); info.textContent = p.id; say(p.id, true); setTimeout(next, 2200); };
  spk.onclick = () => say(p.id, true);
  keys = e => { if (e.key==='Enter') skip.onclick(); };
  next();
}

function Stats(s){
  document.querySelector('main').classList.add('scroll');
  cleanup = () => document.querySelector('main').classList.remove('scroll');
  const ws = words(); const cnt = {new:0, weak:0, learn:0, known:0}; ws.forEach(w => cnt[stateOf(w.id)]++);
  const t = el('div','tiles4');
  for (const k of ['new','learn','weak','known']) t.innerHTML += `<div><b style="color:${STATE[k][1]}">${cnt[k]}</b>${T(STATE[k][0])}</div>`;
  const help = el('div','sub',T('每个词一个分数，所有练习共用：答对 +1，答错 −1（之前的正分会先清零）。到 +5 或按「熟 ✓」就算熟词。'));
  const bars = el('div'); bars.style.width='100%'; bars.style.display='grid'; bars.style.gap='6px';
  active().forEach(l => {
    const lw = ws.filter(w => w.L===l.id); const c = {new:0, weak:0, learn:0, known:0}; lw.forEach(w => c[stateOf(w.id)]++);
    const seg = k => `<i style="width:${c[k]/lw.length*100}%;background:${STATE[k][1]};opacity:${k==='new'?.25:1}"></i>`;
    const r = el('div','lbar', `<span>${tagOf(l.id)}</span><div class="stack">${seg('known')}${seg('learn')}${seg('weak')}${seg('new')}</div><span class="stat">${T('熟')} ${c.known}/${lw.length}</span>`);
    r.title = l.title + ' · ' + l.zh; bars.appendChild(r);
  });
  let filter = 'weak';
  const chips = el('div','row'); const list = el('div','wlist');
  const order = {weak:0, learn:1, new:2, known:3};
  function draw(){
    chips.innerHTML = '';
    [['weak','错'],['learn','学习中'],['new','新'],['known','熟'],['all','全部']].forEach(([k,lab]) => {
      const c = el('button','chip small'+(filter===k?' on':''), `${T(lab)} ${k==='all'?ws.length:cnt[k]}`); c.onclick = () => { filter = k; draw(); }; chips.appendChild(c); });
    let rows = ws.filter(w => filter==='all' || stateOf(w.id)===filter);
    rows.sort((a,b) => order[stateOf(a.id)] - order[stateOf(b.id)] || (score[a.id]||0) - (score[b.id]||0));
    list.innerHTML = rows.length ? '' : T('<div class="sub" style="padding:16px">这里还没有词</div>');
    rows.slice(0, 400).forEach(w => {
      const r = el('div','wrow', `<span><b>${esc(w.id)}</b> <small>${esc(w.zh)} · ${tagOf(w.L)}</small></span>${badge(w.id)}`);
      const b = el('button','', isKnown(w.id) ? T('移回练习') : T('熟 ✓'));
      b.onclick = e => { e.stopPropagation(); isKnown(w.id) ? unmarkKnown(w.id) : markKnown(w.id); render(); };
      r.onclick = () => say(w.id, true); r.appendChild(b); list.appendChild(r);
    });
  }
  const ph = phrases(); const phDone = ph.filter(x => (score[x.id]||0) > 0).length;
  const phInfo = el('div','sub', Tf('造句：{a}/{b} 句拼对过 · 今天练了 {c} 下',{a:phDone,b:ph.length,c:today.n}));
  s.append(t, help, bars, phInfo, chips, list); draw();
  keys = null;
}

// 默写: see the Chinese, type the Indonesian
const norm = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\(.*?\)/g,' ').replace(/[…?!.,'"‘’“”]/g,' ').replace(/-/g,'-').replace(/\s+/g,' ').trim();
function formsOf(id){
  const base = id.replace(/\(.*?\)/g,'').replace(/…|\.\.\./g,'').trim();
  const alts = new Set([norm(base)]);
  base.split('/').forEach(x => alts.add(norm(x)));                       // Bapak / Pak -> both accepted
  if (/\//.test(base)){ const m = base.match(/^(.*?)(\S+)\s*\/\s*(\S+)$/); if (m){ alts.add(norm(m[1]+m[2])); alts.add(norm(m[1]+m[3])); } } // belok kanan / kiri
  const pp = id.match(/\((.*?)\)/); if (pp) alts.add(norm(pp[1]));
  alts.add(norm(base.replace(/^-/,'')));
  return [...alts].filter(Boolean);
}
// ---------- words that can both be right (alts.js) ----------
const ALTS = window.ALTS || [];
const keyOf = id => norm(id.replace(/\(.*?\)/g,'').replace(/…|\.\.\./g,''));
function altGroup(id){ const k = keyOf(id); return ALTS.find(g => g.words.some(x => keyOf(x) === k)); }
function altsOf(id){ const g = altGroup(id), k = keyOf(id); return g ? g.words.filter(x => keyOf(x) !== k) : []; }
// every accepted spelling: the word's own forms plus its alternatives
function answersFor(id){ return [...new Set([...formsOf(id), ...altsOf(id).flatMap(formsOf)])]; }
const coreZh = z => (z || '').replace(/（.*?）|\(.*?\)/g,'').split(/[、；，,;\/]/).map(x => x.trim()).filter(Boolean);
// never offer b as a "wrong" option for a (or the other way round): same meaning, alternatives, or overlapping Chinese
function confusable(a, b){
  if (a.zh === b.zh) return true;
  const g = altGroup(a.id); if (g && g.words.some(x => keyOf(x) === keyOf(b.id))) return true;
  const A = new Set(coreZh(a.zh)); return coreZh(b.zh).some(c => A.has(c));
}
// typed another vocabulary word whose meaning overlaps: not counted wrong, just not the one meant here
function nearWord(id, typed){
  const ws = allWords(), me = ws.find(w => w.id === id); if (!me) return null;
  return ws.find(w => w.id !== id && confusable(me, w) && formsOf(w.id).includes(typed)) || null;
}
function nearHtml(n, show){ return `${Tf('🟡 你写的 {a}（{z}）意思接近，这里要的是：', {a:esc(n.id), z:esc(n.zh)})}<div class="diff" style="color:var(--ink)">${esc(show)}</div><div class="sub">${T('不扣分，也不加分')}</div>`; }
// after answering: which alternative was used, or what else would also be right
function altHtml(id, typed){
  const g = altGroup(id); if (!g) return '';
  const others = altsOf(id), used = typed && others.find(x => formsOf(x).includes(typed));
  return `<div class="sub" style="margin-top:4px">${used ? Tf('{a} 也对，课本这里用的是 {b}', {a:esc(used), b:esc(id)}) : Tf('也可以说：{a}', {a:others.map(esc).join(' / ')})}${g.note ? ' · 💡 ' + esc(g.note) : ''}</div>`;
}
function lev(a,b){ const d = Array.from({length:a.length+1},(_,i)=>[i]); for (let j=1;j<=b.length;j++) d[0][j]=j;
  for (let i=1;i<=a.length;i++) for (let j=1;j<=b.length;j++) d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1)); return d[a.length][b.length]; }
function diffHtml(typed, right){   // mark the letters of the right answer that were missed or wrong
  const t = norm(typed); let out = '', j = 0;
  for (const ch of right){ if (t[j] === ch.toLowerCase()){ out += esc(ch); j++; } else out += `<b>${esc(ch)}</b>`; }
  return out;
}
// after an answer: 不会 turns into 下一个 (a phone has no handy Enter), and on touch screens the keyboard closes so the answer shows
function nextButton(give, on){ give.textContent = on ? T('下一个 →') : T('不会'); give.classList.toggle('good', on); give.classList.toggle('ghost', !on); }
function refocus(inp){ setTimeout(() => { inp.disabled = false; if (TOUCH) inp.blur(); else inp.focus(); }, 30); }
function Type(s){
  let unit = load('typeUnit','mix');
  const tog = el('div','row'); const tw = el('button','chip small',T('词')), ts = el('button','chip small',T('句子')), tm = el('button','chip small',T('混合'));
  const markU = () => { tw.classList.toggle('on', unit==='word'); ts.classList.toggle('on', unit==='sent'); tm.classList.toggle('on', unit==='mix'); };
  tw.onclick = () => { unit='word'; save('typeUnit',unit); markU(); next(); }; ts.onclick = () => { unit='sent'; save('typeUnit',unit); markU(); next(); };
  tm.onclick = () => { unit='mix'; save('typeUnit',unit); markU(); next(); };
  markU(); tog.append(tw, ts, tm);
  const info = el('div','sub'); const q = el('div','q'); q.style.fontSize='34px'; const sub = el('div','sub');
  const inp = el('input','tin'); inp.placeholder = T('输入印尼语，回车确认'); inp.setAttribute('autocomplete','off'); inp.setAttribute('autocapitalize','off'); inp.spellcheck = false; inp.setAttribute('autocorrect','off'); inp.setAttribute('enterkeyhint','go');
  const res = el('div','sub'); res.style.minHeight='64px'; res.style.fontSize='16px';
  const row = el('div','row'); const hint = el('button','btn ghost',T('提示')), give = el('button','btn ghost',T('不会')), spk = el('button','btn ghost','🔊');
  row.append(hint, give, spk); s.append(tog, info, q, sub, inp, row, res);
  let item, answers, done, hints, streak = 0;
  function next(){
    done = false; hints = 0; nextButton(give, false); inp.value = ''; inp.className = 'tin'; inp.disabled = false; res.innerHTML = '';
    const u = unit==='mix' ? (Math.random() < .5 ? 'word' : 'sent') : unit; item = {u};
    if (u === 'word'){
      const w = pickWord(); item = {u, id:w.id, zh:w.zh, L:w.L, show:w.id.replace(/\s*\(.*?\)/,''), w}; answers = answersFor(w.id);
      sub.textContent = w.ex2Zh || w.exZh ? T('例：') + (w.exZh || '') : '';
    } else {
      const pool = phrases().concat(words().flatMap(w => [w.ex && {id:w.ex, zh:w.exZh}, w.ex2 && {id:w.ex2, zh:w.ex2Zh}].filter(Boolean)));
      const p = pickWord(pool); item = {u, id:p.id, zh:p.zh, show:p.id}; answers = [norm(p.id)]; sub.textContent = '';
    }
    q.textContent = item.zh;
    info.innerHTML = `${item.L ? tagOf(item.L) + ' · ' : ''}${T('连对')} <b>${streak}</b>`;
    setTimeout(() => inp.focus(), 30);
  }
  function check(){
    if (done){ next(); return; }
    const v = norm(inp.value); if (!v) return;
    done = true; inp.disabled = true; tick();
    const best = answers.reduce((m,a) => Math.min(m, lev(v,a)), 99);
    const tol = item.u==='word' ? (answers[0].length > 4 ? 1 : 0) : Math.max(1, Math.floor(answers[0].length/25));
    if (best === 0){
      inp.classList.add('ok'); streak++; if (!hints) bump(item.id, 1);
      res.innerHTML = '✅ ' + (hints ? T('对了（用了提示，不加分）') : 'Benar!') + `<div class="sub" style="font-size:20px;margin-top:4px">${esc(item.show)}</div>`;
    } else if (best <= tol){
      inp.classList.add('ok'); streak++;
      res.innerHTML = `${T('🟡 差一点，拼写：')}<div class="diff">${diffHtml(inp.value, item.show)}</div><div class="sub">${T('小错不扣分，也不加分')}</div>`;
    } else if (item.u === 'word' && nearWord(item.id, v)){
      res.innerHTML = nearHtml(nearWord(item.id, v), item.show);
    } else {
      inp.classList.add('bad'); streak = 0; bump(item.id, -1);
      res.innerHTML = `${T('❌ 正确答案：')}<div class="diff" style="color:var(--ink)">${best <= answers[0].length/3 ? diffHtml(inp.value, item.show) : esc(item.show)}</div><div class="sub">${T('你写的：')}${esc(inp.value)} · ${T('一会儿会再考这个')}</div>`;
    }
    if (item.u === 'word') res.insertAdjacentHTML('beforeend', altHtml(item.id, v));
    say(item.id, false);
    showEx();
    res.appendChild(el('div','sub',T('回车 → 下一个')));
    nextButton(give, true); refocus(inp);
  }
  // after a word is checked: its two Indonesian example sentences, tap one to hear it
  function showEx(){
    if (item.u !== 'word' || !item.w) return;
    const exs = [[item.w.ex, item.w.exZh], [item.w.ex2, item.w.ex2Zh]].filter(x => x[0]);
    if (!exs.length) return;
    const box = el('div','typeex');
    exs.forEach(([id, zh]) => { const r = el('div','tex', `<b>${esc(id)}</b><span>${esc(zh || '')}</span>`); r.onclick = () => say(id, true); box.appendChild(r); });
    res.appendChild(box);
  }
  inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); check(); } });
  hint.onclick = () => { if (done) return; hints++; const a = item.show; const n = Math.min(a.length, Math.max(1, Math.ceil(a.length * hints / 4)));
    inp.value = a.slice(0, n); inp.focus(); };
  give.onclick = () => { if (done){ next(); return; } inp.value = ''; inp.value = '…'; done = true; inp.disabled = true; streak = 0; bump(item.id, -1); tick();
    inp.classList.add('bad'); res.innerHTML = `${T('答案：')}<div class="diff">${esc(item.show)}</div><div class="sub">${T('一会儿会再考这个 · 回车 → 下一个')}</div>`; say(item.id, true); showEx();
    nextButton(give, true); refocus(inp); };
  spk.onclick = () => say(item.id, true);
  keys = null;
  next();
}


// ---------- 今日15分钟: one tap, the page picks everything ----------
// Order: new words from the latest class days -> quick choice on new + due + weak -> 默写 weak words and class mistakes -> sentences.
// The clock only runs while the page is visible and you've touched it in the last minute.
const DAILY_SEC = 15 * 60;
let dailyLog = load('dailyLog', {});   // date -> {sec, n, ok, miss:[ids]}
function logOf(k){ return dailyLog[k] || (dailyLog[k] = {sec:0, n:0, ok:0, miss:[]}); }
const saveDaily = () => save('dailyLog', dailyLog);
const dayDone = k => ((dailyLog[k] || {}).sec || 0) >= DAILY_SEC;
function dailyStreak(){ let n = 0, k = ymd(); if (!dayDone(k)) k = addDays(k, -1); while (dayDone(k)){ n++; k = addDays(k, -1); } return n; }
const mmss = sec => `${Math.floor(sec/60)}:${String(Math.floor(sec%60)).padStart(2,'0')}`;
const uniqBy = arr => { const seen = new Set(); return arr.filter(x => x && !seen.has(x.id) && seen.add(x.id)); };
function allWords(){ return uniqBy(wordsOf(LESSONS)); }
function courseDays(){ return LESSONS.filter(l => l.course).sort((a,b) => b.day - a.day); }   // newest first
function courseMistakes(ls){ return (ls || courseDays()).flatMap(l => l.mistakes.map(m => ({id:m[1], wrong:m[0], zh:m[2] || '', why:m[3] || '', L:l.id, kind:'m'}))); }
// id -> {zh, L}: words, sentences and example sentences of every lesson (for 错题本)
function lookup(){
  const m = {};
  wordsOf(LESSONS).forEach(w => { if (!m[w.id]) m[w.id] = {zh:w.zh, L:w.L};
    if (w.ex && !m[w.ex]) m[w.ex] = {zh:w.exZh, L:w.L}; if (w.ex2 && !m[w.ex2]) m[w.ex2] = {zh:w.ex2Zh, L:w.L}; });
  phrasesOf(LESSONS).forEach(p => { if (!m[p.id]) m[p.id] = {zh:p.zh, L:p.L}; });
  return m;
}
function dailyPlan(){
  const t = ymd(), ws = allWords(), days = courseDays();
  const seen = id => score[id] != null || !!srs[id];
  const isDue = id => srs[id] ? srs[id].due <= t : (score[id] != null && !isKnown(id));
  let fresh = uniqBy(wordsOf(days)).filter(w => !seen(w.id)).slice(0, 12);
  const fromCourse = fresh.length > 0;
  if (!fresh.length) fresh = ws.filter(w => !seen(w.id) && !isKnown(w.id)).slice(0, 6);   // nothing new from class: a few unmet Buku 1A words
  const freshIds = new Set(fresh.map(w => w.id));
  const recent = new Set(days.slice(0, 3).map(l => l.id));
  const rank = w => (isWeak(w.id) ? 0 : 10) + (recent.has(w.L) ? 0 : 5) + (score[w.id] || 0);
  const due = ws.filter(w => !freshIds.has(w.id) && isDue(w.id)).sort((a,b) => rank(a) - rank(b)).slice(0, 40);
  const weak = ws.filter(w => isWeak(w.id)).sort((a,b) => ((misslog[b.id]||{}).last || '').localeCompare((misslog[a.id]||{}).last || ''));
  const mist = courseMistakes(days).filter(m => (score[m.id] || 0) < 2 || isDue(m.id));
  const mIds = new Set(mist.map(m => m.id));
  const allPh = uniqBy(phrasesOf(LESSONS)).filter(p => !mIds.has(p.id));
  const sent = uniqBy([
    ...allPh.filter(p => recent.has(p.L) && !seen(p.id)),
    ...allPh.filter(p => isWeak(p.id)),
    ...allPh.filter(p => seen(p.id) && isDue(p.id)),
  ]);
  return {fresh, fromCourse, due, weak, mist, sent, days};
}
let dailyRunning = false;
let dailyExtra = false;   // after the 15 minutes: "再练 5 分钟"
function Daily(s){
  const k = ymd(), log = logOf(k);
  const plan = dailyPlan();
  const done = dayDone(k) && !dailyExtra;
  const top = el('div','sub');
  const dots = el('div','row'); dots.style.gap = '6px';
  for (let i = 13; i >= 0; i--){ const d = addDays(k, -i), L = dailyLog[d] || {};
    const c = el('span','', ''); c.title = d + (L.sec ? ' · ' + mmss(L.sec) : '');
    c.style.cssText = `width:16px;height:16px;border-radius:5px;display:inline-block;border:1px solid var(--line);background:${dayDone(d) ? 'var(--good)' : L.sec ? 'var(--again)' : 'transparent'};${i===0?'outline:2px solid var(--accent);outline-offset:1px':''}`;
    dots.appendChild(c); }
  const streak = dailyStreak();
  top.innerHTML = Tf('最近两周 · 连续 <b>{n}</b> 天', {n:streak});
  if (done && !dailyExtra) return summary();
  // start screen
  const card = el('div','card'); card.style.cursor = 'default';
  const latest = plan.days[0];
  const lines = [
    plan.fresh.length ? (plan.fromCourse ? Tf('🆕 新词 {n} 个（{d}）', {n:plan.fresh.length, d:[...new Set(plan.fresh.map(w => tagOf(w.L)))].join('、')}) : Tf('🆕 课本里还没见过的词 {n} 个', {n:plan.fresh.length})) : '',
    plan.due.length ? Tf('🔁 到期复习 {n} 个', {n:plan.due.length}) : '',
    (plan.weak.length + plan.mist.length) ? Tf('❌ 错题 {n} 个', {n:plan.weak.length + plan.mist.length}) : '',
    plan.sent.length ? Tf('💬 句子 {n} 句', {n:plan.sent.length}) : '',
  ].filter(Boolean);
  card.innerHTML = `<div class="big">${T('今日15分钟')}</div>
    <div class="sub" style="margin-top:8px">${latest ? Tf('课程进度：{d} · {t}', {d:'Day ' + latest.day, t:esc(latest.zh || latest.title)}) : T('课程内容还没导入：先练课本 Buku 1A')}</div>
    <div style="margin-top:16px;line-height:1.9;font-size:17px">${lines.join('<br>') || T('今天没有到期的内容，随便练练就好')}</div>
    ${log.sec ? `<div class="sub" style="margin-top:10px">${Tf('今天已练 {t}，接着来', {t:mmss(log.sec)})}</div>` : ''}`;
  const go = el('button','btn good', log.sec && !dailyExtra ? T('▶ 继续') : T('▶ 开始'));
  go.style.cssText = 'font-size:20px;padding:14px 40px';
  s.append(top, dots, card, go);
  go.onclick = () => run();
  keys = e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); run(); } };

  function summary(){
    const L = logOf(k);
    const card = el('div','card'); card.style.cursor = 'default';
    const miss = uniqBy(L.miss.map(id => ({id}))).map(x => x.id);
    const lk = lookup();
    card.innerHTML = `<div class="big">✅ ${T('今天的 15 分钟完成了')}</div>
      <div class="sub" style="margin-top:8px">${Tf('{t} · 答了 {n} 题 · 对了 {p}%', {t:mmss(L.sec), n:L.n, p:L.n ? Math.round(L.ok / L.n * 100) : 0})}</div>
      ${miss.length ? `<div style="margin-top:14px;font-size:15px">${T('今天答错的（明天会再出现）：')}</div><div class="klist" style="justify-content:center;margin-top:8px">${miss.slice(0, 24).map(id => `<span class="word say" data-t="${esc(id)}">${esc(id)} <small style="color:var(--soft)">${esc((lk[id]||{}).zh || '')}</small></span>`).join('')}</div>` : `<div class="sub" style="margin-top:14px">${T('今天全对 👏')}</div>`}`;
    card.onclick = e => { const t = e.target.closest('.say'); if (t) say(t.dataset.t, true); };
    const row = el('div','row');
    const more = el('button','btn good',T('再练 5 分钟')), book = el('button','btn ghost',T('错题本')), free = el('button','btn ghost',T('自由练习'));
    more.onclick = () => { dailyExtra = true; run(); };
    book.onclick = () => setMode('book'); free.onclick = () => setMode('flip');
    row.append(more, book, free); s.append(top, dots, card, row);
    keys = null;
  }

  function run(){
    s.innerHTML = ''; dailyRunning = true;
    const goal = dailyExtra ? log.sec + 300 : DAILY_SEC;
    const ws = allWords();
    // stages: [key, name, minutes, queue]
    const typeQ = uniqBy([...plan.mist, ...plan.weak.slice(0, 15), ...plan.fresh, ...plan.due.filter(w => (score[w.id]||0) < 3).slice(0, 10)]);
    let stages = dailyExtra ? [['mix', T('加练'), 5, []]] : [
      ['learn', T('认识新词'), 3, plan.fresh.slice()],
      ['pick', T('选一选'), 5, uniqBy(shuffle([...plan.fresh, ...plan.due.slice(0, 25), ...plan.weak.slice(0, 10)]))],
      ['type', T('默写'), 4, typeQ],
      ['build', T('句子'), 3, uniqBy([...plan.mist, ...plan.sent])],
    ];
    stages = stages.filter(x => x[0] === 'mix' || x[3].length);
    const total = stages.reduce((a, x) => a + x[2], 0) || 1;
    let acc = 0; stages.forEach(x => { acc += x[2] / total * (goal - (dailyExtra ? log.sec : 0)); x.end = (dailyExtra ? log.sec : 0) + acc; });
    stages.push(['mix', T('加练'), 0, []]); stages[stages.length - 1].end = Infinity;   // queues ran out early: keep going with weighted picks
    let si = 0, lastAct = Date.now(), timeUp = false, retries = {};
    const head = el('div','sub'), prog = el('div','progress','<i></i>'), box = el('div','stage');
    box.style.width = '100%';
    s.append(head, prog, box);
    const bar = prog.querySelector('i');
    const act = () => lastAct = Date.now();
    s.addEventListener('pointerdown', act); s.addEventListener('keydown', act, true); document.addEventListener('keydown', act);
    function drawHead(){
      const idle = document.hidden || Date.now() - lastAct > 60000;
      head.innerHTML = `${esc(stages[si][1])} · <b>${mmss(log.sec)}</b> / ${mmss(goal)}${idle ? ' · ' + T('⏸ 没在练，计时暂停') : ''}`;
      bar.style.width = Math.min(100, log.sec / goal * 100) + '%';
    }
    const timer = setInterval(() => {
      if (document.hidden || Date.now() - lastAct > 60000){ drawHead(); return; }
      log.sec++; if (log.sec % 5 === 0) saveDaily();
      if (log.sec >= goal) timeUp = true;
      drawHead();
    }, 1000);
    cleanup = () => { clearInterval(timer); saveDaily(); dailyRunning = false; dailyExtra = false; document.removeEventListener('keydown', act); if ('speechSynthesis' in window) speechSynthesis.cancel(); };
    function finish(){ cleanup(); cleanup = () => {}; dailyExtra = false; saveDaily(); renderLessonBar(); s.innerHTML = ''; Daily(s); }
    function answer(item, ok){
      bump(item.id, ok ? 1 : -1); log.n++; if (ok) log.ok++; else { log.miss.push(item.id);
        // missed: comes back a few items later in this stage, and again in 默写
        retries[item.id] = (retries[item.id] || 0) + 1;
        if (retries[item.id] <= 2){ const q = stages[si][3]; q.splice(Math.min(3, q.length), 0, item);
          const ty = stages.find(x => x[0] === 'type'); if (ty && ty !== stages[si] && item.kind !== 'p') ty[3].push(item); } }
      tick(); saveDaily();
    }
    function next(){
      act();
      if (timeUp) return finish();
      while (si < stages.length - 1 && (log.sec >= stages[si].end || (stages[si][0] !== 'mix' && !stages[si][3].length))) si++;
      drawHead();
      const [kind, , , q] = stages[si];
      box.innerHTML = '';
      if (kind === 'mix'){   // free practice from everything, weak and new come up more
        const pool = ws.filter(w => !isKnown(w.id) || Math.random() < .05);
        const w = pickWord(pool.length >= 4 ? pool : ws);
        return Math.random() < .5 ? askPick(w) : askType(w);
      }
      const item = q.shift();
      if (kind === 'learn') return learn(item);
      if (kind === 'pick') return askPick(item);
      if (kind === 'type') return askType(item);
      if (kind === 'build') return item.id.split(/\s+/).length > 12 ? askType(item) : askBuild(item);
    }
    // 认识新词: both sides at once, with the examples; no score yet
    function learn(w){
      const card = el('div','card');
      card.innerHTML = `<span class="tag">${tagOf(w.L)} · ${T('新词')}</span>` + cardFace(w, 1, 'id');
      const row = el('div','row');
      const again = el('button','btn ghost',T('再看一次')), spk = el('button','btn ghost','🔊'), ok = el('button','btn good',T('记住了 →'));
      row.append(again, spk, ok); box.append(card, row);
      say(w.id);
      card.onclick = e => { const t = e.target.closest('.say'); say(t ? t.dataset.t : w.id, true); };
      ok.onclick = () => { if (score[w.id] == null){ score[w.id] = 0; save('score', score); } tick(); next(); };
      again.onclick = () => { const q = stages[si][3]; q.splice(Math.min(4, q.length), 0, w); tick(); next(); };
      spk.onclick = () => say(w.id, true);
      keys = e => { if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' '){ e.preventDefault(); ok.onclick(); } else if (e.key === 'ArrowLeft') again.onclick(); };
    }
    function askPick(w){
      if (!w.ex && w.kind) return askType(w);   // a sentence: type it instead
      const fresh = score[w.id] == null || (score[w.id] === 0 && !srs[w.id]);
      const d = fresh ? 'id' : (Math.random() < .5 ? 'id' : 'zh');
      const opts = shuffle([w, ...shuffle(ws.filter(x => x.id !== w.id && !confusable(w, x))).slice(0, 3)]);
      const q = el('div','q'); q.textContent = d === 'id' ? w.id : w.zh;
      const tag = el('div','sub', tagOf(w.L) + ' · ' + badge(w.id));
      const grid = el('div','grid'), ex = el('div','sub');
      box.append(tag, q, grid, ex);
      if (d === 'id') say(w.id);
      let doneQ = false, nt;
      opts.forEach((o, i) => {
        const t = el('div','tile', `<span>${esc(d === 'id' ? o.zh : o.id)}</span>`);
        t.onclick = () => { if (doneQ) return; doneQ = true;
          const ok = o.id === w.id; answer(w, ok);
          t.classList.add(ok ? 'ok' : 'bad'); if (!ok) grid.children[opts.indexOf(w)].classList.add('ok');
          if (d === 'zh' || !ok) say(w.id);
          ex.innerHTML = [w.ex && `${esc(w.ex)} · ${esc(w.exZh)}`, w.ex2 && `${esc(w.ex2)} · ${esc(w.ex2Zh)}`].filter(Boolean).join('<br>');
          nt = setTimeout(next, ok ? 1400 : 2600); };
        grid.appendChild(t);
      });
      keys = e => { const n = parseInt(e.key); if (n >= 1 && n <= 4 && grid.children[n-1]) grid.children[n-1].click(); else if (e.key === 'Enter' && doneQ){ clearTimeout(nt); next(); } };
    }
    function askType(item){
      const isWord = !item.kind && item.ex !== undefined;
      const show = isWord ? item.id.replace(/\s*\(.*?\)/, '') : item.id;
      const answers = isWord ? answersFor(item.id) : [norm(item.id)];
      const info = el('div','sub', (item.L ? tagOf(item.L) + ' · ' : '') + (item.kind === 'm' ? T('课上说错的句子，写出正确的') : T('写出印尼语')));
      const q = el('div','q'); q.style.fontSize = isWord ? '34px' : '26px'; q.textContent = item.zh || '…';
      const sub = el('div','sub');
      if (item.kind === 'm') sub.innerHTML = `${T('你当时说：')}<s>${esc(item.wrong)}</s>`;
      else if (isWord && item.exZh) sub.textContent = T('例：') + item.exZh;
      const inp = el('input','tin'); inp.placeholder = T('输入印尼语，回车确认');
      inp.setAttribute('autocomplete','off'); inp.setAttribute('autocapitalize','off'); inp.spellcheck = false; inp.setAttribute('autocorrect','off'); inp.setAttribute('enterkeyhint','go');
      const row = el('div','row'); const hint = el('button','btn ghost',T('提示')), give = el('button','btn ghost',T('不会'));
      const res = el('div','sub'); res.style.minHeight = '48px'; res.style.fontSize = '16px';
      row.append(hint, give); box.append(info, q, sub, inp, row, res);
      setTimeout(() => inp.focus(), 30);
      let doneQ = false, hints = 0;
      function after(){
        if (item.why) res.appendChild(el('div','sub','💡 ' + esc(item.why)));
        if (isWord){ const exs = [[item.ex, item.exZh], [item.ex2, item.ex2Zh]].filter(x => x[0]);
          if (exs.length){ const b = el('div','typeex'); exs.forEach(([id, zh]) => { const r = el('div','tex', `<b>${esc(id)}</b><span>${esc(zh || '')}</span>`); r.onclick = () => say(id, true); b.appendChild(r); }); res.appendChild(b); } }
        res.appendChild(el('div','sub',T('回车 → 下一个')));
        inp.readOnly = true; nextButton(give, true); refocus(inp);
      }
      function check(){
        if (doneQ) return next();
        const v = norm(inp.value); if (!v) return;
        doneQ = true;
        const best = answers.reduce((m, a) => Math.min(m, lev(v, a)), 99);
        const tol = isWord ? (answers[0].length > 4 ? 1 : 0) : Math.max(1, Math.floor(answers[0].length / 25));
        if (best === 0 || best <= tol){
          inp.classList.add('ok'); if (!hints) answer(item, true); else tick();
          res.innerHTML = best === 0 ? '✅ Benar!' + `<div class="sub" style="font-size:20px;margin-top:4px">${esc(show)}</div>` : `${T('🟡 差一点，拼写：')}<div class="diff">${diffHtml(inp.value, show)}</div>`;
        } else if (isWord && nearWord(item.id, v)){
          tick(); res.innerHTML = nearHtml(nearWord(item.id, v), show);
        } else {
          inp.classList.add('bad'); answer(item, false);
          res.innerHTML = `${T('❌ 正确答案：')}<div class="diff" style="color:var(--ink)">${best <= answers[0].length/3 ? diffHtml(inp.value, show) : esc(show)}</div>`;
        }
        if (isWord) res.insertAdjacentHTML('beforeend', altHtml(item.id, v));
        say(item.id, true); after();
      }
      inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); check(); } });
      hint.onclick = () => { if (doneQ) return; hints++; const n = Math.min(show.length, Math.max(1, Math.ceil(show.length * hints / 4))); inp.value = show.slice(0, n); inp.focus(); };
      give.onclick = () => { if (doneQ) return next(); doneQ = true; inp.value = '…'; inp.classList.add('bad'); answer(item, false);
        res.innerHTML = `${T('答案：')}<div class="diff">${esc(show)}</div>`; say(item.id, true); after(); };
      keys = null;
    }
    function askBuild(p){
      const target = p.id.split(/\s+/); let picked = [], hinted = false;
      const info = el('div','sub', (p.L ? tagOf(p.L) + ' · ' : '') + (p.kind === 'm' ? T('课上说错的句子，拼出正确的') : T('点词语拼出句子')));
      const zh = el('div','q'); zh.style.fontSize = '26px'; zh.textContent = p.zh || '…';
      const sub = el('div','sub'); if (p.kind === 'm') sub.innerHTML = `${T('你当时说：')}<s>${esc(p.wrong)}</s>`;
      const built = el('div','built'), bank = el('div','row');
      const row = el('div','row'); const hint = el('button','btn ghost',T('提示')), skip = el('button','btn ghost',T('不会'));
      row.append(hint, skip); box.append(info, zh, sub, built, bank, row);
      shuffle(target.map((t, i) => ({t, i}))).forEach(o => { const b = el('span','word', esc(o.t)); b.onclick = () => add(b, o.t); bank.appendChild(b); });
      function add(b, t){
        picked.push({b, t}); b.classList.add('used');
        const w = el('span','word', esc(t)); w.onclick = () => { const i = picked.findIndex(x => x.b === b); picked.splice(i, 1); b.classList.remove('used'); w.remove(); };
        built.appendChild(w);
        if (picked.length === target.length){
          if (picked.map(x => x.t).join(' ') === target.join(' ')){
            if (!hinted) answer(p, true); else tick();
            built.classList.add('pop'); info.innerHTML = '✅ Bagus!' + (p.why ? ' · 💡 ' + esc(p.why) : ''); say(p.id, true); setTimeout(next, p.why ? 3200 : 1900);
          } else info.textContent = T('差一点，点上面的词可以退回');
        }
      }
      hint.onclick = () => { hinted = true; info.textContent = target.slice(0, Math.max(1, picked.length + 1)).join(' ') + ' …'; };
      skip.onclick = () => { answer(p, false); info.innerHTML = esc(p.id) + (p.why ? ' · 💡 ' + esc(p.why) : ''); say(p.id, true); setTimeout(next, 3000); };
      keys = null;
    }
    keys = null; next();
  }
}

// ---------- 测验: one chapter at a time. One question per word: see the Chinese, type the Indonesian. Right first try = archived. ----------
let quizLog = load('quizLog', {});      // lesson -> {date, n, pass}
let archInfo = load('archInfo', {});    // word -> {L, date, use}  (the sentence it was used in)
function Quiz(s){
  document.querySelector('main').classList.add('scroll');
  cleanup = () => document.querySelector('main').classList.remove('scroll');
  keys = null;
  const order = LESSONS.slice().sort((a,b) => (a.course?1:0) - (b.course?1:0) || (a.day||0) - (b.day||0));
  s.appendChild(el('div','sub',T('每个词一道题：看中文，写出印尼语。一次写对就归档：以后测验跳过它，练习里也很少出现（和「熟词」是同一个列表）。')));
  const grid = el('div','grid');
  order.forEach(l => {
    const ws = uniqBy(wordsOf([l])); if (!ws.length) return;
    const arch = ws.filter(w => isKnown(w.id)).length, q = quizLog[l.id];
    const t = el('div','tile', `<div style="text-align:left;width:100%"><b>${esc(tagOf(l.id))}</b> <small style="color:var(--soft)">${esc(LANG === 'en' ? ((ENX.lessons[l.id]||{}).sub || l.title) : l.zh)}</small>
      <div class="stack" style="margin:6px 0 4px"><i style="width:${arch/ws.length*100}%;background:var(--good)"></i></div>
      <small style="color:var(--soft)">${Tf('已归档 {a}/{n}', {a:arch, n:ws.length})}${q ? ' · ' + Tf('上次 {d} · {p}', {d:q.date.slice(5), p:q.pass + '/' + q.n}) : ''}</small></div>`);
    t.style.minHeight = '74px';
    t.onclick = () => arch === ws.length ? showArchive(l) : run(l);
    grid.appendChild(t);
  });
  s.appendChild(grid);

  function rowFor(w, extra){
    const a = archInfo[w.id] || {};
    const use = a.use || w.ex || '';
    const r = el('div','wrow', `<span><b>${esc(w.id)}</b> <small>${esc(w.zh)}</small>${use ? `<br><small>${esc(use)}</small>` : ''}${extra ? `<br><small style="color:var(--again)">${extra}</small>` : ''}</span><span></span>`);
    r.onclick = () => say(w.id, true);
    return r;
  }
  function archiveList(ws, box){
    const list = el('div','wlist'); list.style.maxHeight = 'none';
    ws.forEach(w => {
      const r = rowFor(w); const b = el('button','', T('移回练习'));
      b.onclick = e => { e.stopPropagation(); if (isKnown(w.id)){ unmarkKnown(w.id); delete archInfo[w.id]; save('archInfo', archInfo); b.textContent = T('✓ 已移回'); r.style.opacity = .5; }
        else { markKnown(w.id); b.textContent = T('移回练习'); r.style.opacity = 1; } };
      r.appendChild(b); list.appendChild(r);
    });
    box.appendChild(list);
  }
  function showArchive(l){
    s.innerHTML = '';
    const ws = uniqBy(wordsOf([l])).filter(w => isKnown(w.id));
    s.appendChild(el('div','', `<b>${esc(tagOf(l.id))}</b> · ${Tf('已归档 {a} 个，点「移回练习」放回练习池', {a:ws.length})}`));
    archiveList(ws, s);
    const back = el('button','btn ghost',T('← 章节列表')); back.onclick = () => render(); s.appendChild(back);
  }
  function run(l){
    s.innerHTML = ''; document.querySelector('main').classList.remove('scroll');
    const pool = shuffle(uniqBy(wordsOf([l])).filter(w => !isKnown(w.id)));
    const res = {};   // id -> {use:true/false}
    const qs = pool.slice();
    let i = 0;
    const head = el('div','sub'), prog = el('div','progress','<i></i>'), box = el('div','stage'); box.style.width = '100%';
    const quit = el('button','btn ghost',T('结束测验，看结果'));
    s.append(head, prog, box, quit);
    quit.onclick = () => finish();
    const bar = prog.querySelector('i');
    function draw(){
      const fin = pool.filter(w => res[w.id]).length;
      head.innerHTML = `${esc(tagOf(l.id))} · ${T('测验')} · ${Tf('完成 {a} / {n} 个词', {a:fin, n:pool.length})}`; bar.style.width = (fin / Math.max(1, pool.length) * 100) + '%'; }
    function next(){
      if (i >= qs.length) return finish();
      draw(); box.innerHTML = '';
      use(qs[i++]);
    }
    function mark(w, ok){ res[w.id] = {use: ok}; bump(w.id, ok ? 1 : -1); tick(); }
    // 中→印: see the Chinese, type the Indonesian
    function use(w){
      const tag = el('div','sub', T('写出印尼语'));
      const q = el('div','q'); q.style.fontSize = '34px'; q.textContent = w.zh;
      const inp = el('input','tin'); inp.placeholder = T('输入印尼语，回车确认');
      inp.setAttribute('autocomplete','off'); inp.setAttribute('autocapitalize','off'); inp.spellcheck = false; inp.setAttribute('autocorrect','off'); inp.setAttribute('enterkeyhint','go');
      const give = el('button','btn ghost',T('不会')); const out = el('div','sub'); out.style.minHeight = '48px'; out.style.fontSize = '16px';
      box.append(tag, q, inp, give, out); setTimeout(() => inp.focus(), 30);
      const answers = answersFor(w.id);
      const show = w.id.replace(/\s*\(.*?\)/, '');
      let done = false;
      function after(ok, best, v){
        done = true; inp.readOnly = true; nextButton(give, true); refocus(inp);
        const near = !ok && v && nearWord(w.id, v);
        if (near){ res[w.id] = {use: false}; tick(); }   // meaning overlaps: not archived, but not marked down either
        else mark(w, ok);
        out.innerHTML = (near ? nearHtml(near, show) : (ok ? '✅ ' : (best === 1 ? T('🟡 差一个字母，这次不归档：') : '❌ ')) + `<div class="diff" style="color:var(--ink)">${esc(show)}</div>`)
          + altHtml(w.id, v) + (w.ex ? `<div class="sub">${esc(w.ex)} · ${esc(w.exZh || '')}</div>` : '') + `<div class="sub">${T('回车 → 下一个')}</div>`;
        say(show, true);
      }
      inp.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault();
        if (done) return next(); const v = norm(inp.value); if (!v) return;
        const best = answers.reduce((m, a) => Math.min(m, lev(v, a)), 99);
        inp.classList.add(best === 0 ? 'ok' : 'bad'); after(best === 0, best, v); });
      give.onclick = () => { if (done) return next(); inp.value = '…'; inp.classList.add('bad'); after(false, 99); };
      keys = null;
    }
    function finish(){
      keys = null; s.innerHTML = '';
      document.querySelector('main').classList.add('scroll');
      const tested = pool.filter(w => res[w.id]);
      const passed = tested.filter(w => res[w.id].use);
      const failed = tested.filter(w => !res[w.id].use);
      const t = ymd();
      passed.forEach(w => { markKnown(w.id); archInfo[w.id] = {L:l.id, date:t, use:w.ex || ''}; });
      save('archInfo', archInfo);
      if (tested.length){ quizLog[l.id] = {date:t, n:tested.length, pass:passed.length}; save('quizLog', quizLog); }
      const left = uniqBy(wordsOf([l])).filter(w => !isKnown(w.id)).length;
      s.appendChild(el('div','', `<b style="font-size:20px">${esc(tagOf(l.id))} · ${T('测验结果')}</b><div class="sub" style="text-align:left">${Tf('测了 {n} 个 · 归档 {a} 个 · 还要练 {f} 个 · 本章还剩 {r} 个没归档', {n:tested.length, a:passed.length, f:failed.length, r:left})}</div>`));
      if (passed.length){
        s.appendChild(el('div','', `<b>${T('这次归档的词和用法')}</b> <span class="stat">${T('不满意就点「移回练习」')}</span>`));
        archiveList(passed, s);
      }
      if (failed.length){
        s.appendChild(el('div','', `<b>${T('还要练的')}</b> <span class="stat">${T('会多出现，下次测验再考')}</span>`));
        const list = el('div','wlist'); list.style.maxHeight = 'none';
        failed.forEach(w => list.appendChild(rowFor(w, T('还不会写'))));
        s.appendChild(list);
      }
      const row = el('div','row');
      if (left){ const again = el('button','btn good',T('再测没归档的')); again.onclick = () => { s.innerHTML = ''; run(l); }; row.appendChild(again); }
      const back = el('button','btn ghost',T('← 章节列表')); back.onclick = () => render(); row.appendChild(back);
      s.appendChild(row);
    }
    if (!pool.length) return finish();
    next();
  }
}

// ---------- 错题本 ----------
function Book(s){
  document.querySelector('main').classList.add('scroll');
  cleanup = () => document.querySelector('main').classList.remove('scroll');
  const lk = lookup();
  const fixed = id => (score[id] || 0) >= 2 || isKnown(id);
  s.appendChild(el('div','sub',T('答错的词和句子会自动记进来；之后答对两次就算改正。课上说错的句子，导入笔记后放在最上面。')));
  const cm = courseMistakes();
  if (cm.length){
    s.appendChild(el('div','', `<b>${T('课上说错的')}</b> <span class="stat">${cm.length}</span>`));
    const list = el('div','wlist'); list.style.maxHeight = 'none';
    cm.forEach(m => {
      const r = el('div','wrow', `<span><small>${tagOf(m.L)}</small> <s style="color:var(--soft)">${esc(m.wrong)}</s><br><b>${esc(m.id)}</b> <small>${esc(m.zh)}${m.why ? ' · 💡 ' + esc(m.why) : ''}</small></span>${badge(m.id)}<span></span>`);
      r.onclick = () => say(m.id, true); list.appendChild(r);
    });
    s.appendChild(list);
  }
  let filter = 'open';
  const cmIds = new Set(cm.map(m => m.id));
  const ids = Object.keys(misslog).filter(id => lk[id] && !cmIds.has(id));
  const chips = el('div','row'), list = el('div','wlist');
  function draw(){
    chips.innerHTML = '';
    const nOpen = ids.filter(id => !fixed(id)).length;
    [['open', T('待改正'), nOpen], ['fixed', T('已改正'), ids.length - nOpen], ['all', T('全部'), ids.length]].forEach(([k, lab, n]) => {
      const c = el('button','chip small' + (filter === k ? ' on' : ''), `${lab} ${n}`); c.onclick = () => { filter = k; draw(); }; chips.appendChild(c); });
    const go = el('button','chip small', T('▶ 默写待改正的')); go.title = T('切到默写，只出答错过的词');
    go.onclick = () => { onlyWeak = true; save('onlyWeak', true); st.lessons = LESSONS.map(l => l.id); persist(); setMode('type'); };
    chips.appendChild(go);
    const rows = ids.filter(id => filter === 'all' || (filter === 'fixed') === fixed(id))
      .sort((a, b) => (misslog[b].last || '').localeCompare(misslog[a].last || '') || misslog[b].n - misslog[a].n);
    list.innerHTML = rows.length ? '' : T('<div class="sub" style="padding:16px">这里还没有词</div>');
    rows.slice(0, 400).forEach(id => {
      const m = misslog[id], x = lk[id];
      const r = el('div','wrow', `<span><b>${esc(id)}</b> <small>${esc(x.zh)} · ${tagOf(x.L)} · ${Tf('错 {n} 次 · 最近 {d}', {n:m.n, d:(m.last || '').slice(5)})}</small></span>${badge(id)}`);
      const b = el('button','', T('移出')); b.title = T('从错题本里删掉这一条');
      b.onclick = e => { e.stopPropagation(); delete misslog[id]; save('misses', misslog); ids.splice(ids.indexOf(id), 1); draw(); };
      r.onclick = () => say(id, true); r.appendChild(b); list.appendChild(r);
    });
  }
  s.appendChild(el('div','', `<b>${T('练习里答错的')}</b>`));
  s.append(chips, list); draw();
  keys = null;
}


// ---------- keys ----------
let keys = null;
document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)){ if (keys && e.key==='Escape') keys(e); return; }
  const n = e.key === '0' ? 10 : parseInt(e.key);
  if (!['pick','today','quiz'].includes(st.mode) && n>=1 && n<=MODES.length){ setMode(MODES[n-1][0]); return; }
  if (e.key==='s' || e.key==='S'){ st.sound = !st.sound; persist(); renderNav(); return; }
  if (keys) keys(e);
});

// open on 今日15分钟 until today's 15 minutes are done
if (!dayDone(ymd()) && st.mode !== 'today'){ st.mode = 'today'; }
renderNav(); renderLessonBar(); render(); rotateTip(); tipTimer = setInterval(rotateTip, 12000);

// ---------- cloud sync (sync.js) ----------
// progress from another device arrived: update everything in place, so a practice session in progress keeps going
function refill(target, src){
  for (const k of Object.keys(target)) if (!(k in src)) delete target[k];
  for (const k of Object.keys(src)){
    if (target[k] && typeof target[k] === 'object' && typeof src[k] === 'object') Object.assign(target[k], src[k]); else target[k] = src[k];
  }
}
Sync.attach({
  flush: saveDaily,
  apply(){
    refill(score, load('score', {})); refill(srs, load('srs', {})); refill(misslog, load('misses', {}));
    refill(dailyLog, load('dailyLog', {})); refill(quizLog, load('quizLog', {})); refill(archInfo, load('archInfo', {}));
    known.clear(); load('known', []).forEach(id => known.add(id));
    const t = load('today', {d:'', n:0}); if (t.d === ymd()) today = t;
    renderStat(); renderKnownChip(); renderWeakChip();
    if (idle()) render();
  },
  idle,
});
// nothing half-done on screen: safe to redraw
function idle(){ return !document.querySelector('.modal') && (st.mode === 'stats' || st.mode === 'book' || (st.mode === 'today' && !dailyRunning)); }
// a phone keeps the page open for days: start fresh when it comes back on a new day
document.addEventListener('visibilitychange', () => { if (!document.hidden && ymd() !== todayKey) location.reload(); });
