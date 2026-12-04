'use strict';
const $ = s => document.querySelector(s);
let AGENTS = [], S = null, selected = 'director';
const STATUS = { idle: '待命', working: '工作中', talking: '說話中', handoff: '交接中', waiting: '等你審批', error: '出錯', done: '完成' };
const $studio = $('#studio');

// 員工圖：優先用 /assets/staff/<id>.png（你的 3D 公仔圖），沒有就用佔位 Q 版頭像
function placeholder(a) {
  const hair = { analyst: '#3b2a20', director: '#111', producer: '#6b4423', editor: '#1f3a5f', marketer: '#7a1d5e' }[a.id];
  return `<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="none"/>
  <path d="M18 60 Q50 4 82 60 L82 74 Q50 54 18 74Z" fill="${hair}"/>
  <circle cx="50" cy="58" r="32" fill="#ffe0cf"/>
  <path d="M20 52 Q50 8 80 52 Q50 36 20 52Z" fill="${hair}"/>
  <ellipse cx="38" cy="60" rx="7" ry="9" fill="#2b1b17"/><ellipse cx="62" cy="60" rx="7" ry="9" fill="#2b1b17"/>
  <circle cx="40" cy="57" r="2.6" fill="#fff"/><circle cx="64" cy="57" r="2.6" fill="#fff"/>
  <ellipse cx="29" cy="71" rx="6" ry="3.5" fill="#ffb3c6" opacity=".8"/><ellipse cx="71" cy="71" rx="6" ry="3.5" fill="#ffb3c6" opacity=".8"/>
  <path d="M44 74 Q50 79 56 74" stroke="#c0392b" stroke-width="2.4" fill="none" stroke-linecap="round"/>
  <rect x="30" y="90" width="40" height="10" rx="5" fill="${a.color}"/></svg>`;
}
function avatar(a) {
  return `<img src="assets/staff/${a.id}.png" alt="${a.name}" onerror="this.outerHTML=window.__ph('${a.id}')">`;
}
window.__ph = id => placeholder(AGENTS.find(a => a.id === id));

function renderStudio() {
  $studio.innerHTML = AGENTS.map(a => `
    <div class="desk" id="d-${a.id}" data-id="${a.id}" data-st="idle">
      <div class="bubble">待命中…</div>
      <div class="who">${avatar(a)}</div>
      <div class="monitor">💻</div><div class="table"></div>
      <div class="tag">${a.no}｜${a.name}<small>${a.en}</small></div>
      <span class="st">待命</span>
    </div>`).join('');
  $studio.querySelectorAll('.desk').forEach(d => d.onclick = () => selectAgent(d.dataset.id));
  $('#chatAgent').innerHTML = AGENTS.map(a => `<option value="${a.id}">${a.no} ${a.name}</option>`).join('');
  selectAgent(selected);
}
function selectAgent(id) {
  selected = id; $('#chatAgent').value = id;
  document.querySelectorAll('.desk').forEach(d => d.classList.toggle('sel', d.dataset.id === id));
}
$('#chatAgent').onchange = e => selectAgent(e.target.value);

function setAgentUI(id, status, line) {
  const d = $('#d-' + id); if (!d) return;
  d.dataset.st = status;
  d.querySelector('.st').textContent = STATUS[status] || status;
  if (line != null) d.querySelector('.bubble').textContent = line;
}

// 交接動畫：紙從 A 飛到 B。只有後端送來 handoff 事件才會播
function handoff(from, to) {
  const a = $('#d-' + from)?.querySelector('.who').getBoundingClientRect();
  const b = $('#d-' + to)?.querySelector('.who').getBoundingClientRect();
  if (!a || !b) return;
  const p = document.createElement('div'); p.className = 'paper'; p.textContent = '📄';
  p.style.left = a.left + a.width / 2 - 13 + 'px'; p.style.top = a.top + 'px';
  document.body.appendChild(p);
  requestAnimationFrame(() => requestAnimationFrame(() => { p.style.left = b.left + b.width / 2 - 13 + 'px'; p.style.top = b.top + 'px'; }));
  setTimeout(() => p.remove(), 1200);
}

const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
function bubbleMsg(agentId, text, me) {
  const a = AGENTS.find(x => x.id === agentId);
  return `<div class="msg ${me ? 'me' : ''}"><div class="av">${me ? '' : avatar(a)}</div><div class="bd"><b>${me ? '你' : a.name}</b>${esc(text)}</div></div>`;
}
function addLog(ev) {
  const el = $('#tab-log');
  el.insertAdjacentHTML('beforeend', ev.type === 'room' ? bubbleMsg(ev.agent, ev.text) : `<div class="ev ${ev.kind || ''}">${new Date(ev.t).toLocaleTimeString()}　${esc(ev.text)}</div>`);
  el.scrollTop = el.scrollHeight;
}

