import {RAGAS,midiHz} from './music.js?v=20261211-9';
import {selectionFields} from './selection.js?v=20261211-2';
import {detectLivePitch} from './swara-live-core.js?v=20261211-5';
import {liveReadoutMarkup,clearLiveReadout,showLiveReadout} from './live-readout.js?v=20261211-5';
import {scorePatternLine,shouldRetryPatternLine,lineFeedbackMarkup,patternSummaryMarkup} from './pattern-feedback.js?v=20261212-2';
import {playbackButtons,attachFeedbackPlayback,linePlaybackSegments} from './feedback-playback.js?v=20261211-8';
import {createLineRecordings} from './line-recordings.js?v=20261211-8';
import {feedbackPauseSeconds} from './tempo-guide.js?v=20261127-8';
import {noteWindows,setPitchCircleNote} from './pitch-circle.js?v=20261211-2';
import {bestLineAttempts,summarizeLineScores} from './score-summary.js?v=20261206-1';
import {recordScore,saveLongTermScore} from './score-journal.js?v=20261206-3';
import {highlightOctaveDots,setOctaveText} from './octave-notation.js?v=20261211-5';
import {createRecallStart} from './recall-start.js?v=20261213-1';

// The source lesson uses seven scale degrees. In five-note ragas, omitted
// swaras move their beats to the end of each line so Aadi taalam stays intact.
const PATTERNS=[
  ['s r g m | p d | n S','S n d p | m g | r s'],
  ['s r - s r - | s r | g m','s r g m | p d | n S','S n - S n - | S n | d p','S n d p | m g | r s'],
  ['s r g - s | r g - | s r','s r g m | p d | n S','S n d - S | n d - | S n','S n d p | m g | r s'],
  ['s r g m - | s r | g m -','s r g m | p d | n S','S n d p - | S n | d p -','S n d p | m g | r s'],
  ['s r g m | p , - | s r','s r g m | p d | n S','S n d p | m , - | S n','S n d p | m g | r s'],
  ['s r g m | p d - | s r','s r g m | p d | n S','S n d p | m g - | S n','S n d p | m g | r s'],
  ['s r g m | p d | n ,','s r g m | p d | n S','S n d p | m g | r ,','S n d p | m g | r s'],
  ['s r g m | p m | g r','s r g m | p d | n S','S n d p | m p | d n','S n d p | m g | r s'],
  ['s r g m | p m | d p','s r g m | p d | n S','S n d p | m p | g m','S n d p | m g | r s'],
  ['s r g m | p , | g m','p , , , | p , | , ,','g m p d | n d | p m','g m p - g | m g | r s'],
  ['S , n d | n , | d p','d , p m | p , | p ,','g m p d | n d | p m','g m p - g | m g | r s'],
  ['S S n d | n n | d p','d d p m | p , | p ,','g m p d | n d | p m','g m p - g | m g | r s'],
  ['s r g r | g , - | g m','p m p , - | d p | d ,','m p d p | d n | d p','m p d p | m g | r s'],
  ['s r g m | p , | p ,','d d p , | m m | p ,','d n S , | S n | d p','S n d p | m g | r s']
];

const code=note=>note.offset===12?"S'":note.variant.replace(/[₁₂₃]/g,n=>({'₁':'1','₂':'2','₃':'3'})[n]);
const noteForToken=(token,raga)=>token==='S'?raga.notes.at(-1):raga.notes.find(item=>item.offset!==12&&item.variant[0].toLowerCase()===token);
const hold=()=>({code:'~',label:'—',hold:true});

