// Keep only the recording that matches the best scored attempt on each line.
export function createLineRecordings(sound){
  let urls=[],scores=[];
  return {
    keep(line,score){
      if(!Number.isFinite(score)||score<=(scores[line]??-1))return;
      const url=sound.retainRecording();
      if(!url)return;
      if(urls[line])URL.revokeObjectURL(urls[line]);
      urls[line]=url;scores[line]=score;
    },
    all(){return urls.slice();},
    clear(){urls.forEach(url=>{if(url)URL.revokeObjectURL(url);});urls=[];scores=[];}
  };
}
