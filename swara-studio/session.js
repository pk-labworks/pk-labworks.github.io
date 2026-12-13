import {RAGAS,phraseSwaras,swaraDisplay,midiHz,centsBetween,median} from './music.js?v=20261211-9';
import {detectLivePitch} from './swara-live-core.js?v=20261211-5';
import {liveReadoutMarkup,clearLiveReadout,showLiveReadout} from './live-readout.js?v=20261211-5';
import {selectionFields,SHRUTHIS} from './selection.js?v=20261211-2';
import {feedbackPauseSeconds} from './tempo-guide.js?v=20261127-8';
import {noteWindows,setPitchCircleNote} from './pitch-circle.js?v=20261211-2';
import {playbackButtons,attachFeedbackPlayback,linePlaybackSegments} from './feedback-playback.js?v=20261211-8';
import {noteCircleDetailsMarkup,summaryCircleDetail} from './feedback-circles.js?v=20261212-2';
import {createLineRecordings} from './line-recordings.js?v=20261211-8';
import {bestLineAttempts,summarizeLineScores,lineScoreSummaryMarkup} from './score-summary.js?v=20261206-1';
import {recordScore,saveLongTermScore,phraseExerciseId} from './score-journal.js?v=20261206-3';
import {highlightOctaveDots,setOctaveText} from './octave-notation.js?v=20261211-5';
import {createRecallStart} from './recall-start.js?v=20261213-1';

const STORAGE_KEY='swara-studio-custom-session-v1';
const SAVED_KEY='swara-studio-saved-exercises-v1';
const MAX_BEATS=128;
const MAX_SAVED=25;
const PASSING_LINE_SCORE=60;
const WARMUP_TITLE='Sa–Pa–Sa warmup';
const WARMUP_PATTERNS=[
  {shortLabel:'Sa–Pa–Sa',label:'Sa · Pa · Sa',notes:'S P S'},
  {shortLabel:'Ṡa',label:'Sa · Sa · Pa · Ṡa · Pa · Sa · P̣a · Sa',notes:"S S P S' P S P_ S"},
  {shortLabel:'Ṗa',label:'Sa · Sa · Pa · Ṡa · Ṗa · Ṡa · Pa · Sa · P̣a · Sa',notes:"S S P S' P' S' P S P_ S"}
];
const digit=letter=>({'₁':'1','₂':'2','₃':'3'})[letter]||letter;
const sequenceTokens=text=>text.replace(/(lower|upper|higher)\s+sa/gi,(_,register)=>`${register}Sa`).replace(/[₁₂₃]/g,digit).split(/[\s,;|]+/).filter(Boolean);

