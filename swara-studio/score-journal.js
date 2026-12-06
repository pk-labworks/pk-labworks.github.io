import {summarizeLineScores} from './score-summary.js?v=20261206-1';

const KEY='swara-studio-score-journal-v1';
export const SCORE_WINDOW_MS=30*24*60*60*1000;
const escapeHtml=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

function valid(record,now){
  return record&&Number.isFinite(record.time)&&record.time>=now-SCORE_WINDOW_MS&&record.time<=now+60*60*1000&&
    typeof record.id==='string'&&record.id.length<=120&&typeof record.label==='string'&&record.label.length<=100&&
    typeof record.raga==='string'&&record.raga.length<=60&&Number.isInteger(record.base)&&record.base>=0&&record.base<=127&&
    ['Learn','Recall'].includes(record.mode)&&(!record.tempo||Number.isInteger(record.tempo)&&record.tempo>=25&&record.tempo<=300)&&
    (!record.level||['beginner','intermediate','advanced'].includes(record.level))&&Array.isArray(record.lineScores)&&record.lineScores.length>0&&record.lineScores.length<=128&&
    record.lineScores.every(score=>Number.isInteger(score)&&score>=0&&score<=100);
}

export function readScoreJournal(now=Date.now()){
  try{
    const stored=JSON.parse(localStorage.getItem(KEY)||'[]');
    if(!Array.isArray(stored))return [];
    const recent=stored.filter(record=>valid(record,now));
    if(recent.length!==stored.length)try{localStorage.setItem(KEY,JSON.stringify(recent));}catch{}
    return recent;
  }catch{return [];}
}

export function recordScore(entry,now=Date.now()){
  const record={...entry,time:now};
  if(!valid(record,now))return false;
  try{
    const all=[...readScoreJournal(now),record];
    localStorage.setItem(KEY,JSON.stringify(all));
    return true;
  }catch{return false;}
}

export function phraseExerciseId({source,savedId,notes,warmupPatterns}){
  if(source==='Sa–Pa–Sa warmup')return `warmup:${Math.max(0,warmupPatterns.findIndex(pattern=>pattern.notes===notes))}`;
  if(savedId)return `saved:${savedId}`;
  let hash=2166136261;
  const normalized=notes.trim().toUpperCase().split(/\r?\n/).map(line=>line.trim().replace(/[ \t]+/g,' ')).join('\n');
  for(const char of normalized)hash=Math.imul(hash^char.charCodeAt(0),16777619);
  return `phrase:${(hash>>>0).toString(36)}`;
}

export function progressJournalMarkup(entries,ragaNames,noteName){
  if(!entries.length)return '<p class="journal-empty">Complete an exercise to start a 30-day score history.</p>';
  const groups=new Map();
  for(const entry of entries){
    const key=[entry.id,entry.raga,entry.base,entry.mode].join('|');
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(entry);
  }
  const ordered=[...groups.values()].map(group=>group.sort((a,b)=>a.time-b.time)).sort((a,b)=>b.at(-1).time-a.at(-1).time);
  return `<div class="journal-groups">${ordered.map(group=>{
    const first=group[0],last=group.at(-1),delta=last.score-first.score;
    const trend=group.length===1?'One result':delta>0?`Up ${delta} points`:delta<0?`Down ${Math.abs(delta)} points`:'No change';
    const detail=group.map(entry=>{
      const lineText=entry.lineScores?.length?` · Lines: ${entry.lineScores.map((score,index)=>`${index+1} ${score}%`).join(', ')}`:'';
      const context=`${entry.tempo?` · ${escapeHtml(entry.tempo)} BPM`:''}${entry.level?` · ${escapeHtml(entry.level)}`:''}`;
      return `<li><time datetime="${new Date(entry.time).toISOString()}">${new Date(entry.time).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</time><strong>${entry.score}%</strong>${context}${lineText}</li>`;
    }).join('');
    return `<details class="journal-group"><summary><span class="journal-exercise"><strong>${escapeHtml(last.label)}</strong><small>${escapeHtml(ragaNames[last.raga]||last.raga)} · ${escapeHtml(noteName(last.base))} · ${last.mode}</small></span><span class="journal-trend">${group.length===1?`${last.score}%`:`${first.score}% → ${last.score}%`}<small>${trend} · ${group.length} ${group.length===1?'session':'sessions'}</small></span></summary><ol class="journal-history">${detail}</ol></details>`;
  }).join('')}</div>`;
}

export function journalEntryFromLineScores(entry){
  const stats=summarizeLineScores(entry.lineScores);
  return stats?{...entry,score:stats.score}:null;
}
