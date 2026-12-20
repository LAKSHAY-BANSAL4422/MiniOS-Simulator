import {api, esc} from './shared.js';

type Frame={event:string,facts:string[][],cells:string[][],columns:string[],rows:string[][]};
type Scenario={
  label:string; concept:string; working:string; complexity:string; sample:string; commands:Record<string,string>;
};
const scenarios:Record<string,Scenario>={
  process:{
    label:'Process lifecycle',
    concept:'Each process owns a PCB and one or more threads. The scheduler restores a thread’s saved context when it assigns the CPU.',
    working:'Dispatch explicitly selects a ready process. Each tick executes one instruction and rotates among its live threads. Admission checks arrival times. Context switches cost zero ticks.',
    complexity:'One tick scans the process table for arrivals and at most one process’s threads. Space grows with the number of PCBs and TCBs.',
    sample:'create P1 Editor 0 4 1 64 2\ncreate P2 Indexer 1 3 2 32 1\nadmit\ndispatch P1\ntick\nblock P1\ndispatch P2\ntick\nwake P1\ndispatch P1\ntick\nspawn P1\ntick\ntick\ndispatch P2\ntick\ntick',
    commands:{create:'P3 Compiler 0 3 1 64 2',admit:'',dispatch:'P3',tick:'',block:'P3',wake:'P3',spawn:'P3',endthread:'P3 1',terminate:'P3'}
  },
  pipe:{
    label:'Pipe', concept:'A pipe carries an ordered byte stream from its write endpoint to its read endpoint.',
    working:'Send appends ASCII bytes to the stream. Use receive P2 8 to read up to eight bytes, even across writes. Omitting the byte count reads the remainder of the oldest chunk. An empty read polls the pipe.',
    complexity:'A read visits the chunks it consumes and copies bytes into the receiver’s context. A partially consumed chunk retains its unread suffix.',
    sample:'send P1 hello\nsend P1 kernel\nreceive P2 7\nreceive P2 4\nreceive P2',commands:{send:'P1 hello kernel',receive:'P2 5'}
  },
  shared:{
    label:'Shared memory',concept:'Processes access the same memory region. A read–modify–write sequence can lose an update when another process interleaves its own sequence.',
    working:'Read caches the region in a process register. Increment writes the cached integer plus one. Step through two reads followed by two increments and inspect the final counter.',
    complexity:'The region stores one text value and each reader keeps one cached value. A process lookup takes logarithmic time.',
    sample:'write P1 0\nread P1\nread P2\nincrement P1\nincrement P2',commands:{write:'P1 0',read:'P2',increment:'P2'}
  },
  queue:{
    label:'Message queue',concept:'Processes exchange discrete, addressed messages through a buffered channel.',
    working:'Receive removes the oldest message addressed to the receiving process. Messages for other recipients stay queued in order.',
    complexity:'Sending appends in constant time. Selective receive takes linear time in the number of buffered messages.',
    sample:'send P1 P2 build complete\nsend P3 P1 ready\nsend P1 P2 next task\nreceive P1\nreceive P2\nreceive P2',commands:{send:'P1 P2 message',receive:'P2'}
  },
  mutex:{
    label:'Mutex',concept:'A mutex admits one owner to a critical section. Waiting actors acquire the lock in arrival order.',
    working:'Acquire either takes the lock or blocks the caller. Unlock must come from the current owner and hands the lock to the oldest waiter.',
    complexity:'Space grows with the blocked queue. This teaching model scans queued identities to prevent duplicate waits.',
    sample:'acquire P1\nacquire P2\nacquire P3\nrelease P1\nrelease P2\nrelease P3',commands:{acquire:'P1',release:'P1'}
  },
  semaphore:{
    label:'Semaphore',concept:'A counting semaphore bounds concurrent access. Set the permit count to one to use a binary semaphore.',
    working:'Acquire performs wait (P). Release performs signal (V). When a waiter exists, the signalled permit goes directly to the oldest waiter.',
    complexity:'Space grows with blocked actors. Repeated waits from a blocked actor are checked against the queue.',
    sample:'acquire P1\nacquire P2\nacquire P3\nrelease P1\nrelease P2\nrelease P3',commands:{acquire:'P1',release:'P1'}
  },
  buffer:{
    label:'Producer–Consumer',concept:'Producers and consumers share a bounded FIFO buffer. Empty and full semaphores track the slots available for each operation.',
    working:'Each successful operation acquires and releases the buffer mutex atomically within one step. Producing to a full buffer or consuming from an empty buffer blocks until a counterpart releases a slot.',
    complexity:'Storage is proportional to buffer capacity plus waiting actors.',
    sample:'consume C1\nproduce P1\nproduce P1\nproduce P1\nproduce P1\nconsume C2\nconsume C2\nconsume C2',commands:{produce:'P1',consume:'C1'}
  },
  rw:{
    label:'Readers–Writers',concept:'Readers can share access. A writer needs exclusive access to change the data.',
    working:'Requests enter in FIFO order. A contiguous batch of readers can enter together. Readers arriving after a waiting writer queue behind it.',
    complexity:'Space grows with active readers and queued requests. Each release examines eligible requests at the front.',
    sample:'read R1\nread R2\nwrite W1\nread R3\nrelease R1\nrelease R2\nrelease W1\nrelease R3',
    commands:{read:'R1',write:'W1',release:'R1'}
  },
  philosophers:{
    label:'Dining Philosophers',concept:'Five philosophers share five forks. Each needs both adjacent forks to eat.',
    working:'Take acquires the next required fork, or records a wait if another philosopher owns it. With left-first acquisition all five can hold one fork. Number ordering breaks circular wait. Retry a blocked take after a fork is released.',
    complexity:'Each fork acquisition checks one owner. Storage scales with the number of philosophers.',
    sample:'take 1\ntake 2\ntake 3\ntake 4\ntake 5\ntake 1\ntake 2\ntake 3\ntake 4\ntake 5',
    commands:{take:'1',release:'1'}
  },
  barber:{
    label:'Sleeping Barber',concept:'A single barber serves customers from a bounded waiting room. With no customers, the barber sleeps.',
    working:'An arrival wakes an idle barber or occupies the next free waiting chair. A full waiting room turns arrivals away. Finishing a service calls the next customer.',
    complexity:'Storage scales with chair count. Seating checks search for an existing customer in the room.',
    sample:'arrive C1\narrive C2\narrive C3\narrive C4\nfinish\nfinish\nfinish',commands:{arrive:'C1',finish:''}
  }
};
const groups:Record<string,string[]>={process:['process'],ipc:['pipe','shared','queue'],sync:['mutex','semaphore','buffer','rw','philosophers','barber']};
const signatures:Record<string,string>={create:'PID name arrival burst priority memoryKiB threads',endthread:'PID threadNumber',admit:'',tick:'',finish:'',take:'philosopher (1–5)',arrive:'customer'};
function table(frame:Frame){
  if(!frame.columns.length)return '';
  return '<div class="table-wrap"><table><thead><tr>'+frame.columns.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+
    (frame.rows.length?frame.rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+frame.columns.length+'">No entries at this step.</td></tr>')+'</tbody></table></div>';
}
function pcb(frame:Frame,selected:string){
  if(!frame.rows.length)return '';
  const process=frame.rows.find(row=>row[0]===selected)||frame.rows[0];
  const state=process[2];
  const threads=process[8].split(' · ').map(thread=>{
    const [identity,pc,acc]=thread.split(' / ');
    const [name,status]=identity.split(' ');
    return [name,status,pc,acc];
  });
  return '<div class="cc-pcb"><label>Inspect process <select data-lab="pcb">'+frame.rows.map(row=>'<option '+(row[0]===process[0]?'selected':'')+'>'+esc(row[0])+'</option>').join('')+'</select></label>'+
    '<p><b>'+esc(process[1])+'</b> · '+esc(state)+ ' · ' +esc(process[7])+ ' · ' +(state==='Waiting'?'I/O pending':'No pending I/O')+'</p>'+
    table({event:'',facts:[],cells:[],columns:['Thread','State','Program counter','Accumulator'],rows:threads})+'</div>';
}
function processTimeline(frames:Frame[],index:number){
  const intervals=frames.slice(1,index+1).filter(f=>f.event.includes('executed one instruction')||f.event==='CPU idle for one tick.');
  if(!intervals.length)return '';
  return '<h3>CPU execution</h3><div class="cc-timeline">'+intervals.map((f,i)=>{
    const actor=f.event.startsWith('CPU idle')?'Idle':f.event.split(' executed')[0];
    return '<div title="'+esc(actor)+' from '+i+' to '+(i+1)+'"><b>'+esc(actor)+'</b><small>'+i+ ' → ' +(i+1)+'</small></div>';
  }).join('')+'</div>';
}
function diningTable(frame:Frame){
  // Seat i uses fork i and the fork clockwise from it.
  const at=(i:number,r:number)=>[50+Math.sin(i*2*Math.PI/5)*r,50-Math.cos(i*2*Math.PI/5)*r];
  const seats=frame.cells.map(([label,state],i)=>{
    const [x,y]=at(i,37);
    return '<div class="cc-seat" style="left:'+x+'%;top:'+y+'%" data-state="'+esc(state)+'"><strong>'+esc(label.replace('Philosopher ','P'))+'</strong><small>'+esc(state)+'</small></div>';
  });
  const forks=frame.rows.map(([num,owner],i)=>{
    const [x,y]=at(i-.5,23);
    return '<div class="cc-fork" title="Fork '+esc(num)+' · '+esc(owner)+'" style="left:'+x+'%;top:'+y+'%"><span>F'+esc(num)+'</span><small>'+esc(owner==='Available'?'Free':owner.replace('Philosopher ','P'))+'</small></div>';
  });
  return '<div class="cc-round" aria-label="Dining table and fork ownership"><div class="cc-round-surface"></div>'+seats.join('')+forks.join('')+'</div>';
}
export function mount(root:HTMLElement,id:string){
  let mode=groups[id][0], frames:Frame[]=[], index=0, timer=0, request=0, running=false,selectedPid='';
  const el=<T extends HTMLElement>(key:string)=>root.querySelector<T>('[data-lab="'+key+'"]')!;
  function stop(){window.clearTimeout(timer);running=false}
  function invalidate(){request++;stop();frames=[];index=0;el('error').textContent='';renderState()}
  function header(){
    if(id==='process')return 'process';
    if(id==='ipc')return [mode,el<HTMLInputElement>('sender').value.trim(),el<HTMLInputElement>('receiver').value.trim()].join(' ');
    return [mode,el<HTMLInputElement>('capacity')?.value||'1',el<HTMLSelectElement>('policy')?.value||'left'].join(' ');
  }
  function renderState(){
    const f=frames[index], total=frames.length-1;
    const status=!f?'Ready':running?'Running':index===total?'Completed':index===0?'Ready':'Paused';
    el('status').textContent=status+(f?' · Step '+index+' of '+total:'');
    el<HTMLButtonElement>('start').textContent=running?'Pause':f&&index===total?'Replay':index?'Resume':'Start';
    el<HTMLButtonElement>('step').disabled=running||Boolean(f&&index===total);
    el('output').innerHTML=f?
      '<div class="metrics">'+f.facts.map(([label,val])=>'<div class="metric"><small>'+esc(label)+'</small><strong>'+esc(val)+'</strong></div>').join('')+'</div>'+
      (mode==='philosophers'?diningTable(f):'<div class="cc-cells" data-kind="'+mode+'">'+f.cells.map(([label,val])=>'<div class="cc-cell" data-empty="'+['Empty','Vacant','None','0'].includes(val)+'"><small>'+esc(label)+'</small><b>'+esc(val)+'</b></div>').join('')+'</div>')+table(f)+(id==='process'?pcb(f,selectedPid)+processTimeline(frames,index):''):
      '<p class="muted">Start the experiment or step through one operation at a time.</p>';
    const picker=el<HTMLSelectElement>('pcb');
    if(picker)picker.onchange=()=>{selectedPid=picker.value;renderState();el<HTMLSelectElement>('pcb').focus()};
    el('event').textContent=f?.event||'Ready to execute the instruction sequence.';
    el('log').innerHTML=frames.slice(1,index+1).map((frame,i)=>'<li>'+esc(frame.event)+'</li>').join('');
  }
  async function calculate(){
    if(frames.length)return true;
    const nonce=++request;
    el('status').textContent='Calculating…';
    el('error').textContent='';
    try{
      const data=await api<{frames:Frame[]}>(id,header()+'\n'+el<HTMLTextAreaElement>('script').value);
      if(nonce!==request||!root.isConnected)return false;
      frames=data.frames;index=0;renderState();return true;
    }catch(error){if(nonce===request){el('error').textContent=error instanceof Error?error.message:String(error);el('status').textContent='Error'}return false}
  }
  function advance(){if(!root.isConnected||!running)return;index++;if(index>=frames.length-1)stop();renderState();if(running)timer=window.setTimeout(advance,Number(el<HTMLSelectElement>('speed').value))}
  function setup(){
    request++;stop();frames=[];index=0;
    const orderedDining='take 1\ntake 2\ntake 3\ntake 4\ntake 5\ntake 4\nrelease 4\ntake 3\nrelease 3\ntake 2\nrelease 2\ntake 1\nrelease 1\ntake 5\ntake 5\nrelease 5';
    const lab=scenarios[mode], isIPC=id==='ipc', configCapacity=['semaphore','buffer','barber'].includes(mode);
    root.innerHTML='<style>.cc-round{position:relative;margin:12px auto;width:min(100%,350px);aspect-ratio:1}.cc-round-surface{position:absolute;inset:20%;background:radial-gradient(circle,#ececee,#f7f7f8);border:2px solid #cccdd0;border-radius:50%}.cc-seat,.cc-fork{position:absolute;transform:translate(-50%,-50%);text-align:center;line-height:1.1}.cc-seat{background:white;border:1px solid #d4d4d7;border-radius:13px;padding:8px;min-width:57px;box-shadow:0 2px 5px #0001}.cc-seat small,.cc-fork small{display:block;margin-top:3px;font-size:10px}.cc-seat[data-state=Eating]{color:white;background:#202124}.cc-seat[data-state=Hungry]{border-style:dashed;border-color:#505155}.cc-fork{font:600 12px Consolas,monospace;background:#fdfdfd;border:1px solid #c7c7ca;border-radius:8px;padding:4px 6px}.cc-fork small{color:#545458}.cc-cells[data-kind=buffer] .cc-cell[data-empty=false],.cc-cells[data-kind=process] .cc-cell[data-empty=false]{background:#26272a;color:#fff}.cc-cells[data-kind=buffer] .cc-cell[data-empty=false] small,.cc-cells[data-kind=process] .cc-cell[data-empty=false] small{color:#ddd}.cc-cells[data-kind=buffer] .cc-cell[data-empty=true]{border-style:dashed}.cc-cells{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}.cc-cell{flex:1 1 100px;padding:14px;background:#f5f5f6;border:1px solid #dedee1;border-radius:12px;overflow-wrap:anywhere;animation:cc-enter .2s ease-out}.cc-cell small,.cc-cell b{display:block}.cc-cell small{color:#555961;font-size:12px;margin-bottom:5px}.cc-code{width:100%;min-height:9rem;font:13px/1.6 Consolas,monospace}.cc-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:12px 0}.cc-controls input{max-width:16rem}.cc-log{max-height:150px;overflow:auto;line-height:1.7}.cc-config summary{cursor:pointer;font-weight:650}.cc-status{font:12px Consolas,monospace}.cc-event{font-weight:550}.cc-cell b{font-size:14px}.cc-tabs{display:flex;flex-wrap:wrap;gap:6px}.cc-tabs [aria-pressed=true]{background:#202124;color:white}.cc-config label{display:block;margin:10px 0}.cc-error:empty{display:none}.cc-timeline{display:flex;overflow-x:auto;gap:2px}.cc-timeline>div{flex:0 0 auto;color:white;background:#28292b;border-radius:5px;min-width:60px;padding:7px 10px}.cc-timeline small{display:block;color:#ddd}.cc-pcb{margin-top:16px;padding:12px 14px;background:#fafafa;border-radius:12px}.cc-pcb select{margin-left:8px}@keyframes cc-enter{from{opacity:.65;transform:translateY(2px)}}@media(prefers-reduced-motion:reduce){.cc-cell{animation:none}}</style>'+
      (groups[id].length>1?'<div class="cc-tabs panel" aria-label="Experiment">'+groups[id].map(key=>'<button data-mode="'+key+'" aria-pressed="'+(key===mode)+'">'+esc(scenarios[key].label)+'</button>').join('')+'</div>':'')+
      '<section class="panel"><h2>'+esc(lab.label)+'</h2><p class="muted">'+esc(lab.concept)+'</p><div class="cc-controls"><button data-lab="start" class="primary">Start</button><button data-lab="step">Step forward</button><button data-lab="reset">Reset</button><label>Speed <select data-lab="speed"><option value="1500">0.5×</option><option value="750" selected>1×</option><option value="375">2×</option><option value="150">5×</option></select></label><span class="cc-status" data-lab="status"></span></div><p class="cc-error notice" role="alert" data-lab="error"></p><div data-lab="output"></div><p class="cc-event" aria-live="polite" data-lab="event"></p></section>'+
      '<details class="panel cc-config" open><summary>Experiment configuration</summary><p>'+esc(lab.working)+'</p><div class="cc-controls">'+
      (isIPC?'<label '+(mode!=='pipe'?'hidden style="display:none"':'')+'>Write endpoint <input data-lab="sender" maxlength="24" value="P1"></label><label '+(mode!=='pipe'?'hidden style="display:none"':'')+'>Read endpoint <input data-lab="receiver" maxlength="24" value="P2"></label>':'')+
      (configCapacity?'<label>'+({semaphore:'Permits',buffer:'Buffer slots',barber:'Waiting chairs'}[mode])+' <input type="number" min="1" max="16" value="2" data-lab="capacity"></label>':'')+
      (mode==='philosophers'?'<label>Fork acquisition <select data-lab="policy"><option value="left">Left fork first</option><option value="ordered">Lowest number first</option></select></label>':'')+
      '</div><label>Instruction sequence<textarea class="cc-code" data-lab="script" spellcheck="false" maxlength="32000">'+esc(lab.sample)+'</textarea></label><div class="cc-controls"><label>Operation <select data-lab="op">'+Object.keys(lab.commands).map(c=>'<option>'+c+'</option>').join('')+'</select></label><label>Arguments <input data-lab="args" maxlength="200"></label><button data-lab="add">Append operation</button></div><p class="muted" data-lab="usage"></p><div class="cc-controls"><button data-lab="example">Load example</button><button data-lab="clear">Clear sequence</button></div></details>'+
      '<details class="panel cc-config"><summary>Execution log and complexity</summary><ol class="cc-log" data-lab="log"></ol><p class="muted">'+esc(lab.complexity)+'</p></details>';
    root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode!;setup()});
    const script=el<HTMLTextAreaElement>('script'), op=el<HTMLSelectElement>('op'), args=el<HTMLInputElement>('args');
    function showArgs(){args.value=lab.commands[op.value];args.disabled=!args.value;el('usage').textContent='Syntax · '+op.value+' '+(signatures[op.value]??(op.value==='send'?(mode==='pipe'?'sender text':'sender recipient text'):op.value==='write'&&mode==='shared'?'actor text':'actor'))}
    op.onchange=showArgs;showArgs();
    el('add').onclick=()=>{script.value=(script.value.trim()+'\n'+op.value+' '+args.value).trim();invalidate()};
    script.oninput=invalidate;
    for(const k of ['sender','receiver','capacity','policy']){const field=el(k);if(field)field.oninput=invalidate}
    if(mode==='philosophers'){
      el<HTMLSelectElement>('policy').onchange=()=>{
        if(script.value===lab.sample||script.value===orderedDining)script.value=el<HTMLSelectElement>('policy').value==='ordered'?orderedDining:lab.sample;
        invalidate();void calculate();
      };
    }
    el('example').onclick=()=>{script.value=lab.sample;if(isIPC){el<HTMLInputElement>('sender').value='P1';el<HTMLInputElement>('receiver').value='P2'}if(configCapacity)el<HTMLInputElement>('capacity').value='2';if(mode==='philosophers')el<HTMLSelectElement>('policy').value='left';invalidate();void calculate()};
    el('clear').onclick=()=>{script.value='';invalidate()};
    el('reset').onclick=()=>{stop();index=0;renderState()};
    el('step').onclick=async()=>{if(await calculate()){if(index<frames.length-1)index++;renderState()}};
    el('start').onclick=async()=>{if(running){stop();renderState();return}if(await calculate()){if(index===frames.length-1)index=0;if(frames.length>1){running=true;advance()}else renderState()}};
    renderState();void calculate();
  }
  setup();return ()=>{request++;stop()};
}
