import {summarizeLineScores} from './score-summary.js?v=20261206-1';

const KEY='swara-studio-score-journal-v1';
const LONG_TERM_KEY='swara-studio-long-term-scores-v1';
const LONG_TERM_SETTING='swara-studio-long-term-enabled-v1';
export const SCORE_WINDOW_MS=30*24*60*60*1000;
export const LONG_TERM_LIMIT=30;
const escapeHtml=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

function valid(record,now,longTerm=false){
  return record&&Number.isFinite(record.time)&&record.time>0&&(longTerm||record.time>=now-SCORE_WINDOW_MS)&&record.time<=now+60*60*1000&&
    typeof record.id==='string'&&record.id.length<=120&&typeof record.label==='string'&&record.label.length<=100&&
    typeof record.raga==='string'&&record.raga.length<=60&&Number.isInteger(record.base)&&record.base>=0&&record.base<=127&&
    ['Learn','Identify','Recall'].includes(record.mode)&&(!record.tempo||Number.isInteger(record.tempo)&&record.tempo>=25&&record.tempo<=300)&&
    (!record.level||['beginner','intermediate','advanced'].includes(record.level))&&Number.isInteger(record.score)&&record.score>=0&&record.score<=100;
}

function compactRecord(record){
  if(!record||typeof record!=='object')return null;
  const score=Number.isInteger(record.score)?record.score:Array.isArray(record.lineScores)?summarizeLineScores(record.lineScores)?.score:null;
  return {time:record.time,id:record.id,label:record.label,raga:record.raga,base:record.base,mode:record.mode,tempo:record.tempo,level:record.level,score};
}

export function readScoreJournal(now=Date.now()){
  try{
    const stored=JSON.parse(localStorage.getItem(KEY)||'[]');
    if(!Array.isArray(stored))return [];
    const recent=stored.map(compactRecord).filter(record=>valid(record,now));
    if(JSON.stringify(recent)!==JSON.stringify(stored))try{localStorage.setItem(KEY,JSON.stringify(recent));}catch{}
    return recent;
  }catch{return [];}
}

export function recordScore(entry,now=Date.now()){
  const record=compactRecord({...entry,time:now});
  if(!valid(record,now))return false;
  try{
    const all=[...readScoreJournal(now),record];
    localStorage.setItem(KEY,JSON.stringify(all));
    archiveScoreIfEnabled(record,now);
    return true;
  }catch{return false;}
}

export function readLongTermScores(now=Date.now()){
  try{
    const stored=JSON.parse(localStorage.getItem(LONG_TERM_KEY)||'[]');
    if(!Array.isArray(stored))return [];
    const compact=stored.map(compactRecord).filter(record=>valid(record,now,true)).sort((a,b)=>a.time-b.time).slice(-LONG_TERM_LIMIT);
    if(JSON.stringify(compact)!==JSON.stringify(stored))try{localStorage.setItem(LONG_TERM_KEY,JSON.stringify(compact));}catch{}
    return compact;
  }catch{return [];}
}

export function longTermScoresEnabled(){
  try{return localStorage.getItem(LONG_TERM_SETTING)==='true';}catch{return false;}
}

export function archiveScoreIfEnabled(entry,now=Date.now()){
  if(!longTermScoresEnabled())return true;
  const record=compactRecord(entry);
  if(!valid(record,now,true))return false;
  try{
    const current=readLongTermScores(now);
    const key=item=>[item.time,item.id,item.raga,item.base,item.mode].join('|');
    const next=[...current.filter(item=>key(item)!==key(record)),record].sort((a,b)=>a.time-b.time).slice(-LONG_TERM_LIMIT);
    localStorage.setItem(LONG_TERM_KEY,JSON.stringify(next));
    return true;
  }catch{return false;}
}

export function setLongTermScoresEnabled(enabled,recentScores=[],now=Date.now()){
  try{
    if(enabled){
      const old=readLongTermScores(now);
      const byKey=new Map();
      for(const source of [...old,...recentScores]){
        const record=compactRecord(source);
        if(valid(record,now,true))byKey.set([record.time,record.id,record.raga,record.base,record.mode].join('|'),record);
      }
      const next=[...byKey.values()].sort((a,b)=>a.time-b.time).slice(-LONG_TERM_LIMIT);
      localStorage.setItem(LONG_TERM_KEY,JSON.stringify(next));
    }
    localStorage.setItem(LONG_TERM_SETTING,String(enabled));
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
      const context=`${entry.tempo?` · ${escapeHtml(entry.tempo)} BPM`:''}${entry.level?` · ${escapeHtml(entry.level)}`:''}`;
      return `<li><time datetime="${new Date(entry.time).toISOString()}">${new Date(entry.time).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</time><strong>${entry.score}%</strong>${context}</li>`;
    }).join('');
    return `<details class="journal-group"><summary><span class="journal-exercise"><strong>${escapeHtml(last.label)}</strong><small>${escapeHtml(ragaNames[last.raga]||last.raga)} · ${escapeHtml(noteName(last.base))} · ${last.mode}</small></span><span class="journal-trend">${group.length===1?`${last.score}%`:`${first.score}% → ${last.score}%`}<small>${trend} · ${group.length} ${group.length===1?'session':'sessions'}</small></span></summary><ol class="journal-history">${detail}</ol></details>`;
  }).join('')}</div>`;
}
