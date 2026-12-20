import {api, esc} from './shared.js';

type Rows = number[][];
type Config = {available:number[], held:Rows, maximum:Rows, pending:Rows};
type Trace = {sequence:number[], unfinished:number[], waiting:number[], work:Rows};
type Analysis = Config & {total:number[], need:Rows, safety:Trace, detection:Trace, decision:string, reason:string};
type DirEntry = {path:string, dir:boolean, size:number, blocks:number[]};
type Disk = {cwd:string, blockSize:number, fat:number[], entries:DirEntry[], log:{command:string, output:string, error:boolean}[]};
const presets:Record<string,Config> = {
    'Textbook safe state':{available:[3,3,2],held:[[0,1,0],[2,0,0],[3,0,2],[2,1,1],[0,0,2]],maximum:[[7,5,3],[3,2,2],[9,0,2],[2,2,2],[4,3,3]],pending:[[0,0,0],[1,0,2],[0,0,0],[0,1,0],[0,0,0]]},
    'Circular wait':{available:[0,0],held:[[1,0],[0,1]],maximum:[[1,1],[1,1]],pending:[[0,1],[1,0]]},
    'Multiple instances':{available:[1,0],held:[[1,0],[0,1]],maximum:[[1,1],[1,1]],pending:[[0,1],[1,0]]}
};
const vector=(items:number[])=>'['+items.join(', ')+']';
const res=(i:number)=>String.fromCharCode(65+i);
const names=(items:number[])=>items.map(i=>'P'+i).join(' → ') || 'None';
const splitNumbers=(str:string)=>str.trim().split(/[\s,]+/).map(x=>{
    if(!/^\d+$/.test(x) || Number(x)>100000) throw Error('Enter nonnegative whole numbers up to 100000.');
    return Number(x);
});
const style = `<style>
.resource-lab{display:grid;gap:18px}.resource-lab h3{margin:0 0 12px}.resource-lab p{line-height:1.55}.resource-lab button,.resource-lab select{cursor:pointer}.resource-lab .res-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:16px}.resource-lab .panel>:first-child{margin-top:0}.resource-lab .panel>:last-child{margin-bottom:0}.resource-lab label{display:grid;gap:5px;font-size:.87rem}.resource-lab textarea{font:14px/1.6 Consolas,monospace;border:1px solid #d4d4d4;border-radius:9px;padding:10px;width:100%;box-sizing:border-box;resize:vertical;background:white;color:#202020}.resource-lab .toolbar{flex-wrap:wrap}.resource-lab svg{width:100%;display:block}.resource-lab svg text{font:600 14px 'Segoe UI',sans-serif;pointer-events:none}.resource-lab .node{cursor:pointer;outline-offset:-3px}.resource-lab .node:hover>*:first-child,.resource-lab .node:focus>*:first-child{stroke:#080808;stroke-width:4}.resource-lab .terminal{background:#1a1b1d;color:#fafafa;border-radius:15px;padding:16px;overflow:auto;max-height:360px;min-height:140px;line-height:1.6;font:14px/1.55 Consolas,monospace}.resource-lab .terminal pre{margin:2px 0 12px;color:#cfcfd0;white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}.resource-lab .terminal b{overflow-wrap:anywhere}.resource-lab .fat-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(46px,1fr));gap:5px}.resource-lab .fat-grid button{padding:6px 2px;font:12px Consolas,monospace;background:#f4f4f4}.resource-lab .fat-grid .used{background:#303134;color:#fff}.resource-lab .fat-grid .chosen{outline:2px solid #777;outline-offset:1px}.resource-lab .dir-entry{display:block;background:transparent;border:0;text-align:left;font:14px/1.5 Consolas,monospace;max-width:100%;overflow-wrap:anywhere}.resource-lab .dir-entry[aria-pressed=true]{background:#e9e9eb}.resource-lab .output{min-width:0}.resource-lab .notice:empty{display:none}.resource-lab .status-line{font:14px/1.5 Consolas,monospace}.resource-lab .snapshot{background:#f6f6f6;border-radius:10px;padding:12px}.resource-lab summary{cursor:pointer;font-weight:600}.resource-lab code{overflow-wrap:anywhere}.resource-lab .fs-form{display:flex;gap:8px;align-items:end;margin-top:12px}.resource-lab .fs-form label{flex:1;min-width:0}.resource-lab .fs-form input{width:100%;box-sizing:border-box}.resource-lab .edge-legend{color:#555;font-size:.9rem}
</style>`;
const field=(label:string,id:string,value:string)=>`<label>${label}<input id="${id}" value="${esc(value)}" autocomplete="off"></label>`;
const area=(label:string,id:string,rows:Rows)=>`<label>${label}<textarea id="${id}" rows="${Math.min(6,Math.max(3,rows.length))}" spellcheck="false">${rows.map(x=>x.join(' ')).join('\n')}</textarea></label>`;
const metric=(label:string,value:string)=>`<div class="metric"><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`;
const copy=<T>(value:T):T=>JSON.parse(JSON.stringify(value));
let savedConfig=copy(presets['Textbook safe state']);