export function parseSwaraSequence(text,raga){
  const notes=phraseSwaras(raga);
  const tokens=sequenceTokens(text);
  if(!tokens.length)throw new Error('Enter at least one swara.');
  if(tokens.length>MAX_BEATS)throw new Error(`Use ${MAX_BEATS} swaras or fewer in one session.`);
  const sequence=tokens.map((raw,position)=>{
    if(raw==='~'){
      if(position===0)throw new Error('A hold (~) needs a swara before it.');
      return null;
    }
    const token=raw.toUpperCase().replace(/[’‘]/g,"'");
    if(/^(HIGHERSA|S''|SA'')$/.test(token))return notes.findIndex(note=>note.offset===24);
    if(/^(LOWERSA|S_|SA_)$/.test(token))return notes.findIndex(note=>note.offset===-12);
    if(/^(UPPERSA|S['^+.]|SA['^+.])$/.test(token))return notes.findIndex(note=>note.offset===12);
    if(token==='S'||token==='SA')return notes.findIndex(note=>note.offset===0);
    const match=token.match(/^(R|RI|G|GA|M|MA|P|PA|D|DA|N|NI)([123])?([_'])?$/);
    if(!match)throw new Error(`“${raw}” at position ${position+1} is not a swara. Use the swaras shown below.`);
    const letter=match[1][0],variant=match[2],register=match[3]==='_'?'lower':match[3]==="'"?'upper':'middle';
    const index=notes.findIndex(note=>note.register===register&&note.variant[0]===letter&&(!variant||note.variant.slice(1).replace(/[₁₂₃]/g,digit)===variant));
    if(index<0)throw new Error(`“${raw}” is not in ${raga.name}. Choose swaras shown below.`);
    return index;
  });
  sequence.forEach((index,position)=>{if(index===null)sequence[position]=sequence[position-1];});
  return sequence;
}

export function scorePhraseLine(samples,indices,beat,base,notes,tolerance){
  const onset=Math.min(.12,beat*.18);
  const details=indices.map((index,position)=>{
    const voiced=samples.filter(sample=>sample.hz&&sample.t>=position*beat+onset&&sample.t<(position+1)*beat);
    const target=midiHz(base+notes[index].offset);
    const deviations=voiced.map(sample=>centsBetween(sample.hz,target));
    const accurate=deviations.filter(cents=>Math.abs(cents)<=tolerance).length;
    const sharp=deviations.filter(cents=>cents>tolerance),flat=deviations.filter(cents=>cents< -tolerance);
    const coverage=Math.min(1,voiced.length/Math.max(2,(beat-onset)*8));
    const pitchIssue=sharp.length&&flat.length&&Math.min(sharp.length,flat.length)>=Math.max(1,Math.ceil(deviations.length*.25))
      ?'Moved sharp and flat'
      :sharp.length>flat.length?`About ${Math.round(median(sharp))} cents sharp`
      :flat.length>sharp.length?`About ${Math.round(-median(flat))} cents flat`:'';
    const reason=voiced.length?[pitchIssue,coverage<.75?'Not held through the beat':''].filter(Boolean).join('; ')||'In tune':'Not heard';
    return {index,score:voiced.length?Math.round(100*accurate/voiced.length*coverage):0,detected:voiced.length>0,reason,pitchBalance:{correct:accurate,sharp:sharp.length,flat:flat.length,coverage}};
  });
  const average=Math.round(details.reduce((sum,note)=>sum+note.score,0)/details.length);
  const score=details.some(note=>note.score<PASSING_LINE_SCORE)?Math.min(average,PASSING_LINE_SCORE-1):average;
  return {score,details};
}

export function saveExerciseRecord(exercises,record){
  const index=exercises.findIndex(exercise=>exercise.id===record.id);
  if(index<0&&exercises.length>=MAX_SAVED)throw new Error('You can save up to 25 exercises. Delete one to make room.');
  const next=[...exercises];
  if(index<0)next.push(record);else next[index]=record;
  return next;
}

export const shouldRepeatLine=(score,attempt)=>score<PASSING_LINE_SCORE&&attempt<3;

export function createPracticeSession({sound,getSettings,onSelection}){
  const host=document.getElementById('session-view');
  const recallStartCue=createRecallStart();
  const defaults=()=>({base:getSettings().base,raga:getSettings().raga,tempo:25,notes:'',name:'',savedId:null,source:''});
  let savedExercises=[];
  try{
    const stored=JSON.parse(localStorage.getItem(SAVED_KEY)||'[]');
    if(Array.isArray(stored))savedExercises=stored.filter(item=>item&&typeof item.id==='string'&&typeof item.name==='string'&&item.name.length<=60&&SHRUTHIS.includes(item.base)&&RAGAS[item.raga]&&Number.isInteger(item.tempo)&&item.tempo>=25&&item.tempo<=300&&typeof item.notes==='string'&&item.notes.length<=8192).slice(0,MAX_SAVED);
  }catch{}
  let state=defaults(),builderState=null;
  try{
    const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');
    if(saved&&SHRUTHIS.includes(saved.base)&&RAGAS[saved.raga]&&Number.isInteger(saved.tempo)&&saved.tempo>=25&&saved.tempo<=300&&typeof saved.notes==='string'&&saved.notes.length<=8192){state={...defaults(),...saved,base:getSettings().base,raga:getSettings().raga};delete state.sound;}
  }catch{}
  if(!savedExercises.some(exercise=>exercise.id===state.savedId))state.savedId=null;
  let running=false,runId=0,frame=0,micController=null,micActive=false,micBuffer=null,lastMicFrame=0,previousMidi=null,lastVoiceAt=0,feedbackStop=null,livePhase='idle';
  const lineRecordings=createLineRecordings(sound);
  const $=id=>host.querySelector(`#${id}`);
  const save=()=>{if(state.source===WARMUP_TITLE)return;try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}catch{}};
  const setError=message=>{$('session-error').textContent=message;$('session-error').hidden=false;};
  const swaraLabel=note=>swaraDisplay(note);
  const code=note=>note.offset===12?"S'":note.offset===24?"S''":note.variant.replace(/[₁₂₃]/g,digit)+(note.register==='lower'?'_':note.register==='upper'?"'":'');

  function render(){
    if(running)stop();
    else{feedbackStop?.();feedbackStop=null;lineRecordings.clear();}
    host.dataset.preset=String(state.source===WARMUP_TITLE);
    host.innerHTML=`<div class="session-heading"><p class="eyebrow">${state.source===WARMUP_TITLE?'STEP 02 / WARMUP':'LEARNING PATH · 08'}</p><h1>${state.source===WARMUP_TITLE?WARMUP_TITLE:'Build your own phrases.'}</h1><p id="session-source" class="session-source" hidden></p></div>
      <div class="session-builder">${state.source===WARMUP_TITLE?`<div class="warmup-patterns" role="group" aria-label="Warmup pattern">${WARMUP_PATTERNS.map((pattern,index)=>`<button type="button" data-warmup-pattern="${index}" aria-label="${String(index+1).padStart(2,'0')} ${pattern.label}" title="${pattern.label}" aria-pressed="${state.notes===pattern.notes}"><span>${String(index+1).padStart(2,'0')}</span><strong>${pattern.shortLabel}</strong></button>`).join('')}</div>`:''}<div class="saved-exercises"><div class="saved-exercises-heading"><strong>Saved exercises</strong><span id="session-saved-count">0 / 25</span></div><div class="saved-exercises-controls"><select id="session-saved" aria-label="Choose a saved exercise"><option value="">Choose a saved exercise…</option></select><button id="session-new" class="secondary-button" type="button">New</button><button id="session-delete" class="secondary-button" type="button" disabled>Delete</button></div><p>Choose an exercise to load its notes, raga, shruthi, and tempo.</p></div><div class="session-fields">
        ${selectionFields('session',state)}
        <label>Tempo (BPM)<input id="session-tempo" type="number" min="25" max="300" step="1" inputmode="numeric"></label>
      </div><label class="session-notes-label" for="session-notes">Swaras</label>
      <textarea id="session-notes" rows="3" spellcheck="false" placeholder="P_ D2_ S R2 G3 P&#10;S' R2' G3' P' G3' R2'"></textarea>
      <p class="session-octave-cue">P̣a: P_ · Ṡa: S' · S̈a: S''</p>
      <div id="session-swatches" class="session-swatches" aria-label="Add a swara"></div>
      <div class="session-save-row"><label for="session-name">Exercise name<input id="session-name" type="text" maxlength="60" placeholder="e.g., Mohanam ascent"></label><button id="session-save" class="secondary-button" type="button">Save exercise</button></div>
      <p id="session-error" class="session-error" role="alert" hidden></p>
      <div class="session-actions"><button id="session-play" class="primary-button" type="button">Learn</button><button id="session-identify" class="secondary-button" type="button" ${state.source===WARMUP_TITLE?'hidden':''}>Identify a line</button><button id="session-just-sing" class="secondary-button" type="button">${state.source===WARMUP_TITLE?'Recall':'Recall all'}</button><button id="session-recall-line" class="secondary-button" type="button" ${state.source===WARMUP_TITLE?'hidden':''}>Recall one line</button><button id="session-recall-start" class="primary-button" type="button" hidden>Start</button><button id="session-stop" class="secondary-button" type="button" disabled>Stop</button><label class="session-mic-label"><input id="session-mic" type="checkbox"> Show note</label></div>
      <p id="session-status" class="session-status" role="status">Learn: hear and sing each line. Identify: hear a line and choose it. Recall: press Start when ready, then sing at the set tempo.</p>
      <div id="session-stage" class="session-stage"><div class="session-stage-top"><span class="label">CURRENT SWARA</span><span id="session-count">—</span></div><strong id="session-current">—</strong>${liveReadoutMarkup('session')}<div id="session-line-feedback" class="pattern-line-feedback" role="status" aria-live="polite" hidden></div><div id="session-sequence" class="session-sequence"></div><div class="session-progress"><i id="session-progress-fill"></i></div></div><div id="session-results" class="session-results" hidden></div></div>`;
    $('session-base').value=String(state.base);$('session-raga').value=state.raga;$('session-tempo').value=String(state.tempo);$('session-notes').value=state.notes;$('session-name').value=state.name||'';
    $('session-base').onchange=()=>{state.base=Number($('session-base').value);save();refreshPreview();onSelection?.({base:state.base,raga:state.raga});};
    $('session-raga').onchange=()=>{state.raga=$('session-raga').value;save();renderSwatches();refreshPreview();onSelection?.({base:state.base,raga:state.raga});};
    $('session-tempo').oninput=()=>{state.tempo=Number($('session-tempo').value);save();refreshPreview();};
    $('session-notes').oninput=()=>{state.notes=$('session-notes').value;state.source='';$('session-source').hidden=true;save();refreshPreview();};
    $('session-name').oninput=()=>{state.name=$('session-name').value;save();};
    $('session-swatches').onclick=event=>{const button=event.target.closest('[data-code]');if(!button)return;const input=$('session-notes');const prefix=input.value;input.value=prefix?`${prefix}${prefix.endsWith('\n')?'':' '}${button.dataset.code}`:button.dataset.code;state.notes=input.value;state.source='';$('session-source').hidden=true;save();refreshPreview();input.focus();};
    $('session-play').onclick=()=>start();
    $('session-just-sing').onclick=()=>start({justSing:true});
    $('session-identify').onclick=()=>startIdentify();
    $('session-recall-line').onclick=()=>start({justSing:true,oneLine:true});
    $('session-stop').onclick=()=>stop('Stopped.');
    $('session-mic').onchange=()=>{host.querySelector('.line-live-readout').hidden=livePhase!=='sing'||!$('session-mic').checked;};
    $('session-saved').onchange=()=>{if($('session-saved').value)loadSavedExercise($('session-saved').value);};
    $('session-new').onclick=newExercise;
    $('session-delete').onclick=deleteSavedExercise;
    $('session-save').onclick=saveCurrentExercise;
    host.querySelectorAll('[data-warmup-pattern]').forEach(button=>button.onclick=()=>{
      const pattern=WARMUP_PATTERNS[Number(button.dataset.warmupPattern)];
      if(!pattern||state.notes===pattern.notes)return;
      stop();state.notes=pattern.notes;render();
    });
    renderSavedExercises();renderSwatches();refreshPreview();highlightOctaveDots(host);
    if(state.source&&state.source!==WARMUP_TITLE){$('session-source').textContent=state.source;$('session-source').hidden=false;}
  }
  function renderSavedExercises(){
    const select=$('session-saved');
    select.replaceChildren(new Option('Choose a saved exercise…',''),...[...savedExercises].reverse().map(exercise=>new Option(exercise.name,exercise.id)));
    select.value=state.savedId||'';
    $('session-saved-count').textContent=`${savedExercises.length} / ${MAX_SAVED}`;
    $('session-save').textContent=state.savedId?'Save changes':'Save exercise';
    $('session-delete').disabled=!state.savedId;
  }
  function saveCurrentExercise(){
    try{
      readLines();
      const existing=savedExercises.find(exercise=>exercise.id===state.savedId);
      const name=($('session-name').value.trim()||existing?.name||`Exercise ${savedExercises.length+1}`).slice(0,60);
      const id=existing?.id||(globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`);
      const record={id,name,base:state.base,raga:state.raga,tempo:state.tempo,notes:state.notes,updatedAt:Date.now()};
      const next=saveExerciseRecord(savedExercises,record);
      localStorage.setItem(SAVED_KEY,JSON.stringify(next));
      savedExercises=next;state.name=name;state.savedId=id;state.source='';save();
      $('session-name').value=name;$('session-source').hidden=true;$('session-error').hidden=true;
      renderSavedExercises();$('session-status').textContent=`Saved “${name}”. Choose it from Saved exercises any time.`;
    }catch(error){setError(error.name==='QuotaExceededError'?'Device storage is full. Free up space before saving another exercise.':error.message||'The exercise could not be saved.');}
  }
  function loadSavedExercise(id){
    if(running)return;
    const exercise=savedExercises.find(item=>item.id===id);
    if(!exercise)return;
    state={...state,...exercise,savedId:id,source:''};save();render();
    onSelection?.({base:state.base,raga:state.raga});
  }
  function newExercise(){
    if(running)return;
    state={...state,tempo:25,name:'',notes:'',savedId:null,source:''};save();render();$('session-notes').focus();
  }
  function deleteSavedExercise(){
    const exercise=savedExercises.find(item=>item.id===state.savedId);
    if(!exercise||!window.confirm(`Delete “${exercise.name}” from this device?`))return;
    try{
      const next=savedExercises.filter(item=>item.id!==exercise.id);
      localStorage.setItem(SAVED_KEY,JSON.stringify(next));
      savedExercises=next;state.savedId=null;save();renderSavedExercises();
      $('session-status').textContent=`Deleted “${exercise.name}”. The notes remain in the editor until you start a new exercise.`;
    }catch{setError('The exercise could not be deleted from this device.');}
  }
  function renderSwatches(){
    const notes=phraseSwaras(RAGAS[state.raga]);
    $('session-swatches').innerHTML=notes.map(note=>`<button type="button" data-code="${code(note)}" aria-label="Add ${swaraLabel(note)}">${swaraDisplay(note,{short:true})}</button>`).join('');
    highlightOctaveDots($('session-swatches'));
  }
  function readLines(){
    if(!Number.isInteger(state.tempo)||state.tempo<25||state.tempo>300)throw new Error('Choose a tempo from 25 to 300 BPM.');
    const rows=state.notes.split(/\r?\n/).map(row=>row.trim()).filter(Boolean);
    if(!rows.length)throw new Error('Enter at least one line of swaras.');
    const lines=rows.map(row=>({indices:parseSwaraSequence(row,RAGAS[state.raga]),tokens:sequenceTokens(row)}));
    if(lines.reduce((count,line)=>count+line.indices.length,0)>MAX_BEATS)throw new Error(`Use ${MAX_BEATS} beats or fewer in one session.`);
    return lines;
  }
  function refreshPreview(){
    if(!running){$('session-stage').hidden=false;$('session-current').textContent='—';$('session-progress-fill').style.width='0';clearLiveReadout(host,'session');previousMidi=null;$('session-status').textContent='Learn: hear and sing each line. Identify: hear a line and choose it. Recall: press Start when ready, then sing at the set tempo.';$('session-line-feedback').hidden=true;$('session-results').hidden=true;}
    try{
      const lines=readLines(),notes=phraseSwaras(RAGAS[state.raga]);
      $('session-error').hidden=true;
      $('session-sequence').innerHTML=lines.map((line,lineIndex)=>`<div class="session-score-line" data-score-line="${lineIndex}"><b>Line ${lineIndex+1}</b>${line.indices.map((i,n)=>`<span data-line="${lineIndex}" data-beat="${n}">${line.tokens[n]==='~'?'Hold '+swaraLabel(notes[i]):swaraLabel(notes[i])}</span>`).join('')}</div>`).join('');
      highlightOctaveDots($('session-sequence'));
      const beats=lines.reduce((sum,line)=>sum+line.indices.length,0);
      $('session-count').textContent=`${lines.length} line${lines.length===1?'':'s'} · ${beats} beats each way`;
    }catch(error){
      $('session-sequence').innerHTML='';$('session-count').textContent='—';
      if(state.notes.trim()){$('session-error').textContent=error.message;$('session-error').hidden=false;}
      else $('session-error').hidden=true;
    }
  }
  function showLineWindow(lineIndex){
    host.querySelectorAll('.session-score-line').forEach(row=>{
      const index=Number(row.dataset.scoreLine);
      row.hidden=Math.abs(index-lineIndex)>1;
      row.classList.toggle('active-line',index===lineIndex);
    });
  }
  function stop(message='',preserveRecordings=false){
    runId++;running=false;recallStartCue.cancel();livePhase='idle';host.classList.remove('session-practicing','session-identifying','learn-mode');cancelAnimationFrame(frame);frame=0;micController?.abort();micController=null;
    feedbackStop?.();feedbackStop=null;sound.finishRecording();
    if(!preserveRecordings)lineRecordings.clear();
    if(micActive){sound.releaseMic();micActive=false;micBuffer=null;}
    sound.stopNotes();
    host.querySelectorAll('.session-score-line').forEach(row=>{row.hidden=false;row.classList.remove('active-line');});
    clearLiveReadout(host,'session');previousMidi=null;
    const readout=host.querySelector('.line-live-readout');if(readout)readout.hidden=true;
    const play=$('session-play'),halt=$('session-stop');
    if(play){play.disabled=false;$('session-identify').disabled=false;$('session-just-sing').disabled=false;$('session-recall-line').disabled=false;halt.disabled=true;for(const id of ['session-base','session-raga','session-tempo','session-notes','session-name','session-mic','session-saved','session-new','session-save'])$(id).disabled=false;$('session-delete').disabled=!state.savedId;}
    if(message&&$('session-status'))$('session-status').textContent=message;
  }
  async function waitUntil(time,token){
    const deadline=performance.now()+Math.max(0,time-sound.ctx.currentTime)*1000+3000;
    while(sound.ctx.currentTime<time){
      if(token!==runId)throw new DOMException('Stopped','AbortError');
      if(performance.now()>deadline)throw new Error('Audio playback paused. Start the session again.');
      await new Promise(resolve=>setTimeout(resolve,16));
    }
    if(token!==runId)throw new DOMException('Stopped','AbortError');
  }
  function scheduleLine(line,notes,beat,startAt){
    const segments=[];
    line.indices.forEach((index,beatIndex)=>{
      if(line.tokens[beatIndex]==='~'&&segments.length)segments.at(-1).beats++;
      else segments.push({midi:state.base+notes[index].offset,beatIndex,beats:1});
    });
    segments.forEach(({midi,beatIndex,beats})=>sound.scheduleReference(midi,startAt+beatIndex*beat,beats*beat));
  }
  function playRequestedLine(line,notes,beat,start=sound.ctx.currentTime+.05){
    scheduleLine(line,notes,beat,start);
    return line.indices.length*beat+.05;
  }
  async function startIdentify(){
    let lines;
    try{lines=readLines();}catch(error){setError(error.message);return;}
    const distinct=[...new Map(lines.map((line,index)=>[line.indices.map((note,beat)=>`${note}:${line.tokens[beat]==='~'}`).join(','),{line,index}])).values()];
    if(distinct.length<2){setError('Enter at least two different lines to use Identify.');return;}
    stop();refreshPreview();const token=++runId;
    $('session-error').hidden=true;$('session-stage').hidden=false;$('session-results').hidden=true;$('session-results').innerHTML='';$('session-line-feedback').hidden=true;
    for(const id of ['session-play','session-identify','session-just-sing','session-recall-line','session-base','session-raga','session-tempo','session-notes','session-name','session-mic','session-saved','session-new','session-save','session-delete'])$(id).disabled=true;
    $('session-stop').disabled=false;
    const notes=phraseSwaras(RAGAS[state.raga]),beat=60/state.tempo;
    const asked=distinct[Math.floor(Math.random()*distinct.length)];
    try{
      await sound.unlock();if(token!==runId)return;
      running=true;host.classList.add('session-practicing','session-identifying');
      $('session-current').textContent='?';$('session-count').textContent='Listen to one line';
      $('session-status').textContent='Listen, then choose the line you heard.';
      $('session-sequence').innerHTML='';
      const startAt=sound.ctx.currentTime+.1;
      scheduleLine(asked.line,notes,beat,startAt);
      sound.scheduleClickTrack(startAt,beat,asked.line.indices.length,0);
      await waitUntil(startAt+asked.line.indices.length*beat,token);
      $('session-count').textContent='Which line did you hear?';
      $('session-sequence').innerHTML=`<div class="session-identify-replay"><button id="session-identify-replay" class="secondary-button" type="button">Play again</button></div>`+distinct.map(({line,index})=>`<button type="button" class="session-line-choice" data-identify-line="${index}"><b>Line ${index+1}</b><span>${line.indices.map(i=>swaraLabel(notes[i])).join(' · ')}</span></button>`).join('');
      highlightOctaveDots($('session-sequence'));
      const choices=[...$('session-sequence').querySelectorAll('[data-identify-line]')];
      const replay=$('session-identify-replay');
      replay.onclick=async()=>{
        if(token!==runId||replay.disabled)return;
        replay.disabled=true;
        choices.forEach(button=>button.disabled=true);
        $('session-count').textContent='Playing the line again';
        try{
          await sound.unlock();
          if(token!==runId)return;
          const replayAt=sound.ctx.currentTime+.1;
          scheduleLine(asked.line,notes,beat,replayAt);
          sound.scheduleClickTrack(replayAt,beat,asked.line.indices.length,0);
          await waitUntil(replayAt+asked.line.indices.length*beat,token);
        }catch(error){
          if(token===runId&&error.name!=='AbortError')setError(error.message||'The line could not play.');
        }finally{
          if(token===runId){
            replay.disabled=false;
            choices.forEach(button=>button.disabled=false);
            $('session-count').textContent='Which line did you hear?';
          }
        }
      };
      choices.forEach(button=>button.onclick=()=>{
        if(token!==runId)return;
        const chosen=distinct.find(item=>item.index===Number(button.dataset.identifyLine));
        const correct=chosen.index===asked.index,score=correct?100:0;
        stop(correct?'Correct line.':'Try listening to the two lines together.');
        $('session-stage').hidden=true;
        const entry={time:Date.now(),id:phraseExerciseId({source:state.source,savedId:state.savedId,notes:state.notes,warmupPatterns:WARMUP_PATTERNS})+':identify',label:(state.name.trim()||'Build your own phrases')+' · Identify a line',raga:state.raga,base:state.base,mode:'Identify',tempo:state.tempo,level:getSettings().level,score};
        const saved=recordScore(entry,entry.time);
        const results=$('session-results');results.hidden=false;
        results.innerHTML=`<h2>${correct?'Correct':'Try again'} · ${score}%</h2><p>Played: line ${asked.index+1} · ${asked.line.indices.map(i=>swaraLabel(notes[i])).join(' · ')}</p><p>You chose: line ${chosen.index+1} · ${chosen.line.indices.map(i=>swaraLabel(notes[i])).join(' · ')}</p>${saved?'<button class="secondary-button score-save-button" type="button" data-save-current-score>Save score</button>':''}${playbackButtons('Play your choice',true,{requestedLabel:'Play what was asked'})}<button class="primary-button" type="button" id="session-identify-again">Identify another line</button>`;
        highlightOctaveDots(results);
        results.querySelector('[data-save-current-score]')?.addEventListener('click',event=>{if(saveLongTermScore(entry)){event.currentTarget.textContent='Saved';event.currentTarget.disabled=true;}else setError('Score could not be saved on this device.');});
        feedbackStop=attachFeedbackPlayback(results,{sound,playRequested:start=>playRequestedLine(asked.line,notes,beat,start),playAnswer:start=>playRequestedLine(chosen.line,notes,beat,start),onError:()=>setError('Playback could not start. Try again.')});
        $('session-identify-again').onclick=startIdentify;
        results.scrollIntoView({block:'nearest'});
      });
    }catch(error){if(token!==runId||error.name==='AbortError')return;stop(error.message||'The line could not play.');setError(error.message||'The line could not play.');}
  }
  async function runPhase({line,lineIndex,lineCount,attempt,maxAttempts,phase,beat,notes,token,startAt,preserveReadout=false,singLabel='Sing',oneLine=false}){
    const duration=line.indices.length*beat,samples=[];
    const windows=noteWindows(line.indices.map((index,position)=>({index,hold:line.tokens[position]==='~'})),item=>midiHz(state.base+notes[item.index].offset));
    const tuningTolerance=({beginner:35,intermediate:25,advanced:15})[getSettings().level]||35;
    showLineWindow(lineIndex);
    if(oneLine)host.querySelectorAll('.session-score-line').forEach(row=>{row.hidden=Number(row.dataset.scoreLine)!==lineIndex;});
    livePhase=phase;
    host.querySelector('.line-live-readout').hidden=phase!=='sing'||!$('session-mic').checked;
    if(phase==='reference'){clearLiveReadout(host,'session');previousMidi=null;lastVoiceAt=0;}
    if(phase==='sing'&&!preserveReadout){clearLiveReadout(host,'session');previousMidi=null;lastVoiceAt=0;}
    const animate=()=>{
      if(!running||token!==runId)return;
      const now=sound.ctx.currentTime,elapsed=Math.max(0,now-startAt);
      const current=Math.min(line.indices.length-1,Math.floor(elapsed/beat));
      const window=windows[current],noteKey=`${lineIndex}:${attempt}:${window.start}`;
      if(phase==='sing')setPitchCircleNote(host,'session',noteKey);
      setOctaveText($('session-current'),swaraLabel(notes[line.indices[current]]));
      $('session-count').textContent=`Line ${lineIndex+1} of ${lineCount} · ${phase==='reference'?'Listen':singLabel}${maxAttempts>1?` · try ${attempt} of ${maxAttempts}`:''}`;
      $('session-progress-fill').style.width=`${Math.min(100,100*elapsed/duration)}%`;
      host.querySelectorAll('[data-line][data-beat]').forEach(el=>el.classList.toggle('current',Number(el.dataset.line)===lineIndex&&Number(el.dataset.beat)===current));
      if(phase==='sing'&&micActive&&now>=startAt&&now-lastMicFrame>=.06){
        lastMicFrame=now;sound.analyser.getFloatTimeDomainData(micBuffer);
        const hz=detectLivePitch(micBuffer,sound.ctx.sampleRate);
        samples.push({t:elapsed,hz:hz||null});
        if(hz){previousMidi=showLiveReadout(host,'session',hz,state.base,previousMidi,{noteKey,targetHz:window.targetHz,durationMs:window.beats*beat*1000,sampleMs:60,tolerance:tuningTolerance});lastVoiceAt=now;}
        else if(now-lastVoiceAt>.7){clearLiveReadout(host,'session',{preserveCircle:true});previousMidi=null;}
      }
      frame=requestAnimationFrame(animate);
    };
    frame=requestAnimationFrame(animate);
    try{await waitUntil(startAt+duration,token);}finally{cancelAnimationFrame(frame);frame=0;if(token===runId)livePhase='idle';}
    return samples;
  }
  function showResults(results,notes,scored,tolerance,{justSing=false,recording=null,lines=[],beat=0,oneLine=false,lineNumber=1}={}){
    const hostResults=$('session-results');
    hostResults.hidden=false;
    if(!scored){hostResults.innerHTML='<h2>Practice complete</h2><p>Allow microphone access to get a score and hear your singing.</p>';hostResults.scrollIntoView({block:'nearest'});return;}
    const best=bestLineAttempts(results);
    const lineScores=best.map(line=>line.score),score=summarizeLineScores(lineScores).score;
    const weakLines=best.map((line,index)=>({line,index})).filter(({line})=>line.score<60).map(({index})=>oneLine?lineNumber:index+1);
    const learnedRecordings=lineRecordings.all();
    const warmup=state.source===WARMUP_TITLE;
    const pattern=warmup?WARMUP_PATTERNS.find(item=>item.notes===state.notes):null;
    const scoreEntry={time:Date.now(),id:phraseExerciseId({source:state.source,savedId:state.savedId,notes:state.notes,warmupPatterns:WARMUP_PATTERNS})+(oneLine?':recall-one':''),label:(warmup?`${WARMUP_TITLE} · ${pattern?.shortLabel||'Sa–Pa–Sa'}`:state.name.trim()||'Build your own phrases')+(oneLine?' · One line':''),raga:state.raga,base:state.base,mode:justSing?'Recall':'Learn',tempo:state.tempo,level:getSettings().level,score};
    const saved=recordScore(scoreEntry,scoreEntry.time);
    const summaryCircles=noteCircleDetailsMarkup(best.map(line=>summaryCircleDetail(line.details,line.score)),(_,index)=>`Line ${oneLine?lineNumber:index+1}`,{title:'Line note circles',open:true});
    hostResults.innerHTML=`<h2>${oneLine?`Line ${lineNumber}`:'Session'} score: ${score}%</h2><p>${oneLine?'One attempt on this line':justSing?'One attempt on each line':'Best attempt on each line'} · pitch within ±${tolerance} cents of the target.</p>${oneLine?'<div class="session-result-actions"><button id="session-recall-line-retry" class="primary-button" type="button">Try again</button></div>':lineScoreSummaryMarkup(lineScores)}${summaryCircles}${saved?'<button class="secondary-button score-save-button" type="button" data-save-current-score>Save score</button>':'<p class="field-note">This score could not be saved on this device.</p>'}<div class="session-result-lines">${best.map((line,index)=>{
      const weak=line.details.map((note,position)=>({note,position})).filter(({note})=>note.score<60);
      return `<div class="session-result-line"><div class="session-result-heading"><strong>Line ${oneLine?lineNumber:index+1}: ${line.score}%</strong><span>${results[index].attempts.length} ${results[index].attempts.length===1?'attempt':'attempts'}${weak.length?` · ${weak.length} ${weak.length===1?'note needs':'notes need'} practice`:' · Well done'}</span></div>${weak.length?`<ul class="session-note-reasons">${weak.map(({note,position})=>`<li><span>Beat ${position+1} · ${swaraLabel(notes[note.index])} · ${note.score}%</span><span>${note.reason}</span></li>`).join('')}</ul>`:''}${playbackButtons('Play what you sang',justSing?!!recording:!!learnedRecordings[index],{line:index,requestedLabel:'Play what is asked'})}${noteCircleDetailsMarkup(line.details,(note,position)=>`Beat ${position+1} · ${swaraLabel(notes[note.index])}`)}</div>`;
    }).join('')}</div><p class="session-guidance">${weakLines.length?`Practice ${weakLines.length===1?'line':'lines'} ${weakLines.join(', ')} again, focusing on the notes listed above.`:'All lines reached 60%. Keep practicing at a comfortable tempo.'}</p>${justSing&&weakLines.length?'<div class="session-result-actions"><button id="session-guided-retry" class="secondary-button" type="button">Learn</button></div>':''}`;
    highlightOctaveDots(hostResults);
    hostResults.querySelector('[data-save-current-score]')?.addEventListener('click',event=>{if(saveLongTermScore(scoreEntry)){event.currentTarget.textContent='Saved';event.currentTarget.disabled=true;}else setError('Score could not be saved on this device.');});
    feedbackStop=attachFeedbackPlayback(hostResults,{sound,playRequestedLine:(index,startAt)=>playRequestedLine(lines[index],notes,beat,startAt),recording,recordingsByLine:justSing?null:learnedRecordings,lineSegments:justSing?linePlaybackSegments(lines.map(line=>line.indices.length),beat):null,onError:()=>setError('Playback could not start. Try again.')});
    if(oneLine)$('session-recall-line-retry').onclick=()=>start({justSing:true,oneLine:true,lineIndex:lineNumber-1});
    if(justSing&&weakLines.length)$('session-guided-retry').onclick=()=>start();
    hostResults.scrollIntoView({block:'start'});
  }
  function completeSession(results,notes,scored,tolerance,options){
    stop('Session complete.',true);
    $('session-stage').hidden=true;
    showResults(results,notes,scored,tolerance,options);
  }
  async function start({justSing=false,oneLine=false,lineIndex=null}={}){
    let lines;
    try{lines=readLines();}catch(error){setError(error.message);return;}
    if(oneLine&&lineIndex!==null&&(!Number.isInteger(lineIndex)||lineIndex<0||lineIndex>=lines.length)){
      setError('That line is no longer available. Choose Recall one line to start a new one.');
      return;
    }
    const selectedLineIndex=oneLine?(lineIndex??Math.floor(Math.random()*lines.length)):0;
    if(oneLine)lines=[lines[selectedLineIndex]];
    stop();refreshPreview();const token=++runId;
    $('session-error').hidden=true;$('session-stage').hidden=false;$('session-results').hidden=true;$('session-results').innerHTML='';$('session-line-feedback').hidden=true;
    $('session-play').disabled=true;$('session-identify').disabled=true;$('session-just-sing').disabled=true;$('session-recall-line').disabled=true;$('session-stop').disabled=false;
    for(const id of ['session-base','session-raga','session-tempo','session-notes','session-name','session-saved','session-new','session-save','session-delete'])$(id).disabled=true;
    $('session-status').textContent='Preparing your phrase…';
    const notes=phraseSwaras(RAGAS[state.raga]),beat=60/state.tempo,tolerance=({beginner:35,intermediate:25,advanced:15})[getSettings().level]||35;
    try{
      await sound.unlock();if(token!==runId)return;
      micController=new AbortController();
      try{await sound.microphone(micController.signal);if(token!==runId){sound.releaseMic();return;}sound.analyser.fftSize=4096;sound.analyser.smoothingTimeConstant=0;micBuffer=new Float32Array(4096);micActive=true;previousMidi=null;}
      catch{if(token!==runId)return;if(justSing)throw new Error('Allow microphone access to use Recall and receive feedback.');$('session-status').textContent='Microphone unavailable. You can still listen and sing, without a score.';}
      const scored=micActive,results=[];running=true;host.classList.add('session-practicing');host.classList.toggle('learn-mode',!justSing);
      showLineWindow(selectedLineIndex);
      if(oneLine)host.querySelectorAll('.session-score-line').forEach(row=>{row.hidden=Number(row.dataset.scoreLine)!==selectedLineIndex;});
      $('session-stage').scrollIntoView({block:'center'});
      if(justSing){
        const totalBeats=lines.reduce((sum,line)=>sum+line.indices.length,0);
        $('session-status').textContent=oneLine?`Line ${selectedLineIndex+1} is ready. Press Start when you are ready to sing at ${state.tempo} BPM.`:`Press Start when you are ready to sing at ${state.tempo} BPM.`;
        $('session-count').textContent='Recall · press Start';
        await recallStartCue.wait($('session-recall-start'));
        if(token!==runId)return;
        await sound.unlock();
        if(token!==runId)return;
        const singStart=sound.ctx.currentTime+.06;
        sound.scheduleClickTrack(singStart,beat,totalBeats,0);
        await waitUntil(singStart,token);
        sound.startRecording();
        let elapsedBeats=0;
        for(let lineIndex=0;lineIndex<lines.length;lineIndex++){
          const line=lines[lineIndex],startAt=singStart+elapsedBeats*beat;
          const samples=await runPhase({line,lineIndex:oneLine?selectedLineIndex:lineIndex,lineCount:oneLine?readLines().length:lines.length,attempt:1,maxAttempts:1,phase:'sing',beat,notes,token,startAt,preserveReadout:lineIndex>0,singLabel:'Recall',oneLine});
          results.push({attempts:[scorePhraseLine(samples,line.indices,beat,state.base,notes,tolerance)]});
          elapsedBeats+=line.indices.length;
        }
        host.querySelector('.line-live-readout').hidden=true;
        const recording=await sound.finishRecording();
        completeSession(results,notes,scored,tolerance,{justSing:true,recording,lines,beat,oneLine,lineNumber:selectedLineIndex+1});
        return;
      }
      for(let lineIndex=0;lineIndex<lines.length;lineIndex++){
        const line=lines[lineIndex],attempts=[],maxAttempts=scored?3:1;
        for(let attempt=1;attempt<=maxAttempts;attempt++){
          $('session-line-feedback').hidden=true;
          const refStart=sound.ctx.currentTime+.1;
          scheduleLine(line,notes,beat,refStart);
          sound.scheduleClickTrack(refStart,beat,line.indices.length,0);
          clearLiveReadout(host,'session');
          $('session-status').textContent=`Listen to line ${lineIndex+1}${attempt>1?` again (try ${attempt} of 3)`:''}.`;
          await runPhase({line,lineIndex,lineCount:lines.length,attempt,maxAttempts,phase:'reference',beat,notes,token,startAt:refStart});
          await waitUntil(sound.ctx.currentTime+.25,token);
          const singStart=sound.ctx.currentTime+.1;
          sound.scheduleClickTrack(singStart,beat,line.indices.length,0);
          $('session-status').textContent=`Sing line ${lineIndex+1} now.`;
          if(scored){await waitUntil(singStart,token);sound.startRecording();}
          const samples=await runPhase({line,lineIndex,lineCount:lines.length,attempt,maxAttempts,phase:'sing',beat,notes,token,startAt:singStart});
          const recorded=scored?await sound.finishRecording():null;
          host.querySelector('.line-live-readout').hidden=true;
          if(scored){
            const result=scorePhraseLine(samples,line.indices,beat,state.base,notes,tolerance);
            attempts.push(result);
            if(recorded)lineRecordings.keep(lineIndex,result.score);
            const weak=[...new Set(result.details.filter(note=>note.score<60).map(note=>swaraLabel(notes[note.index])))];
            const retry=shouldRepeatLine(result.score,attempt);
            const advance=lineIndex===lines.length-1?'See your session score.':'Continue to the next line.';
            $('session-line-feedback').innerHTML=`<strong>Line ${lineIndex+1}: ${result.score}%</strong><span>Try ${attempt} of ${maxAttempts}</span><p>${weak.length?`Practice ${weak.join(', ')}. `:''}${retry?'Listen and sing this line again.':advance}</p>${noteCircleDetailsMarkup(result.details,(note,position)=>`Beat ${position+1} · ${swaraLabel(notes[note.index])}`,{open:true})}`;
            highlightOctaveDots($('session-line-feedback'));
            $('session-line-feedback').hidden=false;
            $('session-line-feedback').scrollIntoView({block:'nearest'});
            await waitUntil(sound.ctx.currentTime+feedbackPauseSeconds(retry),token);
            if(!retry)break;
          }
        }
        results.push({attempts});
      }
      completeSession(results,notes,scored,tolerance,{lines,beat});
    }catch(error){if(token!==runId||error.name==='AbortError')return;stop(error.message||'The session could not start.');$('session-stage').hidden=true;setError(error.message||'The session could not start.');}
  }
  render();
  function loadWarmup({base,raga}){
    stop();if(state.source!==WARMUP_TITLE)builderState={...state};
    state={...defaults(),base,raga,notes:WARMUP_PATTERNS[0].notes,source:WARMUP_TITLE};render();
  }
  function openBuilder(){
    if(state.source!==WARMUP_TITLE)return;
    stop();state=builderState||defaults();builderState=null;
    state.base=getSettings().base;state.raga=getSettings().raga;save();render();
  }
  function syncSelection({base,raga}){
    if(state.base===base&&state.raga===raga)return;
    state.base=base;state.raga=raga;state.savedId=null;
    if(state.source!==WARMUP_TITLE){state.source='';save();}
    if($('session-base')){
      $('session-base').value=String(base);$('session-raga').value=raga;
      $('session-source').hidden=true;renderSavedExercises();renderSwatches();refreshPreview();
    }
  }
  return {render,stop,loadWarmup,openBuilder,isWarmup:()=>state.source===WARMUP_TITLE,start,syncSelection};
}
