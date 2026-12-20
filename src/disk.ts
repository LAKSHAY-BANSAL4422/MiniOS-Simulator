import {api,esc} from './shared.js';
type Stop={at:number,service:boolean};
type Run={policy:string,distance:number,stops:Stop[]};
const policies=['FCFS','SSTF','SCAN','C-SCAN','LOOK','C-LOOK'];
const explanations=[
 'Serve requests in submission order.',
 'Select the nearest pending cylinder. Equal distances keep queue order.',
 'Sweep in the initial direction. If requests remain behind the head, continue to the physical boundary before reversing.',
 'Sweep in one direction. If requests remain behind the head, reach the boundary, wrap to the opposite boundary and resume.',
 'Sweep only as far as the last pending request before reversing.',
 'Sweep to the final request in one direction, then jump to the first pending request at the other end.'
];
const sample='98, 183, 37, 122, 14, 124, 65, 67';
export function mount(root:HTMLElement,_id:string){
 const el=<T extends HTMLElement>(id:string)=>root.querySelector<T>('#io-'+id)!;
 root.innerHTML='<section class="panel"><h2>Disk workload</h2><p class="muted">Compare head travel as six scheduling policies service the same cylinder requests.</p><form id="io-form"><div class="toolbar"><label>Initial head<input id="io-head" type="number" min="0" required value="53"></label><label>Last cylinder<input id="io-high" type="number" min="1" max="1000000" required value="199"></label><label>Initial direction<select id="io-dir"><option value="1">Higher cylinders</option><option value="0">Lower cylinders</option></select></label></div><label>Request queue<textarea id="io-queue" rows="2" required>'+sample+'</textarea></label><div class="toolbar"><button class="primary">Analyze queue</button><button type="button" id="io-example">Load example</button><button type="button" id="io-clear">Clear</button></div></form><p role="alert" id="io-error"></p></section><section class="panel"><div class="toolbar"><label>Scheduling policy<select id="io-policy">'+policies.map(x=>'<option>'+x+'</option>').join('')+'</select></label><button id="io-play" class="primary">Start</button><button id="io-step">Step forward</button><button id="io-reset">Reset</button><label>Speed<select id="io-speed"><option value="1100">0.5×</option><option value="550" selected>1×</option><option value="275">2×</option></select></label></div><p id="io-note" class="muted"></p><div id="io-chart"></div><p id="io-event" aria-live="polite"></p></section><section class="panel"><h2>Policy comparison</h2><div id="io-result" class="table-wrap"></div><details><summary>How to read the results</summary><p>Seek distance adds the absolute cylinder change for every movement, including circular returns. The run stops after the final request. Physical seek time depends on the drive. FCFS takes linear time, this nearest-request search takes quadratic time, and the sweep policies sort requests in O(n log n) time.</p></details></section>';
 let runs:Run[]=[],origin=53,high=199,step=0,timer=0,version=0;
 function pause(){clearTimeout(timer);timer=0}
 const policy=el<HTMLSelectElement>('policy');
 function render(){
  const r=runs.find(x=>x.policy===policy.value);
  el('note').textContent=explanations[policy.selectedIndex];
  el<HTMLButtonElement>('play').disabled=!r;
  el<HTMLButtonElement>('step').disabled=!r||step===r.stops.length;
  el<HTMLButtonElement>('reset').disabled=!r;
  el('play').textContent=timer?'Pause':r&&step===r.stops.length?'Replay':step?'Resume':'Start';
  if(!r){el('chart').innerHTML='';el('event').textContent='Analyze a queue to inspect the head path.';return}
  const points=[origin,...r.stops.slice(0,step).map(s=>s.at)];
  const height=Math.max(170,Math.min(500,r.stops.length*24+55));
  const x=(v:number)=>28+v/high*544;
  const y=(i:number)=>24+i*(height-53)/r.stops.length;
  let distance=0;
  points.slice(1).forEach((p,i)=>distance+=Math.abs(p-points[i]));
  const path=points.map((p,i)=>x(p)+','+y(i)).join(' ');
  el('chart').innerHTML='<svg viewBox="0 0 600 '+height+'" role="img" aria-label="Head path at step '+step+'" style="width:100%;max-height:370px"><rect x="28" y="17" width="544" height="'+(height-37)+'" fill="#f6f6f8"/>'+[0,.25,.5,.75,1].map(f=>'<line x1="'+x(high*f)+'" x2="'+x(high*f)+'" y1="17" y2="'+(height-19)+'" stroke="#d7d7dc"/><text x="'+x(high*f)+'" y="'+(height-4)+'" text-anchor="middle" font-size="11">'+Math.round(high*f)+'</text>').join('')+'<polyline points="'+path+'" fill="none" stroke="#393b41" stroke-width="2.4"/>'+points.map((p,i)=>'<circle cx="'+x(p)+'" cy="'+y(i)+'" r="'+(i===step?5:3)+'" stroke="#25262b" fill="'+(i&&r.stops[i-1].service?'#26272c':'white')+'"><title>Cylinder '+p+'</title></circle>').join('')+'</svg>';
  const last=r.stops[step-1];
  el('event').textContent=(last?(last.service?'Serviced cylinder ':'Reached boundary ')+last.at:'Head starts at cylinder '+origin)+' · '+distance+' cylinders traveled · '+step+' / '+r.stops.length+' movements';
 }
 function clear(){version++;pause();runs=[];step=0;el('error').textContent='';el('result').textContent='Analyze a workload to compare policies.';render()}
 async function calculate(){
  clear();const token=version;
  try{
   const raw=el<HTMLTextAreaElement>('queue').value.trim();
   const requests=raw?raw.split(/[\s,]+/):[];
   if(!requests.length||requests.some(v=>!/^\d+$/.test(v)))throw Error('Enter whole cylinder numbers separated by commas or spaces.');
   const head=el<HTMLInputElement>('head').valueAsNumber, limit=el<HTMLInputElement>('high').valueAsNumber;
   const response=await api<{runs:Run[]}>('disk',[head,limit,el<HTMLSelectElement>('dir').value,requests.length,...requests].join(' '));
   if(token!==version)return;
   runs=response.runs;origin=head;high=limit;
   el('result').innerHTML='<table><thead><tr><th>Policy</th><th>Seek distance</th><th>Request service order</th></tr></thead><tbody>'+runs.map(r=>'<tr><td>'+esc(r.policy)+'</td><td>'+r.distance+'</td><td>'+r.stops.filter(s=>s.service).map(s=>s.at).join(' → ')+'</td></tr>').join('')+'</tbody></table>';render();
  }catch(e){if(token===version)el('error').textContent=(e as Error).message}
 }
 function next(){
  const r=runs[policy.selectedIndex];if(!r)return;
  if(step<r.stops.length)step++;
  if(step===r.stops.length)pause();
  else if(timer)timer=window.setTimeout(next,Number(el<HTMLSelectElement>('speed').value));
  render();
 }
 el<HTMLFormElement>('form').onsubmit=e=>{e.preventDefault();void calculate()};
 el('form').oninput=clear;
 el('clear').onclick=()=>{el<HTMLTextAreaElement>('queue').value='';clear()};
 el('example').onclick=()=>{el<HTMLInputElement>('head').value='53';el<HTMLInputElement>('high').value='199';el<HTMLSelectElement>('dir').value='1';el<HTMLTextAreaElement>('queue').value=sample;void calculate()};
 policy.onchange=()=>{pause();step=0;render()};
 el('reset').onclick=()=>{pause();step=0;render()};
 el('step').onclick=()=>{pause();next()};
 el('play').onclick=()=>{if(timer){pause();render();return}if(step===runs[policy.selectedIndex].stops.length)step=0;timer=window.setTimeout(next,Number(el<HTMLSelectElement>('speed').value));render()};
 void calculate();return ()=>{version++;pause()};
}