function graph(data:Analysis) {
    const n=data.held.length,m=data.available.length;
    const h=Math.max(n,m)*58+25;
    const y=(i:number,count:number)=>(i+.5)*(h-20)/count+10;
    let edges='',nodes='';
    for(let i=0;i<n;i++) {
        for(let j=0;j<m;j++) {
            const py=y(i,n), ry=y(j,m);
            if(data.held[i][j]) edges+=`<path d="M 310 ${ry-4} Q 191 ${(py+ry)/2-12} 86 ${py-4}" fill="none" stroke="#37383b" marker-end="url(#rag-arrow)"><title>${res(j)} grants ${data.held[i][j]} to P${i}</title></path>`;
            if(data.pending[i][j]) edges+=`<path d="M 86 ${py+4} Q 199 ${(py+ry)/2+12} 310 ${ry+4}" fill="none" stroke="#717178" stroke-dasharray="5 4" marker-end="url(#rag-arrow)"><title>P${i} requests ${data.pending[i][j]} of ${res(j)}</title></path>`;
        }
        nodes+=`<g class="node" role="button" tabindex="0" aria-label="Inspect process P${i}" data-p="${i}"><circle cx="62" cy="${y(i,n)}" r="21" fill="#292a2d" stroke="#363638"/><text x="62" y="${y(i,n)+5}" fill="white" text-anchor="middle">P${i}</text></g>`;
    }
    for(let j=0;j<m;j++) nodes+=`<g class="node" role="button" tabindex="0" aria-label="Inspect resource ${res(j)}" data-r="${j}"><rect x="312" y="${y(j,m)-19}" width="72" height="38" rx="7" fill="#f1f1f2" stroke="#aaa"/><text x="348" y="${y(j,m)+5}" text-anchor="middle">${res(j)} × ${data.total[j]}</text></g>`;
    return `<svg role="group" aria-label="Resource allocation graph" viewBox="0 0 410 ${h}" style="max-height:${h}px"><defs><marker id="rag-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10z" fill="#454545"/></marker></defs>${edges}${nodes}</svg>`;
}
function deadlock(root:HTMLElement) {
    let config=copy(savedConfig), generation=0, current:Analysis|undefined, step=0, timer:ReturnType<typeof setInterval>|undefined;
    let mode:'safety'|'detection'='safety';
    const stop=()=>{clearInterval(timer);timer=undefined;};
    function editor() {
        root.innerHTML=style+`<div class="resource-lab"><section class="panel"><h3>Resource configuration</h3><p class="muted">One row per process, one column per resource type. Add rows or columns across all matrices to resize the system.</p>
        <div class="toolbar"><label>Example<select id="preset">${Object.keys(presets).map(k=>`<option>${k}</option>`).join('')}</select></label><button id="load">Load example</button></div>
        <div class="res-grid">${area('Allocation','held',config.held)}${area('Maximum claim','maximum',config.maximum)}${area('Outstanding requests','pending',config.pending)}</div>
        <div class="toolbar">${field('Available instances','available',config.available.join(' '))}<button class="primary" id="analyze">Analyze state</button></div>
        <details><summary>Request additional resources</summary><p class="muted">A granted request updates the allocation. Rejected and deferred requests preserve the current state.</p><div class="toolbar">${field('Process index (P0 = 0)','requester','0')}${field('Requested instances','extra',config.available.map(()=>0).join(' '))}<button id="request">Submit request</button></div></details>
        <p id="dl-message" class="notice" role="status"></p></section><div id="analysis" class="resource-lab"></div></div>`;
        root.querySelector('#load')!.addEventListener('click',()=>{stop();config=copy(presets[value('preset')]);editor();void run();});
        root.querySelector('#analyze')!.addEventListener('click',()=>void run());
        root.querySelector('#request')!.addEventListener('click',()=>void run(true));
    }
    const value=(id:string)=>(root.querySelector('#'+id) as HTMLInputElement).value;
    function readConfig():Config {
        const rows=(key:string)=>value(key).trim().split(/\r?\n/).map(splitNumbers);
        const c={available:splitNumbers(value('available')),held:rows('held'),maximum:rows('maximum'),pending:rows('pending')};
        if(c.held.length>12 || c.available.length>8) throw Error('Use up to 12 processes and 8 resource types.');
        if([c.held,c.maximum,c.pending].some(a=>a.length!==c.held.length || a.some(r=>r.length!==c.available.length))) throw Error('Every matrix must have the same dimensions and match the available vector.');
        return c;
    }
    async function run(request=false) {
        const ticket=++generation;
        stop();
        const message=root.querySelector('#dl-message')!;
        try {
            const c=readConfig();
            const who=request?splitNumbers(value('requester')):[-1], extra=request?splitNumbers(value('extra')):[];
            if(who.length!==1 || (request && extra.length!==c.available.length)) throw Error('Enter one process index and one request amount per resource type.');
            const input=[c.held.length,c.available.length,...c.available,...c.held.flat(),...c.maximum.flat(),...c.pending.flat(),...who,...extra].join(' ');
            const d=await api<Analysis>('deadlock',input);
            if(ticket!==generation || !root.isConnected)return;
            config={held:d.held,maximum:d.maximum,pending:d.pending,available:d.available};
            savedConfig=copy(config); current=d;step=0;
            if(d.decision==='Granted') editor();
            root.querySelector('#dl-message')!.textContent=d.decision?d.decision+' · '+d.reason:'';
            results(d);
        } catch(e) {if(ticket===generation){current=undefined;message.textContent=(e as Error).message;root.querySelector('#analysis')!.innerHTML='';}}
    }
    function results(d:Analysis) {
        const box=root.querySelector('#analysis')!;
        box.innerHTML=`<div class="metrics">${metric('Safety test',d.safety.unfinished.length?'Unsafe':'Safe')}${metric('Detection',d.detection.unfinished.length?'Deadlock detected':'No deadlock')}${metric('Available now',vector(d.available))}</div>
        <section class="panel"><h3>Resource allocation graph</h3><p class="edge-legend">Solid arrows show allocations from a resource to a process. Dashed arrows show outstanding requests. Select a node to inspect it.</p>${graph(d)}<p id="inspector" class="snapshot">Select a process or resource.</p></section>
        <section class="panel"><h3>Completion trace</h3><div class="toolbar"><label>Algorithm<select id="mode"><option value="safety">Banker’s safety test</option><option value="detection">Deadlock detection</option></select></label><label>Playback<select id="speed"><option value="1000">1×</option><option value="500">2×</option><option value="2000">0.5×</option></select></label></div><p class="muted" id="trace-description"></p><div class="toolbar"><button id="play" class="primary">Start</button><button id="step">Step forward</button><button id="reset">Reset</button></div><div id="trace" aria-live="polite"></div></section>
        <section class="panel"><h3>Resource matrices</h3><div class="table-wrap"><table><thead><tr><th>Process</th><th>Allocation</th><th>Maximum</th><th>Remaining need</th><th>Outstanding</th></tr></thead><tbody>${d.held.map((row,i)=>`<tr><th>P${i}</th><td>${vector(row)}</td><td>${vector(d.maximum[i])}</td><td>${vector(d.need[i])}</td><td>${vector(d.pending[i])}</td></tr>`).join('')}</tbody></table></div>
        <details><summary>How to interpret the tests</summary><p>Safety checks whether every process could receive its full remaining claim in some order. Detection uses requests that are outstanding now. An unsafe state can still be free of deadlock. Both scans take O(P²R) time and O(PR) storage for P processes and R resource types.</p></details></section>`;
        const select=box.querySelector('#mode') as HTMLSelectElement; select.value=mode;
        select.onchange=()=>{stop();mode=select.value as typeof mode;step=0;trace();};
        box.querySelectorAll<SVGGElement>('.node').forEach(node=>{
            const inspect=()=>{
                if(node.dataset.p!==undefined) {const i=Number(node.dataset.p); box.querySelector('#inspector')!.textContent=`P${i} holds ${vector(d.held[i])}, requests ${vector(d.pending[i])}, and has remaining claim ${vector(d.need[i])}.`;}
                else {const j=Number(node.dataset.r);box.querySelector('#inspector')!.textContent=`Resource ${res(j)} has ${d.total[j]} instances, ${d.total[j]-d.available[j]} allocated and ${d.available[j]} available.`;}
            };
            node.onclick=inspect;node.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inspect();}};
        });
        const start=()=>{stop();timer=setInterval(()=>{step++;if(step>=d[mode].sequence.length)stop();trace();},Number(value('speed')));};
        (box.querySelector('#play') as HTMLButtonElement).onclick=()=>{if(timer)stop();else start();trace();};
        (box.querySelector('#speed') as HTMLSelectElement).onchange=()=>{if(timer)start();};
        (box.querySelector('#step') as HTMLButtonElement).onclick=()=>{stop();step++;trace();};
        (box.querySelector('#reset') as HTMLButtonElement).onclick=()=>{stop();step=0;trace();};
        trace();
    }
    function trace() {
        if(!current)return;
        const t=current[mode], complete=step>=t.sequence.length, safety=mode==='safety';
        const play=root.querySelector('#play') as HTMLButtonElement;
        play.textContent=timer?'Pause':step?'Resume':'Start'; play.disabled=complete;
        (root.querySelector('#step') as HTMLButtonElement).disabled=complete;
        root.querySelector('#trace-description')!.textContent=safety?'Compare remaining Need against Work, beginning with Available. Choose the first qualifying process, finish it and release its allocation.':'Compare outstanding requests against Work. A process holding no instances cannot contribute to circular hold-and-wait.';
        const traceLines=t.sequence.slice(0,step).map((p,i)=>`<li><b>P${p}</b> qualifies with ${vector((safety?current!.need:current!.pending)[p])} ≤ ${vector(t.work[i])}. Release ${vector(current!.held[p])} → Work ${vector(t.work[i+1])}.</li>`).join('');
        const outcome=t.unfinished.length?(safety?'No safe completion sequence. Unfinished processes: ':'Deadlocked resource holders: ')+names(t.unfinished):safety?'Safe sequence: '+names(t.sequence):'No deadlocked resource holders.';
        root.querySelector('#trace')!.innerHTML=`<p class="status-line">Initial Work ${vector(t.work[0])} · ${step} / ${t.sequence.length} releases</p><ol>${traceLines}</ol>${complete?`<p class="snapshot">${outcome}</p>`:''}${!safety && t.waiting.length?`<p>Initially blocked processes holding no resources: ${names(t.waiting)}.</p>`:''}`;
    }
    editor();void run();
    return ()=>{stop();generation++;};
}

