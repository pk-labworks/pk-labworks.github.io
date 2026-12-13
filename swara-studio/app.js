import {RAGA_LIST,RAGAS,DEFAULT_RAGA,practiceSwaras,swaraDisplay,swaraHz as swaraHzFor,centsBetween,noteName,scorePitch as scorePitchFor,SoundEngine} from './music.js?v=20261211-9';
import {detectLivePitch,livePitchReading} from './swara-live-core.js?v=20261211-5';
import {createTools} from './tools.js?v=20261211-5';
import {createPracticeSession} from './session.js?v=20261213-3';
import {createSaraliVarasai} from './sarali.js?v=20261213-1';
import {createAlankaras} from './alankara.js?v=20261213-1';
import {selectionFields,ragaOptions,SHRUTHIS} from './selection.js?v=20261211-2';
import {playbackButtons,attachFeedbackPlayback} from './feedback-playback.js?v=20261211-8';
import {noteCircleDetailsMarkup} from './feedback-circles.js?v=20261212-2';
import {createRoundPicker} from './round-picker.js?v=20261212-1';
import {SCORE_WINDOW_MS,LONG_TERM_LIMIT,readScoreJournal,readLongTermScores,saveLongTermScore,scoreIdentity,progressJournalMarkup} from './score-journal.js?v=20261211-6';
import {highlightOctaveDots,setOctaveText} from './octave-notation.js?v=20261211-5';
import {createRecallStart} from './recall-start.js?v=20261213-1';
const $=id=>document.getElementById(id);
const styled=(id,value)=>setOctaveText($(id),value);
const sound=new SoundEngine();
const roundPicker=createRoundPicker();
const recallStartCue=createRecallStart();
const defaultRanges=()=>Object.fromEntries([1,2,3].map(step=>[step,{lower:false,upper:false}]));
const readRanges=value=>Object.fromEntries([1,2,3].map(step=>[step,{lower:value?.[step]?.lower===true,upper:value?.[step]?.upper===true}]));
const defaults={base:56,raga:DEFAULT_RAGA,level:'beginner',duration:'3',tempo:25,ranges:defaultRanges(),sequential:false,showNoteCallouts:true};
const HISTORY_KEY='swara-studio-v1';
const validModes=['sing','name','memory','repeat','next','identify'];
const progressModes={sing:'Learn',repeat:'Learn',next:'Learn',name:'Identify',identify:'Identify',memory:'Recall'};
const progressExercises={1:'Individual swaras',2:'Two swaras',3:'Three swaras'};
const practiceJournalEntry=entry=>({id:`practice:${entry.step}:${entry.mode}`,label:progressExercises[entry.step]||'Swara practice',raga:entry.raga,base:entry.base,mode:progressModes[entry.mode]||'Learn',score:entry.score,tempo:entry.tempo,level:entry.level,time:entry.time});
function compactPracticeResult(entry,now=Date.now()){
  const score=Number.isFinite(entry?.score)?entry.score:entry?.accuracy;
  if(!entry||!Number.isFinite(entry.time)||entry.time<now-SCORE_WINDOW_MS||entry.time>now+60*60*1000||
    !Number.isFinite(score)||score<0||score>100||!SHRUTHIS.includes(entry.base)||
    !Number.isInteger(entry.step)||entry.step<1||entry.step>4)return null;
  return {time:entry.time,step:entry.step,mode:validModes.includes(entry.mode)?entry.mode:'sing',
    raga:RAGAS[entry.raga]?entry.raga:DEFAULT_RAGA,base:entry.base,
    level:['beginner','intermediate','advanced'].includes(entry.level)?entry.level:'beginner',
    tempo:Number.isInteger(entry.tempo)&&entry.tempo>=25&&entry.tempo<=300?entry.tempo:undefined,
    score:Math.round(score)};
}
let settings={...defaults,ranges:defaultRanges()},history=[],historyNeedsCompaction=false;
try{
  const stored=JSON.parse(localStorage.getItem(HISTORY_KEY)||'{}'),s=stored.settings||{};
  settings={base:SHRUTHIS.includes(s.base)?s.base:56,raga:RAGAS[s.raga]?.notes?s.raga:DEFAULT_RAGA,level:['beginner','intermediate','advanced'].includes(s.level)?s.level:'beginner',duration:['3','5','10'].includes(s.duration)?s.duration:defaults.duration,tempo:Number.isInteger(s.tempo)&&s.tempo>=25&&s.tempo<=300?s.tempo:defaults.tempo,ranges:readRanges(s.ranges),sequential:s.sequential===true,showNoteCallouts:s.showNoteCallouts!==false};
  if(Array.isArray(stored.history)){
    history=stored.history.map(entry=>compactPracticeResult(entry)).filter(Boolean);
    historyNeedsCompaction=JSON.stringify(history)!==JSON.stringify(stored.history);
  }
}catch{}
let RAGA_NOTES=RAGAS[settings.raga].notes,SWARAS=practiceSwaras(RAGAS[settings.raga]);
const swaraHz=(base,index)=>swaraHzFor(base,index,SWARAS);
const scorePitch=(samples,targets,secondsPerNote,base,tolerance)=>scorePitchFor(samples,targets,secondsPerNote,base,tolerance,SWARAS,60);
let step=1,mode='sing',reference=[0],targets=[0],responseTargets=[0],answers=[],roundStatus=null,phase='idle',attempt=1,exercise=1,controller=null,samples=[],view='practice',drone=false,animation=0,recordStart=0,lastSample=0,totalSeconds=60/25,pitchFillVoicedSeconds=0,pitchFillNote=-1,previewing=false,previewReturnPhase='idle',feedbackStop=null,tools=null,session=null,sarali=null,alankara=null,micBuffer=null;
const showLiveNote={sing:false,memory:true};
const titles={1:['THE FOUNDATIONS','One swara at a time.','Listen closely. Sing freely. Let your ear lead the way.'],2:['A STEP FORWARD','One note leads to another.','Hold two sounds in your mind, then find each swara.'],3:['MUSICAL MEMORY','Let three notes become one.','Listen for the shape of a phrase, then respond in order.']};
const isIdentification=()=>mode==='name';
const isMemory=()=>mode==='memory';
const availableIndices=()=>SWARAS.map((note,index)=>({note,index})).filter(({note})=>note.register==='middle'||note.offset===12||settings.ranges[step][note.register]).map(({index})=>index);
const idlePrompt=()=>'';
const answerPrompt=()=>answers.length===targets.length?'Ready to check your answer.':targets.length===1?'Name the swara after Sa.':`Name swara ${answers.length+1} of ${targets.length} after Sa.`;
const senseCount=()=>({1:'one swara',2:'two swaras',3:'three swaras'})[step];
const senseOrder=()=>`Base Sa → ${senseCount()}`;
const busy=()=>!['idle','result'].includes(phase);
const tolerance=()=>({beginner:35,intermediate:25,advanced:15})[settings.level];
const noteReadout=index=>`${swaraLabel(index)} · ${noteName(settings.base+SWARAS[index].offset)} · ${swaraHz(settings.base,index).toFixed(2)} Hz`;
const swaraLabel=index=>swaraDisplay(SWARAS[index]);
const singButtonLabel=()=>{
  const names=targets.map(swaraLabel);
  const phrase=names.length<3?names.join(' and '):`${names.slice(0,-1).join(', ')} and ${names.at(-1)}`;
  return `I will play Sa you sing ${phrase}`;
};
function save(){history=history.filter(entry=>entry.time>=Date.now()-SCORE_WINDOW_MS);try{localStorage.setItem(HISTORY_KEY,JSON.stringify({settings,history}));historyNeedsCompaction=false;}catch{toast('Device storage is unavailable. This session will remain open, but progress may not be saved.');}}
function applyCalloutPreference(){document.body.classList.toggle('hide-note-callouts',!settings.showNoteCallouts);}
let toastTimer;
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,5500);}
function beatSeconds(){return 60/settings.tempo;}
function referenceDuration(){return beatSeconds();}
function setPhase(next,label,time=''){
  phase=next;
  document.querySelector('.practice-layout').classList.toggle('showing-result',next==='result');
  $('exercise-panel').classList.toggle('show-answer',next==='answer');
  styled('phase-label',label);
  $('phase-time').textContent=time;
  document.querySelector('.phase-strip').hidden=next==='idle'||next==='result';
  $('phase-dot').classList.toggle('active',busy()&&phase!=='answer');
  $('note-stage').classList.toggle('playing',next==='reference');
  $('note-stage').classList.toggle('recording',next==='recording');
  $('begin').innerHTML=next==='ready'
    ?'<span>Start</span>'
    :busy()
    ?'<span>Stop practice</span><span aria-hidden="true">■</span>'
    :`<span>${isIdentification()?(next==='result'?'Try again':'Listen'):isMemory()?singButtonLabel():'Listen and Sing'}</span>`;
  const playLabel=next==='ready'?'Cancel':next==='reference'?'Stop':isIdentification()&&next==='answer'?'Play again':'Play';
  $('preview-note').querySelector('span').textContent=playLabel;
  $('preview-note').querySelector('svg').hidden=next==='ready';
  $('preview-note').setAttribute('aria-label',next==='ready'?'Cancel Recall':next==='reference'?'Stop playing the swaras':isIdentification()&&next==='answer'?'Play the reference again':`Play the ${targets.length===1?'swara':'swaras'}`);
  $('preview-note').hidden=isMemory()&&next!=='ready'||isIdentification()&&next!=='answer'&&next!=='reference'||mode==='sing'&&next!=='reference'&&next!=='result';
  $('answer-controls').hidden=next!=='answer';
  $('settings-open').disabled=busy();
  document.querySelectorAll('#practice-selection select').forEach(select=>select.disabled=busy());
  document.querySelectorAll('#octave-options input').forEach(input=>input.disabled=busy());
  $('practice-tempo').disabled=busy();
  $('preview-note').disabled=busy()&&phase!=='reference'&&phase!=='answer'&&phase!=='ready';
}
function updateConfig(){
  $('practice-selection').innerHTML=selectionFields('practice',settings);
  $('shruthi-select').innerHTML=SHRUTHIS.map(midi=>`<option value="${midi}">${noteName(midi)}</option>`).join('');
  $('raga-select').innerHTML=ragaOptions(settings.raga);
  $('level-tag').textContent=settings.level[0].toUpperCase()+settings.level.slice(1);
  for(const[id,value]of Object.entries({'shruthi-select':settings.base,'raga-select':settings.raga,'level-select':settings.level,'practice-tempo':settings.tempo}))$(id).value=String(value);
  $('show-note-callouts').checked=settings.showNoteCallouts;
  updateDaily();
}
function setSelection({base,raga}){
  if(busy()||!SHRUTHIS.includes(base)||!RAGAS[raga]?.notes)return;
  settings.base=base;settings.raga=raga;RAGA_NOTES=RAGAS[raga].notes;SWARAS=practiceSwaras(RAGAS[raga]);
  samples=[];attempt=1;roundPicker.clear();
  if(drone)sound.toggleDrone(base,true).catch(()=>{drone=false;updateDroneButton();toast('Shruthi drone could not restart. Try again.');});
  updateConfig();renderExercise();save();
  if(view==='library')renderLibrary();
  if(view==='progress')renderProgress();
  tools?.reset();
  session?.syncSelection(settings);
  sarali?.render();
  alankara?.render();
}
function selectRaga(id){setSelection({base:settings.base,raga:id});}
function chooseExercise(){
  const notes=availableIndices().sort((a,b)=>SWARAS[a].offset-SWARAS[b].offset);
  const sequential=step===1&&settings.sequential;
  const key=JSON.stringify([step,mode,settings.raga,settings.base,settings.ranges[step],sequential]);
  roundStatus=roundPicker.next(key,notes,step,{sequential,maxSpan:step>1?7:null,positionOf:index=>SWARAS[index].offset});
  targets=roundStatus.notes;
  reference=[...targets];
}
function renderExercise(newSequence=true){
  stopComparison();
  if(newSequence)chooseExercise();responseTargets=mode==='sing'?[0,...targets]:[...targets];totalSeconds=beatSeconds()*responseTargets.length;const [eyebrow,title,description]=titles[step];$('step-eyebrow').textContent=`STEP 0${step+4} / ${eyebrow}`;$('page-title').textContent=title;$('page-title').classList.toggle('long-title',step>1);$('page-description').textContent=isIdentification()?`You will hear your base Sa, then ${senseCount()}. Name only ${step===1?'the swara':'those swaras in order'} after Sa.`:isMemory()?{1:'Hear Sa, then sing the shown swara.',2:'Hear Sa, then sing the two shown swaras in order.',3:'Hear Sa, then sing the three shown swaras in order.'}[step]:description;
  $('sequential-option').hidden=step!==1;$('practice-sequential').checked=settings.sequential;
  $('include-lower').checked=settings.ranges[step].lower;$('include-upper').checked=settings.ranges[step].upper;
  const concealed=isIdentification();
  const count=targets.length;
  const heading=concealed?'Listen and Name':isMemory()?'Sing from Memory':'Listen and Sing';
  $('exercise-title').textContent=heading;$('exercise-count').textContent=`EXERCISE ${String(exercise).padStart(2,'0')}`;
  if(isMemory())document.querySelector('.panel-foot').after($('feedback'));
  else $('exercise-title').after($('feedback'));
  document.querySelector('.practice-layout').classList.toggle('listening-only',concealed);
  document.querySelector('.practice-layout').classList.toggle('memory-mode',isMemory());
  $('practice-show-note-label').hidden=concealed;
  $('practice-show-note').checked=!!showLiveNote[mode];
  document.querySelector('.practice-layout').classList.toggle('show-live-note',!!showLiveNote[mode]);
  styled('target-name',concealed?'?':swaraLabel(reference[0]));
  $('note-kicker').textContent=concealed?'HEAR SA FIRST':isMemory()?'FROM MEMORY':'YOUR REFERENCE';
  styled('target-western',concealed?senseOrder():isMemory()?'':noteReadout(reference[0]));
  $('sequence').hidden=responseTargets.length===1&&!concealed;
  $('sequence').innerHTML=responseTargets.map(i=>`<span>${concealed?'?':swaraLabel(i)}</span>`).join('');
  highlightOctaveDots($('sequence'));
  $('duration-caption').textContent=`Round ${roundStatus.round} · ${roundStatus.covered}/${roundStatus.total} swaras chosen · ${step===1&&settings.sequential?'Low to high · ':''}Sa + ${count} ${count===1?'swara':'swaras'} · ${settings.tempo} BPM`;
  $('exercise-panel').classList.remove('show-result','memory-result');$('answer-options').hidden=true;$('feedback').hidden=true;answers=[];setPhase('idle',idlePrompt());resetPitchFill();
}
function resetPitchFill(){
  pitchFillVoicedSeconds=0;pitchFillNote=-1;
  $('pitch-fill-segments').replaceChildren();
  $('recall-fill').dataset.pitch='idle';
  $('recall-fill').setAttribute('aria-valuenow','0');
  $('recall-fill').setAttribute('aria-valuetext','No singing detected');
  $('pitch-feedback-state').textContent='';
}
function advancePitchFill(sampleMs,frequency,index){
  const cents=centsBetween(frequency,swaraHz(settings.base,index));
  const pitch=Math.abs(cents)<=tolerance()?'correct':cents>0?'sharp':'flat';
  const beat=beatSeconds(),previous=100*pitchFillVoicedSeconds/beat;
  pitchFillVoicedSeconds=Math.min(beat,pitchFillVoicedSeconds+Math.max(0,Math.min(sampleMs,100))/1000);
  const filled=100*pitchFillVoicedSeconds/beat;
  if(filled>previous){
    const band=document.createElement('i');
    band.dataset.pitch=pitch;
    band.style.bottom=`${previous}%`;
    band.style.height=`${filled-previous}%`;
    $('pitch-fill-segments').appendChild(band);
  }
  const percent=Math.round(filled);
  $('recall-fill').dataset.pitch=pitch;
  $('recall-fill').setAttribute('aria-valuenow',String(percent));
  const label=pitch==='correct'?'In tune':pitch==='sharp'?'Sharp':'Flat';
  $('recall-fill').setAttribute('aria-valuetext',`${percent}% filled · ${label}`);
  $('pitch-feedback-state').textContent=label;
}
function wait(ms,signal){return new Promise((resolve,reject)=>{if(signal.aborted)return reject(new DOMException('Cancelled','AbortError'));const cancel=()=>{clearTimeout(timer);reject(new DOMException('Cancelled','AbortError'));};const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve();},ms);signal.addEventListener('abort',cancel,{once:true});});}
function throwIfAborted(signal){if(signal.aborted)throw new DOMException('Cancelled','AbortError');}
function stopComparison(){
  feedbackStop?.();feedbackStop=null;
}
function scheduleFeedbackNotes(indices,start=sound.ctx.currentTime+.05){
  const duration=referenceDuration();
  sound.scheduleReference(settings.base,start,duration);
  indices.forEach((index,n)=>sound.scheduleReference(settings.base+SWARAS[index].offset,start+(n+1)*duration,duration));
  return (indices.length+1)*duration+.05;
}
async function countDown(seconds,label,signal){const start=performance.now();while(performance.now()-start<seconds*1000){const remaining=Math.ceil(seconds-(performance.now()-start)/1000);styled('phase-label',label);$('phase-time').textContent=`${remaining}s`;await wait(Math.min(100,seconds*1000-(performance.now()-start)),signal);}}
async function playReferences(indices,signal,conceal=false){
  throwIfAborted(signal);
  const duration=referenceDuration();
  const anchored=conceal||mode==='sing';
  setPhase('reference',anchored?'Listen to base Sa.':'Listen to the reference.');
  try{
    if(anchored){
      $('note-kicker').textContent='BASE SA';styled('target-name','Sa');styled('target-western','Your base note.');
      sound.reference(settings.base,duration);
      await countDown(duration,'Base Sa.',signal);
      throwIfAborted(signal);
      if(conceal){$('note-kicker').textContent='HEAR SA FIRST';styled('target-name','?');styled('target-western',senseOrder());}
      else $('note-kicker').textContent='YOUR REFERENCE';
    }
    for(let n=0;n<indices.length;n++){
      throwIfAborted(signal);
      const index=indices[n];
      if(!conceal){
        styled('target-name',swaraLabel(index));
        styled('target-western',noteReadout(index));
      }
      sound.reference(settings.base+SWARAS[index].offset,duration,SWARAS[index].variant);
      const label=conceal||!settings.showNoteCallouts?`Listen to swara ${n+1} of ${indices.length}.`:`Listen to ${swaraLabel(index)}.`;
      await countDown(duration,label,signal);
    }
  }finally{
    if(conceal&&isIdentification()){$('note-kicker').textContent='HEAR SA FIRST';styled('target-name','?');styled('target-western',senseOrder());}
  }
}
async function preview(){
  if(phase==='ready'){cancelExercise();return;}
  if(phase==='reference'&&!previewing){cancelExercise();return;}
  if(previewing){sound.stopNotes();controller?.abort();previewing=false;setPhase(previewReturnPhase,previewReturnPhase==='answer'?answerPrompt():idlePrompt());return;}
  if(busy()&&phase!=='answer')return;
  previewReturnPhase=phase==='answer'?'answer':phase==='result'?'result':'idle';
  controller=new AbortController();
  const signal=controller.signal;
  previewing=true;
  try{
    await sound.unlock();
    throwIfAborted(signal);
    await playReferences(reference,signal,isIdentification());
    throwIfAborted(signal);
    setPhase(previewReturnPhase,previewReturnPhase==='answer'?answerPrompt():previewReturnPhase==='result'?'Reference finished.':'Ready to sing it back.');
  }catch(e){
    if(e.name!=='AbortError')toast('Audio could not start. Please try again.');
  }finally{previewing=false;}
}
async function begin(){
  stopComparison();
  if(previewing){sound.stopNotes();controller?.abort();previewing=false;setPhase('idle',idlePrompt());}
  else if(busy()){cancelExercise();return;}
  controller=new AbortController();const signal=controller.signal;samples=[];lastSample=0;previewing=false;answers=[];updateAnswerEntry();$('exercise-panel').classList.remove('show-result','memory-result');$('feedback').hidden=true;$('answer-options').hidden=true;resetPitchFill();
  try{
    setPhase('preparing',isIdentification()?'Preparing the reference.':'Waiting for microphone access…');await sound.unlock();throwIfAborted(signal);
    if(!isIdentification()){await sound.microphone(signal);if(signal.aborted)return;sound.analyser.fftSize=4096;sound.analyser.smoothingTimeConstant=0;micBuffer=new Float32Array(sound.analyser.fftSize);}
    if(isIdentification()){await playReferences(reference,signal,true);setPhase('answer',answerPrompt());$('answer-options').hidden=false;$('answer-options').innerHTML=availableIndices().sort((a,b)=>SWARAS[a].offset-SWARAS[b].offset).map(i=>`<button data-answer="${i}">${swaraLabel(i)}</button>`).join('');highlightOctaveDots($('answer-options'));updateAnswerEntry();return;}
    if(mode==='sing'){
      await playReferences(reference,signal);
      throwIfAborted(signal);
    }
    if(isMemory()){
      $('note-kicker').textContent='BASE SA';
      await playReferences([0],signal);
      throwIfAborted(signal);
      styled('target-name',swaraLabel(targets[0]));
      styled('target-western','');
      setPhase('ready','Press Start when you are ready to sing.');
      await recallStartCue.wait($('begin'),{hideAfter:false});
      throwIfAborted(signal);
      await sound.unlock();
      throwIfAborted(signal);
      sound.scheduleClickTrack(sound.ctx.currentTime+.06,beatSeconds(),responseTargets.length,0);
      await wait(60,signal);
    }
    setPhase('recording',settings.showNoteCallouts?`Sing ${swaraLabel(responseTargets[0])}.`:isMemory()?'Sing from memory.':'Sing the note you heard.');$('note-kicker').textContent=isMemory()?'SING FROM MEMORY':'YOUR TURN TO SING';
    sound.startRecording();recordStart=performance.now();
    captureFrame();await wait(totalSeconds*1000,signal);cancelAnimationFrame(animation);animation=0;
    const recording=await sound.finishRecording();sound.releaseMic();
    const result=scorePitch(samples,responseTargets,beatSeconds(),settings.base,tolerance());finishResult(result,recording);
  }catch(e){if(signal.aborted||e.name==='AbortError')return;cancelAnimationFrame(animation);sound.stopNotes();await sound.finishRecording();sound.releaseMic();setPhase('idle','Microphone is not available.');const message=e.name==='NotAllowedError'?'Microphone access was declined. Enable it in your browser’s site settings, then begin again. You can still use the listening exercises.':e.name==='NotFoundError'?'No microphone was found. Connect a microphone, then try again.':e.name==='NotReadableError'?'Your microphone is busy. Close other recording apps and try again.':e.message||'Audio could not start. Please try again.';toast(message);}
}
function captureFrame(){
  if(phase!=='recording'||!sound.analyser)return;
  const now=performance.now(),t=(now-recordStart)/1000;const current=Math.min(responseTargets.length-1,Math.floor(t/beatSeconds()));
  if(current!==pitchFillNote){resetPitchFill();pitchFillNote=current;}
  if(now-lastSample>=50){
    const sampleMs=lastSample?now-lastSample:Math.min(now-recordStart,50);
    lastSample=now;sound.analyser.getFloatTimeDomainData(micBuffer);
    const frequency=detectLivePitch(micBuffer,sound.ctx.sampleRate);
    if(frequency)advancePitchFill(sampleMs,frequency,responseTargets[current]);
    samples.push({t,hz:frequency||null,index:responseTargets[current]});
  }
  styled('target-name',swaraLabel(responseTargets[current]));styled('target-western',isMemory()?'':noteReadout(responseTargets[current]));
  styled('phase-label',settings.showNoteCallouts?`Sing ${swaraLabel(responseTargets[current])}${responseTargets.length>1?` · note ${current+1} of ${responseTargets.length}`:''}.`:`Sing${responseTargets.length>1?` · note ${current+1} of ${responseTargets.length}`:''}.`);$('phase-time').textContent=`${Math.max(0,Math.ceil(totalSeconds-t))}s`;
  [...$('sequence').children].forEach((el,i)=>el.classList.toggle('current',current===i));animation=requestAnimationFrame(captureFrame);
}
function cancelExercise(){
  controller?.abort();recallStartCue.cancel();stopComparison();cancelAnimationFrame(animation);sound.stopNotes();sound.finishRecording();sound.releaseMic();previewing=false;
  $('note-kicker').textContent=isIdentification()?'HEAR SA FIRST':isMemory()?'FROM MEMORY':'YOUR REFERENCE';
  styled('target-name',isIdentification()?'?':swaraLabel(targets[0]));
  styled('target-western',isIdentification()?senseOrder():isMemory()?'':noteReadout(targets[0]));
  setPhase('idle',idlePrompt());$('answer-options').hidden=true;resetPitchFill();
}
function answer(index){
  if(phase!=='answer'||answers.length>=targets.length)return;
  answers.push(index);
  updateAnswerEntry();
}
function updateAnswerEntry(){
  if(!isIdentification())return;
  [...$('sequence').children].forEach((el,i)=>{setOctaveText(el,answers[i]===undefined?'?':swaraLabel(answers[i]));el.classList.toggle('chosen',answers[i]!==undefined);});
  $('answer-undo').disabled=answers.length===0;
  $('answer-clear').disabled=answers.length===0;
  $('answer-submit').disabled=answers.length!==targets.length;
  if(phase==='answer')styled('phase-label',answerPrompt());
}
function submitAnswer(){
  if(phase!=='answer'||answers.length!==targets.length)return;
  const details=targets.map((target,n)=>{
    const correct=answers[n]===target;
    return {index:target,accuracy:correct?100:0,pass:correct,cents:null,stability:null,detected:true};
  });
  styled('target-name',targets.length===1?swaraLabel(targets[0]):'✓');
  styled('target-western',targets.map(swaraLabel).join(' · '));
  const average=Math.round(details.reduce((sum,n)=>sum+n.accuracy,0)/details.length);
  finishResult({accuracy:details.every(n=>n.pass)?average:Math.min(average,59),pass:details.every(n=>n.pass),voiced:true,details,identification:true,answers:[...answers]});
}
function finishResult(result,recording=null){
  setPhase('result',result.pass?'A good note to build on.':isMemory()?'Try the swara again from memory.':'Listen again. There’s room to grow.');$('note-kicker').textContent=isMemory()?'FROM MEMORY':'YOUR REFERENCE';$('sequence').querySelectorAll('span').forEach(el=>el.classList.remove('current'));
  const entry=compactPracticeResult({time:Date.now(),step,mode,raga:settings.raga,base:settings.base,level:settings.level,tempo:settings.tempo,score:result.accuracy});
  if(entry){history.push(entry);save();updateDaily();}
  let heading=result.pass?'That’s the sound. Keep it with you.':!result.voiced?'Let’s find your voice.':isMemory()?'A small adjustment. Try again.':'A small adjustment. Another listen.';
  let body='';
  if(result.identification){
    const names=targets.map(swaraLabel).join(' · ');
    const heard=result.answers.map(swaraLabel).join(' · ');
    heading=result.pass?'Your ear found it.':'Listen to the sequence once more.';
    body=result.pass?`You named ${names} in the right order.`:`The sequence was ${names}. You named ${heard}. Replay it, then try again.`;
  }
  else if(!result.voiced)body=`We didn’t hear enough of a steady note to evaluate. Move a little closer to your microphone and sing a comfortable, sustained vowel.${isMemory()?' Try the named swara again.':' Play the swara again if you need a reminder.'}`;
  else if(result.pass)body=isMemory()?`You found ${targets.map(swaraLabel).join(' · ')} after hearing base Sa. Keep that sound in mind for the next exercise.`:'You sang the full sequence, starting with Sa. Keep listening for a smooth transition to each note.';
  else{const d=result.details.find(d=>!d.pass);const note=swaraLabel(d.index);if(!d.detected)body=`We didn’t hear a sustained ${note} in its response window. Follow the note cue and hold each swara until the next prompt.`;else if(Math.abs(d.cents)>700)body=`Your ${note} landed in a different register from the target. ${isMemory()?'Recall its pitch':'Listen to the octave'}, then try again. Choose a more comfortable base shruthi if needed.`;else if(Math.abs(d.cents)>tolerance())body=`Your ${note} was about ${Math.abs(Math.round(d.cents))} cents ${d.cents>0?'high':'low'}. ${d.cents>0?'Ease down':'Lift gently'} toward the target, then hold it steady.`;else if(d.coverage<.6)body=`You found ${note}, but did not hold it through the beat. Keep the sound going until the next note.`;else body=`You found ${note}, but it drifted during the hold. ${isMemory()?'Try again':'Listen again'}, keep your breath relaxed, and aim for a steadier line.`;if(attempt>=3)body+=' You’ve given this note three tries. Take a breath or move to a different note.';}
  const recallMarkup=isMemory()?`<div class="recall-heard"><h4>Hear the ${targets.length===1?'note':'notes'}</h4>${result.details.map((detail,position)=>{
    const label=swaraLabel(detail.index);
    const missed=!detail.pass&&detail.detected&&Number.isFinite(detail.cents);
    const reading=missed?livePitchReading(swaraHz(settings.base,detail.index)*2**(detail.cents/1200),settings.base):null;
    const message=reading?`You sang ${reading.swara} (${reading.western})${reading.tuning==='In tune'?'':` · ${reading.tuning}`}. The note was ${label}.`:label;
    return `<div><p>${targets.length>1?`Note ${position+1}: `:''}${message}</p></div>`;
  }).join('')}</div>`:'';
  const playback=isIdentification()?playbackButtons('Play your choices'):playbackButtons('Play what you sang',!!recording,{requestedLabel:'Play what is asked'});
  const weakNotes=result.details.map((detail,position)=>({detail,position})).filter(({detail})=>detail.accuracy<60);
  const weakMarkup=!result.identification&&weakNotes.length?`<p>Below 60%: ${weakNotes.map(({detail,position})=>`${responseTargets.length>1?`note ${position+1} `:''}${swaraLabel(detail.index)} (${detail.accuracy}%)`).join(', ')}.</p>`:'';
  const circleMarkup=result.identification?'':noteCircleDetailsMarkup(result.details,(detail,position)=>`${result.details.length>1?`Note ${position+1} · `:''}${swaraLabel(detail.index)}`,{open:true});
    $('exercise-panel').classList.add('show-result');$('exercise-panel').classList.toggle('memory-result',isMemory());$('feedback').hidden=false;$('feedback').innerHTML=`<h3>${heading}</h3><p>${body}</p>${weakMarkup}${result.identification?`<div class="feedback-stat">Score: ${result.accuracy}%</div>`:`<div class="feedback-stat">Phrase score: ${result.accuracy}% · each swara needs at least 60%${!result.voiced?' · No reliable voice detected':''}</div>`}${entry?'<button class="secondary-button score-save-button" id="save-result-score">Save score</button>':''}${playback}${circleMarkup}<div class="result-notes">${result.details.map(d=>`<span>${swaraLabel(d.index)} · ${d.detected?d.accuracy+'%':'not heard'}${d.stability!==null&&d.stability!==undefined?' · '+Math.round(d.stability)+'¢ variation':''}</span>`).join('')}</div>${recallMarkup}<div class="feedback-actions"><button class="primary-button" id="next-exercise">Next exercise</button><button class="secondary-button" id="retry-exercise">${isMemory()?'Try again':'Listen & retry'}</button></div>`;
  highlightOctaveDots($('feedback'));
  if(playback)feedbackStop=attachFeedbackPlayback($('feedback'),{sound,playRequested:startAt=>scheduleFeedbackNotes(targets,startAt),playAnswer:isIdentification()?startAt=>scheduleFeedbackNotes(result.answers,startAt):null,recording,togetherAnswerDelay:isMemory()?referenceDuration():0,onError:()=>toast('The comparison could not play. Try again.')});
  $('next-exercise').onclick=nextExercise;$('retry-exercise').onclick=()=>{attempt++;if(mode==='sing'){renderExercise(false);begin();}else begin();};
  if(entry)$('save-result-score').onclick=event=>{if(saveLongTermScore(practiceJournalEntry(entry))){event.currentTarget.textContent='Saved';event.currentTarget.disabled=true;}else toast('Score could not be saved on this device.');};
}
function nextExercise(){
  cancelExercise();exercise++;attempt=1;
  samples=[];renderExercise();
  if(mode==='sing'||isIdentification())begin();
}
function updateDaily(){const today=new Date().toDateString();const n=history.filter(h=>new Date(h.time).toDateString()===today).length;$('today-count').innerHTML=`${n} <span>/ 8</span>`;$('goal-ring').style.strokeDashoffset=String(125.67*(1-Math.min(n/8,1)));}
function updateDroneButton(){$('drone-toggle').setAttribute('aria-pressed',String(drone));$('drone-toggle').setAttribute('aria-label',`Shruthi drone: ${drone?'on':'off'}; P̣a, Sa, Sa at 30 BPM`);$('drone-status').textContent=drone?'On':'Off';}
function showView(next){
  if(view!==next){
    if(busy())cancelExercise();
    if(view==='practice')stopComparison();
    if(view==='tools')tools?.stop();
    if(view==='session')session?.stop();
    if(view==='sarali')sarali?.stop();
    if(view==='alankara')alankara?.stop();
    sound.stopNotes();
  }
  view=next;
  document.querySelectorAll('.view').forEach(el=>el.hidden=el.id!==`${next}-view`);
  document.querySelectorAll('[data-view]').forEach(el=>{const active=el.dataset.view===next&&!(next==='session'&&session?.isWarmup())&&!(next==='tools'&&tools?.isFind());el.classList.toggle('active',active);el.setAttribute('aria-current',active?'page':'false');});
  syncPath();
  if(next==='progress')renderProgress();
  if(next==='library')renderLibrary();
  if(next==='tools')tools?.render();
  if(next==='sarali')sarali?.render();
  if(next==='alankara')alankara?.render();
}
function renderProgress(){
  const recentPractice=history.filter(entry=>entry.time>=Date.now()-SCORE_WINDOW_MS);
  const scores=[...readScoreJournal(),...recentPractice.map(practiceJournalEntry)];
  const longTerm=readLongTermScores();
  const ragaNames=Object.fromEntries(RAGA_LIST.map(raga=>[raga.id,raga.name]));
  const count=scores.length,avg=count?Math.round(scores.reduce((sum,entry)=>sum+entry.score,0)/count):0;
  const dates=new Set(scores.map(entry=>new Date(entry.time).toDateString()));
  let content=`<p class="eyebrow">YOUR PRACTICE JOURNAL</p><h1 class="progress-intro">Small steps, lasting progress.</h1><p class="page-description">Your session scores are saved on this device. Save individual scores below to keep them long term.</p><h2 class="section-title">Last 30 days</h2>`;
  if(!count){content+='<div class="empty-progress"><div><h2>Your first note starts the story.</h2><p>Complete a practice exercise to see your score here.</p></div><button class="primary-button" data-back-practice>Begin practice</button></div>';}
  else{
    content+=`<div class="progress-stats"><div><span class="label">SESSIONS</span><strong>${count}</strong></div><div><span class="label">AVERAGE SCORE</span><strong>${avg}%</strong></div><div><span class="label">DAYS OF PRACTICE</span><strong>${dates.size}</strong></div></div>${progressJournalMarkup(scores,ragaNames,noteName,{canSave:true,savedScores:longTerm})}`;
  }
  content+=`<h2 class="section-title" id="long-term-heading">Saved scores · ${longTerm.length}/${LONG_TERM_LIMIT}</h2><div id="long-term-list">${longTerm.length?progressJournalMarkup(longTerm,ragaNames,noteName):'<p class="journal-empty">Use Save score on a result or in the 30-day history. When you save more than 30, the oldest saved score is removed.</p>'}</div><p class="field-note">Only session scores and exercise settings are saved. Note feedback is shown when you finish an exercise.</p>`;
  $('progress-view').innerHTML=content;
  $('progress-view').querySelector('[data-back-practice]')?.addEventListener('click',()=>showView('practice'));
  $('progress-view').onclick=event=>{
    const button=event.target.closest('[data-save-score]');if(!button)return;
    const entry=scores.find(score=>scoreIdentity(score)===button.dataset.saveScore);
    if(!entry)return;
    if(!saveLongTermScore(entry)){toast('Score could not be saved on this device.');return;}
    const saved=readLongTermScores(),savedKeys=new Set(saved.map(scoreIdentity));
    $('progress-view').querySelectorAll('[data-save-score]').forEach(item=>{const stored=savedKeys.has(item.dataset.saveScore);item.disabled=stored;item.textContent=stored?'Saved':'Save score';});
    $('long-term-heading').textContent=`Saved scores · ${saved.length}/${LONG_TERM_LIMIT}`;
    $('long-term-list').innerHTML=progressJournalMarkup(saved,ragaNames,noteName);
  };
}
function renderLibrary(){
  const cards=RAGA_LIST.map(raga=>{
    const selected=raga.id===settings.raga;
    const ascent=raga.ascent.map(note=>swaraDisplay(note,{short:true})).join(' ');
    const descent=raga.descent.map(note=>swaraDisplay(note,{short:true})).join(' ');
    return `<article class="raga-card${selected?' selected':''}" data-raga-name="${raga.name.toLowerCase()}"><div class="raga-card-heading"><span class="label">${raga.number?`${String(raga.number).padStart(2,'0')} · `:''}${raga.type}</span>${selected?'<span class="raga-current">Selected</span>':''}</div><h2>${raga.name}</h2><p>${raga.description}</p><div class="raga-scale"><span>Ārohaṇa</span><strong>${ascent}</strong><span>Avarohaṇa</span><strong>${descent}</strong></div><div class="raga-actions"><button class="secondary-button" data-practice-raga="${raga.id}" aria-label="Practice ${raga.name}">${selected?'Continue practice':'Practice this raga'}</button><a href="${raga.source}" target="_blank" rel="noopener noreferrer">Scale source ↗</a></div></article>`;
  }).join('');
  $('library-view').innerHTML=`<p class="eyebrow">THE SWARA LIBRARY</p><h1 class="progress-intro">Choose a raga.</h1><p class="page-description">Explore the note sets, then practice listening, naming, or singing in the selected raga.</p><p class="library-note">Seven swara names share twelve pitch positions in an octave. A raga chooses specific variants; some use different notes while ascending and descending.</p><div class="raga-search"><label for="raga-search">Find a raga</label><input id="raga-search" type="search" placeholder="Search 100 ragas" autocomplete="off"><span id="raga-count">100 ragas</span></div><div class="raga-grid">${cards}</div><h2 class="section-title">Notes in ${RAGAS[settings.raga].name}</h2><table class="data-table"><thead><tr><th>SWARA</th><th>VARIANT</th><th>WESTERN NOTE</th><th>FREQUENCY</th><th>LISTEN</th></tr></thead><tbody>${RAGA_NOTES.map((s,i)=>`<tr><td>${swaraDisplay(s)}</td><td>${swaraDisplay(s,{short:true})}</td><td>${noteName(settings.base+s.offset)}</td><td>${swaraHz(settings.base,i).toFixed(2)} Hz</td><td><button class="secondary-button" data-library-note="${i}" aria-label="Listen to ${swaraDisplay(s)}">▷</button></td></tr>`).join('')}</tbody></table><p class="field-note">Pitches are relative to your selected Sa (${noteName(settings.base)}) and use equal temperament. These exercises use plain notes; characteristic phrases, gamakas, and intonation need guided listening beyond this pitch chart.</p>`;
  highlightOctaveDots($('library-view'));
  $('raga-search').oninput=event=>{
    const query=event.target.value.trim().toLowerCase();let count=0;
    $('library-view').querySelectorAll('.raga-card').forEach(card=>{card.hidden=!card.dataset.ragaName.includes(query);if(!card.hidden)count++;});
    $('raga-count').textContent=`${count} ${count===1?'raga':'ragas'}`;
  };
  $('library-view').querySelectorAll('[data-practice-raga]').forEach(button=>button.onclick=()=>{selectRaga(button.dataset.practiceRaga);showView('practice');});
  $('library-view').querySelectorAll('[data-library-note]').forEach(b=>b.onclick=async()=>{await sound.unlock();sound.stopNotes();const note=SWARAS[Number(b.dataset.libraryNote)];sound.reference(settings.base+note.offset,referenceDuration(),note.variant);});
}
function syncPath(){document.querySelectorAll('[data-step]').forEach(b=>b.classList.toggle('active',view==='practice'&&Number(b.dataset.step)===step));const warmup=document.querySelector('[data-warmup]'),active=view==='session'&&session?.isWarmup();warmup.classList.toggle('active',active);warmup.setAttribute('aria-current',active?'page':'false');const find=document.querySelector('[data-find-shruthi]'),finding=view==='tools'&&tools?.isFind();find.classList.toggle('active',finding);find.setAttribute('aria-current',finding?'page':'false');document.querySelectorAll('[data-mode]').forEach(b=>{b.setAttribute('aria-selected',String(b.dataset.mode===mode));b.textContent=({sing:'Learn',name:'Identify',memory:'Recall'})[b.dataset.mode];});}
function openSettings(){if(busy())return;stopComparison();if(view==='tools')tools?.stop();if(view==='session')session?.stop();if(view==='sarali')sarali?.stop();if(view==='alankara')alankara?.stop();updateConfig();$('settings-dialog').showModal();}
$('settings-open').onclick=openSettings;
$('practice-selection').addEventListener('change',()=>setSelection({base:Number($('practice-base').value),raga:$('practice-raga').value}));
$('practice-tempo').addEventListener('input',event=>{
  const value=Number(event.target.value);
  if(!Number.isInteger(value)||value<25||value>300)return;
  settings.tempo=value;save();renderExercise(false);
});
$('practice-tempo').addEventListener('change',event=>{
  const value=Number(event.target.value);
  settings.tempo=Number.isInteger(value)?Math.max(25,Math.min(300,value)):25;
  event.target.value=String(settings.tempo);save();renderExercise(false);
});
document.querySelectorAll('#octave-options input').forEach(input=>input.addEventListener('change',()=>{
  if(input.id==='practice-sequential'){
    settings.sequential=input.checked;roundPicker.clear();exercise=1;
    cancelExercise();renderExercise();save();
    if(mode==='sing')begin();
    return;
  }
  settings.ranges[step][input.id==='include-lower'?'lower':'upper']=input.checked;
  cancelExercise();attempt=1;roundPicker.clear();renderExercise();save();
  if(mode==='sing')begin();
}));
$('settings-dialog').querySelector('form').addEventListener('submit',event=>{if(event.submitter?.value!=='save')return;const base=Number($('shruthi-select').value),raga=$('raga-select').value;settings.level=$('level-select').value;settings.showNoteCallouts=$('show-note-callouts').checked;applyCalloutPreference();if(base!==settings.base||raga!==settings.raga)setSelection({base,raga});else{updateConfig();save();}toast('Your practice settings are saved.');});
$('help-open').onclick=()=>$('help-dialog').showModal();
$('drone-toggle').onclick=async()=>{const button=$('drone-toggle'),next=!drone;button.disabled=true;try{await sound.toggleDrone(settings.base,next);drone=next;updateDroneButton();}catch{drone=false;updateDroneButton();toast('Audio could not start. Try again.');}finally{button.disabled=false;}};
$('answer-options').onclick=e=>{const b=e.target.closest('[data-answer]');if(b)answer(Number(b.dataset.answer));};
$('answer-undo').onclick=()=>{if(phase==='answer'&&answers.length){answers.pop();updateAnswerEntry();}};
$('answer-clear').onclick=()=>{if(phase==='answer'&&answers.length){answers=[];updateAnswerEntry();}};
$('answer-submit').onclick=submitAnswer;
$('begin').onclick=()=>{if(phase==='result')attempt++;begin();};$('preview-note').onclick=preview;
$('practice-show-note').onchange=event=>{showLiveNote[mode]=event.target.checked;document.querySelector('.practice-layout').classList.toggle('show-live-note',event.target.checked);};
// Tabs follow standard keyboard behavior as well as pointer interaction.
const tabs=[...document.querySelectorAll('[data-mode]')];tabs.forEach((b,i)=>{b.onclick=()=>{if(mode===b.dataset.mode)return;cancelExercise();mode=b.dataset.mode;attempt=1;samples=[];syncPath();renderExercise();if(mode==='sing')begin();};b.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const index=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[index].focus();tabs[index].click();}};});
document.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{cancelExercise();step=Number(b.dataset.step);mode='sing';attempt=1;samples=[];syncPath();renderExercise();showView('practice');begin();});
document.querySelector('[data-find-shruthi]').onclick=()=>{tools.openFind();showView('tools');};
document.querySelector('[data-warmup]').onclick=()=>{session.loadWarmup({base:settings.base,raga:settings.raga});showView('session');};
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{if(b.dataset.view==='session')session.openBuilder();if(b.dataset.view==='tools')tools.openTools();showView(b.dataset.view);});
document.querySelector('.brand').onclick=e=>{e.preventDefault();showView('practice');};
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(busy())cancelExercise();stopComparison();tools?.stop();session?.stop();sarali?.stop();alankara?.stop();}});
window.addEventListener('pagehide',()=>{stopComparison();session?.stop();sarali?.stop();alankara?.stop();sound.shutdown();});
tools=createTools({sound,getSettings:()=>settings,getNotes:()=>RAGA_NOTES,onSelection:setSelection});
session=createPracticeSession({sound,getSettings:()=>settings,onSelection:setSelection});
sarali=createSaraliVarasai({sound,getSettings:()=>settings,onSelection:setSelection});
alankara=createAlankaras({sound,getSettings:()=>settings,onSelection:setSelection});
applyCalloutPreference();updateConfig();updateDroneButton();syncPath();renderExercise();highlightOctaveDots(document.body);
if(historyNeedsCompaction)save();
readScoreJournal();
