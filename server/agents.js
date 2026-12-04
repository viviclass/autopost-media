'use strict';
const fs = require('fs');
const path = require('path');

// 五位員工。skill 檔放在 /skills，更新技能只需要改對應 .md，不用改程式。
const AGENTS = [
  { id: 'analyst',  no: '01', name: '影片拆解師',       en: 'Video Analyst',      model: 'fast', skill: 'analyst.md',  color: '#7dd3fc' },
  { id: 'director', no: '02', name: '小廢片導演',       en: 'Script Director',    model: 'main', skill: 'director.md', color: '#F309C6' },
  { id: 'producer', no: '03', name: 'AI 影片製作師',    en: 'Video Production',   model: 'fast', skill: 'producer.md', color: '#fde047' },
  { id: 'editor',   no: '04', name: '剪輯與封面設計師', en: 'Visual & Editing',   model: 'fast', skill: 'editor.md',   color: '#86efac' },
  { id: 'marketer', no: '05', name: '社群行銷與歸檔師', en: 'Social Marketing',   model: 'main', skill: 'marketer.md', color: '#fdba74' },
];

const SKILLS_DIR = path.join(__dirname, '..', 'skills');

function loadSkill(agent) {
  // 每次讀檔，改技能文件後不用重啟
  const rules = fs.readFileSync(path.join(SKILLS_DIR, 'project-rules.md'), 'utf8');
  const own = fs.readFileSync(path.join(SKILLS_DIR, agent.skill), 'utf8');
  const chars = fs.readFileSync(path.join(SKILLS_DIR, 'characters.md'), 'utf8');
  return `${rules}\n\n---\n\n${chars}\n\n---\n\n你的職位：${agent.name}（${agent.en}）\n\n${own}`;
}

const byId = Object.fromEntries(AGENTS.map(a => [a.id, a]));
module.exports = { AGENTS, byId, loadSkill };
