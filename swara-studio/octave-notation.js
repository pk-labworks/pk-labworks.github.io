const MARKED_SWARA=/([A-Z])([\u0307\u0308\u0323])([a-z]?)([₁₂₃]?)/g;
const HAS_MARK=/[\u0307\u0308\u0323]/;

// Keep the swara text accessible while drawing its octave mark separately.
export function highlightOctaveDots(root){
  if(!root)return;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const nodes=[];
  while(walker.nextNode()){
    const node=walker.currentNode;
    if(HAS_MARK.test(node.nodeValue)&&!node.parentElement?.closest('script,style,textarea,svg,.octave-marked'))nodes.push(node);
  }
  for(const node of nodes){
    const source=node.nodeValue,fragment=document.createDocumentFragment();
    MARKED_SWARA.lastIndex=0;
    let match,from=0;
    while((match=MARKED_SWARA.exec(source))){
      if(match.index>from)fragment.append(document.createTextNode(source.slice(from,match.index)));
      const [,initial,mark,tail,variant]=match;
      const wrapper=document.createElement('span');
      wrapper.className='octave-marked';
      wrapper.setAttribute('role','img');
      wrapper.setAttribute('aria-label',`${initial}${tail}${variant}, ${mark==='\u0323'?'dot below':mark==='\u0308'?'two dots above':'dot above'}`);
      const visual=document.createElement('span');visual.setAttribute('aria-hidden','true');
      const letter=document.createElement('span');letter.className='octave-letter';letter.textContent=initial;
      const dot=document.createElement('span');dot.className=`octave-dot ${mark==='\u0323'?'below':'above'}${mark==='\u0308'?' double':''}`;dot.textContent=mark==='\u0308'?'●●':'●';
      letter.append(dot);visual.append(letter,document.createTextNode(tail+variant));wrapper.append(visual);fragment.append(wrapper);
      from=MARKED_SWARA.lastIndex;
    }
    if(from===0)continue;
    if(from<source.length)fragment.append(document.createTextNode(source.slice(from)));
    node.replaceWith(fragment);
  }
}

export function setOctaveText(element,value){
  const label=String(value);
  const marked=HAS_MARK.test(label);
  if(element.dataset.octaveText===label&&(marked?element.querySelector('.octave-marked'):element.textContent===label))return;
  element.textContent=label;
  element.dataset.octaveText=label;
  if(marked)highlightOctaveDots(element);
}
