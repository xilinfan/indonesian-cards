// 印尼语摸鱼卡 · progress sync.
// Progress lives in this browser and, once a GitHub token is entered, in progress.json of a private repository.
// Every word carries the time it last changed, so two devices merge word by word and the newer answer wins.
// Practice time and answer counts are kept per device and added up.
window.Sync = (() => {
  const OWNER = 'xilinfan', REPO = 'indonesian-data', FILE = 'progress.json';
  const API = 'https://api.github.com';
  const DATA = ['lessons.js', 'course.js', 'alts.js', 'en.js', 'examples2.js'];
  const MAPS = ['score', 'known', 'srs', 'misses', 'archInfo', 'quizLog'];
  const OWN = new Set([...MAPS, 'dailyLog', 'today', 'bestStreak']);   // everything else (mode, voice, chosen lessons…) stays on the device

  const get = (k, d) => { try { const v = localStorage.getItem('fidget.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const put = (k, v) => localStorage.setItem('fidget.' + k, JSON.stringify(v));
  const del = k => localStorage.removeItem('fidget.' + k);
  const clone = v => JSON.parse(JSON.stringify(v));
  const canon = v => Array.isArray(v) ? '[' + v.map(canon).join() + ']'
    : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join() + '}' : JSON.stringify(v);
  const en = () => { const q = new URLSearchParams(location.search).get('lang') || localStorage.getItem('fidget.lang'); return q === 'en'; };
  const L = (zh, e) => en() ? e : zh;
  const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };

  let device = get('sync.device', '');
  if (!device){ device = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, '0')).join(''); put('sync.device', device); }

  // ---------- the merged document ----------
  const blank = () => ({v: 1, maps: Object.fromEntries(MAPS.map(k => [k, {}])), daily: {}, taps: {}, best: 0});
  const normal = d => { const b = blank(); if (!d || typeof d !== 'object') return b;
    for (const k of MAPS) b.maps[k] = (d.maps || {})[k] || {};
    b.daily = d.daily || {}; b.taps = d.taps || {}; b.best = d.best || 0; return b; };
  const asMap = (k, v) => k === 'known' ? Object.fromEntries((v || []).map(id => [id, 1])) : (v || {});

  // progress from before sync existed: dated as oldest, so anything practised later wins over it
  function fromOld(){
    const d = blank();
    for (const k of MAPS) for (const [id, v] of Object.entries(asMap(k, get(k, k === 'known' ? [] : {})))) d.maps[k][id] = [v, 1];
    for (const [date, e] of Object.entries(get('dailyLog', {}))) d.daily[date] = {[device]: {sec: e.sec||0, n: e.n||0, ok: e.ok||0, miss: e.miss||[]}};
    const t = get('today', null); if (t && t.d) d.taps[t.d] = {[device]: t.n || 0};
    d.best = get('bestStreak', 0);
    return d;
  }
  let hadDoc = localStorage.getItem('fidget.sync.doc') != null;
  const readDoc = () => normal(get('sync.doc', null));
  if (!hadDoc){ put('sync.doc', fromOld()); put('sync.dirty', true); }

  const newer = (a, b) => !a ? b : !b ? a : a[1] !== b[1] ? (a[1] > b[1] ? a : b) : (canon(a[0]) >= canon(b[0]) ? a : b);
  function merge(a, b){
    a = normal(a); b = normal(b); const out = blank();
    for (const k of MAPS) for (const id of new Set([...Object.keys(a.maps[k]), ...Object.keys(b.maps[k])])) out.maps[k][id] = newer(a.maps[k][id], b.maps[k][id]);
    const both = (x, y, f) => { const o = {};
      for (const date of new Set([...Object.keys(x), ...Object.keys(y)])){ const p = x[date] || {}, q = y[date] || {}; o[date] = {};
        for (const dev of new Set([...Object.keys(p), ...Object.keys(q)])) o[date][dev] = !(dev in p) ? q[dev] : !(dev in q) ? p[dev] : f(p[dev], q[dev]); }
      return o; };
    // one device's own numbers only ever grow
    out.daily = both(a.daily, b.daily, (p, q) => ({sec: Math.max(p.sec, q.sec), n: Math.max(p.n, q.n), ok: Math.max(p.ok, q.ok), miss: p.miss.length >= q.miss.length ? p.miss : q.miss}));
    out.taps = both(a.taps, b.taps, Math.max);
    out.best = Math.max(a.best, b.best);
    return out;
  }

  // what the page itself reads
  function view(doc, k){
    if (MAPS.includes(k)){ const live = Object.entries(doc.maps[k]).filter(([, e]) => e[0] != null);
      return k === 'known' ? live.map(([id]) => id) : Object.fromEntries(live.map(([id, e]) => [id, e[0]])); }
    if (k === 'dailyLog') return Object.fromEntries(Object.entries(doc.daily).map(([date, devs]) => { const o = {sec:0, n:0, ok:0, miss:[]};
      for (const dev of Object.keys(devs).sort()){ const e = devs[dev]; o.sec += e.sec; o.n += e.n; o.ok += e.ok; o.miss = o.miss.concat(e.miss); } return [date, o]; }));
    if (k === 'today'){ const t = day(); return {d: t, n: Object.values(doc.taps[t] || {}).reduce((a, b) => a + b, 0)}; }
    return doc.best;
  }
  const shadow = {};   // what the page holds in memory, so a save only records what really changed
  function project(doc){ for (const k of OWN){ const v = view(doc, k); put(k, v); shadow[k] = clone(v); } }
  project(readDoc());

  function save(k, v){
    if (!OWN.has(k)) return put(k, v);
    const doc = readDoc(), old = shadow[k]; let changed = false;
    if (MAPS.includes(k)){
      const now = asMap(k, v), was = asMap(k, old), m = doc.maps[k];
      const stamp = (id, val) => { m[id] = [val, Math.max(Date.now(), ((m[id] || [])[1] || 0) + 1)]; changed = true; };
      for (const id of Object.keys(now)) if (canon(now[id]) !== canon(was[id])) stamp(id, clone(now[id]));
      for (const id of Object.keys(was)) if (!(id in now)) stamp(id, null);
    } else if (k === 'dailyLog'){
      for (const date of Object.keys(v)){
        const e = v[date], o = old[date] || {sec:0, n:0, ok:0, miss:[]};
        if (e.sec === o.sec && e.n === o.n && e.ok === o.ok && e.miss.length === o.miss.length) continue;
        const devs = doc.daily[date] = doc.daily[date] || {}, mine = devs[device] = devs[device] || {sec:0, n:0, ok:0, miss:[]};
        for (const f of ['sec', 'n', 'ok']) mine[f] += Math.max(0, e[f] - o[f]);
        mine.miss = mine.miss.concat(e.miss.slice(o.miss.length)); changed = true;
      }
    } else if (k === 'today'){
      const add = v.n - (old.d === v.d ? old.n : 0);
      if (add > 0){ const devs = doc.taps[v.d] = doc.taps[v.d] || {}; devs[device] = (devs[device] || 0) + add; changed = true; }
    } else if (v > doc.best){ doc.best = v; changed = true; }
    shadow[k] = clone(v);
    if (!changed) return;
    put('sync.doc', doc); put(k, view(doc, k)); put('sync.dirty', true);
    later();
  }

  // ---------- GitHub ----------
  const token = () => get('sync.token', '');
  class ApiError extends Error { constructor(code, status){ super(code); this.code = code; this.status = status; } }
  async function api(path, opt = {}, tok = token()){
    let r;
    try { r = await fetch(`${API}/repos/${OWNER}/${REPO}${path}`, {cache: 'no-store', ...opt,
      headers: {Authorization: 'Bearer ' + tok, Accept: opt.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'}}); }
    catch { throw new ApiError('offline'); }
    if (r.ok) return opt.raw ? r.text() : r.json();
    if (r.status === 401) throw new ApiError('token', 401);
    if (r.status === 409 || r.status === 422) throw new ApiError('conflict', r.status);
    if (r.status === 429 || (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0')) throw new ApiError('busy', r.status);
    if (r.status === 403 || r.status === 404) throw new ApiError(opt.method === 'PUT' ? 'nowrite' : 'noaccess', r.status);
    throw new ApiError('server', r.status);
  }
  const blob = sha => api('/git/blobs/' + sha, {raw: true});
  function b64(s){ const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 8192) o += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(o); }

  const LOCAL = location.protocol === 'file:';   // opened from the folder: lessons come from the files next to the page
  let app = null, status = token() ? 'wait' : 'off', lastOk = get('sync.last', 0), job = null, again = false, timer = null, firstDirty = 0;
  function set(s){ status = s; paint(); }

  async function pullLessons(list){
    let changed = false;
    for (const f of DATA){
      const e = list.find(x => x.name === f); if (!e) continue;
      if ((get('data.' + f, null) || {}).sha === e.sha) continue;
      put('data.' + f, {sha: e.sha, text: await blob(e.sha)}); changed = true;
    }
    return changed;
  }
  async function once(){
    const list = await api('/contents/');
    const newLessons = LOCAL ? false : await pullLessons(list);
    const f = list.find(x => x.name === FILE);
    let remote = null, sha = f && f.sha;
    if (f && (f.sha !== get('sync.sha', '') || get('sync.dirty', false))) remote = normal(JSON.parse(await blob(f.sha) || 'null'));
    if (app) app.flush();
    if (remote){
      const doc = readDoc(), m = merge(doc, remote);
      if (canon(m) !== canon(doc)){ put('sync.doc', m); project(m); if (app) app.apply(); }
      put('sync.sha', sha);
      if (canon(m) === canon(remote)) put('sync.dirty', false); else put('sync.dirty', true);
    }
    if (get('sync.dirty', false) || !f){
      const text = JSON.stringify(readDoc());
      const r = await api('/contents/' + FILE, {method: 'PUT', body: JSON.stringify({message: 'progress', content: b64(text), ...(sha ? {sha} : {})})});
      put('sync.sha', r.content.sha);
      put('sync.dirty', JSON.stringify(readDoc()) !== text);   // answered something while uploading: goes up next time
    }
    if (newLessons && app && app.idle()) location.reload();
  }
  function sync(){
    if (!token()) return Promise.resolve();
    if (job){ again = true; return job; }
    clearTimeout(timer); timer = null; firstDirty = 0; set('busy');
    job = (async () => {
      for (let i = 0; ; i++){
        try { await once(); break; }
        catch (e){ if (e.code === 'conflict' && i < 4){ await new Promise(r => setTimeout(r, 300 + Math.random() * 700)); continue; } throw e; }
      }
      lastOk = Date.now(); put('sync.last', lastOk); set('ok');
    })().catch(e => { console.warn('sync', e); set(e.code || 'server'); }).finally(() => { job = null; if (again){ again = false; later(); } });
    return job;
  }
  // upload a few seconds after the last answer, at least every 30 seconds while practising
  function later(){
    if (!token()) return;
    const now = Date.now(); firstDirty = firstDirty || now;
    clearTimeout(timer); timer = setTimeout(sync, Math.max(0, Math.min(6000, firstDirty + 30000 - now)));
    if (status === 'ok') set('wait');
  }
  let lastLook = 0;
  const look = () => { if (Date.now() - lastLook > 15000){ lastLook = Date.now(); sync(); } };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden){ if (app) app.flush(); if (get('sync.dirty', false)) sync(); } else look(); });
  window.addEventListener('focus', look);
  window.addEventListener('online', sync);
  setInterval(() => { if (!document.hidden && get('sync.dirty', false) && !timer) sync(); }, 60000);

  // ---------- button and settings ----------
  const TEXT = {
    off: ['☁️ 同步', '☁️ Sync', '还没有设置同步：进度只存在这台设备上。', 'Sync is not set up: progress is only on this device.'],
    wait: ['☁️ …', '☁️ …', '有新进度，马上上传。', 'New progress, uploading shortly.'],
    busy: ['☁️ …', '☁️ …', '正在同步…', 'Syncing…'],
    ok: ['☁️ ✓', '☁️ ✓', '已同步。', 'Synced.'],
    offline: ['☁️ 离线', '☁️ Offline', '连不上网：进度先存在这台设备，联网后自动补传。', 'Offline: progress is kept here and uploads once you are back online.'],
    token: ['☁️ ⚠️', '☁️ ⚠️', 'token 无效或已过期，请重新生成一个粘贴进来。进度还在这台设备上。', 'The token is invalid or expired. Make a new one and paste it here. Progress is safe on this device.'],
    noaccess: ['☁️ ⚠️', '☁️ ⚠️', `这个 token 看不到 ${REPO}：生成时要选 Only select repositories → ${REPO}。`, `This token cannot see ${REPO}: choose Only select repositories → ${REPO} when creating it.`],
    nowrite: ['☁️ ⚠️', '☁️ ⚠️', '这个 token 不能写入：权限 Contents 要选 Read and write。', 'This token cannot write: set the Contents permission to Read and write.'],
  };
  const FAIL = ['☁️ ⚠️', '☁️ ⚠️', 'GitHub 暂时没有响应，会自动重试。进度还在这台设备上。', 'GitHub is not responding, will retry. Progress is safe on this device.'];
  const say = i => { const t = TEXT[status] || FAIL; return t[i + (en() ? 1 : 0)]; };
  function paint(){ const b = document.getElementById('syncBtn'); if (b){ b.textContent = say(0); b.title = say(2); } const x = document.getElementById('syncState'); if (x) x.textContent = stateLine(); }
  const stateLine = () => say(2) + (lastOk ? ' ' + L('上次同步：', 'Last sync: ') + new Date(lastOk).toLocaleString() : '');
  const NEW_TOKEN = 'https://github.com/settings/personal-access-tokens/new?name=indonesian-cards&contents=write&expires_in=366';   // permission and 1 year pre-filled
  const iosTab = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone;

  function form(box, done){
    const d = document.createElement('div'); d.className = 'setup';
    d.innerHTML = (iosTab() && !LOCAL ? `<div style="border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:10px">${L('📱 先点分享 → <b>添加到主屏幕</b>，从主屏幕图标打开后再粘贴 token。主屏幕版和 Safari 的存储是分开的。', '📱 First tap Share → <b>Add to Home Screen</b>, open it from the icon, then paste the token there. The Home Screen app and Safari keep separate storage.')}</div>` : '')
      + L(`<ol><li>打开 <a href="${NEW_TOKEN}" target="_blank" rel="noopener">GitHub 新建 token</a>。名字、有效期（1 年）和权限（Contents：Read and write）已经填好。</li><li>Repository access 选 <b>Only select repositories</b>，只勾 <b>${REPO}</b>。</li><li>点 Generate token，复制后粘贴到这里。</li></ol>`,
          `<ol><li>Open <a href="${NEW_TOKEN}" target="_blank" rel="noopener">GitHub: new token</a>. Name, expiry (1 year) and permission (Contents: Read and write) are filled in.</li><li>Repository access: <b>Only select repositories</b>, just <b>${REPO}</b>.</li><li>Generate token, copy it, paste it here.</li></ol>`)
      + `<input type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…"><div class="err"></div>`;
    const inp = d.querySelector('input'), err = d.querySelector('.err');
    const b = document.createElement('button'); b.className = 'btn good'; b.textContent = L('开始同步', 'Start syncing');
    b.onclick = async () => {
      const t = inp.value.trim(); if (!t) return;
      b.disabled = true; err.textContent = L('正在连接…', 'Connecting…');
      const before = token(); put('sync.token', t); if (job) await job;
      await sync(); b.disabled = false;
      if (status === 'ok' || status === 'wait'){ inp.value = ''; done(); }
      else { err.textContent = say(2); if (before) put('sync.token', before); else del('sync.token'); }
    };
    inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') b.onclick(); };
    d.appendChild(b); box.appendChild(d);
  }
  function open(){
    const back = document.createElement('div'); back.className = 'modal'; const box = document.createElement('div'); box.className = 'box';
    const close = () => back.remove();
    box.innerHTML = `<b style="font-size:18px">${L('云端同步', 'Cloud sync')}</b><div class="sub" id="syncState" style="text-align:left;margin:6px 0 12px"></div>`;
    const row = document.createElement('div'); row.className = 'row'; row.style.cssText = 'justify-content:flex-start;margin-top:12px';
    const btn = (t, f) => { const b = document.createElement('button'); b.className = 'btn ghost'; b.textContent = t; b.onclick = f; row.appendChild(b); };
    if (!token() || ['token', 'noaccess', 'nowrite'].includes(status)) form(box, () => { close(); open(); });
    else btn(L('立即同步', 'Sync now'), sync);
    if (token()) btn(L('在这台设备停用', 'Turn off on this device'), () => { del('sync.token'); set('off'); close(); });
    btn(L('关闭', 'Close'), close);
    box.appendChild(row); back.appendChild(box); back.onclick = e => { if (e.target === back) close(); };
    document.body.appendChild(back); paint();
  }
  document.getElementById('syncBtn').onclick = open; paint();

  return {save, sync, form, LOCAL, DATA, L, token, lesson: f => (get('data.' + f, null) || {}).text, attach(a){ app = a; paint(); }, _merge: merge};
})();
