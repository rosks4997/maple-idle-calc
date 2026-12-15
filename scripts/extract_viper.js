// mapleidleindex.com(비공식, 클라이언트 추출 데이터)에서 바이퍼 스킬/마스터리만 뽑아 docs/viper/ 에 저장.
// usage: node scripts/extract_viper.js
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const BASE = 'https://mapleidleindex.com/calculator/data/';
const OUT = path.join(__dirname, '..', 'docs', 'viper');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

global.window = {};
for (const f of ['skill-data.js', 'skill-names-ko.js', 'skill-descriptions.js']) {
  eval(execFileSync('curl', ['-sf', '-A', UA, BASE + f], { maxBuffer: 64 << 20 }).toString('utf8'));
}
const { MAPLE_SKILL_DATA: D, MAPLE_SKILL_NAMES: N, MAPLE_MASTERY_NAMES: MN, MAPLE_SKILL_DESCRIPTIONS: DESC } = window;
const job = D.jobs.find(j => j.key === 'viper');
const caps = D.enhance.caps; // 차수별 스킬 레벨 상한

// 스킬이 참조하는 하위 스킬/투사체까지 포함
const ids = new Set(job.skills.map(s => s.SkillIndex));
for (const m of job.masteries || []) ids.add(m.SkillIndex);
const queue = [...ids];
while (queue.length) {
  const s = D.skillsById[queue.pop()];
  for (const r of (s && s.refs && s.refs.skillIndices) || []) if (!ids.has(r)) { ids.add(r); queue.push(r); }
}
const skills = Object.fromEntries([...ids].filter(i => D.skillsById[i]).map(i => [i, D.skillsById[i]]));

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'viper-skills.json'), JSON.stringify({
  source: 'https://mapleidleindex.com/skills/ (client ' + D.clientVersion + ')',
  scale: D.scale, enhance: D.enhance, job, skills,
  factorCurves: D.factorCurves,
}, null, 1));

const desc = (id, lv) => DESC.format(id, lv) || DESC.format(String(id), lv) || '';
const md = [`# 바이퍼 스킬 (클라이언트 ${D.clientVersion}, 출처: mapleidleindex.com, 비공식)\n`,
  '수치는 %. Lv1 / 해당 차수 최대 레벨 기준. 원본: viper-skills.json\n'];
for (const s of job.skills) {
  const sk = D.skillsById[s.SkillIndex] || {};
  const cap = caps[s.JobStep] || 1;
  md.push(`\n## [${s.JobStep}차 ${s.HeroSkillType === 'ActiveSkill' ? '액티브' : '패시브'}] ${N[s.SkillIndex] || s.SkillIndex} (${s.SkillIndex})`);
  if (sk.CoolTimeMs) md.push(`- 쿨타임 ${sk.CoolTimeMs / 1000}초${sk.DurationTimeMs > 1 ? `, 지속/시전 ${sk.DurationTimeMs / 1000}초` : ''}${sk.TriggerFlag ? `, ${sk.TriggerFlag}` : ''}`);
  md.push(`- Lv1: ${desc(s.SkillIndex, 1)}`, `- Lv${cap}: ${desc(s.SkillIndex, cap)}`);
}
md.push('\n# 마스터리\n', '| 습득 레벨 | 메인 | 이름 | 대상 스킬 | 설명 |', '|---|---|---|---|---|');
for (const m of job.masteries || []) {
  md.push(`| ${m.RequireCreatureLevel} | ${m.IsMainNode ? 'O' : ''} | ${(MN && MN[m.MasteryIndex]) || N[m.SkillIndex] || m.MasteryIndex} | ${N[m.ParentSkillIndex] || m.ParentSkillIndex || ''} | ${desc(m.SkillIndex, 1).replace(/\|/g, '\\|').replace(/\n/g, ' ')} |`);
}
fs.writeFileSync(path.join(OUT, 'skills.md'), md.join('\n') + '\n');
console.log('skills', job.skills.length, 'masteries', (job.masteries || []).length, 'ids', ids.size);
