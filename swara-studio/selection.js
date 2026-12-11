import {RAGA_LIST,noteName} from './music.js?v=20261211-2';

export const SHRUTHIS=Array.from({length:25},(_,index)=>48+index);

const FEATURED_IDS=new Set(['mayamalavagowla','kalyani','sankarabharanam','harikambhoji','kharaharapriya','mohanam']);
const option=(item,selected)=>`<option value="${item.id}"${item.id===selected?' selected':''}>${item.name}${item.number?` · ${String(item.number).padStart(2,'0')}`:''}</option>`;
export function ragaOptions(selected,{includeNone=false}={}){
  const groups=[
    ['Start here',RAGA_LIST.filter(item=>FEATURED_IDS.has(item.id))],
    ['Melakarta · 72',RAGA_LIST.filter(item=>item.number&&!FEATURED_IDS.has(item.id))],
    ['Janya',RAGA_LIST.filter(item=>!item.number&&!FEATURED_IDS.has(item.id)).sort((a,b)=>a.name.localeCompare(b.name))]
  ];
  return `${includeNone?`<option value="none"${selected==='none'?' selected':''}>None · all notes</option>`:''}${groups.map(([label,items])=>`<optgroup label="${label}">${items.map(item=>option(item,selected)).join('')}</optgroup>`).join('')}`;
}

export function selectionFields(prefix,{base,raga},{includeNone=false}={}){
  return `<label class="shared-select" for="${prefix}-base">Base shruthi<select id="${prefix}-base">${SHRUTHIS.map(midi=>`<option value="${midi}"${midi===base?' selected':''}>${noteName(midi)}</option>`).join('')}</select></label>
    <label class="shared-select" for="${prefix}-raga">Raga<select id="${prefix}-raga">${ragaOptions(raga,{includeNone})}</select></label>`;
}
