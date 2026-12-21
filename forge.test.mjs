import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {validSnapshot,mergeSnapshots,same,plans,exercises,muscleGroups,muscleProgress} from './model.js';
import worker from './dist/server/index.js';
const start=()=>({days:{},week:['push','pull','legs & abs','recovery','upper','lower','recovery'],weight:55,kcal:2300,protein:88,custom:[]});
const day=()=>({sets:[],food:[],water:0});
const date='2026-12-21';
const clone=x=>structuredClone(x);
const set={i:0,k:15,r:12,left:2};
const meal={i:0,g:70,m:0,ate:true};
function d1(){
  const sql=new DatabaseSync(':memory:');sql.exec(fs.readFileSync('schema.sql','utf8'));
  return {prepare(q){return {bind(...args){return {first:async()=>sql.prepare(q).get(...args)||null,all:async()=>({results:sql.prepare(q).all(...args)}),run:async()=>({meta:{changes:Number(sql.prepare(q).run(...args).changes)}})}}}}};
}
const origin='https://forge.test';
async function req(env,path,owner,body,method='GET',source=origin){
  const headers={};if(owner)headers['oai-authenticated-user-id']=owner;
  if(body!==undefined){headers.origin=source;headers['content-type']='application/json'}
  const response=await worker.fetch(new Request(origin+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),env);
  return {status:response.status,json:await response.json()};
}
test('legacy journal shape and hostile content validation',()=>{
  const x=start();x.days[date]={...day(),sets:[{...set}],food:[{...meal}],plan:'push',moves:[0],finished:true,kg:55};
  assert(validSnapshot(x));
  x.custom=[['<img onerror=alert(1)>',100,10,10,10]];assert.equal(validSnapshot(x),false);
  x.custom=[];x.days[date].sets[0].r=0;assert.equal(validSnapshot(x),false);
});
test('independent device edits merge; conflicts remain visible',()=>{
  const base=start();base.days[date]=day();
  const local=clone(base),remote=clone(base);local.days[date].sets=[set];remote.days[date].food=[meal];
  const merged=mergeSnapshots(base,local,remote);
  assert.deepEqual(merged.conflicts,[]);assert.deepEqual(merged.data.days[date],{sets:[{...set}],food:[{...meal}],water:0});
  remote.days[date].sets=[{...set,r:10}];assert(mergeSnapshots(base,local,remote).conflicts.includes('days.'+date+'.sets'));
});
test('cloud authorization, version compare, recovery, and duplicate retry',async()=>{
  const env={DB:d1()},first=start();first.days[date]={...day(),sets:[set]};
  assert.equal((await req(env,'/api/journal')).status,401);
  assert.equal((await req(env,'/api/journal','alice',{revision:0,data:first},'PUT','https://other.test')).status,403);
  assert.equal((await req(env,'/api/journal','alice', {revision:0,data:first},'PUT')).json.revision,1);
  assert.equal((await req(env,'/api/journal','bob')).json.revision,0);
  assert.equal((await req(env,'/api/history/1','bob')).status,404);
  assert.equal((await req(env,'/api/journal','alice',{revision:0,data:first},'PUT')).json.revision,1);
  const one=clone(first),two=clone(first);one.days[date].water=250;two.days[date].food=[meal];
  const results=await Promise.all([req(env,'/api/journal','alice',{revision:1,data:one},'PUT'),req(env,'/api/journal','alice',{revision:1,data:two},'PUT')]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  assert.equal((await req(env,'/api/history/1','alice')).json.data.days[date].sets[0].k,15);
  assert.equal((await req(env,'/api/history','alice')).json.versions.length,2);
  assert.equal((await req(env,'/api/journal','alice')).json.revision,2);
  assert.equal((await req(env,'/api/journal','alice',{revision:2,data:{bad:true}},'PUT')).status,400);
});
test('install manifest and offline shell assets',async()=>{
  for(const path of ['/','/sync.js','/sw.js','/manifest.webmanifest','/icon-192.png','/icon-512.png']){
    const x=await worker.fetch(new Request(origin+path),{});assert.equal(x.status,200);assert.equal(x.headers.get('x-forge-app'),'2');assert((await x.arrayBuffer()).byteLength>0);
  }
  const manifest=await (await worker.fetch(new Request(origin+'/manifest.webmanifest'),{})).json();
  assert.equal(manifest.display,'standalone');assert.equal(manifest.start_url,'/');
});
test('all existing views render and progression/rank logic works',async()=>{
  const html=await (await worker.fetch(new Request(origin+'/'),{})).text();
  const src=html.split('<script>')[1].split('</script>')[0];
  vm.runInNewContext(src+`
  for(page=0;page<5;page++)render();
  sample(true);assert(nutrition(true).includes('planned'));
  D().sets=Array.from({length:3},()=>({i:0,k:15,r:12,left:2}));
  assert(target(0).msg.includes('increase'));
  D().finished=true;assert(hero().includes('100 xp'));
  day=shift(1);assert(target(0).msg.includes('increase'));
  D().sets=[{i:0,k:16,r:7,left:0}];assert(target(0).msg.includes('reduce'));
  assert(validSnapshot(db));
  `,{assert,app:{},menu:{},window:{},localStorage:{getItem(){},setItem(){}},setInterval(){}});
});
test('physique assets are offline-capable and journal keys stay compatible',async()=>{
 const html=await (await worker.fetch(new Request(origin+'/'),{})).text();
 assert(html.includes('forge-v1'));
 assert(html.includes('physique-canvas'));
 assert(!html.includes('hero-canvas" data-rank'));
 const sw=await (await worker.fetch(new Request(origin+'/sw.js'),{})).text();
 assert(sw.includes('forge-shell-v4'));
 for(const path of ['/avatar.js','/physique.json'])assert(sw.includes(path));
 const asset=await (await worker.fetch(new Request(origin+'/physique.json'),{})).json();
 assert.equal(asset.groups.length,muscleGroups.length);
 assert.equal(Buffer.from(asset.base,'base64').length,asset.vertexCount*6);
 assert.equal(Buffer.from(asset.delta,'base64').length,asset.vertexCount*6);
 assert.equal(Buffer.from(asset.masks,'base64').length,asset.vertexCount*4);
 assert.equal(Buffer.from(asset.indices,'base64').length,asset.triangles*6);
});
test('planned split varies movements while IDs and logged data remain compatible',()=>{
 const week=['push','pull','legs & abs','upper','lower'].flatMap(k=>plans[k]);
 assert.equal(new Set(week).size,week.length);
 assert(plans.push.includes(0));assert(plans.upper.includes(20));assert.equal(exercises[0][0],'incline dumbbell press');
 assert(plans['full body c'].length>0);
 const d=start();d.days[date]={...day(),plan:'upper',moves:[20],sets:[{i:20,k:30,r:8,left:2}]};assert(validSnapshot(d));
});
test('muscle ranks advance independently and cap a qualifying group at one day',()=>{
 const d=start();for(let i=1;i<=3;i++){d.days['2026-12-0'+i]={...day(),sets:Array.from({length:3},()=>({i:0,k:15,r:10,left:2}))}}
 let ranks=muscleProgress(d);assert.equal(ranks.chest.rank,'bronze');assert.equal(ranks.chest.days,3);assert.equal(ranks.quads.rank,'iron');assert.equal(ranks.triceps.days,0);assert(ranks.chest.shape>ranks.quads.shape);
 d.days['2026-12-04']={...day(),sets:Array.from({length:7},()=>({i:19,k:30,r:8,left:2}))};
 ranks=muscleProgress(d);assert.equal(ranks.quads.days,1);assert.equal(ranks.chest.days,3);
});
