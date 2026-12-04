'use strict';
const { AGENTS, byId, loadSkill } = require('./agents');
const llm = require('./llm');

const clients = new Set();
const log = [];
const chats = {}; // agentId -> messages
let seq = 0;

const state = {
  mode: 'auto',            // auto | director（導演模式：定稿後停下等你批准）
  llm: llm.hasKey() ? 'live' : 'mock',
  run: null,               // {id, brief, status, stages[], cost, waiting}
  agents: Object.fromEntries(AGENTS.map(a => [a.id, { status: 'idle', line: '待命中…' }])),
};

let gate = null; // {resolve}

function emit(type, data = {}) {
  const ev = { id: ++seq, t: Date.now(), type, ...data };
  if (type === 'log' || type === 'room') { log.push(ev); if (log.length > 300) log.shift(); }
  const payload = `data: ${JSON.stringify(ev)}\n\n`;
  for (const res of clients) res.write(payload);
  return ev;
}
const snapshot = () => ({ state, log, agents: AGENTS });

function setAgent(id, status, line) {
  state.agents[id] = { status, line: line ?? state.agents[id].line };
  emit('agent', { agent: id, status, line: state.agents[id].line });
}
const say = (id, line) => setAgent(id, state.agents[id].status, line);
const note = (agent, text, kind = 'info') => emit('log', { agent, text, kind });

async function ask(agentId, prompt, { mock, maxTokens, history } = {}) {
  const a = byId[agentId];
  const r = await llm.complete({
    tier: a.model, system: loadSkill(a), maxTokens,
    messages: [...(history || []), { role: 'user', content: prompt }],
    mockText: mock,
  });
  if (state.run) { state.run.cost += r.cost; emit('cost', { cost: state.run.cost, mock: r.mock }); }
  return r.text;
}

const shorten = (t, n = 28) => { const x = t.replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n) + '…' : x; };

function waitApprove(kind = 'director') {
  state.run.status = 'waiting'; state.run.waitingFor = kind;
  emit('run', { run: state.run });
  return new Promise(resolve => { gate = { resolve }; });
}

const STAGES = [
  { agent: 'analyst',  run: stageAnalyst },
  { agent: 'director', run: stageDirector },
  { agent: 'producer', run: stageProducer },
  { agent: 'editor',   run: stageEditor },
  { agent: 'marketer', run: stageMarketer },
];

async function stageAnalyst(run) {
  say('analyst', '拆解中，我先看結構…');
  return ask('analyst', `使用者想做的主題／參考內容：\n${run.brief}\n\n請做影片拆解報告（精簡，條列）。`,
    { mock: '【示範】結構：開場誇張動作 → 中段反轉 → 結尾崩潰收尾。笑點：AIKO 作怪、KAI 反應過度。建議時長 10 秒。' });
}

async function stageDirector(run) {
  const report = run.stages[0].output;
  say('director', '我來想 3 個梗！');
  const ideas = await ask('director', `拆解報告：\n${report}\n\n請提出 3 個梗（每個一句話，含反轉），不要寫完整劇本。`,
    { mock: '1. 行李超重，AIKO 偷塞零食。\n2. KAI 以為被偷拍，其實是 AIKO 的直播。\n3. 機場秤重器爆表，AIKO 假裝是行李的一部分。' });
  emit('room', { agent: 'director', text: ideas });

  // 編劇室：同事給意見（只 1 輪，控制費用）
  const crit = [];
  for (const id of ['analyst', 'marketer']) {
    const prev = state.agents[id].status;
    setAgent(id, 'talking', '我有意見…');
    const c = await ask(id, `導演提了這些梗：\n${ideas}\n\n用你的專業挑 1 個最好、指出 1 個風險，共 2 句話。`,
      { mock: id === 'analyst' ? '第 3 個最有反轉，但前 3 秒要先看到秤重器。' : '第 1 個最容易讓人留言「我也是」，適合做互動。' , maxTokens: 300 });
    emit('room', { agent: id, text: c });
    crit.push(`${byId[id].name}：${c}`);
    setAgent(id, prev, shorten(c));
  }
  setAgent('director', 'working', '聽完了，我來定稿。');
  return ask('director', `你的 3 個梗：\n${ideas}\n\n同事意見：\n${crit.join('\n')}\n\n請選定一個並寫出完整影片提示詞：角色與造型、首幀、分段提示詞、英文對白、運鏡、搞笑音效、前 3 秒 Hook。` +
    (run.note ? `\n\n使用者補充：${run.note}` : ''),
    { maxTokens: 2000, mock: '【示範定稿】選第 3 個。\n首幀：機場秤重器爆表，AIKO（女神變身版）假裝是行李。\n段 1（5s）：KAI: "Why is the bag… breathing?" 音效：嘟嘟警報。\n段 2（5s）：AIKO 睜眼 "Surprise!" 音效：彈簧聲。\nHook：前 3 秒警報閃爍＋KAI 崩潰臉。' });
}

