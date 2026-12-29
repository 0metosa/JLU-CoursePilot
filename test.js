const test=require('node:test'),a=require('node:assert/strict')
const {parse,overlap,execute,suggest,classify,recommendPlans}=require('./engine')
const c=(id,time)=>({id,name:id,slots:parse(time)})
const r=(id,credits,time,name=id)=>({id,name,credits,slots:parse(time)})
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
test('中途停止返回已完成列表',async()=>{
 const fixed=[c('F','1-16周 星期一 1-2节')]
 let calls=0
 const before=await execute({list,fixed,groups:[{ids:['A','B'],on:true,mode:'next'}]},async()=>{calls++;return 'ok'},()=>{},()=>true)
 a.deepEqual(before.map(x=>x.id),['F'])
 a.equal(calls,0)
 let done=false
 const success=await execute({list,fixed,groups:[{ids:['A','B'],on:true,mode:'next'},{ids:['C','D'],on:true,mode:'next'}]},async course=>{done=true;return 'ok'},()=>{},()=>done)
 a.deepEqual(success.map(x=>x.id),['F','A'])
 let failed=0
 const afterFull=await execute({list,fixed,groups:[{ids:['A','B'],on:true,mode:'next'}]},async()=>{failed++;return 'full'},()=>{},()=>failed>=1)
 a.deepEqual(afterFull.map(x=>x.id),['F'])
 a.equal(failed,1)
})
test('推荐组合目标学分、紧凑和早课排序',()=>{
 const basic=[
  r('A',3,'1-8周 星期二 3-4节'),
  r('B',3,'1-8周 星期三 3-4节'),
  r('C',3,'1-8周 星期四 3-4节'),
  r('D',3,'1-8周 星期五 3-4节'),
 ]
 const res=recommendPlans(basic,[],{target:6})
 a.deepEqual(res,[
  {ids:['A','B'],credits:6,days:2,early:0},
  {ids:['A','C'],credits:6,days:2,early:0},
  {ids:['A','D'],credits:6,days:2,early:0},
 ])
 const compact=[
  r('X',3,'1-8周 星期二 3-4节,1-8周 星期三 3-4节'),
  r('Y',3,'1-8周 星期三 3-4节'),
  r('Z',3,'1-8周 星期四 3-4节'),
  r('E',3,'1-8周 星期一 1-2节'),
 ]
 const ranked=recommendPlans(compact,[],{target:6})
 a.deepEqual(ranked[0],{ids:['Y','Z'],credits:6,days:2,early:0})
 a.equal(ranked.length,3)
 a.equal(ranked[1].early,1)
})
test('推荐组合排除未知信息、已排、同名和冲突',()=>{
 const fixed=[r('F',2,'1-16周 星期一 1-2节')]
 const list=[
  r('V',3,'1-8周 星期二 3-4节'),
  r('S',3,'1-8周 星期三 3-4节','V'),
  {id:'X1',name:'X1',credits:NaN,slots:parse('1-8周 星期二 5-6节')},
  {id:'X2',name:'X2',credits:null,slots:parse('1-8周 星期二 5-6节')},
  {id:'X3',name:'X3',credits:3,slots:null},
  {id:'X4',name:'X4',credits:3,slots:[]},
  r('F2',3,'1-8周 星期三 5-6节','F'),
  r('F',3,'1-8周 星期三 7-8节','F-other'),
  r('C1',3,'2周 星期一 1-2节'),
  r('C2',3,'2周 星期二 3-4节,2周 星期三 3-4节'),
 ]
 const res=recommendPlans(list,fixed,{target:6})
 a.equal(res.length,3)
 a.equal(res.every(p=>p.ids.length===1&&['V','S','C2'].includes(p.ids[0])),true)
 const validPair=recommendPlans([r('P',3,'1-8周 星期二 5-6节'),r('Q',3,'1-8周 星期三 5-6节')],fixed,{target:6})
 a.deepEqual(validPair[0],{ids:['P','Q'],credits:6,days:3,early:1})
 const singles=recommendPlans([r('A',3,'1-8周 星期二 3-4节','同名'),r('B',3,'1-8周 星期三 3-4节','同名')],[],{target:6})
 a.equal(singles.some(p=>p.ids.length===2),false)
 const weeks=recommendPlans([
  r('A',3,'1-8周 星期二 3-4节'),
  r('B',3,'9-16周 星期二 3-4节'),
  r('C',3,'5-10周 星期二 3-4节'),
 ],[])
 a.deepEqual(weeks[0],{ids:['A','B'],credits:6,days:1,early:0})
})
test('推荐组合过滤选项和空结果',()=>{
 const early=r('E',6,'1-8周 星期一 1-2节')
 const late=r('L',6,'1-8周 星期一 3-4节')
 const weekend=r('W',6,'1-8周 星期六 3-4节')
 const friday=r('Fr',6,'1-8周 星期五 3-4节')
 const earlyRes=recommendPlans([early,late],[],{target:6})
 a.deepEqual(earlyRes[0],{ids:['L'],credits:6,days:1,early:0})
 a.equal(earlyRes[1].early,1)
 a.deepEqual(recommendPlans([early,late],[],{target:6,noEarly:true}).map(p=>p.ids),[[ 'L' ]])
 a.deepEqual(recommendPlans([weekend,friday],[],{target:6,noWeekend:true}).map(p=>p.ids).flat(),['Fr'])
 a.deepEqual(recommendPlans([weekend,friday],[],{target:6,freeFriday:true}).map(p=>p.ids).flat(),['W'])
 a.deepEqual(recommendPlans([{id:'bad',name:'bad',credits:3,slots:null}],[]),[])
 a.deepEqual(recommendPlans([],[]),[])
})
test('推荐组合大量收藏仍限界返回',()=>{
 const d='一二三四五',list=[]
 for(let i=0;i<30;i++){
  const day=d[i%5],period=3+2*Math.floor(i/5)
  list.push(r('K'+i,2,`1-8周 星期${day} 第${period}-${period+1}节`))
 }
 const res=recommendPlans(list,[],{target:6})
 a.ok(res.length>0&&res.length<=3)
 a.equal(new Set(res.map(p=>p.ids.join(','))).size,res.length)
 a.ok(res.every(p=>p.credits>0&&p.days>=1&&p.days<=7&&p.early===0))
})
test('固定课同名不同时段全部保留',()=>{
 const list=[
  r('X',3,'1-8周 星期一 5-6节'),
  r('Y',3,'1-8周 星期二 3-4节'),
  r('Z',3,'1-8周 星期三 5-6节'),
 ]
 const fixed=[
  {name:'F',slots:parse('1-8周 星期一 1-2节')},
  {name:'F',slots:parse('1-8周 星期二 3-4节')},
 ]
 const res=recommendPlans(list,fixed,{target:6})
 a.deepEqual(res[0],{ids:['X','Z'],credits:6,days:3,early:1})
 a.equal(res.some(p=>p.ids.includes('Y')),false)
 const sameIdFixed=[
  {id:'F',name:'F',slots:parse('1-8周 星期一 1-2节')},
  {id:'F',name:'F',slots:parse('1-8周 星期二 3-4节')},
 ]
 const res2=recommendPlans(list,sameIdFixed,{target:6})
 a.deepEqual(res2[0],{ids:['X','Z'],credits:6,days:3,early:1})
 a.equal(res2.some(p=>p.ids.includes('Y')),false)
})
test('真实 credit 字段字符串和数字与 credits 兼容',()=>{
 const list=[
  {id:'A',name:'A',credit:'2',slots:parse('1-8周 星期二 3-4节')},
  {id:'B',name:'B',credit:2,slots:parse('1-8周 星期三 3-4节')},
  {id:'C',name:'C',credits:'2',slots:parse('1-8周 星期四 3-4节')},
  {id:'D',name:'D',credit:'0',slots:parse('1-8周 星期五 3-4节')},
  {id:'E',name:'E',credit:'abc',slots:parse('1-8周 星期六 3-4节')},
 ]
 const res=recommendPlans(list,[],{target:4})
 a.deepEqual(res[0],{ids:['A','B'],credits:4,days:2,early:0})
 a.equal(res.every(p=>p.ids.every(id=>id!=='D'&&id!=='E')),true)
 a.equal(res.every(p=>typeof p.credits==='number'),true)
})
test('早停后满员不再询问',async()=>{
 let calls=0,askCalls=0,stop=false
 const before=await execute(plan('ask'),async()=>{calls++;stop=true;return 'full'},()=>{},()=>stop,()=>{askCalls++;return true})
 a.deepEqual(before.map(x=>x.id),[])
 a.equal(calls,1)
 a.equal(askCalls,0)
})
