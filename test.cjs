const {spawnSync}=require('node:child_process');
for(const args of [['build.mjs'],['--test','forge.test.mjs']]){
  const r=spawnSync(process.execPath,args,{stdio:'inherit'});
  if(r.status!==0)process.exit(r.status||1);
}
