const NOTE_TYPES={
  S:{name:'Sa',variant:'S',offset:0},R1:{name:'Ri',variant:'R₁',offset:1},R2:{name:'Ri',variant:'R₂',offset:2},R3:{name:'Ri',variant:'R₃',offset:3},
  G1:{name:'Ga',variant:'G₁',offset:2},G2:{name:'Ga',variant:'G₂',offset:3},G3:{name:'Ga',variant:'G₃',offset:4},
  M1:{name:'Ma',variant:'M₁',offset:5},M2:{name:'Ma',variant:'M₂',offset:6},P:{name:'Pa',variant:'P',offset:7},
  D1:{name:'Da',variant:'D₁',offset:8},D2:{name:'Da',variant:'D₂',offset:9},D3:{name:'Da',variant:'D₃',offset:10},
  N1:{name:'Ni',variant:'N₁',offset:9},N2:{name:'Ni',variant:'N₂',offset:10},N3:{name:'Ni',variant:'N₃',offset:11},
  upperSa:{name:'Sa',variant:'Ṡ',offset:12}
};
const MELAKARTA_SOURCE='https://karnatik.com/melakarta.pdf';
const JANYA_SOURCE='https://www.aarabhi-music-school.org/app/download/6878386404/IndianMelodies.pdf';
const MELAKARTA_NAMES=`Kanakangi|Ratnangi|Ganamurti|Vanaspati|Manavati|Tanarupi|Senavati|Hanumatodi|Dhenuka|Natakapriya|Kokilapriya|Rupavati|Gayakapriya|Vakulabharanam|Mayamalavagowla|Chakravakam|Suryakantam|Hatakambari|Jhankaradhwani|Natabhairavi|Keeravani|Kharaharapriya|Gourimanohari|Varunapriya|Mararanjani|Charukesi|Sarasangi|Harikambhoji|Sankarabharanam|Naganandini|Yagapriya|Ragavardhani|Gangeyabhushani|Vagadheeswari|Shulini|Chalanata|Salagam|Jalarnavam|Jhalavarali|Navaneetam|Pavani|Raghupriya|Gavambodhi|Bhavapriya|Shubhapantuvarali|Shadvidhamargini|Suvarnangi|Divyamani|Dhavalambari|Namanarayani|Kamavardhini|Ramapriya|Gamanashrama|Vishwambhari|Shamalangi|Shanmukhapriya|Simhendramadhyamam|Hemavati|Dharmavati|Neetimati|Kantamani|Rishabhapriya|Latangi|Vachaspati|Kalyani|Chitrambari|Sucharitra|Jyotiswarupini|Dhatuvardhani|Nasikabhushani|Kosalam|Rasikapriya`.split('|');
const RG_PAIRS=[['R1','G1'],['R1','G2'],['R1','G3'],['R2','G2'],['R2','G3'],['R3','G3']];
const DN_PAIRS=[['D1','N1'],['D1','N2'],['D1','N3'],['D2','N2'],['D2','N3'],['D3','N3']];
const FEATURED={
  mayamalavagowla:'Ri₁ and Da₁ each sit one pitch position above Sa and Pa.',
  kalyani:'Its Ma₂ sits one pitch position above the Ma₁ used in Sankarabharanam.',
  sankarabharanam:'Listen for Ma₁ and Ni₃; changing Ma₁ to Ma₂ gives Kalyani’s scale.',
  harikambhoji:'Ni₂ sits one pitch position below Sankarabharanam’s Ni₃.',
  kharaharapriya:'Ga₂ and Ni₂ distinguish this scale from the Ga₃ and Ni₃ of Sankarabharanam.'
};
const idFor=name=>name.toLowerCase().replace(/[^a-z0-9]/g,'');
function makeRaga(id,name,type,description,ascentKeys,descentKeys=ascentKeys,source=JANYA_SOURCE,number=null){
  const ascent=[...ascentKeys.map(key=>NOTE_TYPES[key]),NOTE_TYPES.upperSa];
  const descent=[NOTE_TYPES.upperSa,...descentKeys.map(key=>NOTE_TYPES[key]).reverse()];
  const keys=[...new Set([...ascentKeys,...descentKeys])].sort((a,b)=>NOTE_TYPES[a].offset-NOTE_TYPES[b].offset);
  return {id,name,type,description,source,number,ascent,descent,notes:[...keys.map(key=>NOTE_TYPES[key]),NOTE_TYPES.upperSa]};
}
const melakartas=MELAKARTA_NAMES.map((name,index)=>{
  const number=index+1,position=index%36,id=idFor(name);
  const keys=['S',...RG_PAIRS[Math.floor(position/6)],index<36?'M1':'M2','P',...DN_PAIRS[position%6]];
  return makeRaga(id,name,'Melakarta',FEATURED[id]||`Melakarta ${number} · seven-note parent scale.`,keys,keys,MELAKARTA_SOURCE,number);
});
const janya=(name,ascent,descent=ascent)=>{
  const id=idFor(name),count=ascent.length;
  const description=id==='mohanam'?'Its ascent and descent use Sa, Ri₂, Ga₃, Pa, and Da₂; Ma and Ni are omitted.':
    ascent.join(' ')===descent.join(' ')?`${count}-note janya raga.`:'The ascending and descending scales use different swaras.';
  return makeRaga(id,name,'Janya',description,ascent,descent);
};
const janyas=[
  janya('Abhogi',['S','R2','G2','M1','D2']),
  janya('Shivaranjani',['S','R2','G2','P','D2']),
  janya('Mohanam',['S','R2','G3','P','D2']),
  janya('Suddha Saveri',['S','R2','M1','P','D2']),
  janya('Madhyamavati',['S','R2','M1','P','N2']),
  janya('Suddha Dhanyasi',['S','G2','M1','P','N2']),
  janya('Hindolam',['S','G2','M1','D1','N2']),
  janya('Sunadavinodini',['S','G3','M2','D2','N3']),
  janya('Amritavarshini',['S','G3','M2','P','N3']),
  janya('Gambhiranata',['S','G3','M1','P','N3']),
  janya('Hamsadhwani',['S','R2','G3','P','N3']),
  janya('Hamsanadam',['S','R2','M2','P','N3']),
  janya('Revagupti',['S','R1','G3','P','D1']),
  janya('Bhupalam',['S','R1','G2','P','D1']),
  janya('Revati',['S','R1','M1','P','N2']),
  janya('Valaji',['S','G3','P','D2','N2']),
  janya('Bilahari',['S','R2','G3','P','D2'],['S','R2','G3','M1','P','D2','N3']),
  janya('Malahari',['S','R1','M1','P','D1'],['S','R1','G3','M1','P','D1']),
  janya('Saveri',['S','R1','M1','P','D1'],['S','R1','G3','M1','P','D1','N3']),
  janya('Kalyana Vasantam',['S','G2','M1','D1','N3'],['S','R2','G2','M1','P','D1','N3']),
  janya('Karnataka Devagandhari',['S','G2','M1','P','N2'],['S','R2','G2','M1','P','D2','N2']),
  janya('Dhanyasi',['S','G2','M1','P','N2'],['S','R1','G2','M1','P','D1','N2']),
  janya('Hamsanandi',['S','R1','G3','M2','D2','N3']),
  janya('Bauli',['S','R1','G3','P','D1'],['S','R1','G3','P','D1','N3']),
  janya('Malayamarutam',['S','R1','G3','P','D2','N2']),
  janya('Bhairavi',['S','R2','G2','M1','P','D2','N2'],['S','R2','G2','M1','P','D1','N2']),
  makeRaga('sriranjani','Sriranjani','Janya','Six-note janya raga.',['S','R2','G2','M1','D2','N2'],undefined,'https://www.carnaticsynth.com/ragas/sriranjani'),
  makeRaga('niroshta','Niroshta','Janya','Five-note janya raga.',['S','R2','G3','D2','N3'],undefined,'https://dqovxhm.karnatik.com/ragasn.shtml')
];
const featuredIds=['mayamalavagowla','kalyani','sankarabharanam','harikambhoji','kharaharapriya','mohanam'];
const catalog=[...melakartas,...janyas];
export const RAGA_LIST=[...featuredIds.map(id=>catalog.find(raga=>raga.id===id)),...catalog.filter(raga=>!featuredIds.includes(raga.id))];
export const RAGAS=Object.fromEntries(RAGA_LIST.map(raga=>[raga.id,raga]));
export const DEFAULT_RAGA='mayamalavagowla';
export function swaraDisplay(note,{short=false}={}){
  const dots=note.offset>=24?'\u0308':note.offset>=12?'\u0307':note.offset<0?'\u0323':'';
  const suffix=note.variant.slice(1).replace(/[\u0307\u0308\u0323]/g,'');
  const name=short?note.variant[0]:note.name;
  return `${name[0]}${dots}${name.slice(1)}${suffix}`;
}
export function octaveLabel(label,offset){
  const dots=offset>=24?'\u0308':offset>=12?'\u0307':offset<0?'\u0323':'';
  return `${label[0]}${dots}${label.slice(1)}`;
}
export function practiceSwaras(raga){
  const middleAndUpperSa=raga.notes.map(note=>({...note,register:note.offset===12?'upper':'middle'}));
  const lower=raga.notes.filter(note=>note.offset<12&&'PDN'.includes(note.variant[0]))
    .map(note=>({...note,offset:note.offset-12,register:'lower'}));
  const upper=raga.notes.filter(note=>note.offset<12&&'RGMP'.includes(note.variant[0]))
    .map(note=>({...note,offset:note.offset+12,register:'upper'}));
  return [...middleAndUpperSa,...lower,...upper];
}
export function phraseSwaras(raga){
  const lower=raga.notes.filter(note=>note.offset<12)
    .map(note=>({...note,offset:note.offset-12,register:'lower'}));
  const middle=raga.notes.map(note=>({...note,register:note.offset===12?'upper':'middle'}));
  const upper=raga.notes.filter(note=>note.offset>0&&note.offset<12)
    .map(note=>({...note,offset:note.offset+12,register:'upper'}));
  return [...lower,...middle,...upper,{...raga.notes[0],offset:24,register:'upper'}];
}
export const PITCH_POSITION_LABELS=['Sa','R₁','R₂/G₁','R₃/G₂','G₃','M₁','M₂','Pa','D₁','D₂/N₁','D₃/N₂','N₃'];
export const midiHz = midi => 440 * 2 ** ((midi-69)/12);
const REFERENCE_HARMONICS=[1,.31,.14,.06];
const REFERENCE_HARMONIC_TOTAL=REFERENCE_HARMONICS.reduce((sum,part)=>sum+part,0);
const DRONE_BEAT_SECONDS=60/30;
export const centsBetween = (hz, target) => 1200*Math.log2(hz/target);
export const noteName = midi => ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][((Math.round(midi)%12)+12)%12] + (Math.floor(Math.round(midi)/12)-1);
export const swaraHz = (base,index,notes=RAGAS[DEFAULT_RAGA].notes) => midiHz(base+notes[index].offset);
export function nearestSwara(hz,base,notes=RAGAS[DEFAULT_RAGA].notes){
  const position=12*Math.log2(hz/midiHz(base));
  let best={index:0,cents:Infinity,octave:0};
  for(let octave=-2;octave<=2;octave++) for(let index=0;index<notes.length;index++){
    if(notes[index].offset===12&&octave!==0)continue;
    const cents=(position-notes[index].offset-octave*12)*100;
    if(Math.abs(cents)<Math.abs(best.cents)) best={index,cents,octave};
  }
  return best;
}
export function median(values){if(!values.length)return null;const sorted=[...values].sort((a,b)=>a-b);const m=Math.floor(sorted.length/2);return sorted.length%2?sorted[m]:(sorted[m-1]+sorted[m])/2;}
// YIN difference function with a cumulative mean normalized threshold.
// Search the voice range only; unvoiced frames and weak periodicity are rejected.
export function detectPitch(buffer,sampleRate){
  let energy=0,mean=0;
  for(const value of buffer)mean+=value;
  mean/=buffer.length;
  for(const value of buffer)energy+=(value-mean)**2;
  const rms=Math.sqrt(energy/buffer.length);
  if(rms<.008)return null;
  const maxTau=Math.min(Math.floor(sampleRate/65),Math.floor(buffer.length/2)-1);
  const minTau=Math.floor(sampleRate/1100);
  const window=buffer.length-maxTau;
  const diff=new Float32Array(maxTau+1);
  for(let tau=1;tau<=maxTau;tau++){
    let sum=0;for(let j=0;j<window;j++){const delta=buffer[j]-buffer[j+tau];sum+=delta*delta;}diff[tau]=sum;
  }
  let running=0;diff[0]=1;
  for(let tau=1;tau<=maxTau;tau++){running+=diff[tau];diff[tau]=running?diff[tau]*tau/running:1;}
  let found=-1;
  for(let tau=minTau;tau<maxTau;tau++){
    if(diff[tau]<.15){while(tau+1<maxTau&&diff[tau+1]<diff[tau])tau++;found=tau;break;}
  }
  if(found<0)return null;
  const a=diff[found-1],b=diff[found],c=diff[found+1];
  const denominator=2*(2*b-c-a);
  const refined=found+(denominator?(c-a)/denominator:0);
  return {hz:sampleRate/refined,confidence:1-b,rms};
}
export function scorePitch(samples,targets,secondsPerNote,base,tolerance,notes=RAGAS[DEFAULT_RAGA].notes,passingScore=70){
  const onset=Math.min(.25,secondsPerNote*.2);
  const details=targets.map((index,n)=>{
    // Leave a short transition window, even when a fast tempo makes the beat less than 250 ms.
    const frames=samples.filter(p=>p.t>=n*secondsPerNote+onset&&p.t<(n+1)*secondsPerNote&&p.hz);
    const target=swaraHz(base,index,notes), deviations=frames.map(p=>centsBetween(p.hz,target));
    const center=median(deviations), spread=center===null?null:median(deviations.map(d=>Math.abs(d-center)));
    const correct=deviations.filter(d=>Math.abs(d)<=tolerance).length;
    const sharp=deviations.filter(d=>d>tolerance).length;
    const flat=deviations.length-correct-sharp;
    const pitchAccuracy=frames.length?100*correct/frames.length:0;
    const coverage=Math.min(1,frames.length/Math.max(1,(secondsPerNote-onset)*16));
    const held=frames.length>=Math.min(8,Math.max(2,Math.ceil((secondsPerNote-onset)*8)));
    const accuracy=held?Math.round(pitchAccuracy*coverage):0;
    return {index,accuracy,cents:center,stability:spread,coverage,detected:held,pass:accuracy>=passingScore,pitchBalance:{correct,sharp,flat,coverage}};
  });
  const average=Math.round(details.reduce((sum,d)=>sum+d.accuracy,0)/details.length);
  const accuracy=details.some(note=>note.accuracy<passingScore)?Math.min(average,passingScore-1):average;
  return {details,accuracy,pass:details.every(d=>d.pass),voiced:details.some(d=>d.detected)};
}
export class SoundEngine{
  constructor(){this.ctx=null;this.nodes=new Set();this.drone=null;this.droneBuffers=new Map();this.stream=null;this.recorder=null;this.chunks=[];this.source=null;this.analyser=null;this.recordUrl=null;this.clickBuffer=null;}
  async unlock(){this.ctx??=new (window.AudioContext||window.webkitAudioContext)();if(this.ctx.state!=='running')await this.ctx.resume();}
  scheduleReference(midi,when,duration,volume=.19){return this.scheduleTone(midiHz(midi),when,duration,volume);}
  reference(midi,duration,variant='S',volume=.19){return this.scheduleReference(midi,this.ctx.currentTime,duration,volume);}
  tone(hz,duration,volume=.19){return this.scheduleTone(hz,this.ctx.currentTime,duration,volume);}
  scheduleTone(hz,when,duration,volume=.19){
    const ctx=this.ctx,master=ctx.createGain();master.connect(ctx.destination);
    const nodes=[];
    REFERENCE_HARMONICS.forEach((amplitude,h)=>{const osc=ctx.createOscillator(),gain=ctx.createGain();osc.frequency.value=hz*(h+1);osc.type='sine';gain.gain.value=amplitude/REFERENCE_HARMONIC_TOTAL;osc.connect(gain);gain.connect(master);osc.start(when);osc.stop(when+duration+.09);nodes.push(osc,gain);});
    master.gain.setValueAtTime(0,when);master.gain.linearRampToValueAtTime(volume,when+.035);
    master.gain.exponentialRampToValueAtTime(volume*.55,when+Math.min(duration*.5,1));
    master.gain.setValueAtTime(volume*.55,when+duration-.04);
    master.gain.linearRampToValueAtTime(0,when+duration+.06);
    const entry={master,nodes};this.nodes.add(entry);
    nodes[0].onended=()=>{master.disconnect();nodes.forEach(n=>n.disconnect());this.nodes.delete(entry);};
    return entry;
  }
  scheduleBeatClick(when,accent=false){
    const ctx=this.ctx;
    if(!this.clickBuffer){
      const length=Math.ceil(ctx.sampleRate*.03),buffer=ctx.createBuffer(1,length,ctx.sampleRate),data=buffer.getChannelData(0);
      for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*Math.exp(-i/(length*.18));
      this.clickBuffer=buffer;
    }
    const source=ctx.createBufferSource(),master=ctx.createGain(),volume=accent?.16:.1;
    source.buffer=this.clickBuffer;source.connect(master);master.connect(ctx.destination);
    master.gain.setValueAtTime(0,when);
    master.gain.linearRampToValueAtTime(volume,when+.002);
    master.gain.exponentialRampToValueAtTime(.001,when+.03);
    source.start(when);source.stop(when+.031);
    const entry={master,nodes:[source]};this.nodes.add(entry);
    source.onended=()=>{master.disconnect();source.disconnect();this.nodes.delete(entry);};
  }
  scheduleClickTrack(startAt,beatSeconds,lineBeats,countInBeats=4){
    for(let i=0;i<countInBeats+lineBeats;i++)this.scheduleBeatClick(startAt+i*beatSeconds,i===0||i===countInBeats);
    return startAt+countInBeats*beatSeconds;
  }
  stopNotes(){for(const {nodes,master}of this.nodes){try{master.gain.cancelScheduledValues(this.ctx.currentTime);master.gain.setTargetAtTime(0,this.ctx.currentTime,.015);for(const n of nodes)if(n.stop)n.stop(this.ctx.currentTime+.06);}catch{}}}
  async toggleDrone(base,on){
    await this.unlock();
    this.stopDrone();
    if(!on)return;
    const ctx=this.ctx,source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=this.droneBuffer(base);
    source.loop=true;
    source.connect(gain);gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0,ctx.currentTime);
    gain.gain.linearRampToValueAtTime(1,ctx.currentTime+.12);
    source.start();
    this.drone={source,gain};
  }
  droneBuffer(base){
    if(this.droneBuffers.has(base))return this.droneBuffers.get(base);
    const rate=this.ctx.sampleRate,perNote=Math.round(rate*DRONE_BEAT_SECONDS),buffer=this.ctx.createBuffer(1,perNote*3,rate),data=buffer.getChannelData(0);
    const releaseFrames=Math.ceil(rate*.06);
    [base-5,base,base].forEach((midi,noteIndex)=>{
      const hz=midiHz(midi);
      for(let sample=0;sample<perNote+releaseFrames;sample++){
        const t=sample/rate,decayAt=Math.min(DRONE_BEAT_SECONDS*.5,1),sustain=.19*.55;
        const envelope=t<.035?.19*t/.035:t<decayAt?.19*Math.exp(Math.log(.55)*(t-.035)/(decayAt-.035)):t<DRONE_BEAT_SECONDS-.04?sustain:sustain*(DRONE_BEAT_SECONDS+.06-t)/.1;
        let value=0;
        REFERENCE_HARMONICS.forEach((amplitude,index)=>{value+=amplitude/REFERENCE_HARMONIC_TOTAL*Math.sin(2*Math.PI*hz*(index+1)*t);});
        data[(noteIndex*perNote+sample)%data.length]+=value*Math.max(0,envelope);
      }
    });
    this.droneBuffers.set(base,buffer);
    return buffer;
  }
  stopDrone(){
    if(!this.drone||!this.ctx)return;
    const {source,gain}=this.drone,now=this.ctx.currentTime;
    this.drone=null;
    try{gain.gain.cancelScheduledValues(now);gain.gain.setValueAtTime(gain.gain.value,now);gain.gain.linearRampToValueAtTime(0,now+.08);source.stop(now+.09);source.onended=()=>{source.disconnect();gain.disconnect();};}catch{source.disconnect();gain.disconnect();}
  }
  async microphone(signal){
    if(!navigator.mediaDevices?.getUserMedia)throw new Error('Microphone access needs HTTPS or localhost in a supported browser.');
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
    if(signal?.aborted){stream.getTracks().forEach(t=>t.stop());throw new DOMException('Cancelled','AbortError');}
    this.stream=stream;this.source=this.ctx.createMediaStreamSource(this.stream);this.analyser=this.ctx.createAnalyser();this.analyser.fftSize=2048;this.source.connect(this.analyser);
  }
  startRecording(){
    const chunks=[];this.chunks=chunks;this.recordBlob=null;this.recordingEnded=Promise.resolve(null);
    if(!this.stream||!window.MediaRecorder)return;
    const preferred=['audio/webm;codecs=opus','audio/mp4','audio/webm'].find(t=>MediaRecorder.isTypeSupported(t));
    try{this.recorder=new MediaRecorder(this.stream,preferred?{mimeType:preferred}:undefined);}catch{return;}
    const recorder=this.recorder;
    this.recordingEnded=new Promise(resolve=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};recorder.onstop=()=>{if(this.recordUrl)URL.revokeObjectURL(this.recordUrl);const blob=new Blob(chunks,{type:recorder.mimeType});this.recordBlob=blob.size?blob:null;this.recordUrl=this.recordBlob?URL.createObjectURL(this.recordBlob):null;resolve(this.recordUrl);};});
    recorder.start();
  }
  async finishRecording(){if(this.recorder?.state==='recording')this.recorder.stop();return this.recordingEnded;}
  retainRecording(){return this.recordBlob?URL.createObjectURL(this.recordBlob):null;}
  releaseMic(){this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;this.source?.disconnect();this.source=null;this.analyser=null;}
  shutdown(){this.stopNotes();this.stopDrone();this.finishRecording();this.releaseMic();}
}
