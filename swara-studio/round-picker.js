export function createRoundPicker(random=Math.random){
  const rounds=new Map();

  function next(key,indices,count,{sequential=false}={}){
    if(!indices.length||count<1||count>indices.length)throw new RangeError('Invalid swara round');
    const signature=indices.join(',');
    let state=rounds.get(key);
    if(!state||state.signature!==signature||state.sequential!==sequential){
      state={signature,sequential,remaining:[],round:0,last:null};
      rounds.set(key,state);
    }

    const notes=[];
    while(notes.length<count){
      if(!state.remaining.length){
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
      const position=state.remaining.findIndex(index=>!notes.includes(index));
      if(position<0)throw new Error('Could not choose distinct swaras');
      const note=state.remaining.splice(position,1)[0];
      notes.push(note);
      state.last=note;
    }
    return {notes,round:state.round,covered:indices.length-state.remaining.length,total:indices.length};
  }

  return {next,clear:()=>rounds.clear()};
}