async function stageProducer(run) {
  say('producer', '算一下要幾段、多少點數。');
  return ask('producer', `導演定稿：\n${run.stages[1].output}\n\n請整理成生成計畫（首幀圖提示詞、各段影片提示詞、尾幀承接、預估點數）。`,
    { maxTokens: 2000, mock: '【首幀圖提示詞】\n機場秤重器爆表紅燈閃爍，AIKO（女神變身版，紅色洋裝）假裝是行李趴在秤上，KAI 崩潰捧臉。極度 Q 版 3D 公仔質感，9:16。\n【段1 影片提示詞】\n（約 5 秒）鏡頭推近秤重器，警報閃爍。KAI: "Why is the bag… breathing?" 音效：嘟嘟警報。\n【段2 影片提示詞】\n以上一段尾幀作為首幀。（約 5 秒）AIKO 睜眼 "Surprise!"。音效：彈簧聲。\n【生成順序與注意】\n先生首幀圖，再依序生成段 1、段 2。【示範內容】' });
}

async function stageEditor(run) {
  say('editor', '封面我來！中英文兩版。');
  return ask('editor', `導演定稿：\n${run.stages[1].output}\n\n請產出剪輯規格與封面規格（中文版標題＝FB，英文版標題＝IG，同一構圖）。`,
    { mock: '【示範】剪輯：段 1→段 2 硬切，警報音效疊在 0:00。封面：同一底圖。FB 標題「行李超重？！」IG 標題 "BAG TOO HEAVY?!"。' });
}

async function stageMarketer(run) {
  say('marketer', '文案和歸檔交給我。');
  return ask('marketer', `導演定稿：\n${run.stages[1].output}\n\n請產出：FB 中文文案、IG 英文文案、留言回覆範本、私訊範本、學員版提示詞、Notion 歸檔欄位。`,
    { maxTokens: 2000, mock: '【示範】FB：老公的表情我可以笑一年😂 …\nIG: When your wife IS the extra baggage 😂 …\n留言回覆、私訊、學員版提示詞、Notion 欄位：（示範）' });
}

