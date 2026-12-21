import {readFileSync,writeFileSync,mkdirSync,rmSync,copyFileSync,readdirSync} from 'node:fs';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png'};
const assets={};
for(const name of ['index.html','sync.js','sw.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','avatar.js','physique.json']){
  const ext=name.slice(name.lastIndexOf('.'));if(!types[ext]||name==='model.js')continue;
  const binary=ext==='.png';
  let body=readFileSync(name,binary?'base64':'utf8');
  if(name==='index.html')body=body.replace('// __MODEL__',readFileSync('model.js','utf8').replace(/export \{[^}]*\};/,''));
  assets['/'+name]={type:types[ext],body,base64:binary};
}
rmSync('dist',{recursive:true,force:true});mkdirSync('dist/server',{recursive:true});mkdirSync('dist/.openai',{recursive:true});
writeFileSync('dist/server/index.js','const ASSETS='+JSON.stringify(assets)+';\n'+readFileSync('model.js','utf8').replace(/export \{[^}]*\};/,'')+'\n'+readFileSync('worker.js','utf8'));
writeFileSync('dist/.openai/hosting.json', JSON.stringify({d1:'DB',r2:null}));
mkdirSync('dist/.openai/drizzle/meta',{recursive:true});
copyFileSync('schema.sql','dist/.openai/drizzle/0000_forge_snapshots.sql');
writeFileSync('dist/.openai/drizzle/meta/_journal.json', JSON.stringify({version:'7',dialect:'sqlite',entries:[{idx:0,version:'6',when:1797867600000,tag:'0000_forge_snapshots',breakpoints:true}]}));