const diskExample=['mkdir /lab','write /lab/notes.txt "Each FAT entry points to the next block in this file."','mkdir /work','touch /work/results.txt','ls /'];
let diskSession={count:32,size:16,commands:[...diskExample]};
function filesystem(root:HTMLElement) {
    root.innerHTML=style+`<div class="resource-lab"><div class="toolbar"><a href="#disk">Open Block I/O Analyzer →</a></div>
        <div class="metrics" id="disk-metrics"></div><section class="panel"><h3>Virtual disk terminal</h3>
        <p class="muted">Try <code>cat /lab/notes.txt</code>, <code>write /work/results.txt "first run"</code>, or <code>help</code>. Use ↑ and ↓ for command history.</p>
        <div class="terminal" id="terminal" role="log" aria-label="Virtual disk command output"></div>
        <form class="fs-form"><label><span id="shell-label">Command</span><input id="command" aria-label="Virtual disk command" autocomplete="off" spellcheck="false" placeholder="Type a command"></label><button class="primary" type="submit">Run</button></form>
        <p class="notice" role="status" id="disk-message"></p></section>
        <div class="res-grid"><section class="panel"><h3>Directory tree</h3><div id="tree"></div></section>
        <section class="panel"><h3>Entry details</h3><div id="entry"></div></section></div>
        <section class="panel"><h3>File Allocation Table</h3><p class="muted">Each cell shows a block index and its next pointer. Dark cells belong to files. EOF marks the end of a chain.</p><div class="fat-grid" id="fat"></div><p id="block-detail" class="status-line" aria-live="polite"></p></section>
        <details class="panel"><summary>Disk configuration and examples</summary><p class="muted">Create a fresh virtual disk with the dimensions below, or reload the example disk. These actions replace this lab’s current disk.</p><div class="toolbar">
        ${field('Number of blocks (1–256)','block-count',String(diskSession.count))}${field('Bytes per block (1–4096)','block-size',String(diskSession.size))}
        <button id="new-disk">Create empty disk</button><button id="example-disk">Load example disk</button></div></details>
        <details class="panel"><summary>How the disk works</summary><p>Files acquire fixed-size blocks in lowest-free-index order. A directory entry stores the first block. Following FAT pointers retrieves the complete chain. A failed write preserves the previous contents. Directory metadata resides outside the data-block pool, and empty files use zero blocks. Allocation scans O(B) entries for B blocks. Reading a file follows O(k) pointers for k occupied blocks.</p></details></div>`;
    const el=<T extends HTMLElement>(id:string)=>root.querySelector('#'+id) as T;
    let data:Disk|undefined,selected='/lab/notes.txt',history=diskSession.commands.length,draft='',alive=true,busy=false;
    const input=el<HTMLInputElement>('command');
    function details() {
        if(!data)return;
        const entry=data.entries.find(x=>x.path===selected) || data.entries[0];
        selected=entry.path;
        el('entry').innerHTML=`<p><b>${esc(selected)}</b></p><p>${entry.dir?'Directory':`File · ${entry.size} bytes · ${entry.blocks.length} blocks`}</p>${entry.dir?'':`<p class="status-line">${entry.blocks.length?entry.blocks.join(' → ')+' → EOF':'Empty file'}</p>`}`;
        el('tree').querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.path===selected)));
        el('fat').querySelectorAll<HTMLButtonElement>('button').forEach((b,i)=>b.classList.toggle('chosen',entry.blocks.includes(i)));
    }
    function render(d:Disk) {
        data=d;
        const free=d.fat.filter(x=>x===-2).length;
        el('disk-metrics').innerHTML=metric('Capacity',(d.fat.length*d.blockSize)+' bytes')+metric('Allocated blocks',String(d.fat.length-free))+metric('Free blocks',String(free));
        el('terminal').innerHTML=d.log.length?d.log.map(x=>`<b>❯ ${esc(x.command)}</b><pre>${x.error?'Error · ':''}${esc(x.output)}</pre>`).join(''):'Ready for a command.';
        el('terminal').scrollTop=el('terminal').scrollHeight;
        el('shell-label').textContent=d.cwd+' ❯';
        el('tree').innerHTML=d.entries.map(x=>`<button class="dir-entry" data-path="${esc(x.path)}" style="padding-left:${Math.min(6,x.path.split('/').length-2)*12+8}px">${x.dir?'▸':'·'} ${esc(x.path==='/'?'/':x.path.split('/').pop())}${x.dir && x.path!=='/'?'/':''}</button>`).join('');
        el('tree').querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.onclick=()=>{selected=b.dataset.path!;details();});
        el('fat').innerHTML=d.fat.map((x,i)=>`<button class="${x===-2?'':'used'}" aria-label="Block ${i}, ${x===-2?'free':x===-1?'end of file':'next block '+x}">${i}<br>${x===-2?'free':x===-1?'EOF':'→ '+x}</button>`).join('');
        el('block-detail').textContent='';
        el('fat').querySelectorAll<HTMLButtonElement>('button').forEach((b,i)=>b.onclick=()=>{
            const owner=d.entries.find(x=>x.blocks.includes(i));
            el('block-detail').textContent=owner?`Block ${i} belongs to ${owner.path}. ${d.fat[i]===-1?'End of file.':'Next block: '+d.fat[i]+'.'}`:`Block ${i} is available for allocation.`;
            if(owner){selected=owner.path;details();}
        });
        details();
    }
    async function update(next:typeof diskSession) {
        if(busy)return;
        busy=true;root.querySelectorAll<HTMLButtonElement>('form button,#new-disk,#example-disk').forEach(x=>x.disabled=true);
        try {
            const d=await api<Disk>('files',next.count+' '+next.size+'\n'+next.commands.join('\n'));
            if(!alive)return;
            diskSession=next;history=next.commands.length;draft='';
            el<HTMLInputElement>('block-count').value=String(next.count);
            el<HTMLInputElement>('block-size').value=String(next.size);
            el('disk-message').textContent='';render(d);input.value='';
        } catch(e) {if(alive)el('disk-message').textContent=(e as Error).message;}
        finally {busy=false;if(alive)root.querySelectorAll<HTMLButtonElement>('form button,#new-disk,#example-disk').forEach(x=>x.disabled=false);}
    }
    root.querySelector('form')!.onsubmit=e=>{
        e.preventDefault();
        const cmd=input.value.trim();
        if(!cmd || busy)return;
        if(/^format$/i.test(cmd) && !confirm('Format this simulated disk and erase all virtual files?'))return;
        if(cmd==='format'){void update({...diskSession,commands:['format']});return;}
        void update({...diskSession,commands:[...diskSession.commands,cmd]});
    };
    input.onkeydown=e=>{
        if(e.key!=='ArrowUp' && e.key!=='ArrowDown')return;
        e.preventDefault();const cmds=diskSession.commands;
        if(history===cmds.length)draft=input.value;
        history=Math.max(0,Math.min(cmds.length,history+(e.key==='ArrowUp'?-1:1)));
        input.value=history===cmds.length?draft:cmds[history];input.setSelectionRange(input.value.length,input.value.length);
    };
    el('new-disk').onclick=()=>{
        const count=Number(el<HTMLInputElement>('block-count').value),size=Number(el<HTMLInputElement>('block-size').value);
        if(!Number.isInteger(count)||count<1||count>256||!Number.isInteger(size)||size<1||size>4096){el('disk-message').textContent='Choose 1–256 blocks of 1–4096 bytes each.';return;}
        if(confirm('Replace the current simulated disk with an empty disk?'))void update({count,size,commands:[]});
    };
    el('example-disk').onclick=()=>{if(confirm('Replace the current simulated disk with the example?'))void update({count:32,size:16,commands:[...diskExample]});};
    void update(diskSession);
    return ()=>{alive=false;};
}
export function mount(root:HTMLElement,id:string) {return id==='files'?filesystem(root):deadlock(root);}
