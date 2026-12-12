export function createRoundPicker(random=Math.random){
  const rounds=new Map();

  function next(key,indices,count,{sequential=false,maxSpan=null,positionOf=index=>index}={}){
    if(!indices.length||count<1||count>indices.length)throw new RangeError('Invalid swara round');
    const signature=`${indices.join(',')}|${maxSpan}`;
    let state=rounds.get(key);
    if(!state||state.signature!==signature||state.sequential!==sequential){
      state={signature,sequential,remaining:[],round:0,last:null};
      rounds.set(key,state);
    }

    const notes=[];
    const withinSpan=(picked,candidate)=>{
      const positions=[...picked,candidate].map(positionOf);
      return Math.max(...positions)-Math.min(...positions)<=maxSpan;
    };
    const canFinish=picked=>picked.length===count||indices.some(candidate=>
      !picked.includes(candidate)&&withinSpan(picked,candidate)&&canFinish([...picked,candidate]));
    while(notes.length<count){
      if(!state.remaining.length&&(maxSpan===null||!notes.length)){
        state.remaining=[...indices];
        if(!sequential){
          for(let i=state.remaining.length-1;i>0;i--){
            const j=Math.floor(random()*(i+1));
            [state.remaining[i],state.remaining[j]]=[state.remaining[j],state.remaining[i]];
          }
          if(state.remaining.length>1&&state.remaining[0]===state.last)
            [state.remaining[0],state.remaining[1]]=[state.remaining[1],state.remaining[0]];
        }
        state.round++;
      }
      let note;
      if(maxSpan===null){
        note=state.remaining.find(index=>!notes.includes(index));
        if(note===undefined)throw new Error('Could not choose distinct swaras');
      }else if(!notes.length){
        note=state.remaining[0];
      }else{
        const uncovered=state.remaining.filter(index=>!notes.includes(index)&&withinSpan(notes,index));
        const possible=indices.filter(index=>!notes.includes(index)&&withinSpan(notes,index));
        note=uncovered.find(index=>canFinish([...notes,index]))
          ??possible.find(index=>canFinish([...notes,index]))
          ??uncovered[0]??possible[0]??notes.at(-1);
      }
      const position=state.remaining.indexOf(note);
      if(position>=0)state.remaining.splice(position,1);
      notes.push(note);
      state.last=note;
    }
    return {notes,round:state.round,covered:indices.length-state.remaining.length,total:indices.length};
  }

  return {next,clear:()=>rounds.clear()};
}
