const clamp=value=>Math.max(0,Math.min(1,Number.isFinite(value)?value:0));
const escapeHtml=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function summaryCircleDetail(details,score){
  const counts=details.reduce((sum,detail)=>{
    for(const key of ['correct','sharp','flat'])sum[key]+=detail.pitchBalance?.[key]||0;
    return sum;
  },{correct:0,sharp:0,flat:0});
  const coverage=details.length?details.reduce((sum,detail)=>sum+clamp(detail.pitchBalance?.coverage),0)/details.length:0;
  return {score,pitchBalance:{...counts,coverage}};
}

function noteCircleMarkup(detail,label){
  const balance=detail.pitchBalance||{},total=(balance.correct||0)+(balance.sharp||0)+(balance.flat||0);
  const coverage=clamp(balance.coverage);
  const correct=total?100*coverage*(balance.correct||0)/total:0;
  const sharp=total?100*coverage*(balance.sharp||0)/total:0;
  const flat=total?100*coverage*(balance.flat||0)/total:0;
  const percentage=value=>Math.min(100,Math.max(0,value)).toFixed(1)+'%';
  const a=percentage(correct),b=percentage(correct+sharp),c=percentage(correct+sharp+flat);
  const score=Math.max(0,Math.min(100,Math.round(detail.score??detail.accuracy??0)));
  return `<div class="feedback-note-cell"><div class="feedback-note-circle" role="img" aria-label="${escapeHtml(label)}: ${score}% score; green in tune, red sharp, blue flat, gray not sustained" style="background:conic-gradient(#8bc996 0 ${a},#e88c84 ${a} ${b},#8fb9e6 ${b} ${c},#eef3e9 ${c} 100%)"><span>${score}%</span></div><strong>${escapeHtml(label)}</strong></div>`;
}

export function noteCircleDetailsMarkup(details,labelFor,{title='Note circles',open=false}={}){
  if(!details?.length)return '';
  return `<details class="feedback-circle-details"${open?' open':''}><summary>${escapeHtml(title)}</summary><p>Green: in tune · Red: sharp · Blue: flat · Gray: not sustained</p><div class="feedback-circle-grid">${details.map((detail,index)=>noteCircleMarkup(detail,labelFor(detail,index))).join('')}</div></details>`;
}
