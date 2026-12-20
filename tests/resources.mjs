import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const executable=fileURLToPath(new URL('../build/resources'+(process.platform==='win32'?'.exe':''),import.meta.url));
function simulate(lab,input){
    const result=spawnSync(executable,[lab],{input,encoding:'utf8'});
    assert.ifError(result.error);
    assert.equal(result.status,0,result.stderr);
    return JSON.parse(result.stdout);
}
const run=(available,held,max,pending,request=[-1])=>simulate('deadlock',[held.length,available.length,...available,...held.flat(),...max.flat(),...pending.flat(),...request].join(' '));
const textbook=[[3,3,2],[[0,1,0],[2,0,0],[3,0,2],[2,1,1],[0,0,2]],[[7,5,3],[3,2,2],[9,0,2],[2,2,2],[4,3,3]],Array.from({length:5},()=>[0,0,0])];
test('Banker produces a checkable completion sequence and restores all instances',()=>{
    const a=run(...textbook);
    assert.deepEqual(a.safety.sequence,[1,3,0,2,4]);
    assert.deepEqual(a.safety.unfinished,[]);
    assert.deepEqual(a.safety.work.at(-1),[10,5,7]);
    a.safety.sequence.forEach((p,i)=>assert.ok(a.need[p].every((x,j)=>x<=a.safety.work[i][j])));
});
test('Banker commits safe grants, rejects excess claims, defers unavailable and unsafe requests',()=>{
    const granted=run(...textbook,[1,1,0,2]);
    assert.equal(granted.decision,'Granted');
    assert.deepEqual(granted.held[1],[3,0,2]);
    assert.deepEqual(granted.available,[2,3,0]);
    assert.equal(run(...textbook,[1,2,0,0]).decision,'Rejected');
    assert.match(run(...textbook,[0,4,0,0]).reason,/too few/);
    const unsafe=run(...textbook,[4,3,3,0]);
    assert.match(unsafe.reason,/unsafe/);
    assert.deepEqual(unsafe.available,textbook[0]);
    assert.deepEqual(unsafe.held,textbook[1]);
});
test('Detection distinguishes resource holders from dependent waiters',()=>{
    const d=run([0,0],[[1,0],[0,1],[0,0]],[[1,1],[1,1],[1,0]],[[0,1],[1,0],[1,0]]);
    assert.deepEqual(d.detection.unfinished,[0,1]);
    assert.deepEqual(d.detection.waiting,[2]);
});
test('Multiple instances can break a graph cycle and an unsafe state need not be deadlocked',()=>{
    const held=[[1,0],[0,1]],max=[[1,1],[1,1]];
    assert.deepEqual(run([1,0],held,max,[[0,1],[1,0]]).detection.sequence,[1,0]);
    const d=run([0,0],held,max,[[0,0],[0,0]]);
    assert.deepEqual(d.safety.unfinished,[0,1]);
    assert.deepEqual(d.detection.unfinished,[]);
    assert.ok(run([0,0],held,[[0,1],[1,1]],[[0,0],[0,0]]).error);
});
const disk=(commands,blocks=8,size=4)=>simulate('files',blocks+' '+size+'\n'+commands.join('\n'));
function checkFat(d){
    const seen=new Set();
    for(const entry of d.entries){
        assert.equal(entry.blocks.length,Math.ceil(entry.size/d.blockSize));
        entry.blocks.forEach((b,i)=>{
            assert.ok(b>=0 && b<d.fat.length && !seen.has(b));
            seen.add(b);
            assert.equal(d.fat[b],entry.blocks[i+1]??-1);
        });
    }
    assert.equal(d.fat.filter(x=>x!==-2).length,seen.size);
}
test('FAT supports hierarchy, quoted paths, copy, move, shrink, remove and navigation',()=>{
    const d=disk(['mkdir /lab','cd /lab','touch "my file"','write "my file" "abcdefghij"','cp "my file" copy','mkdir group','mv copy group','write "my file" abc','cat group/copy','rm "my file"','cd group','mv /lab /class','pwd','stat copy','df','tree /']);
    assert.equal(d.cwd,'/class/group');
    assert.equal(d.log[8].output,'abcdefghij');
    assert.ok(d.log.every(l=>!l.error));
    assert.match(d.log.at(-1).output,/group\/\n    copy/);
    checkFat(d);
    assert.deepEqual(d.entries.find(x=>x.path.endsWith('/copy')).blocks,[3,4,5]);
});
test('Disk full preserves prior file and copy destination, then deletion frees blocks',()=>{
    const d=disk(['write a abcdefgh','touch b','write a abcdefghi','cat a','cp a c','rm a','write b new'],2,4);
    assert.equal(d.log[2].error,true);assert.equal(d.log[3].output,'abcdefgh');
    assert.equal(d.log[4].error,true);assert.ok(!d.entries.some(x=>x.path==='/c'));
    assert.deepEqual(d.fat,[-1,-2]);checkFat(d);
});
test('Reading fragmented chains reconstructs UTF-8 across physical block boundaries',()=>{
    const d=disk(['write a ab','write b cd','write c ef','rm b','write c "héllo!"','cat c'],6,2);
    assert.deepEqual(d.entries.find(x=>x.path==='/c').blocks,[2,1,3,4]);
    assert.equal(d.log.at(-1).output,'héllo!');
    assert.equal(d.entries.find(x=>x.path==='/c').size,7);
    checkFat(d);
});
test('Virtual shell validates bad paths, commands and directory operations',()=>{
    const d=disk(['mkdir a','mkdir a/b','rmdir a','mv a a/b','cd missing','touch missing/f','cat a','wat','write','ls "bad','cd a/b','rmdir .','cd /','rmdir a/b','rmdir a','ls']);
    for(const i of [2,3,4,5,6,7,8,9,11]) assert.equal(d.log[i].error,true,d.log[i].command);
    assert.equal(d.entries.length,1);checkFat(d);
});
test('Format and clear operate only on the virtual disk and transcript',()=>{
    const d=disk(['write a data','clear','format','ls','help']);
    assert.equal(d.entries.length,1);assert.equal(d.log[0].command,'format');
    assert.ok(d.fat.every(x=>x===-2));assert.match(d.log[2].output,/mkdir/);
});
