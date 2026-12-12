import {scorePhraseLine} from './session.js?v=20261212-2';
import {bestLineAttempts,summarizeLineScores,lineScoreSummaryMarkup} from './score-summary.js?v=20261206-1';
import {noteCircleDetailsMarkup,summaryCircleDetail} from './feedback-circles.js?v=20261212-2';

const noteLabel=note=>note.variant;

export function scorePatternLine(samples,beats,beatSeconds,base,notes,tolerance,codeForNote){
  const byCode=new Map(notes.map((note,index)=>[codeForNote(note),index]));
  let current=-1;
  const indices=beats.map(item=>{
    if(!item.hold)current=byCode.get(item.code)??-1;
    if(current<0)throw new Error(`A note in the pattern is not part of this raga: ${item.code}.`);
    return current;
  });
  return scorePhraseLine(samples,indices,beatSeconds,base,notes,tolerance);
}

export const shouldRetryPatternLine=(score,attempt)=>score<60&&attempt<3;

export function lineFeedbackMarkup(lineIndex,attempt,result,notes,{singlePass=false,lastLine=false,groupLabel=''}={}){
  const weak=result.details.map((item,position)=>({item,position})).filter(({item})=>item.score<60).map(({item,position})=>`${groupLabel?`note ${position+1} `:''}${noteLabel(notes[item.index])} (${item.score}%)`);
  const advance=groupLabel?'Continue to the next group.':lastLine?'See your pattern score.':'Continue to the next line.';
  const next=singlePass
    ?result.score<60?`${advance} You can practice this pattern with Listen and Sing.`:advance
    :shouldRetryPatternLine(result.score,attempt)
    ?`Listen and sing this ${groupLabel?'group':'line'} again · try ${attempt+1} of 3.`
    :result.score<60?`${advance} Revisit this one after the pattern.`:advance;
  return `<strong>Line ${lineIndex+1}${groupLabel?` · ${groupLabel}`:''}: ${result.score}%</strong><span>${singlePass?'Sing':`Try ${attempt} of 3`}</span><p>${weak.length?`Below 60%: ${weak.join(', ')}. `:''}${next}</p>${noteCircleDetailsMarkup(result.details,(item,position)=>`Note ${position+1} · ${noteLabel(notes[item.index])}`,{open:true})}`;
}

export function patternSummaryMarkup(results,notes,tolerance,{singlePass=false,linePlaybackMarkup=null}={}){
  if(!results.length||results.some(line=>!line.attempts.length)){
    return '<h2>Practice complete</h2><p>Allow microphone access to see a score and note guidance next time.</p>';
  }
  const best=bestLineAttempts(results);
  const scores=best.map(line=>line.score),score=summarizeLineScores(scores).score;
  const weakLines=best.map((line,index)=>line.score<60?index+1:null).filter(Boolean);
  const weakNotes=[...new Set(best.flatMap(line=>line.details.filter(item=>item.score<60).map(item=>noteLabel(notes[item.index]))))];
  const guidance=weakLines.length
    ?`Practice ${weakLines.length===1?'line':'lines'} ${weakLines.join(', ')} again${weakNotes.length?`, especially ${weakNotes.join(', ')}`:''}.`
    :'All lines reached 60%. Keep practicing at a comfortable tempo.';
  const summaryCircles=noteCircleDetailsMarkup(best.map(line=>summaryCircleDetail(line.details,line.score)),(_,index)=>`Line ${index+1}`,{title:'Line note circles',open:true});
  return `<h2>Pattern score: ${score}%</h2><p>${singlePass?'One attempt':'Best attempt'} on each line · pitch within ±${tolerance} cents.</p>${lineScoreSummaryMarkup(scores)}${summaryCircles}<div class="session-result-lines">${best.map((line,index)=>{
    const weak=line.details.map((item,position)=>({item,position})).filter(({item})=>item.score<60);
    return `<div class="session-result-line"><div class="session-result-heading"><strong>Line ${index+1}: ${line.score}%</strong><span>${results[index].attempts.length} ${results[index].attempts.length===1?'attempt':'attempts'}${weak.length?` · ${weak.length} ${weak.length===1?'note needs':'notes need'} practice`:' · Well done'}</span></div>${weak.length?`<ul class="session-note-reasons">${weak.map(({item,position})=>`<li><span>Beat ${position+1} · ${noteLabel(notes[item.index])} · ${item.score}%</span><span>${item.reason}</span></li>`).join('')}</ul>`:''}${linePlaybackMarkup?.(index)||''}${noteCircleDetailsMarkup(line.details,(item,position)=>`Beat ${position+1} · ${noteLabel(notes[item.index])}`)}</div>`;
  }).join('')}</div><p class="session-guidance">${guidance}</p>`;
}
