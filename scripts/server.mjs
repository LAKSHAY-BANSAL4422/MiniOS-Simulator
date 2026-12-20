import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const routes = new Map(Object.entries({cpu:'numeric',memory:'numeric',paging:'numeric',disk:'numeric',process:'concurrency',ipc:'concurrency',sync:'concurrency',files:'resources',deadlock:'resources'}));
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const send = (res,status,type,body)=>{res.writeHead(status,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});res.end(body)};
async function simulate(route,input) {
  return new Promise((resolve,reject)=>{
    const child=spawn(path.join(root,'build',routes.get(route)+(process.platform==='win32'?'.exe':'')),[route],{windowsHide:true,timeout:8000});
    const chunks=[]; let size=0;
    child.stdout.on('data',chunk=>{
      size+=chunk.length;
      if (size>12*1024*1024) child.kill();
      else chunks.push(chunk);
    });
    child.stderr.resume();
    child.stdin.on('error',()=>{});
    child.once('error',()=>reject(Error('Simulation engine unavailable. Run npm run build.')));
    child.once('close',code=>{
      try {
        const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (code && !value.error) throw Error();
        resolve(value);
      } catch {reject(Error('The simulation engine could not complete this input.'))}
    });
    child.stdin.end(input);
  });
}
export function makeServer(){
 return createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    const route=url.pathname.slice(5);
    if (url.pathname.startsWith('/api/')) {
      if(req.method!=='POST'||!routes.has(route)) return send(res,404,'application/json','{"error":"Unknown simulation"}');
      if(req.headers.origin && new URL(req.headers.origin).host!==req.headers.host) return send(res,403,'application/json','{"error":"Cross-origin request"}');
      const chunks=[]; let length=0;
      for await(const chunk of req){length+=chunk.length;if(length>1024*1024) return send(res,413,'application/json','{"error":"Input exceeds 1 MiB"}');chunks.push(chunk)}
      const result=await simulate(route,Buffer.concat(chunks));
      return send(res,result.error?400:200,'application/json',JSON.stringify(result));
    }
    const filename=url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(req.method!=='GET'||!/^[\w.-]+$/.test(filename)||!Object.hasOwn(mime,path.extname(filename)))return send(res,404,'text/plain','Page unavailable');
    const body=await readFile(path.join(root,'dist',filename));
    send(res,200,mime[path.extname(filename)],body);
  }catch(error){send(res,error.code==='ENOENT'?404:500,'application/json',JSON.stringify({error:error.message}))}
 })
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT||4317);
 makeServer().listen(port,'127.0.0.1',()=>console.log('Mini OS Simulator  http://127.0.0.1:'+port));
}
