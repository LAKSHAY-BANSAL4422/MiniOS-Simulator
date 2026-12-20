import {experiment,table,metrics,choices,ints} from './experiment.js';
const names=['FIFO','LRU','Optimal','Clock'];
type PageStep={page:number,slot:number,victim:number,hit:number,hits:number,hand:number,base:number,frames:number[],bits:number[]};
type Result={steps:PageStep[],compare:number[]};
export function mount(root:HTMLElement,_id:string){
 const el=(s:string)=>root.querySelector<HTMLInputElement>('#'+s)!;
 const form='<div class="toolbar">'+choices('pg-policy','Replacement policy',names)+'<label>Frames<input id="frames" type="number" min="1" max="32" value="3" required></label><label>Page size (bytes)<input id="pg-size" type="number" min="1" max="65536" value="256" required></label><label>Byte offset<input id="offset" type="number" min="0" value="0" required></label></div><label>Page reference string<textarea id="refs" rows="2">7 0 1 2 0 3 0 4 2 3 0 3 2</textarea></label>';
 return experiment<Result>(root,{id:'paging',title:'Page replacement',working:'Follow page references into physical frames. FIFO replaces the oldest resident, LRU the least recently used, Optimal the page needed farthest in the future, and Clock gives referenced frames a second chance.',form,
 serialize:()=>{const refs=ints(el('refs').value);if(el('offset').valueAsNumber>=el('pg-size').valueAsNumber)throw Error('The byte offset must be smaller than a page.');return [el('pg-policy').value,el('frames').value,el('pg-size').value,refs.length,...refs].join(' ')},
 steps:r=>r.steps.length,
 view:(r,i)=>{const s=r.steps[i-1],size=+el('pg-size').value,offset=+el('offset').value;const frames=s?s.frames:Array(+el('frames').value).fill(-1);
 return '<h3>Physical frames</h3><div class="frames">'+frames.map((p,j)=>'<div class="frame '+(s?.slot===j?'selected':'')+'"><small>Frame '+j+'</small><b>'+(p<0?'Free':'Page '+p)+'</b></div>').join('')+'</div>'+metrics([['Page hits',s?.hits||0],['Page faults',i-(s?.hits||0)]])+(s?'<p><strong>'+(s.hit?'Hit':'Fault')+'</strong> · Page '+s.page+' maps to frame '+s.slot+(s.victim>=0?' after evicting page '+s.victim:'')+'. Logical address '+(s.page*size+offset)+' maps to physical address '+(s.base+offset)+'.'+(el('pg-policy').value==='3'?' Next clock position: frame '+s.hand+'.':'')+'</p>':'<p>Step forward to read the first page.</p>')+table(['Referenced page','Valid','Frame','Last reference','Clock bit'],[...new Set(r.steps.slice(0,i).map(v=>v.page))].map(p=>{const f=frames.indexOf(p);return [p,f>=0?'Yes':'No',f>=0?f:'—',r.steps.slice(0,i).map(v=>v.page).lastIndexOf(p)+1,f>=0&&el('pg-policy').value==='3'?s.bits[f]:'—']}));
 },
 comparison:r=>table(['Policy','Hits','Faults','Hit ratio','Fault ratio'],r.compare.map((h,i)=>[names[i],h,r.steps.length-h,(100*h/r.steps.length).toFixed(1)+'%',(100*(1-h/r.steps.length)).toFixed(1)+'%']))+'<p class="muted">Optimal uses knowledge of future references as a comparison baseline. This implementation scans frames for a hit. Optimal also scans the remaining reference string on replacement.</p>',
 clear:()=>{el('refs').value=''}});
}
