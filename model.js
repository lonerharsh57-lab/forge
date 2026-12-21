// Shared validation/merging of locally and remotely stored journals.
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const isRecord=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const num=(x,min,max,int=false)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max&&(!int||Number.isInteger(x));
// Exercise IDs are append-only: saved journals reference the numeric index.
// [name, primary label, technique cue, {muscle: set credit}, [sets, min reps, max reps]]
const exercises=[
['incline dumbbell press','chest','plant your feet and lower under control. log the weight of one dumbbell.',{chest:1,frontdelts:.5,triceps:.5},[3,8,12]],
['chest press','chest','align handles with mid chest and keep shoulders against the pad.',{chest:1,frontdelts:.5,triceps:.5},[3,8,12]],
['lateral raise','shoulders','lead with elbows to shoulder height. avoid swinging.',{sidedelts:1},[3,12,20]],
['rope pushdown','triceps','keep elbows close and extend smoothly.',{triceps:1},[3,10,15]],
['lat pulldown','back','bring elbows towards ribs. use a controlled return.',{lats:1,biceps:.5,upperback:.5,forearms:.5},[3,8,12]],
['seated cable row','back','pull towards the waist with a steady torso.',{upperback:1,lats:.5,biceps:.5,reardelts:.5,forearms:.5},[3,8,12]],
['reverse fly','rear delts','open arms with soft elbows and control the return.',{reardelts:1,upperback:.5},[3,12,20]],
['hammer curl','biceps','palms inward. keep upper arms still.',{biceps:1,forearms:1},[3,10,15]],
['goblet squat','quads','hold the weight close and track knees over toes.',{quads:1,glutes:.5,core:.5},[3,8,12]],
['romanian deadlift','hamstrings','push hips back with soft knees. stop before your back rounds.',{hamstrings:1,glutes:1,upperback:.5,forearms:.5},[3,8,12]],
['leg curl','hamstrings','align knees with the machine pivot and keep hips down.',{hamstrings:1},[3,10,15]],
['calf raise','calves','pause at the top and lower under control.',{calves:1},[3,10,15]],
['cable crunch','abs','bring ribs towards pelvis without pulling on your neck.',{core:1},[3,10,15]],
['leg press','quads','keep hips on pad and feet flat throughout.',{quads:1,glutes:.5},[3,8,12]],
['shoulder press','shoulders','keep ribs down and use a comfortable range.',{frontdelts:1,sidedelts:.5,triceps:.5},[2,8,12]],
['dumbbell curl','biceps','keep wrists neutral and avoid swinging. log one dumbbell.',{biceps:1,forearms:.5},[3,10,15]],
['push-up','chest','brace from shoulders to heels. enter zero for bodyweight.',{chest:1,frontdelts:.5,triceps:.5,core:.5},[3,8,15]],
['split squat','legs','keep front heel grounded. count reps per side.',{quads:1,glutes:1},[3,8,12]],
['glute bridge','glutes','squeeze glutes at the top without arching your back.',{glutes:1,hamstrings:.5},[3,10,15]],
['barbell squat','quads','use safety pins, brace and descend to a comfortable depth.',{quads:1,glutes:.5,core:.5},[3,6,10]],
['flat barbell bench press','chest','use safeties or a spotter. log total barbell load, including the bar.',{chest:1,frontdelts:.5,triceps:.5},[3,6,10]],
['neutral-grip pulldown','lats','drive elbows down and return fully with control.',{lats:1,biceps:.5,forearms:.5},[3,8,12]],
['chest-supported row','upper back','keep chest against the pad and squeeze shoulder blades.',{upperback:1,lats:.5,reardelts:.5,biceps:.5,forearms:.5},[3,8,12]],
['cable chest fly','chest','keep a soft elbow bend and use a comfortable stretch.',{chest:1},[2,10,15]],
['overhead cable triceps extension','triceps','keep upper arms steady and extend elbows smoothly.',{triceps:1},[2,10,15]],
['preacher curl','biceps','support upper arms and avoid forcing the bottom range.',{biceps:1,forearms:.5},[2,10,15]],
['cable lateral raise','side delts','lead with the elbow and avoid leaning or shrugging.',{sidedelts:1},[2,12,20]],
['barbell hip thrust','glutes','brace ribs down and reach hip extension without arching.',{glutes:1,hamstrings:.5},[3,8,12]],
['seated leg curl','hamstrings','secure thigh pad and control the full comfortable range.',{hamstrings:1},[3,10,15]],
['seated calf raise','calves','control the stretch and squeeze at the top.',{calves:1},[3,12,20]],
['hanging knee raise','abs','curl pelvis up and keep swinging to a minimum.',{core:1,forearms:.5},[2,10,15]]
];
const plans={'push':[0,1,2,3],pull:[4,5,6,7],'legs & abs':[19,9,10,11,12],upper:[20,21,22,23,14,26,24,25],lower:[13,17,27,28,29,30],'full body a':[19,0,5,10,2,12],'full body b':[9,20,4,13,24,11],'full body c':[17,1,22,27,25,30],recovery:[]};
const muscleGroups=[['chest','chest','front'],['frontdelts','front delts','front'],['sidedelts','side delts','front'],['reardelts','rear delts','back'],['upperback','upper back','back'],['lats','lats','back'],['biceps','biceps','front'],['triceps','triceps','back'],['forearms','forearms','front'],['core','core','front'],['quads','quads','front'],['hamstrings','hamstrings','back'],['glutes','glutes','back'],['calves','calves','back']];
const muscleLevels=[0,3,8,16,28,44,64];
const muscleRankNames=['iron','bronze','silver','gold','platinum','diamond','titanium'];
function muscleProgress(journal){
 const days=Object.fromEntries(muscleGroups.map(([id])=>[id,0]));
 for(const [date,entry] of Object.entries(journal.days)){
   const credits={};for(const set of entry.sets||[]){const mapping=exercises[set.i]?.[3];if(!mapping)continue;for(const [id,v] of Object.entries(mapping))credits[id]=(credits[id]||0)+v}
   for(const [id,n] of Object.entries(credits))if(n>=2)days[id]++;
 }
 return Object.fromEntries(muscleGroups.map(([id,label,view])=>{const count=days[id],level=muscleLevels.findLastIndex(n=>count>=n),next=muscleLevels[level+1];return [id,{id,label,view,days:count,level,rank:muscleRankNames[level],next:next?next-count:null,fraction:next?(count-muscleLevels[level])/(next-muscleLevels[level]):1,shape:level/6}]}));
}

