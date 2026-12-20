import {api,esc} from './shared.js';
export function table(headers:string[],rows:unknown[][]){
 return '<div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
export function metrics(pairs:[string,unknown][]){return '<div class="metrics">'+pairs.map(([k,v])=>'<div class="metric">'+esc(k)+'<strong>'+esc(v)+'</strong></div>').join('')+'</div>'}
export function choices(id:string,label:string,options:string[]){return '<label>'+label+'<select id="'+id+'">'+options.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('')+'</select></label>'}
export function ints(value:string){
 const s=value.trim(),arr=s?s.split(/[\s,]+/):[];
 if(!arr.length||arr.some(x=>!/^\d+$/.test(x)))throw Error('Enter whole numbers separated by spaces or commas.');
 return arr.map(Number);
}
type Lab<T>={id:string,title:string,working:string,form:string,serialize:()=>string,steps:(data:T)=>number,view:(data:T,index:number)=>string,comparison:(data:T)=>string,clear:()=>void,extra?:()=>void};
export function experiment<T>(root:HTMLElement,lab:Lab<T>){
 root.innerHTML='<section class="panel"><h2>'+lab.title+'</h2><p class="muted">'+lab.working+'</p><form class="settings">'+lab.form+'<div class="toolbar"><button class="primary">Calculate</button><button type="button" class="example">Load example</button><button type="button" class="clear">Clear</button></div></form><p role="alert" class="err"></p></section><section class="panel"><div class="toolbar"><button class="play primary">Start</button><button class="step">Step forward</button><button class="reset">Reset</button><label>Speed<select class="speed"><option value="1200">0.5×</option><option value="600" selected>1×</option><option value="300">2×</option></select></label><span class="status muted" aria-live="polite"></span></div><div class="trace"></div></section><section class="panel"><h2>Policy comparison</h2><div class="compare"></div></section>';
 const q=<E extends HTMLElement>(s:string)=>root.querySelector<E>(s)!;
 let data:T|undefined,step=0,timer=0,version=0;
 function stop(){clearTimeout(timer);timer=0}
 function render(){
  const max=data?lab.steps(data):0;
  q<HTMLButtonElement>('.play').disabled=!data||!max;q<HTMLButtonElement>('.step').disabled=!data||step===max;q<HTMLButtonElement>('.reset').disabled=!data;
  q('.play').textContent=timer?'Pause':step===max&&data?'Replay':step?'Resume':'Start';
  q('.status').textContent=data?(step===max?'Completed':timer?'Running':step?'Paused':'Ready')+' · '+step+' / '+max:'Awaiting calculation';
  q('.trace').innerHTML=data?lab.view(data,step):'<p class="muted">Calculate the workload to inspect its execution.</p>';
 }
 function invalidate(){version++;stop();data=undefined;step=0;q('.err').textContent='';q('.compare').textContent='Calculate the workload to compare policies.';render()}
 async function load(){
  invalidate();const token=version;
  try{
   const input=lab.serialize();q('.status').textContent='Calculating…';
   const result=await api<T>(lab.id,input);if(token!==version)return;data=result;render();q('.compare').innerHTML=lab.comparison(result);
  }catch(e){if(token===version){q('.err').textContent=(e as Error).message;render()}}
 }
 function next(){if(!data)return;step=Math.min(step+1,lab.steps(data));if(step===lab.steps(data))stop();else if(timer)timer=window.setTimeout(next,Number(q<HTMLSelectElement>('.speed').value));render()}
 q<HTMLFormElement>('form').onsubmit=e=>{e.preventDefault();void load()};
 q('form').oninput=invalidate;q('.step').onclick=()=>{stop();next()};q('.reset').onclick=()=>{stop();step=0;render()};
 q('.play').onclick=()=>{if(timer){stop();render();return}if(!data)return;if(step===lab.steps(data))step=0;timer=window.setTimeout(next,Number(q<HTMLSelectElement>('.speed').value));render()};
 q('.example').onclick=()=>{q<HTMLFormElement>('form').reset();void load()};q('.clear').onclick=()=>{lab.clear();invalidate()};
 lab.extra?.();void load();
 return ()=>{version++;stop()};
}
