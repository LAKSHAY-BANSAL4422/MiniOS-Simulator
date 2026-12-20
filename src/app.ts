import {icon,orbit} from './icons.js';
import {esc} from './shared.js';
const modules=[
 ['process','Process & Thread','Process & Thread Simulator','PCB/TCB, state transitions, context switching and IPC.','brand'],
 ['cpu','CPU Scheduling','CPU Scheduling Laboratory','FCFS, SJF, SRTF, RR, Priority and MLQ with Gantt charts.','bars'],
 ['sync','Synchronization','Synchronization Playground','Producer–Consumer, Readers–Writers, Dining Philosophers, Sleeping Barber.','lock'],
 ['deadlock','Deadlock Analyzer','Deadlock Analyzer','Resource allocation graph, Banker’s algorithm and safe sequences.','deadlock'],
 ['memory','Memory Mgmt','Memory Management','First, Best and Worst Fit, fragmentation, compaction and memory maps.','memory'],
 ['paging','Virtual Memory','Virtual Memory','Page tables, FIFO, LRU, Optimal and Clock replacement.','paging'],
 ['files','File System','Mini File System','FAT-based virtual disk, shell commands, directory tree and Block I/O Analyzer.','files']
];
const main=document.querySelector<HTMLElement>('#main')!;
const content=document.querySelector<HTMLElement>('#content')!;
const sidebar=document.querySelector<HTMLElement>('#sidebar')!;
const menu=document.querySelector<HTMLButtonElement>('#menu')!;
const scrim=document.querySelector<HTMLButtonElement>('.scrim')!;
const info=document.querySelector<HTMLDialogElement>('#info')!;
document.querySelector('#about')!.addEventListener('click',()=>info.showModal());
info.addEventListener('click',event=>{if(event.target===info) info.close()});
sidebar.innerHTML='<a class="brand" href="#dashboard">'+icon('brand')+'<strong>Mini OS Simulator</strong><span>Interactive Learning Lab</span></a><nav aria-label="Laboratories">'+[['dashboard','Dashboard','','','home'],...modules].map(([id,name,,,glyph])=>'<a href="#'+id+'" data-id="'+id+'">'+icon(glyph)+'<span>'+name+'</span>'+(id==='dashboard'?'':icon('arrow'))+'</a>').join('')+'</nav><footer>JIIT Noida <span>|</span> OS Lab Project</footer>';
function toggleMenu(open:boolean){sidebar.classList.toggle('open',open);scrim.hidden=!open;menu.setAttribute('aria-expanded',String(open))}
document.querySelector('.skip')!.addEventListener('click',event=>{event.preventDefault();content.focus()});
menu.onclick=()=>toggleMenu(scrim.hidden);
scrim.onclick=()=>toggleMenu(false);
sidebar.onclick=()=>toggleMenu(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape') toggleMenu(false)});
let cleanup:void|(()=>void);
let generation=0;
async function route(){
 const version=++generation;
 if(typeof cleanup==='function') cleanup();
 cleanup=undefined;
 const key=location.hash.slice(1)||'dashboard';
 const parent=key==='ipc'?'process':key==='disk'?'files':key;
 const item=modules.find(m=>m[0]===parent);
 sidebar.querySelectorAll<HTMLAnchorElement>('nav a').forEach(a=>{if(a.dataset.id===(item?parent:'dashboard'))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 main.classList.toggle('lab',!!item);window.scrollTo(0,0);
 if(!item){
 document.title='Mini OS Simulator · Interactive Learning Lab';
 content.innerHTML='<section class="hero">'+orbit()+'<div class="hero-copy"><h1>Mini Operating System Simulator</h1><p>An interactive, visual laboratory for learning OS concepts. Choose a module to begin.</p></div></section><section class="cards" aria-label="Simulation laboratories">'+modules.map(([id,,title,desc],i)=>'<a class="module-card" style="--i:'+i+'" href="#'+id+'"><span class="tile-icon">'+icon(id)+'</span><div><h2>'+title+'</h2><p>'+desc+'</p></div><span class="go">'+icon('arrow')+'</span></a>').join('')+'</section>'; return;
 }
 const title=key==='ipc'?'Inter-process Communication':key==='disk'?'Block I/O Analyzer':item[2];
 document.title=title+' · Mini OS Simulator';
 let tabs='';
 if(parent==='process'||parent==='files'){
 const labels=parent==='process'?[['process','Processes & threads'],['ipc','IPC laboratory']]:[['files','Virtual disk'],['disk','Block I/O analyzer']];
 tabs='<nav class="subnav" aria-label="Module sections">'+labels.map(([id,label])=>'<a href="#'+id+'" '+(key===id?'aria-current="page"':'')+'>'+label+'</a>').join('')+'</nav>';
 }
 content.innerHTML='<header class="lab-heading"><a href="#dashboard">Dashboard</a><span> / </span>'+item[1]+'<div><span class="tile-icon">'+icon(parent)+'</span><h1>'+title+'</h1></div></header>'+tabs+'<div class="workspace" aria-live="off"><p class="muted">Opening laboratory…</p></div>';
 const root=content.querySelector<HTMLElement>('.workspace')!;
 try{
 const lib=['process','ipc','sync'].includes(key)?await import('./concurrency.js'):['deadlock','files'].includes(key)?await import('./resources.js'):await import('./numeric.js');
 if(version!==generation) return;
 root.replaceChildren();const dispose=await lib.mount(root,key);
 if(version===generation) cleanup=dispose;else if(typeof dispose==='function')dispose();
 }catch(e){if(version===generation)root.innerHTML='<section class="panel notice" role="alert">'+esc(e instanceof Error?e.message:e)+'</section>'}
}
window.addEventListener('hashchange',()=>{route();content.focus({preventScroll:true})});
route();