const splitNames=Object.keys(plans);
const validPlan=x=>splitNames.includes(x);
const validDate=x=>/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x+'T12:00:00Z').toISOString().slice(0,10)===x;
const validName=x=>typeof x==='string'&&/^[a-zA-Z0-9 ._]+$/.test(x)&&x.length<=40&&x.trim().length>0;
const keys=(o,allowed)=>isRecord(o)&&Object.keys(o).every(k=>allowed.includes(k));
function validSnapshot(x){
  if(!keys(x,['days','week','weight','kcal','protein','custom']))return false;
  if(!num(x.weight,30,350)||!num(x.kcal,1,10000)||!num(x.protein,1,600)||!Array.isArray(x.week)||x.week.length!==7||!x.week.every(validPlan))return false;
  if(!Array.isArray(x.custom)||x.custom.length>500||!x.custom.every(f=>Array.isArray(f)&&f.length===5&&validName(f[0])&&f.slice(1).every((v,i)=>num(v,0,i?100:1000))))return false;
  if(!isRecord(x.days)||Object.keys(x.days).length>5000)return false;
  const validMove=i=>num(i,0,exercises.length-1,true);
  return Object.entries(x.days).every(([k,d])=>validDate(k)&&keys(d,['sets','food','water','plan','moves','finished','kg'])&&
    num(d.water,0,100000)&&(!own(d,'kg')||num(d.kg,30,350))&&(!own(d,'plan')||validPlan(d.plan))&&(!own(d,'moves')||(Array.isArray(d.moves)&&d.moves.length<=exercises.length&&d.moves.every(validMove)&&new Set(d.moves).size===d.moves.length))&&(!own(d,'finished')||typeof d.finished==='boolean')&&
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
export {validSnapshot,same,mergeSnapshots,exercises,plans,muscleGroups,muscleProgress};
