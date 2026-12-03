export function playbackButtons(answerLabel='Play what you sang',available=true,{line=null,requestedLabel='Play asked notes'}={}){
  const lineAttribute=Number.isInteger(line)?` data-line="${line}"`:'';
  const requestedAria=Number.isInteger(line)?` aria-label="${requestedLabel} for line ${line+1}"`:'';
  const answerAria=Number.isInteger(line)?` aria-label="${answerLabel} for line ${line+1}"`:'';
  return `<div class="feedback-playback"><button type="button" class="secondary-button" data-play-requested${lineAttribute}${requestedAria}>${requestedLabel}</button><button type="button" class="secondary-button" data-play-answer${lineAttribute}${answerAria} ${available?'':'disabled'}>${answerLabel}</button></div>`;
}

export function linePlaybackSegments(beatCounts,beatSeconds){
  let start=0;
  return beatCounts.map(count=>{const duration=count*beatSeconds,segment={start,duration};start+=duration;return segment;});
}

export function attachFeedbackPlayback(container,{sound,playRequested,playRequestedLine,playAnswer,recording,lineSegments,onError}){
  const requested=[...container.querySelectorAll('[data-play-requested]')];
  const answers=[...container.querySelectorAll('[data-play-answer]')];
  let active=null,audio=null,source=null,timer=0,generation=0,recordingBuffer=null;
  const stop=()=>{
    generation++;
    clearTimeout(timer);
    if(audio){audio.pause();audio.currentTime=0;audio=null;}
    if(source){source.onended=null;try{source.stop();}catch{}source.disconnect();source=null;}
    sound.stopNotes();
    if(active){active.textContent=active.dataset.label;active=null;}
  };
  const decodedRecording=()=>recordingBuffer||(recordingBuffer=fetch(recording).then(response=>response.arrayBuffer()).then(bytes=>sound.ctx.decodeAudioData(bytes)).catch(error=>{recordingBuffer=null;throw error;}));
  async function play(button,sequence,segment){
    if(active===button){stop();return;}
    stop();active=button;button.dataset.label=button.textContent;button.textContent='Stop';
    const current=generation;
    try{
      if(sequence){
        await sound.unlock();
        if(current!==generation)return;
        const seconds=sequence();
        timer=setTimeout(()=>{if(current===generation)stop();},Math.max(0,seconds)*1000+150);
      }else if(segment){
        await sound.unlock();
        const buffer=await decodedRecording();
        if(current!==generation)return;
        const start=Math.max(0,segment.start),duration=Math.min(segment.duration,buffer.duration-start);
        if(duration<=0)throw new Error('The recorded line is unavailable.');
        source=sound.ctx.createBufferSource();source.buffer=buffer;source.connect(sound.ctx.destination);
        source.onended=()=>{if(current===generation)stop();};
        source.start(0,start,duration);
      }else{
        audio=new Audio(recording);
        audio.onended=()=>{if(current===generation)stop();};
        await audio.play();
      }
    }catch{
      if(current===generation){stop();onError?.();}
    }
  }
  requested.forEach(button=>{
    const line=button.dataset.line;
    button.onclick=()=>play(button,line===undefined?playRequested:()=>playRequestedLine(Number(line)));
  });
  answers.forEach(button=>{
    const line=button.dataset.line;
    button.onclick=()=>play(button,line===undefined?playAnswer||null:null,line===undefined?null:lineSegments?.[Number(line)]);
  });
  return stop;
}
