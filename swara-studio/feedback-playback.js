export function playbackButtons(answerLabel='Play what you sang',available=true,{line=null,requestedLabel='Play asked notes'}={}){
  const lineAttribute=Number.isInteger(line)?` data-line="${line}"`:'';
  const requestedAria=Number.isInteger(line)?` aria-label="${requestedLabel} for line ${line+1}"`:'';
  const answerAria=Number.isInteger(line)?` aria-label="${answerLabel} for line ${line+1}"`:'';
  const togetherAria=Number.isInteger(line)?` aria-label="Play both together for line ${line+1}"`:'';
  return `<div class="feedback-playback"><button type="button" class="secondary-button" data-play-requested${lineAttribute}${requestedAria}>${requestedLabel}</button><button type="button" class="secondary-button" data-play-answer${lineAttribute}${answerAria} ${available?'':'disabled'}>${answerLabel}</button><button type="button" class="secondary-button" data-play-together${lineAttribute}${togetherAria} ${available?'':'disabled'}>Play together</button></div>`;
}

export function linePlaybackSegments(beatCounts,beatSeconds){
  let start=0;
  return beatCounts.map(count=>{const duration=count*beatSeconds,segment={start,duration};start+=duration;return segment;});
}

export function attachFeedbackPlayback(container,{sound,playRequested,playRequestedLine,playAnswer,recording,recordingsByLine,lineSegments,togetherAnswerDelay=0,onError}){
  const requested=[...container.querySelectorAll('[data-play-requested]')];
  const answers=[...container.querySelectorAll('[data-play-answer]')];
  const together=[...container.querySelectorAll('[data-play-together]')];
  let active=null,audio=null,source=null,timer=0,generation=0;
  const recordingBuffers=new Map();
  const stop=()=>{
    generation++;
    clearTimeout(timer);
    if(audio){audio.pause();audio.currentTime=0;audio=null;}
    if(source){source.onended=null;try{source.stop();}catch{}source.disconnect();source=null;}
    sound.stopNotes();
    if(active){active.textContent=active.dataset.label;active=null;}
  };
  const decodedRecording=url=>{
    if(!url)throw new Error('The recorded response is unavailable.');
    if(!recordingBuffers.has(url))recordingBuffers.set(url,fetch(url).then(response=>response.arrayBuffer()).then(bytes=>sound.ctx.decodeAudioData(bytes)).catch(error=>{recordingBuffers.delete(url);throw error;}));
    return recordingBuffers.get(url);
  };
  const lineRecording=line=>recordingsByLine?.[Number(line)]||recording;
  const lineSegment=line=>recordingsByLine?.[Number(line)]?{start:0}:lineSegments?.[Number(line)];
  async function play(button,{sequence=null,segment=null,togetherSequence=null,overlap=false,recordingUrl=recording}={}){
    if(active===button){stop();return;}
    stop();active=button;button.dataset.label=button.textContent;button.textContent='Stop';
    const current=generation;
    try{
      if(overlap){
        await sound.unlock();
        const buffer=recordingUrl?await decodedRecording(recordingUrl):null;
        if(current!==generation)return;
        const startAt=sound.ctx.currentTime+.08;
        const requestedSeconds=sequence(startAt);
        let answerSeconds=0;
        if(togetherSequence)answerSeconds=togetherSequence(startAt);
        else if(buffer){
          const offset=Math.max(0,segment?.start||0);
          const duration=Math.min(segment?.duration??buffer.duration,buffer.duration-offset);
          if(duration<=0)throw new Error('The recorded response is unavailable.');
          source=sound.ctx.createBufferSource();source.buffer=buffer;source.connect(sound.ctx.destination);
          source.start(startAt+togetherAnswerDelay,offset,duration);
          answerSeconds=togetherAnswerDelay+duration;
        }
        timer=setTimeout(()=>{if(current===generation)stop();},Math.max(requestedSeconds,answerSeconds)*1000+250);
      }else if(sequence){
        await sound.unlock();
        if(current!==generation)return;
        const seconds=sequence(sound.ctx.currentTime+.05);
        timer=setTimeout(()=>{if(current===generation)stop();},Math.max(0,seconds)*1000+200);
      }else if(segment){
        await sound.unlock();
        const buffer=await decodedRecording(recordingUrl);
        if(current!==generation)return;
        const start=Math.max(0,segment.start),duration=Math.min(segment.duration,buffer.duration-start);
        if(duration<=0)throw new Error('The recorded line is unavailable.');
        source=sound.ctx.createBufferSource();source.buffer=buffer;source.connect(sound.ctx.destination);
        source.onended=()=>{if(current===generation)stop();};
        source.start(0,start,duration);
      }else{
        if(!recordingUrl)throw new Error('The recorded response is unavailable.');
        audio=new Audio(recordingUrl);
        audio.onended=()=>{if(current===generation)stop();};
        await audio.play();
      }
    }catch{
      if(current===generation){stop();onError?.();}
    }
  }
  requested.forEach(button=>{
    const line=button.dataset.line;
    button.onclick=()=>play(button,{sequence:line===undefined?playRequested:startAt=>playRequestedLine(Number(line),startAt)});
  });
  answers.forEach(button=>{
    const line=button.dataset.line;
    button.onclick=()=>play(button,{sequence:line===undefined?playAnswer||null:null,segment:line===undefined?null:lineSegment(line),recordingUrl:line===undefined?recording:lineRecording(line)});
  });
  together.forEach(button=>{
    const line=button.dataset.line;
    button.onclick=()=>play(button,{sequence:line===undefined?playRequested:startAt=>playRequestedLine(Number(line),startAt),togetherSequence:line===undefined?playAnswer||null:null,segment:line===undefined?null:lineSegment(line),recordingUrl:line===undefined?recording:lineRecording(line),overlap:true});
  });
  return stop;
}
