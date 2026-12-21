// Shared validation/merging of locally and remotely stored journals.
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const isRecord=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const num=(x,min,max,int=false)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max&&(!int||Number.isInteger(x));
const splitNames=['push','pull','legs & abs','upper','lower','full body a','full body b','recovery'];
const validPlan=x=>splitNames.includes(x);
const validDate=x=>/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x+'T12:00:00Z').toISOString().slice(0,10)===x;
const validName=x=>typeof x==='string'&&/^[a-zA-Z0-9 ._]+$/.test(x)&&x.length<=40&&x.trim().length>0;
const keys=(o,allowed)=>isRecord(o)&&Object.keys(o).every(k=>allowed.includes(k));
function validSnapshot(x){
  if(!keys(x,['days','week','weight','kcal','protein','custom']))return false;
  if(!num(x.weight,30,350)||!num(x.kcal,1,10000)||!num(x.protein,1,600)||!Array.isArray(x.week)||x.week.length!==7||!x.week.every(validPlan))return false;
  if(!Array.isArray(x.custom)||x.custom.length>500||!x.custom.every(f=>Array.isArray(f)&&f.length===5&&validName(f[0])&&f.slice(1).every((v,i)=>num(v,0,i?100:1000))))return false;
  if(!isRecord(x.days)||Object.keys(x.days).length>5000)return false;
  const validMove=i=>num(i,0,18,true);
  return Object.entries(x.days).every(([k,d])=>validDate(k)&&keys(d,['sets','food','water','plan','moves','finished','kg'])&&
    num(d.water,0,100000)&&(!own(d,'kg')||num(d.kg,30,350))&&(!own(d,'plan')||validPlan(d.plan))&&(!own(d,'moves')||(Array.isArray(d.moves)&&d.moves.length<=19&&d.moves.every(validMove)&&new Set(d.moves).size===d.moves.length))&&(!own(d,'finished')||typeof d.finished==='boolean')&&
    Array.isArray(d.sets)&&d.sets.length<=500&&d.sets.every(s=>keys(s,['i','k','r','left'])&&validMove(s.i)&&num(s.k,0,1000)&&num(s.r,1,200,true)&&num(s.left,0,10,true))&&
    Array.isArray(d.food)&&d.food.length<=500&&d.food.every(f=>keys(f,['i','g','m','ate'])&&num(f.i,0,11+x.custom.length,true)&&num(f.g,1,5000)&&num(f.m,0,3,true)&&typeof f.ate==='boolean'));
}
const copy=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
function same(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>own(b,k)&&same(a[k],b[k]));
}
function mergeSnapshots(base,local,remote){
  const conflicts=[];
  function merge(a,b,c,path){
    if(same(b,c))return copy(b);
    if(same(b,a))return copy(c);
    if(same(c,a))return copy(b);
    // Arrays contain ordered sets, meals and food IDs; concurrent edits cannot safely be combined.
    if(isRecord(b)&&isRecord(c)&&(isRecord(a)||a===undefined)&&(path===''||path==='days'||/^days\.\d{4}-\d{2}-\d{2}$/.test(path))){
      const o={};for(const k of new Set([...Object.keys(a||{}),...Object.keys(b),...Object.keys(c)])){
        const v=merge(a?.[k],b[k],c[k],path?path+'.'+k:k);if(v!==undefined)o[k]=v;
      }return o;
    }
    conflicts.push(path||'journal');return copy(b);
  }
  // Food IDs refer to the custom list; changing that list on both devices requires manual review.
  if(!same(local.custom,remote.custom)&&!same(local,base)&&!same(remote,base)&&(!same(base.custom,local.custom)||!same(base.custom,remote.custom)))conflicts.push('custom foods');
  const data=merge(base,local,remote,'');
  if(!validSnapshot(data))conflicts.push('invalid merged data');
  return {data,conflicts:[...new Set(conflicts)]};
}
export {validSnapshot,same,mergeSnapshots};
