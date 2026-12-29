function inspectCourse(c,plan,mode='all'){
 const saved=plan.list.some(x=>x.id===c.id)
 const prior=mode==='all'?plan.list:mode==='first'?plan.groups.filter(g=>g.on).map(g=>plan.list.find(x=>x.id===g.ids[0])):[]
 const blocked=[],unknown=!c.slots?.length
 for(const x of [...plan.fixed,...prior]){
  if(x.id===c.id)continue
  const hit=unknown?'':overlap(c,x)
  if(hit)blocked.push((plan.fixed.includes(x)?'已排':'收藏')+' · '+x.name+' · '+hit)
 }
 const enrolled=plan.fixed.some(x=>x.name===c.name||x.id===c.id)
 return {blocked,unknown,saved,enrolled,clear:!unknown&&!saved&&!enrolled&&!blocked.length}
}
function normalizeCourse(c){
 try{return {...c,slots:parse(c.time)}}catch{return {...c,slots:[]}}
}
function demoCatalog(){
 return [['植物与生活','1-8周 星期四 3-4节'],['视觉艺术','1-10周 星期二 1-2节'],['建筑美学','6周 星期五 5-6节'],['观星入门','待安排'],['音乐鉴赏','11-16周 星期五 5-6节']].map(([name,time],i)=>normalizeCourse({name,time,id:'DEMO'+i+'[01]',teacher:'示范教师',credit:2,canSelect:true,canSave:true}))
}
