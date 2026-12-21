import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync} from 'node:fs';
import './build.mjs';
const {default:worker}=await import('./dist/server/index.js');
mkdirSync('.forge-preview',{recursive:true});
const sql=new DatabaseSync('.forge-preview/journal.sqlite');
sql.exec(readFileSync('schema.sql','utf8'));
const DB={prepare(q){return{bind(...args){return{first:async()=>sql.prepare(q).get(...args)||null,all:async()=>({results:sql.prepare(q).all(...args)}),run:async()=>({meta:{changes:Number(sql.prepare(q).run(...args).changes)}})}}}}};
const arg=name=>{const i=process.argv.indexOf(name);return i>=0?process.argv[i+1]:null};
const port=Number(arg('--port')||process.env.PORT||4173),host=arg('--host')||'127.0.0.1';
createServer(async(req,res)=>{
  try{
    const origin='http://'+req.headers.host;
    const headers=new Headers(req.headers);headers.set('oai-authenticated-user-id','local-preview-only');
    const chunks=[];for await(const c of req)chunks.push(c);
    const body=Buffer.concat(chunks);
    const r=await worker.fetch(new Request(origin+req.url,{method:req.method,headers,body:body.length?body:undefined}),{DB});
    res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
  }catch{res.writeHead(500);res.end('preview error')}
}).listen(port,host,()=>console.log('forge preview at port '+port));
