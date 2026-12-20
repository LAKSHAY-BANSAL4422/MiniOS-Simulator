import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {makeServer} from '../scripts/server.mjs';

const server = makeServer();
// Exercise the same request listener as the local HTTP service without reserving a port.
function request(url, method='GET', body='', headers={}) {
  const req = Object.assign(Readable.from([Buffer.from(body)]), {url,method,headers:{host:'localhost',...headers}});
  return new Promise(resolve=>{
    const res = {
      writeHead(status,headers){this.status=status;this.headers=headers},
      end(value){resolve({status:this.status,headers:this.headers,text:value.toString()})}
    };
    server.emit('request',req,res);
  });
}
test('dashboard and its browser modules are available from the server',async()=>{
  const home=await request('/');
  assert.equal(home.status,200);
  assert.match(home.text,/Mini OS Simulator/);
  for(const name of ['app.js','shared.js','icons.js','resources.js','numeric.js','concurrency.js','style.css','chip.svg']){
    assert.equal((await request('/'+name)).status,200,name);
  }
});
test('browser IPC contract runs the native C++ engine',async()=>{
  const result=await request('/api/ipc','POST','pipe P1 P2\nsend P1 hello\nreceive P2');
  assert.equal(result.status,200,result.text);
  assert.match(result.text,/hello/);
  assert.ok(JSON.parse(result.text).frames.length>=3);
});
test('engine errors reach the browser as structured client errors',async()=>{
  const result=await request('/api/deadlock','POST','invalid');
  assert.equal(result.status,400);
  assert.ok(JSON.parse(result.text).error);
});
test('unknown paths, off-origin requests and unsupported methods are rejected',async()=>{
  assert.equal((await request('/engine/resources.cpp')).status,404);
  assert.equal((await request('/api/fake','POST')).status,404);
  assert.equal((await request('/api/files')).status,404);
  assert.equal((await request('/api/files','POST','',{origin:'https://example.com'})).status,403);
});