function cards(text) {
  const parts = text.split(/^(?=【.+?】)/m).filter(x => x.trim());
  if (parts.length < 2 || !/^【/.test(parts[0])) return `<pre>${esc(text)}</pre>`;
  return parts.map((x, i) => {
    const m = x.match(/^【(.+?)】\s*([\s\S]*)$/); const title = m ? m[1] : '內容', body = m ? m[2].trim() : x.trim();
    return `<div class="card"><h5>${esc(title)}<button data-copy="${i}">複製</button></h5><pre data-body="${i}">${esc(body)}</pre></div>`;
  }).join('');
}
function renderAssets() {
  const list = S?.run?.assets || [];
  const html = list.map(a => `<div class="a">${a.kind === 'video' ? `<video src="${a.url}" controls preload="metadata"></video>` : `<img src="${a.url}" alt="">`}<span>${esc(a.name.replace(/^\d+_/, ''))}</span></div>`).join('');
  $('#assetList').innerHTML = html;
}
function renderOut() {
  const run = S?.run; const el = $('#tab-out');
  if (!run) { el.innerHTML = '<div class="ev">還沒有任務。</div>'; return; }
  el.innerHTML = run.stages.map((st, i) => {
    const a = AGENTS.find(x => x.id === st.agent);
    return `<div class="out"><h4>${a.no} ${a.name}　<span class="st">${st.status}</span>
      ${st.status === 'done' || st.status === 'failed' ? `<button data-retry="${i}">↻ 從這站重做</button>` : ''}</h4>
      ${st.error ? `<pre>${esc('錯誤：' + st.error)}</pre>` : st.output ? (st.agent === 'producer' ? cards(st.output) : `<pre>${esc(st.output)}</pre>`) : '<pre>（尚未產出）</pre>'}</div>`;
  }).join('') + ((run.assets || []).length ? `<div class="out"><h4>🎬 已上傳的成品</h4><div class="assets" style="padding:10px">${$('#assetList').innerHTML}</div></div>` : '');
  el.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => {
    const t = b.closest('.card').querySelector('pre').textContent;
    try { await navigator.clipboard.writeText(t); b.textContent = '已複製 ✔'; } catch { b.textContent = '請手動選取'; }
    setTimeout(() => b.textContent = '複製', 1500);
  });
  el.querySelectorAll('[data-retry]').forEach(b => b.onclick = () => post('/api/retry', { index: +b.dataset.retry }));
}

function renderRun() {
  const run = S?.run;
  const busy = run && ['running', 'waiting'].includes(run.status);
  $('#runBtn').disabled = !!busy;
  $('#retryBtn').hidden = !(run && run.status === 'failed');
  $('#gateBox').hidden = !(run && run.status === 'waiting' && run.waitingFor === 'director');
  $('#assetBox').hidden = !(run && run.status === 'waiting' && run.waitingFor === 'assets');
  renderAssets();
  $('#costBadge').textContent = `費用 $${(run?.cost || 0).toFixed(4)}${S.state.llm === 'mock' ? '（示範）' : ''}`;
  renderOut();
}

async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
  const j = await r.json(); if (!r.ok) { alert(j.error || '失敗'); throw new Error(j.error); } return j;
}

function onEvent(ev) {
  switch (ev.type) {
    case 'snapshot':
      AGENTS = ev.agents; S = { state: ev.state, run: ev.state.run }; renderStudio();
      for (const [id, v] of Object.entries(ev.state.agents)) setAgentUI(id, v.status, v.line);
      $('#tab-log').innerHTML = ''; ev.log.forEach(addLog);
      $('#modeToggle').checked = ev.state.mode === 'director';
      $('#llmBadge').textContent = ev.state.llm === 'live' ? 'Claude 連線模式' : '示範模式（未設定 API Key）';
      $('#llmBadge').className = 'badge ' + (ev.state.llm === 'live' ? 'live' : 'mock');
      renderRun(); break;
    case 'agent': setAgentUI(ev.agent, ev.status, ev.line); break;
    case 'handoff': handoff(ev.from, ev.to); break;
    case 'log': case 'room': addLog(ev); break;
    case 'run': S.run = ev.run; renderRun(); break;
    case 'stage': if (S.run) { S.run.stages[ev.index] = ev.stage; renderOut(); } break;
    case 'cost': if (S.run) { S.run.cost = ev.cost; renderRun(); } break;
    case 'assets': if (S.run) { S.run.assets = ev.assets; renderAssets(); renderOut(); } break;
    case 'mode': $('#modeToggle').checked = ev.mode === 'director'; break;
    case 'chat': break;
  }
}

$('#runBtn').onclick = () => post('/api/run', { brief: $('#brief').value, mode: $('#modeToggle').checked ? 'director' : 'auto' });
$('#retryBtn').onclick = () => post('/api/retry');
$('#approveBtn').onclick = () => { post('/api/approve', { note: $('#gateNote').value }); $('#gateNote').value = ''; };
$('#assetGo').onclick = () => post('/api/approve', {});
$('#fileInput').onchange = async e => {
  for (const f of e.target.files) {
    $('#assetGo').disabled = true; $('#assetGo').textContent = `上傳中：${f.name}…`;
    try {
      const r = await fetch(`/api/upload?run=${encodeURIComponent(S.run.id)}&name=${encodeURIComponent(f.name)}`, { method: 'POST', body: f });
      const j = await r.json(); if (!r.ok) alert(j.error || '上傳失敗');
    } catch (err) { alert('上傳失敗：' + err.message); }
  }
  e.target.value = ''; $('#assetGo').disabled = false; $('#assetGo').textContent = '✔ 已在即夢完成，繼續';
};
$('#modeToggle').onchange = e => post('/api/mode', { mode: e.target.checked ? 'director' : 'auto' });
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  ['log', 'chat', 'out'].forEach(t => $('#tab-' + t).hidden = t !== b.dataset.tab);
});
$('#chatForm').onsubmit = async e => {
  e.preventDefault();
  const msg = $('#chatInput').value.trim(); if (!msg) return;
  $('#chatInput').value = ''; const id = $('#chatAgent').value;
  $('#chatBox').insertAdjacentHTML('beforeend', bubbleMsg(id, msg, true));
  try { const { text } = await post('/api/chat', { agent: id, message: msg }); $('#chatBox').insertAdjacentHTML('beforeend', bubbleMsg(id, text)); }
  catch (err) { $('#chatBox').insertAdjacentHTML('beforeend', `<div class="ev error">${esc(err.message)}</div>`); }
  $('#chatBox').scrollTop = 1e9;
};

const es = new EventSource('/api/events');
es.onmessage = m => onEvent(JSON.parse(m.data));
