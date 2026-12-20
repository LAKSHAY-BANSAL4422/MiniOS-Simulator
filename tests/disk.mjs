import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const exe=fileURLToPath(new URL('../build/numeric'+(process.platform==='win32'?'.exe':''),import.meta.url));
function run(input){
 const p=spawnSync(exe,['disk'],{input,encoding:'utf8'});
 assert.ifError(p.error);assert.equal(p.status,0);
 return JSON.parse(p.stdout);
}
test('six disk policies reproduce textbook seek distances including wrap',()=>{
 const {runs}=run('53 199 1 8 98 183 37 122 14 124 65 67');
 assert.deepEqual(runs.map(r=>r.distance),[640,236,331,382,299,322]);
 for(const r of runs)assert.deepEqual(r.stops.filter(s=>s.service).map(s=>s.at).sort((a,b)=>a-b),[14,37,65,67,98,122,124,183]);
});
test('reverse sweep handles duplicates, same-cylinder I/O and endpoint requests',()=>{
 const {runs}=run('5 10 0 5 5 5 0 7 10');
 for(const r of runs)assert.equal(r.stops.filter(s=>s.service).length,5);
 assert.equal(runs.find(r=>r.policy==='C-SCAN').distance,18);
 assert.equal(runs.find(r=>r.policy==='SCAN').distance,15);
});
test('disk rejects an empty workload and out-of-range cylinders',()=>{
 assert.ok(run('0 100 0 0').error);
 assert.ok(run('0 100 1 1 101').error);
});
