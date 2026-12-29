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
function validSlots(slots){
 return Array.isArray(slots)&&slots.length>0&&slots.every(s=>s&&days.includes(s.d)&&Number.isFinite(s.a)&&Number.isFinite(s.b)&&s.a>=1&&s.a<=s.b&&Array.isArray(s.weeks)&&s.weeks.length>0&&s.weeks.every(w=>Number.isFinite(w)))
}
function recommendPlans(list,fixed,options={}){
 const opts=options&&typeof options==='object'?options:{}
 const target=Number.isFinite(opts.target)?opts.target:6
 const noEarly=!!opts.noEarly,noWeekend=!!opts.noWeekend,freeFriday=!!opts.freeFriday
 const fixedValid=[],fixedSeen=new Set()
 for(const c of (Array.isArray(fixed)?fixed:[])){
  if(!c||!validSlots(c.slots))continue
  const k=(typeof c.id==='undefined'||c.id===null?'n:'+c.name:'i:'+String(c.id))+':'+JSON.stringify(c.slots)
  if(fixedSeen.has(k))continue
  fixedSeen.add(k);fixedValid.push(c)
 }
 const fixedIds=new Set(fixedValid.map(c=>c.id)),fixedNames=new Set(fixedValid.map(c=>c.name).filter(n=>typeof n==='string'&&n))
 let fixedMask=0,fixedEarly=0
 for(const c of fixedValid){
  for(const s of c.slots)fixedMask|=1<<days.indexOf(s.d)
  if(c.slots.some(s=>s.a===1))fixedEarly++
 }
 const candidates=[],seenIds=new Set()
 ;(Array.isArray(list)?list:[]).forEach((c,index)=>{
  if(!c||typeof c.name!=='string'||!c.name.trim())return
  if(typeof c.id==='undefined'||c.id===null)return
  const rawCredit=c.credits??c.credit
  const credits=typeof rawCredit==='number'?rawCredit:typeof rawCredit==='string'&&rawCredit.trim()!==''?Number(rawCredit):NaN
  if(!Number.isFinite(credits)||credits<=0)return
  if(!validSlots(c.slots))return
  const k=typeof c.id+':'+String(c.id)
  if(seenIds.has(k))return
  seenIds.add(k)
  if(fixedIds.has(c.id)||fixedNames.has(c.name)||fixedValid.some(f=>overlap(f,c)))return
  if(noEarly&&c.slots.some(s=>s.a===1))return
  if(noWeekend&&c.slots.some(s=>s.d==='六'||s.d==='日'))return
  if(freeFriday&&c.slots.some(s=>s.d==='五'))return
  let mask=0
  for(const s of c.slots)mask|=1<<days.indexOf(s.d)
  candidates.push({c,id:c.id,name:c.name,credits,mask,early:c.slots.some(s=>s.a===1),index})
 })
 if(!candidates.length)return []
 candidates.sort((a,b)=>Math.abs(a.credits-target)-Math.abs(b.credits-target)||b.credits-a.credits||a.index-b.index)
 const MAX_CANDIDATES=16,MAX_NODES=60000
 if(candidates.length>MAX_CANDIDATES)candidates.length=MAX_CANDIDATES
 const conflicts=new Array(candidates.length).fill(0),sameNames=new Array(candidates.length).fill(0)
 for(let i=0;i<candidates.length;i++)for(let j=i+1;j<candidates.length;j++){
  if(candidates[i].name===candidates[j].name)sameNames[i]|=1<<j,sameNames[j]|=1<<i
  if(overlap(candidates[i].c,candidates[j].c))conflicts[i]|=1<<j,conflicts[j]|=1<<i
 }
 const best=[],keys=new Set()
 function popcount(n){let k=0;while(n){n&=n-1;k++}return k}
 function compare(x,y){
  return Math.abs(x.credits-target)-Math.abs(y.credits-target)||x.days-y.days||x.early-y.early||y.credits-x.credits||(x.key<y.key?-1:x.key>y.key?1:0)
 }
 function consider(state){
  const ids=[...state.chosen].sort((a,b)=>a.index-b.index).map(a=>a.id)
  const key=JSON.stringify(ids)
  if(keys.has(key))return
  const item={ids,credits:state.credits,days:popcount(fixedMask|state.mask),early:fixedEarly+state.early,key}
  if(best.length===3&&compare(item,best[2])>=0)return
  keys.add(key);best.push(item);best.sort(compare)
  if(best.length>3){keys.delete(best.pop().key)}
 }
 let nodes=0
 let frontier=[]
 for(let j=0;j<candidates.length&&nodes<MAX_NODES;j++){
  nodes++
  const c=candidates[j]
  const st={chosen:[c],credits:c.credits,mask:c.mask,early:c.early?1:0,last:j,bits:1<<j}
  consider(st);frontier.push(st)
 }
 while(frontier.length&&nodes<MAX_NODES){
  const next=[]
  for(const st of frontier){
   for(let j=st.last+1;j<candidates.length;j++){
    if(nodes>=MAX_NODES)break
    nodes++
    const c=candidates[j]
    if(((conflicts[j]|sameNames[j])&st.bits)!==0)continue
    const ns={chosen:st.chosen.concat(c),credits:st.credits+c.credits,mask:st.mask|c.mask,early:st.early+(c.early?1:0),last:j,bits:st.bits|1<<j}
    consider(ns);next.push(ns)
   }
   if(nodes>=MAX_NODES)break
  }
  frontier=next
 }
 return best.map(({ids,credits,days,early})=>({ids,credits,days,early}))
}
async function execute(plan,submit,report,stopped,ask){
 const occupied=[...plan.fixed]
 for(const g of plan.groups){
  if(!g.on)continue
  const list=g.ids.map(id=>plan.list.find(c=>c.id===id))
  if(list.some(c=>occupied.some(p=>p.id===c.id||p.name===c.name))){report('已在课表中，跳过该组');continue}
  for(const c of list){
   if(stopped())return occupied
   const hit=occupied.find(p=>overlap(p,c))
   if(hit){report(c.name+' 与 '+hit.name+' 冲突，跳过');if(stopped())return occupied;if(g.mode==='first'||g.mode==='ask'&&!ask(c))break;continue}
   report('正在尝试 '+c.name+' '+c.id)
   const result=await submit(c)
   if(result==='ok'){occupied.push(c);report('已选中 '+c.name);break}
   if(result!=='full')throw Error(c.name+' 结果未确认，请到官网核实已选课程后重新同步')
   report(c.name+' 名额已满')
   if(stopped())return occupied
   if(g.mode==='first'||g.mode==='ask'&&!ask(c))break
  }
 }
 return occupied
}
if(typeof module!=='undefined')module.exports={parse,overlap,suggest,execute,classify,recommendPlans}