function adaptFiveNoteLine(line,raga){
  const bars=line.split('|').map(bar=>bar.trim().split(/\s+/).filter(token=>token!=='-'));
  const beats=[];
  let sourceNote=null;
  for(const bar of bars)for(const token of bar){
    if(token===','){
      if(sourceNote&&noteForToken(sourceNote,raga))beats.push(hold());
      continue;
    }
    sourceNote=token;
    const note=noteForToken(token,raga);
    if(note)beats.push({code:code(note),label:note.offset===12?'Ṡ':note.variant,hold:false});
  }
  const total=bars.reduce((sum,bar)=>sum+bar.length,0);
  if(!beats.some(beat=>!beat.hold)){
    const offsets={s:0,r:2,g:4,m:5,p:7,d:9,n:11,S:12};
    const target=offsets[sourceNote]??0;
    const nearest=[...raga.notes].sort((a,b)=>Math.abs(a.offset-target)-Math.abs(b.offset-target))[0];
    beats.push({code:code(nearest),label:nearest.offset===12?'Ṡ':nearest.variant,hold:false});
  }
  while(beats.length<total)beats.push(hold());
  let offset=0;
  return bars.map(bar=>{const section=beats.slice(offset,offset+bar.length);offset+=bar.length;return section;});
}

export function adaptNotationLine(line,raga){
  if(raga.notes.length===6)return adaptFiveNoteLine(line,raga);
  let previous=null;
  return line.split('|').map(bar=>bar.trim().split(/\s+/).flatMap(token=>{
    if(token==='-')return [];
    if(token===',')return previous?[hold()]:[];
    const note=noteForToken(token,raga);
    if(!note){
      if(previous)return [hold()];
      const degrees='srgmpdn',target=degrees.indexOf(token);
      const nearest=raga.notes.filter(item=>item.offset!==12).sort((a,b)=>Math.abs(degrees.indexOf(a.variant[0].toLowerCase())-target)-Math.abs(degrees.indexOf(b.variant[0].toLowerCase())-target))[0];
      previous=nearest;
      return [{code:code(nearest),label:nearest.variant,hold:false}];
    }
    previous=note;
    return [{code:code(note),label:note.offset===12?'Ṡ':note.variant,hold:false}];
  })).filter(bar=>bar.length);
}

export function saraliPattern(ragaId,index){
  const raga=RAGAS[ragaId];
  if(!raga||!Number.isInteger(index)||index<0||index>=PATTERNS.length)throw new Error('Choose a Sarali Varasai pattern.');
  const midpoint=PATTERNS[index].length/2;
  const lines=PATTERNS[index].map((line,lineIndex)=>adaptNotationLine(line,{notes:lineIndex<midpoint?raga.ascent:[...raga.descent].reverse()}));
  return {lines,notes:lines.map(bars=>bars.flat().map(beat=>beat.code).join(' ')).join('\n')};
}

export function saraliTeachingGroups(beats){
  if(beats.length!==8)throw new Error('A Sarali Varasai line must have eight beats.');
  return [1,2,4,8].flatMap(size=>Array.from({length:8/size},(_,part)=>{
    const startBeat=part*size,phrase=beats.slice(startBeat,startBeat+size).map(beat=>({...beat}));
    if(phrase[0].hold){
      const preceding=beats.slice(0,startBeat).reverse().find(beat=>!beat.hold);
      if(!preceding)throw new Error('A Sarali Varasai line cannot start with a hold.');
      phrase[0]={...preceding};
    }
    return {startBeat,size,part:part+1,parts:8/size,beats:phrase};
  }));
}

