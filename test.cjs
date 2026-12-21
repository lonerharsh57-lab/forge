const vm=require('node:vm'),assert=require('node:assert/strict')
const src=require('node:fs').readFileSync('index.html','utf8').split('<script>')[1].split('</script>')[0]
vm.runInNewContext(src+`
for(page=0;page<5;page++)render()
sample(true)
assert(nutrition(true).includes('planned'))
D().sets=Array.from({length:3},()=>({i:0,k:15,r:12,left:2}))
assert(target(0).msg.includes('increase'))
D().finished=true
assert(hero().includes('100 xp'))
day=shift(1)
assert(target(0).msg.includes('increase'))
D().sets=[{i:0,k:16,r:7,left:0}]
assert(target(0).msg.includes('reduce'))
assert.equal(sets(0).length,1)
`,{assert,app:{},menu:{},localStorage:{getItem(){},setItem(){}},setInterval(){}})
