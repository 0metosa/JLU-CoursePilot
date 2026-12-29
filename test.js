const test=require('node:test'),a=require('node:assert/strict')
const {parse,overlap,execute,suggest,classify}=require('./engine')
const c=(id,time)=>({id,name:id,slots:parse(time)})
test('分段、单双周、边界和未知时间',()=>{
 const x=c('x','1-4周,9-12周 星期三 第9节-第11节 前卫,7-8周 星期三 第9节-第10节')
 a.equal(overlap(x,c('y','2-8周(单) 星期三 11-12节')),'周三 11–11节 · 第3周')
 a.equal(overlap(x,c('y','1-16周 星期四 9-11节')),'')
 a.throws(()=>parse('待定'))
 a.throws(()=>parse('1-3周 星期二 1-2节,4周 星期五 时间待定'))
})
const list=[c('A','1-8周 星期三 1-2节'),c('B','1-8周 星期四 1-2节'),c('C','2周 星期四 2-3节'),c('D','3周 星期一 1-2节')]
function plan(mode='next'){return {list,fixed:[],groups:[{ids:['A','B'],on:true,mode},{ids:['C','D'],on:true,mode:'next'}]}}
test('跨时段备选成功后排除后组冲突',async()=>{
 const calls=[]
 await execute(plan(),async c=>{calls.push(c.id);return c.id==='A'?'full':'ok'},()=>{},()=>false)
 a.deepEqual(calls,['A','B','D'])
 a.equal(suggest(list).length,3)
})
test('首选、询问、停止',async()=>{
 for(const mode of ['first','ask']){
 const calls=[]
 await execute(plan(mode),async c=>{calls.push(c.id);return 'full'},()=>{},()=>false,()=>false)
 a.deepEqual(calls,['A','C','D'])
 }
 await execute(plan(),()=>a.fail(),()=>{},()=>true)
})
test('结果不明不继续',async()=>{
 a.equal(classify('选课成功'),'ok')
 a.equal(classify('课容量已满'),'full')
 a.equal(classify('选课未成功'),'unknown')
 let count=0
 await a.rejects(execute(plan(),async()=>{count++;return 'unknown'},()=>{},()=>false))
 a.equal(count,1)
})
