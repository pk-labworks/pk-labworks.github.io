// Pause Recall until the student chooses the first beat.
export function createRecallStart(){
  let pending=null;
  function finish(started){
    if(!pending)return;
    const {button,previousClick,hideAfter,resolve,reject}=pending;
    pending=null;
    button.onclick=previousClick;
    if(hideAfter)button.hidden=true;
    if(started)resolve();
    else reject(Object.assign(new Error('Stopped'),{name:'AbortError'}));
  }
  return {
    wait(button,{hideAfter=true}={}){
      finish(false);
      const previousClick=button.onclick;
      button.hidden=false;
      button.disabled=false;
      return new Promise((resolve,reject)=>{
        pending={button,previousClick,hideAfter,resolve,reject};
        button.onclick=()=>finish(true);
      });
    },
    cancel(){finish(false);}
  };
}