export function createSaraliVarasai({sound,getSettings,onSelection}){
  const host=document.getElementById('sarali-view');
  const recallStartCue=createRecallStart();
  let selected=0,tempo=25,running=false,runId=0,frame=0,micActive=false,micBuffer=null,previousMidi=null,feedbackStop=null,showNoteLearn=false,showNoteRecall=true,activeJustSing=false;
  const lineRecordings=createLineRecordings(sound);
  const $=id=>host.querySelector('#'+id);
  function showLineWindow(lineIndex){
    host.querySelectorAll('[data-score-line]').forEach(row=>{
      const index=Number(row.dataset.scoreLine);
      row.hidden=Math.abs(index-lineIndex)>1;
      row.classList.toggle('current',index===lineIndex);
    });
  }
  function stop(message='',preserveRecordings=false){
    runId++;running=false;recallStartCue.cancel();host.classList.remove('learn-mode');cancelAnimationFrame(frame);frame=0;
    feedbackStop?.();feedbackStop=null;sound.finishRecording();
    if(!preserveRecordings)lineRecordings.clear();
    if(micActive){sound.releaseMic();micActive=false;micBuffer=null;}
    sound.stopNotes();
    host.querySelectorAll('[data-score-line]').forEach(row=>{row.hidden=false;row.classList.remove('current');});
    host.querySelectorAll('[data-sarali-beat]').forEach(note=>note.classList.remove('current-beat','teaching-beat'));
    clearLiveReadout(host,'sarali');previousMidi=null;
    const readout=host.querySelector('.line-live-readout');if(readout)readout.hidden=true;
    const play=$('sarali-practice');
    if(play){play.textContent='Listen and Sing';play.disabled=false;}
    const memory=$('sarali-just-sing');
    if(memory){memory.textContent='Sing';memory.disabled=false;}
    host.querySelectorAll('[data-pattern],#sarali-base,#sarali-raga,#sarali-tempo').forEach(el=>el.disabled=false);
    if(message&&$('sarali-status'))$('sarali-status').textContent=message;
  }
  function render(){
    if(running)stop();
    else{feedbackStop?.();feedbackStop=null;lineRecordings.clear();}
    const settings=getSettings(),raga=RAGAS[settings.raga],pattern=saraliPattern(settings.raga,selected);
    host.innerHTML=`<div class="session-heading"><p class="eyebrow">LEARNING PATH · 03</p><h1>Sarali Varasai.</h1></div>
      <div class="sarali-panel"><div class="sarali-top">${selectionFields('sarali',settings)}</div>
      <p class="sarali-scale">${raga.notes.map(note=>note.variant).join(' &nbsp; ')}</p>
      <p class="sarali-instruction">Listen and Sing builds each line one note at a time, then in groups of two, four, and eight. For Sing, press Start when you are ready; beat clicks keep the set tempo.</p>
      <label class="sarali-tempo-label">Tempo (BPM) <input id="sarali-tempo" type="number" min="25" max="300" step="1" value="${tempo}"></label>
      <div class="sarali-picker" role="group" aria-label="Sarali Varasai patterns">${PATTERNS.map((_,i)=>`<button type="button" data-pattern="${i}" aria-pressed="${i===selected}">${String(i+1).padStart(2,'0')}</button>`).join('')}</div>
      <div class="sarali-actions"><button id="sarali-practice" class="primary-button" type="button">Listen and Sing</button><button id="sarali-just-sing" class="secondary-button" type="button">Sing</button><button id="sarali-recall-start" class="primary-button" type="button" hidden>Start</button><label class="show-note-label"><input id="sarali-show-note" type="checkbox" aria-controls="sarali-pitch-circle" ${showNoteLearn?'checked':''}> Show note</label></div>
      <p id="sarali-status" class="session-status" role="status">Ready for pattern ${selected+1}.</p>
      <div id="sarali-stage" class="session-stage pattern-stage"><div class="session-stage-top"><span class="label">CURRENT SWARA</span><span id="sarali-count">${pattern.lines.length} lines</span></div><strong id="sarali-current">—</strong>
      <div class="sarali-score"><h2>Pattern ${String(selected+1).padStart(2,'0')}</h2>${pattern.lines.map((bars,line)=>`<div class="sarali-score-line" data-score-line="${line}"><span class="sarali-line-number">${line+1}</span>${bars.map((bar,barIndex)=>`<span class="sarali-bar">${bar.map((beat,beatIndex)=>`<span class="${beat.hold?'hold':''}" data-sarali-beat="${bars.slice(0,barIndex).reduce((sum,part)=>sum+part.length,0)+beatIndex}" aria-label="${beat.hold?'Hold previous swara':beat.label}">${beat.label}</span>`).join('')}</span>`).join('')}</div>`).join('')}</div>
      <div id="sarali-line-feedback" class="pattern-line-feedback" role="status" aria-live="polite" hidden></div>
      ${liveReadoutMarkup('sarali')}<div class="session-progress"><i id="sarali-progress-fill"></i></div></div>
      <div id="sarali-results" class="session-results" hidden></div>
      <p class="sarali-source">Adapted from “Sarali Varisai” in <em>karnATik Beginners’ Lessons Notation</em> (Rani, 2002). In five-note ragas, skipped swaras extend the final note of each line.</p></div>`;
    highlightOctaveDots(host);
    for(const id of ['sarali-base','sarali-raga'])host.querySelector(`#${id}`).onchange=()=>onSelection({base:Number(host.querySelector('#sarali-base').value),raga:host.querySelector('#sarali-raga').value});
    host.querySelectorAll('[data-pattern]').forEach(button=>button.onclick=()=>{selected=Number(button.dataset.pattern);render();});
    $('sarali-tempo').oninput=()=>{const value=Number($('sarali-tempo').value);if(Number.isInteger(value)&&value>=25&&value<=300)tempo=value;};
    $('sarali-tempo').onchange=()=>{const value=Number($('sarali-tempo').value);tempo=Number.isInteger(value)?Math.max(25,Math.min(300,value)):25;$('sarali-tempo').value=tempo;};
    $('sarali-practice').onclick=()=>running?stop('Stopped. Choose a pattern or play again.'):start();
    $('sarali-just-sing').onclick=()=>running?stop('Stopped. Choose a pattern or play again.'):start({justSing:true});
    $('sarali-show-note').onchange=()=>{if(running&&activeJustSing)showNoteRecall=$('sarali-show-note').checked;else showNoteLearn=$('sarali-show-note').checked;host.classList.toggle('show-live-circle',$('sarali-show-note').checked);};
    host.classList.toggle('show-live-circle',showNoteLearn);
  }
  async function waitUntil(time,token){
    const deadline=performance.now()+Math.max(0,time-sound.ctx.currentTime)*1000+3000;
    while(sound.ctx.currentTime<time){
      if(token!==runId)throw new DOMException('Stopped','AbortError');
      if(performance.now()>deadline)throw new Error('Audio playback paused. Start the pattern again.');
      await new Promise(resolve=>setTimeout(resolve,16));
    }
    if(token!==runId)throw new DOMException('Stopped','AbortError');
  }
  function scheduleLine(beats,raga,base,beat,startAt){
    const notesByCode=new Map(raga.notes.map(note=>[code(note),note]));
    const segments=[];
    beats.forEach((item,beatIndex)=>{
      if(item.hold&&segments.length)segments.at(-1).beats++;
      else{
        const note=notesByCode.get(item.code);
        if(!note)throw new Error(`The note ${item.code} is not in this raga.`);
        segments.push({midi:base+note.offset,beatIndex,beats:1});
      }
    });
    segments.forEach(({midi,beatIndex,beats})=>sound.scheduleReference(midi,startAt+beatIndex*beat,beats*beat));
  }
  async function runPhase({lineIndex,beats,phase,attempt,maxAttempts,beat,base,lineCount,token,startAt,startBeat=0,groupLabel='',progressIndex=lineIndex,progressCount=lineCount}){
    const duration=beats.length*beat,samples=[];
    const notesByCode=new Map(RAGAS[getSettings().raga].notes.map(note=>[code(note),note]));
    const windows=noteWindows(beats,item=>midiHz(base+notesByCode.get(item.code).offset));
    const tuningTolerance=({beginner:35,intermediate:25,advanced:15})[getSettings().level]||35;
    let lastLabel='—';
    const cueLabels=beats.map(item=>item.hold?lastLabel:(lastLabel=item.label));
    showLineWindow(lineIndex);
    host.querySelector('.line-live-readout').hidden=phase!=='sing';
    if(phase==='listen'){clearLiveReadout(host,'sarali');previousMidi=null;$('sarali-line-feedback').hidden=true;}
    if(phase==='sing'){$('sarali-line-feedback').hidden=true;clearLiveReadout(host,'sarali');previousMidi=null;}
    let lastMic=0,lastVoiceAt=0;
    const animate=()=>{
      if(!running||token!==runId)return;
      const now=sound.ctx.currentTime,elapsed=Math.max(0,now-startAt);
      const current=Math.min(beats.length-1,Math.floor(elapsed/beat));
      const window=windows[current],noteKey=`${lineIndex}:${startBeat}:${beats.length}:${attempt}:${window.start}`;
      if(phase==='sing')setPitchCircleNote(host,'sarali',noteKey);
      setOctaveText($('sarali-current'),cueLabels[current]);
      $('sarali-count').textContent=`Line ${lineIndex+1} of ${lineCount}${groupLabel?` · ${groupLabel}`:''} · ${phase==='listen'?'Listen':'Sing'}${maxAttempts>1?` · try ${attempt} of ${maxAttempts}`:''}`;
      const location=groupLabel&&groupLabel!=='Full line'?`${groupLabel.toLowerCase()} in line ${lineIndex+1} of ${lineCount}`:`line ${lineIndex+1} of ${lineCount}`;
      $('sarali-status').textContent=`${phase==='listen'?'Listen to':'Sing'} ${location}${maxAttempts>1?` · try ${attempt} of ${maxAttempts}`:''}.`;
      const phaseProgress=phase==='listen'?.5*Math.min(1,elapsed/duration):.5+.5*Math.min(1,elapsed/duration);
      $('sarali-progress-fill').style.width=`${Math.max(parseFloat($('sarali-progress-fill').style.width)||0,100*(progressIndex+phaseProgress)/progressCount)}%`;
      host.querySelectorAll('[data-sarali-beat]').forEach(note=>{
        const sameLine=Number(note.closest('[data-score-line]').dataset.scoreLine)===lineIndex,position=Number(note.dataset.saraliBeat);
        note.classList.toggle('teaching-beat',!!groupLabel&&sameLine&&position>=startBeat&&position<startBeat+beats.length);
        note.classList.toggle('current-beat',sameLine&&position===startBeat+current);
      });
      if(phase==='sing'&&micActive&&now>=startAt&&now-lastMic>=.06){
        lastMic=now;sound.analyser.getFloatTimeDomainData(micBuffer);
        const hz=detectLivePitch(micBuffer,sound.ctx.sampleRate);
        samples.push({t:elapsed,hz:hz||null});
        if(hz){previousMidi=showLiveReadout(host,'sarali',hz,base,previousMidi,{noteKey,targetHz:window.targetHz,durationMs:window.beats*beat*1000,sampleMs:60,tolerance:tuningTolerance});lastVoiceAt=now;}
        else if(now-lastVoiceAt>.7){clearLiveReadout(host,'sarali',{preserveCircle:true});previousMidi=null;}
      }
      frame=requestAnimationFrame(animate);
    };
    frame=requestAnimationFrame(animate);
    try{await waitUntil(startAt+duration,token);}finally{cancelAnimationFrame(frame);frame=0;}
    return samples;
  }
  async function start({justSing=false}={}){
    const settings=getSettings(),raga=RAGAS[settings.raga],pattern=saraliPattern(settings.raga,selected),lines=pattern.lines.map(bars=>bars.flat());
    stop();const token=++runId;
    const activeButton=$(justSing?'sarali-just-sing':'sarali-practice');
    $('sarali-line-feedback').hidden=true;$('sarali-stage').hidden=false;$('sarali-results').hidden=true;
    $('sarali-progress-fill').style.width='0';activeButton.textContent='Preparing…';$('sarali-practice').disabled=true;$('sarali-just-sing').disabled=true;
    $('sarali-status').textContent='Preparing your pattern…';
    host.querySelectorAll('[data-pattern],#sarali-base,#sarali-raga,#sarali-tempo').forEach(el=>el.disabled=true);
    try{
      await sound.unlock();if(token!==runId)return;
      try{await sound.microphone();if(token!==runId){sound.releaseMic();return;}sound.analyser.fftSize=4096;sound.analyser.smoothingTimeConstant=0;micBuffer=new Float32Array(4096);micActive=true;previousMidi=null;}
      catch{if(token!==runId)return;}
      if(justSing&&!micActive)throw new Error('Allow microphone access to use Sing and receive feedback.');
      const beat=60/tempo,tolerance=({beginner:35,intermediate:25,advanced:15})[settings.level]||35,results=[];
      const steps=justSing
        ?lines.map((beats,lineIndex)=>({lineIndex,beats,startBeat:0,size:8,part:1,parts:1}))
        :lines.flatMap((beats,lineIndex)=>saraliTeachingGroups(beats).map(group=>({lineIndex,...group})));
      activeJustSing=justSing;$('sarali-show-note').checked=justSing?showNoteRecall:showNoteLearn;
      running=true;host.classList.toggle('learn-mode',!justSing);host.classList.toggle('show-live-circle',$('sarali-show-note').checked);activeButton.disabled=false;activeButton.textContent='Stop pattern';
      showLineWindow(0);
      $('sarali-stage').scrollIntoView({block:'nearest'});
      let recallStart=0,recallBeats=0;
      if(justSing){
        $('sarali-status').textContent=`Press Start when you are ready to sing at ${tempo} BPM.`;
        $('sarali-count').textContent='Recall · press Start';
        await recallStartCue.wait($('sarali-recall-start'));
        if(token!==runId)return;
        await sound.unlock();
        if(token!==runId)return;
        recallStart=sound.ctx.currentTime+.06;
        sound.scheduleClickTrack(recallStart,beat,lines.reduce((sum,line)=>sum+line.length,0),0);
        await waitUntil(recallStart,token);sound.startRecording();
      }
      for(let stepIndex=0;stepIndex<steps.length;stepIndex++){
        const {lineIndex,beats,startBeat,size,part,parts}=steps[stepIndex];
        const fullLine=justSing||size===8,groupLabel=justSing?'':fullLine?'Full line':`${size} ${size===1?'note':'notes'} · ${part}/${parts}`;
        const attempts=[],maxAttempts=!justSing&&micActive?3:1;
        for(let attempt=1;attempt<=maxAttempts;attempt++){
          if(!justSing){
            const refStart=sound.ctx.currentTime+.1;
            scheduleLine(beats,raga,settings.base,beat,refStart);
            await runPhase({lineIndex,beats,phase:'listen',attempt,maxAttempts,beat,base:settings.base,lineCount:lines.length,token,startAt:refStart,startBeat,groupLabel,progressIndex:stepIndex,progressCount:steps.length});
            await waitUntil(sound.ctx.currentTime+.25,token);
          }
          const singStart=justSing?recallStart+recallBeats*beat:sound.ctx.currentTime+.1;
          if(!justSing&&fullLine&&micActive){await waitUntil(singStart,token);sound.startRecording();}
          const samples=await runPhase({lineIndex,beats,phase:'sing',attempt,maxAttempts,beat,base:settings.base,lineCount:lines.length,token,startAt:singStart,startBeat,groupLabel,progressIndex:stepIndex,progressCount:steps.length});
          const recorded=!justSing&&fullLine&&micActive?await sound.finishRecording():null;
          if(justSing)recallBeats+=beats.length;
          host.querySelector('.line-live-readout').hidden=true;
          if(micActive){
            const result=scorePatternLine(samples,beats,beat,settings.base,raga.notes,tolerance,code);
            if(fullLine){attempts.push(result);if(recorded)lineRecordings.keep(lineIndex,result.score);}
            if(justSing)break;
            $('sarali-line-feedback').innerHTML=lineFeedbackMarkup(lineIndex,attempt,result,raga.notes,{singlePass:justSing,lastLine:lineIndex===lines.length-1,groupLabel:fullLine?'':groupLabel});
            highlightOctaveDots($('sarali-line-feedback'));
            $('sarali-line-feedback').hidden=false;
            const retry=!justSing&&shouldRetryPatternLine(result.score,attempt);
            await waitUntil(sound.ctx.currentTime+feedbackPauseSeconds(retry),token);
            if(!retry)break;
          }else{
            if(!fullLine)break;
            $('sarali-line-feedback').innerHTML=`<strong>Line ${lineIndex+1} complete</strong><p>Allow microphone access for a score.</p>`;
            $('sarali-line-feedback').hidden=false;
            await waitUntil(sound.ctx.currentTime+1.2,token);
          }
        }
        if(fullLine)results.push({attempts});
      }
      const recording=justSing?await sound.finishRecording():null;
      stop('Pattern complete. Choose another pattern above or replay this one.',true);
      $('sarali-progress-fill').style.width='100%';$('sarali-stage').hidden=true;
      const needsPractice=justSing&&results.some(line=>line.attempts[0]?.score<60);
      const hasScores=results.length>0&&results.every(line=>line.attempts.length);
      const sessionScore=hasScores?summarizeLineScores(bestLineAttempts(results).map(line=>line.score)).score:null;
      const scoreEntry=hasScores?{time:Date.now(),id:`sarali:${selected}`,label:`Sarali Varasai · ${String(selected+1).padStart(2,'0')}`,raga:settings.raga,base:settings.base,mode:justSing?'Recall':'Learn',tempo,level:settings.level,score:sessionScore}:null;
      const saved=!hasScores||recordScore(scoreEntry,scoreEntry.time);
      const learnedRecordings=lineRecordings.all();
      $('sarali-results').innerHTML=patternSummaryMarkup(results,raga.notes,tolerance,{singlePass:justSing,linePlaybackMarkup:index=>playbackButtons('Play what you sang',justSing?!!recording:!!learnedRecordings[index],{line:index,requestedLabel:'Play what is asked'})})+(scoreEntry&&saved?'<button class="secondary-button score-save-button" type="button" data-save-current-score>Save score</button>':'')+(saved?'':'<p class="field-note">This score could not be saved on this device.</p>')+(needsPractice?'<button id="sarali-guided-retry" class="primary-button" type="button">Listen and Sing</button>':'');
      highlightOctaveDots($('sarali-results'));
      $('sarali-results').hidden=false;
      $('sarali-results').querySelector('[data-save-current-score]')?.addEventListener('click',event=>{if(saveLongTermScore(scoreEntry)){event.currentTarget.textContent='Saved';event.currentTarget.disabled=true;}else $('sarali-status').textContent='Score could not be saved on this device.';});
      if(hasScores)feedbackStop=attachFeedbackPlayback($('sarali-results'),{sound,playRequestedLine:(index,startAt)=>{scheduleLine(lines[index],raga,settings.base,beat,startAt);return lines[index].length*beat+.05;},recording,recordingsByLine:justSing?null:learnedRecordings,lineSegments:justSing?linePlaybackSegments(lines.map(line=>line.length),beat):null,onError:()=>{$('sarali-status').textContent='Playback could not start. Try again.';}});
      if(needsPractice)$('sarali-guided-retry').onclick=()=>start();
      $('sarali-results').scrollIntoView({block:'nearest'});
    }catch(error){if(token!==runId||error.name==='AbortError')return;stop(error.message||'Could not start the pattern.');}
  }
  render();
  return {render,stop};
}
