import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const executable=fileURLToPath(new URL('../build/concurrency'+(process.platform==='win32'?'.exe':''),import.meta.url));
function run(route,instructions){
  const result=spawnSync(executable,[route],{input:instructions,encoding:'utf8'});
  assert.ifError(result.error);
  return JSON.parse(result.stdout);
}
function replay(route,instructions){
  const result=run(route,instructions);
  assert.equal(result.error,undefined);
  return result.frames;
}
const facts=f=>Object.fromEntries(f.facts);
const cells=f=>Object.fromEntries(f.cells);

test('PCB, thread contexts, I/O wait, restore and last-thread exit',()=>{
  const frames=replay('process',[
    'process','create P1 A 0 4 2 64 2','create P2 B 1 3 1 32 1','admit','dispatch P1','tick','block P1',
    'dispatch P2','tick','wake P1','dispatch P1','endthread P1 2','tick','spawn P1','terminate P1',
    'dispatch P2','endthread P2 1'].join('\n'));
  assert.equal(cells(frames[1]).New,'P1');
  assert.equal(cells(frames[3]).Ready,'P1');
  assert.equal(cells(frames[5]).Ready,'P2');
  assert.equal(cells(frames[6]).Waiting,'P1');
  assert.equal(facts(frames[10]).CPU,'P1');
  assert.equal(facts(frames[10])['Process switches'],'2');
  assert.match(frames[12].rows[0][8],/T1 Running \/ 2 \/ 2/);
  assert.match(frames[13].rows[0][8],/T3 Ready/);
  assert.equal(cells(frames.at(-1)).Terminated,'P1, P2');
  assert.equal(facts(frames.at(-1)).CPU,'Idle');
  assert.match(run('process','process\ncreate P1 A 2 2 1 2 1\ndispatch P1').error,/ready/);
});
test('pipe endpoints and FIFO delivery',()=>{
  const f=replay('ipc','pipe W R\nsend W first chunk\nsend W second\nreceive R\nreceive R\nreceive R');
  assert.equal(cells(f[3])['R · last read'],'first chunk');
  assert.deepEqual(f[3].rows,[['1','W','R','second']]);
  assert.equal(facts(f.at(-1))['Reads / deliveries'],'2');
  const bytes=replay('ipc','pipe W R\nsend W hello\nsend W kernel\nreceive R 7');
  assert.equal(cells(bytes.at(-1))['R · last read'],'helloke');
  assert.equal(cells(bytes.at(-1))['Buffered bytes'],'4');
  assert.match(run('ipc','pipe W R\nsend R denied').error,/endpoint/);
});
test('addressed messages preserve FIFO order per recipient',()=>{
  const f=replay('ipc','queue P1 P2\nsend A B first\nsend B A middle\nsend C B last\nreceive A\nreceive B');
  assert.equal(cells(f[4])['A · last read'],'middle');
  assert.equal(cells(f[5])['B · last read'],'first');
  assert.deepEqual(f[5].rows,[['1','C','B','last']]);
});
test('shared memory demonstrates a lost update',()=>{
  const f=replay('ipc','shared W R\nwrite A 0\nread A\nread B\nincrement A\nincrement B\nread B\nincrement B');
  assert.equal(cells(f[5])['Shared region'],'1');
  assert.equal(cells(f[7])['Shared region'],'2');
});
test('mutex ownership, binary and counting semaphore handoff',()=>{
  const f=replay('sync','mutex 1 left\nacquire A\nacquire B\nrelease A');
  assert.equal(cells(f[2])['Critical section'],'A');assert.equal(cells(f[3])['Critical section'],'B');
  assert.match(run('sync','mutex 1 left\nacquire A\nrelease B').error,/owner/);
  for(const permits of [1,2]){
    const program=Array.from({length:permits+1},(_,i)=>'acquire P'+i);
    const s=replay('sync',['semaphore '+permits+' left',...program,'release R','release R'].join('\n'));
    assert.equal(facts(s.at(-3)).Blocked,'1');assert.equal(facts(s.at(-2)).Permits,'0');assert.equal(facts(s.at(-1)).Permits,'1');
  }
});
test('bounded buffer resumes blocked producers and consumers',()=>{
  const f=replay('sync','buffer 1 left\nconsume A\nproduce B\nproduce C\nproduce D\nconsume E\nconsume F');
  assert.equal(f[1].rows[1][1],'A');assert.equal(facts(f[2]).Consumed,'1');
  assert.equal(f[4].rows[0][1],'D');assert.equal(cells(f[5])['Slot 1'],'Item 3');
  assert.equal(facts(f[6])['Empty semaphore'],'1');
});
test('queued writer precedes later readers',()=>{
  const f=replay('sync','rw 1 left\nread R1\nread R2\nwrite W\nread R3\nrelease R1\nrelease R2\nrelease W');
  assert.equal(facts(f[4]).Readers,'2');assert.equal(cells(f[6])['Exclusive write access'],'W');
  assert.equal(cells(f[7])['Shared read access'],'R3');assert.equal(facts(f[7])['Data version'],'1');
});
test('left-first dining can deadlock, ordered forks allow progress',()=>{
  const take='\ntake 1\ntake 2\ntake 3\ntake 4\ntake 5';
  assert.equal(facts(replay('sync','philosophers 1 left'+take).at(-1)).Table,'Deadlocked');
  const f=replay('sync','philosophers 1 ordered'+take+'\ntake 4\nrelease 4');
  assert.equal(cells(f.at(-2))['Philosopher 4'],'Eating');
  assert.equal(facts(f.at(-1)).Meals,'1');
});
test('barber sleeps, wakes, fills chairs and refuses arrivals',()=>{
  const f=replay('sync','barber 1 left\narrive C1\narrive C2\narrive C3\nfinish\nfinish');
  assert.equal(facts(f[0]).Barber,'Sleeping');assert.equal(facts(f[3])['Left shop'],'1');
  assert.equal(cells(f[4])['Barber chair'],'C2');assert.equal(facts(f[5]).Barber,'Sleeping');assert.equal(facts(f[5]).Served,'2');
});
