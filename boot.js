// Start the page. From the folder (file://): the lesson files next to it. On the web: lessons from the private repository,
// kept in this browser so it also works offline.
(async () => {
  const L = Sync.L, stage = document.getElementById('stage');
  const file = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error(src)); document.body.appendChild(s); });
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const note = t => { stage.innerHTML = ''; const d = document.createElement('div'); d.className = 'sub'; d.textContent = t; stage.appendChild(d); };
  async function start(){
    if (Sync.LOCAL) for (const f of Sync.DATA) await file(f);
    else for (const f of Sync.DATA){ const s = document.createElement('script'); s.textContent = Sync.lesson(f) || ''; document.body.appendChild(s); }
    stage.innerHTML = ''; await file('app.js');
  }
  const ready = () => Sync.LOCAL || Sync.lesson('lessons.js');
  if (!Sync.LOCAL && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (Sync.token()){ note(L('正在同步…', 'Syncing…')); const s = Sync.sync(); await (ready() ? Promise.race([s, wait(4000)]) : s); }
  if (ready()) return start();
  stage.innerHTML = '';
  const card = document.createElement('div'); card.className = 'card'; card.style.cssText = 'cursor:default;align-items:stretch';
  card.innerHTML = `<b style="font-size:20px;text-align:left">${L('连接你的课程和进度', 'Connect your lessons and progress')}</b>`;
  stage.appendChild(card);
  Sync.form(card, start);
})();
