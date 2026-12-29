const days='一二三四五六日'
function parse(s){
 s=s.replace(/\s/g,'').replaceAll('，',',').replace(/[~至—–]/g,'-').replace(/周[（(]([单双])周?[）)]/g,'周$1')
 const out=[]
 const re=/((?:\d+(?:-\d+)?周?[单双]?,)*\d+(?:-\d+)?周[单双]?)(?:星期([一二三四五六日天]))?第?(\d+)节?(?:-第?(\d+))?节/g
 for(const [,ws,d,a,b] of s.matchAll(re)){
  let weeks=[]
  for(const item of ws.split(',')){
   const [l,r=l]=item.match(/\d+/g).map(Number)
   if(l<1||l>r||r>60)throw Error('周次异常')
   for(let i=l;i<=r;i++)if(!item.includes(i%2?'双':'单'))weeks.push(i)
  }
  if(!weeks.length||+a<1||+(b||a)<+a||+(b||a)>20)throw Error('节次异常')
  out.push({weeks,d:d==='天'?'日':d,a:+a,b:+(b||a)})
 }
 if(!out.length||out.length!==(s.match(/星期/g)||[]).length||out.some(x=>!x.d)||/\d周/.test(s.replace(re,'')))throw Error('无法完整识别上课时间，请核对原课表')
 return out
}
function overlap(x,y){
 const hits=[]
 for(const a of x.slots)for(const b of y.slots){
  const l=Math.max(a.a,b.a),r=Math.min(a.b,b.b)
  if(a.d!==b.d||l>r)continue
  const w=a.weeks.filter(i=>b.weeks.includes(i))
  if(w.length)hits.push('周'+a.d+' '+l+'–'+r+'节 · 第'+ranges(w)+'周')
 }
 return hits.join('，')
}
function ranges(w){
 const parts=[]
 for(const i of [...new Set(w)].sort((a,b)=>a-b)){
  let last=parts.at(-1)
  if(last&&last.at(-1)+1===i)last[1]=i
  else parts.push([i])
 }
 return parts.map(a=>a.join('–')).join('、')
}
function suggest(list){
 const groups=[]
 for(const c of list){
  let g=groups.find(g=>g.ids.every(id=>{let p=list.find(v=>v.id===id);return p.name===c.name||overlap(p,c)}))
  if(!g){g={ids:[],mode:'next',on:true};groups.push(g)}
  g.ids.push(c.id)
 }
 return groups
}
function classify(msg){
 if(/验证码|登录|超时|频繁|异常|批次|未开始|未开放|不成功|失败|未成功/.test(msg))return 'unknown'
 if(/课容量已满|人数已满|名额已满|课程已满|课余量不足|无剩余容量/.test(msg))return 'full'
 if(/选课成功|已选中该课程/.test(msg))return 'ok'
 return 'unknown'
}
async function execute(plan,submit,report,stopped,ask){
 const occupied=[...plan.fixed]
 for(const g of plan.groups){
  if(!g.on)continue
  const list=g.ids.map(id=>plan.list.find(c=>c.id===id))
  if(list.some(c=>occupied.some(p=>p.id===c.id||p.name===c.name))){report('已在课表中，跳过该组');continue}
  for(const c of list){
   if(stopped())return
   const hit=occupied.find(p=>overlap(p,c))
   if(hit){report(c.name+' 与 '+hit.name+' 冲突，跳过');if(g.mode==='first'||g.mode==='ask'&&!ask(c))break;continue}
   report('正在尝试 '+c.name+' '+c.id)
   const result=await submit(c)
   if(result==='ok'){occupied.push(c);report('已选中 '+c.name);break}
   if(result!=='full')throw Error(c.name+' 结果未确认，请到官网核实已选课程后重新同步')
   report(c.name+' 名额已满')
   if(g.mode==='first'||g.mode==='ask'&&!ask(c))break
  }
 }
 return occupied
}
if(typeof module!=='undefined')module.exports={parse,overlap,suggest,execute,classify}
