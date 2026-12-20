import {experiment,table,metrics,choices,ints} from './experiment.js';
const policies=['FCFS','SJF','SRTF','Round Robin','Priority','Multilevel Queue'];
type Report={timeline:number[][],processes:number[][],compare:number[][]};
export function mount(root:HTMLElement,_id:string){
 const val=(id:string)=>(root.querySelector('#'+id) as HTMLInputElement).value;
 let zoom=1;
 const jobs=()=>root.querySelector<HTMLTextAreaElement>('#jobs')!;
 const form='<div class="toolbar">'+choices('policy','Scheduling policy',policies)+'<label>Time quantum<input type="number" id="quantum" min="1" max="100" value="2" required></label>'+choices('preempt','Priority mode',['Non-preemptive','Preemptive'])+choices('direction','Highest priority',['Smallest number','Largest number'])+choices('q0','Queue 0 policy',['FCFS','Round Robin'])+choices('q1','Queue 1 policy',['FCFS','Round Robin'])+'</div><label>Processes · one row per PID, arrival, burst, priority, queue<textarea rows="4" id="jobs">1 0 5 2 0\n2 1 3 1 0\n3 2 6 3 1\n4 4 2 2 1</textarea></label><small>Queue 0 preempts queue 1. Equal ranks use arrival time, then input order. Arrivals join before an expired quantum returns to the queue.</small>';
 return experiment<Report>(root,{id:'cpu',title:'CPU workload',working:'Configure a workload, then step through each dispatch. The simulation runs from time zero until the final completion. Idle time counts toward utilization and context switches cost zero ticks.',form,
 serialize:()=>{const rows=jobs().value.trim().split(/\r?\n/).map(row=>ints(row));if(rows.some(r=>r.length!==5))throw Error('Each process needs five integers. Add or remove a row to change the workload.');return [val('policy'),val('quantum'),val('preempt'),val('direction'),val('q0'),val('q1'),rows.length,...rows.flat()].join(' ')},
 steps:r=>r.timeline.length,
 view:(r,i)=>{
 const rows=r.timeline.slice(0,i),t=i?rows[i-1][2]:0,done=r.processes.filter(p=>p[1]<=t);
 const gantt=rows.map(([p,s,e])=>'<div class="slice '+(p?'':'idle')+'" style="flex:'+Math.max(1,e-s)+' 0 '+Math.round(zoom*Math.min(220,48+(e-s)*10))+'px" title="'+s+' to '+e+'"><b>'+(p?'P'+p:'Idle')+'</b><small>'+s+'–'+e+'</small></div>').join('');
 return '<h3>Gantt chart</h3><label>Timeline zoom <select class=\u0022zoom\u0022>'+[.75,1,1.5,2].map(z=>'<option '+(z===zoom?'selected':'')+' value=\u0022'+z+'\u0022>'+z+'×</option>').join('')+'</select></label><div class="gantt">'+(gantt||'<span class="muted">The CPU is ready at time 0.</span>')+'</div>'+metrics([['Elapsed ticks',t],['Processes completed',done.length+' / '+r.processes.length]])+table(['PID','Completion','Turnaround','Waiting','Response'],done.map(p=>['P'+p[0],...p.slice(1)]));
 },
 comparison:r=>table(['Policy','Mean wait','Mean turnaround','Mean response','CPU use','Completion times¹'],r.compare.map((v,i)=>[policies[i],...v.slice(0,3).map(n=>n.toFixed(2)),v[3].toFixed(1)+'%',v.slice(4).join(' · ')]))+'<p class="muted">¹ Completion times follow input row order. Short-job policies can reduce average waiting time. Round Robin shares the CPU in time slices. Switch policies to inspect their execution orders.</p>',
 extra:()=>{root.addEventListener('change',event=>{const field=event.target as HTMLSelectElement;if(!field.matches('.zoom'))return;const prev=zoom;zoom=Number(field.value);root.querySelectorAll<HTMLElement>('.slice').forEach(node=>node.style.flexBasis=(parseFloat(node.style.flexBasis)*zoom/prev)+'px')})},clear:()=>{jobs().value=''}});
}