async function execute(run, from = 0) {
  state.run = run; run.status = 'running';
  emit('run', { run });
  for (let i = from; i < STAGES.length; i++) {
    const { agent, run: fn } = STAGES[i];
    const st = run.stages[i];
    st.status = 'working'; setAgent(agent, 'working');
    note(agent, `${byId[agent].name} 開始工作`);
    try {
      st.output = await fn(run);
      st.status = 'done';
      note(agent, `${byId[agent].name} 完成`, 'ok');
    } catch (e) {
      st.status = 'failed'; st.error = e.message;
      setAgent(agent, 'error', '出錯了…等你重做');
      note(agent, `失敗：${e.message}`, 'error');
      run.status = 'failed'; run.failedAt = i;
      emit('run', { run });
      return;
    }
    emit('stage', { index: i, stage: st });
    if (agent === 'director' && state.mode === 'director') {
      setAgent(agent, 'waiting', '請導演（你）審核！');
      note(agent, '導演模式：等你批准定稿才會繼續', 'wait');
      await waitApprove('director');
      run.status = 'running'; delete run.waitingFor; emit('run', { run });
    }
    if (agent === 'producer') {
      setAgent(agent, 'waiting', '請到即夢生成，完成後回來！');
      note(agent, '手動站：請把提示詞貼到即夢生成，傳回成品後按「繼續」', 'wait');
      await waitApprove('assets');
      run.status = 'running'; delete run.waitingFor; emit('run', { run });
    }
    const next = STAGES[i + 1];
    if (next) {
      setAgent(agent, 'handoff', `交給${byId[next.agent].name}`);
      emit('handoff', { from: agent, to: next.agent });
      await new Promise(r => setTimeout(r, 1300));
    }
    setAgent(agent, 'done', '我的部分完成了 ✔');
  }
  run.status = 'done'; emit('run', { run });
  note('marketer', '全部完成', 'ok');
}

function start(brief, mode) {
  if (state.run && ['running', 'waiting'].includes(state.run.status)) throw new Error('已有任務進行中');
  if (mode) state.mode = mode;
  for (const a of AGENTS) setAgent(a.id, 'idle', '待命中…');
  const run = { id: 'run_' + Date.now(), brief, status: 'running', cost: 0, note: '',
    assets: [], stages: AGENTS.map(a => ({ agent: a.id, status: 'todo', output: '' })) };
  execute(run).catch(e => note(null, e.message, 'error'));
  return run;
}

function addAsset(runId, asset) {
  const run = state.run;
  if (!run || run.id !== runId) throw new Error('找不到對應的任務');
  run.assets.push(asset); emit('assets', { assets: run.assets });
}

function approve(noteText) {
  if (!gate) throw new Error('目前沒有等待批准的任務');
  if (noteText && state.run) state.run.note = noteText;
  const g = gate; gate = null; g.resolve();
}

// 只重做失敗（或指定）的那一站，不用整支重來
function retry(index) {
  const run = state.run;
  if (!run || run.status === 'running' || run.status === 'waiting') throw new Error('目前無法重做');
  const i = index ?? run.failedAt;
  if (i == null) throw new Error('沒有可重做的站');
  for (let j = i; j < run.stages.length; j++) { run.stages[j].status = 'todo'; run.stages[j].output = ''; delete run.stages[j].error; }
  delete run.failedAt;
  execute(run, i).catch(e => note(null, e.message, 'error'));
}

async function chat(agentId, message) {
  const a = byId[agentId];
  if (!a) throw new Error('找不到員工');
  const hist = (chats[agentId] ||= []);
  const ctx = state.run
    ? `\n\n【目前任務】主題：${state.run.brief}\n` + state.run.stages.filter(s => s.output).map(s => `${byId[s.agent].name}的成果：\n${s.output}`).join('\n\n')
    : '';
  setAgent(agentId, 'talking', '嗯…讓我想想');
  try {
    const text = await ask(agentId, message + ctx, {
      history: hist.slice(-10), maxTokens: 700,
      mock: `（示範模式）我是${a.name}。收到你說的「${shorten(message, 20)}」。接上 API Key 後我會用真正的判斷回答你。`,
    });
    hist.push({ role: 'user', content: message }, { role: 'assistant', content: text });
    setAgent(agentId, 'idle', shorten(text));
    emit('chat', { agent: agentId, text });
    return text;
  } catch (e) {
    setAgent(agentId, 'error', '我卡住了');
    throw e;
  }
}

function setMode(m) { if (!['auto', 'director'].includes(m)) throw new Error('mode 錯誤'); state.mode = m; emit('mode', { mode: m }); }

module.exports = { addAsset, clients, snapshot, start, approve, retry, chat, setMode, state };
