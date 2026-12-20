import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const exe=fileURLToPath(new URL('../build/numeric'+(process.platform==='win32'?'.exe':''),import.meta.url));
function run(id,input){const p=spawnSync(exe,[id],{input,encoding:'utf8'});assert.ifError(p.error);assert.equal(p.status,0);return JSON.parse(p.stdout)}
const cpu=(policy,jobs,quantum=2,preempt=1,high=0)=>run('cpu',[policy,quantum,preempt,high,1,0,jobs.length,...jobs.flat()].join(' '));
const jobs=[[1,0,5,3,1],[2,1,3,2,0],[3,2,1,1,0]];
test('all six CPU policies produce the expected completion times',()=>{
 const expected=[[5,8,9],[5,9,6],[9,5,3],[9,8,5],[9,5,3],[9,5,4]];
 expected.forEach((finish,policy)=>assert.deepEqual(cpu(policy,jobs).processes.map(x=>x[1]),finish));
});
test('CPU idle intervals, equal priority, modes and quantum boundaries',()=>{
 const data=[[7,2,3,1,0],[2,2,2,1,0]];
 const r=cpu(4,data);assert.deepEqual(r.timeline,[[0,0,2],[7,2,5],[2,5,7]]);
 assert.deepEqual(r.processes,[[7,5,3,0,0],[2,7,5,3,3]]);
 assert.ok(Math.abs(r.compare[4][3]-100*5/7)<.001);
 assert.deepEqual(cpu(4,jobs,2,0).timeline.map(x=>x[0]),[1,3,2]);
 assert.deepEqual(cpu(4,jobs,2,1,1).timeline.map(x=>x[0]),[1,2,3]);
 assert.notDeepEqual(cpu(3,jobs,1).timeline,cpu(3,jobs,3).timeline);
 assert.ok(cpu(0,[jobs[0],jobs[0]]).error);
});
test('page replacement faults match the textbook trace',()=>{
 const input='3 256 13 7 0 1 2 0 3 0 4 2 3 0 3 2';
 [10,9,7,9].forEach((faults,policy)=>{
   const r=run('paging',policy+' '+input);
   assert.equal(r.steps.filter(x=>!x.hit).length,faults);
   assert.equal(r.steps.at(-1).hits,13-faults);
   for(const s of r.steps){assert.equal(s.frames[s.slot],s.page);assert.equal(s.base,s.slot*256)}
 });
 assert.ok(run('paging','0 2 256 0').error);
});
test('fit policies choose different partitions and report remaining capacity',()=>{
 const input='5 100 500 200 300 600 4 212 417 112 426';
 // Verify using each selected address, including the failed fourth allocation.
 [0,1,2].forEach(policy=>{
   const r=run('memory',policy+' 0 0 '+input);
   const accepted=r.steps.slice(1).filter(s=>s.accepted);
   const chosen=accepted.map(s=>s.map.find(b=>b[2]===s.pid)[0]);
   const addresses=[[100,1100,312],[800,100,600,1100],[1100,100,1312]];
   assert.deepEqual(chosen,addresses[policy]);
   assert.equal(r.steps.at(-1).free+r.steps.at(-1).used,1700);
 });
});
test('internal waste and compacted free-region boundaries',()=>{
 const fixed=run('memory','0 1 0 2 100 200 1 80').steps.at(-1);
 assert.equal(fixed.internal,20);assert.equal(fixed.free,200);
 const compact=run('memory','0 0 1 3 10 20 30 2 9 19').steps.at(-1);
 assert.equal(compact.holes,1);assert.equal(compact.largest,32);
 assert.deepEqual(compact.map,[[0,9,1,9],[9,19,2,19],[28,32,0,0]]);
});
