const $=id=>document.getElementById(id)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let p=null,page=5,busy=false,cancel=false,seq=0,week=1,query='',free=false
const pending=new Map(),host=window.chrome?.webview
host?.addEventListener('message',({data:{key,data}})=>pending.get(key)?.(data))
function rpc(op,params={}){
 return new Promise((resolve,reject)=>{
  if(!host)return reject(Error('请在 Windows 客户端中使用官网功能'))
  const key=++seq
  const timer=setTimeout(()=>{pending.delete(key);reject(Error('官网响应超时，请核对已选课程'))},12000)
  pending.set(key,d=>{clearTimeout(timer);pending.delete(key);d&&!d.error?resolve(d):reject(Error(d?.error||'未能读取页面'))})
  host.postMessage({key,op,...params})
 })
}
function log(s){let el=document.createElement('div');el.textContent=new Date().toLocaleTimeString()+'  '+s;$('log').prepend(el)}
function note(s){$('status').innerHTML=s?'<div class="note">'+esc(s)+'</div>':''}
function recovery(message){
 if(p)p.stale=true
 log(message)
 note(message)
 const button=document.createElement('button')
 button.textContent='查看官网提示'
 button.onclick=openSchool
 $('status').firstChild.append(' ',button)
}
const groupOf=c=>p.groups.findIndex(g=>g.ids.includes(c.id))
const course=id=>p.list.find(c=>c.id===id)
const times=c=>[...new Set(c.slots.map(x=>'周'+x.d+' '+x.a+'–'+x.b+'节'))].join(' / ')
const fixedHits=c=>p.fixed.filter(x=>overlap(c,x))
const options=(arr,val)=>arr.map(([k,label])=>'<option value="'+k+'" '+(k==val?'selected':'')+'>'+label+'</option>').join('')
function dropRow(event,to){
 event.preventDefault()
 if(busy||page!==0||!event.dataTransfer.types.includes('application/x-coursepilot'))return
 const from=Number(event.dataTransfer.getData('application/x-coursepilot'))
 if(!Number.isInteger(from)||!p.list[from]||from===to)return
 const a=p.list[from],b=p.list[to],target=p.groups[groupOf(b)]
 const src=p.groups[groupOf(a)]
 src.ids.splice(src.ids.indexOf(a.id),1)
 target.ids.splice(target.ids.indexOf(b.id),0,a.id)
 p.groups=p.groups.filter(g=>g.ids.length);draw()
}
function move(i,to){
 let c=p.list[i],old=groupOf(c)
 if(old===to)return
 if(to===p.groups.length)p.groups.push({ids:[],mode:'next',on:true})
 p.groups[to].ids.push(c.id)
 p.groups[old].ids=p.groups[old].ids.filter(x=>x!==c.id)
 p.groups=p.groups.filter(g=>g.ids.length)
 draw()
}
function shift(i,n){
 let c=p.list[i],ids=p.groups[groupOf(c)].ids,j=ids.indexOf(c.id)
 if(ids[j+n]){[ids[j],ids[j+n]]=[ids[j+n],ids[j]];draw()}
}
function row(c){
 let i=p.list.indexOf(c),g=groupOf(c),ids=p.groups[g].ids,j=ids.indexOf(c.id),hits=fixedHits(c)
 return `<div class="row" draggable="${page===0}" ondragstart="event.dataTransfer.setData('application/x-coursepilot','${i}')" ondragover="event.preventDefault()" ondrop="dropRow(event,${i})"><strong>${j?'备选 '+j:'首选'}</strong><div><b>${esc(c.name)}</b>　<small>${esc(c.credit)} 学分</small><div class="sub">${esc(c.teacher)} · ${esc(c.id)}</div>${esc(times(c))}
 <details><summary class="sub">周次与地点</summary>${esc(c.time)}</details>
 ${hits.map(h=>'<div class="warn">与 '+esc(h.name)+' 重合 · '+overlap(c,h)+'</div>').join('')}
 ${p.demo?'<label><input type="checkbox" '+(c.full?'checked':'')+' onchange="p.list['+i+'].full=this.checked"> 模拟满员</label>':''}</div>
 <div class="line">${page===1?'<button class="remove" onclick="removeFavorite('+i+')">取消收藏</button>':''}<button aria-label="上移" onclick="shift(${i},-1)" ${!j?'disabled':''}>↑</button><button aria-label="下移" onclick="shift(${i},1)" ${j===ids.length-1?'disabled':''}>↓</button>
 <select aria-label="移动到志愿组" onchange="move(${i},+this.value)">${options([...p.groups.map((_,n)=>[n,'第 '+(n+1)+' 组']),[p.groups.length,'新建组']],g)}</select></div></div>`
}
function conflicts(){
 let out=[]
 p.list.forEach((c,i)=>{
  for(const x of [...p.fixed,...p.list.slice(0,i)]){
   const hit=overlap(c,x)
   if(!hit)continue
   const same=groupOf(c)===groupOf(x)
   out.push('<p class="group" style="padding:15px"><b class="'+(same?'':'warn')+'">'+(same?'同组互备':p.fixed.includes(x)?'已排课冲突':'跨组冲突')+'</b>　'+esc(c.name)+' × '+esc(x.name)+'<br>'+hit+'</p>')
  }
 })
 return out.join('')||'未检测到上课时间重合'
}
let showBackups=false
function findSlot(day,period){
 clearFilters()
 Object.assign(cat,{day,period:String(period),mode:'first'})
 go(4)
}
function timetable(){
 const groups=p.groups.filter(g=>g.on)
 const picks=groups.map(g=>course(g.ids[0]))
 const backups=showBackups?groups.flatMap(g=>g.ids.slice(1).map(course)):[]
 const all=[...p.fixed,...picks,...backups]
 const max=Math.max(12,...all.flatMap(c=>c.slots.map(s=>s.b)))
 let html='<div class="line filters"><label>第 <select aria-label="预览周次" onchange="week=+this.value;draw()">'+options(Array.from({length:60},(_,i)=>[i+1,i+1]),week)+'</select> 周</label><label><input type="checkbox" '+(showBackups?'checked':'')+' onchange="showBackups=this.checked;draw()">显示备选</label><small>点击空白格按星期和节次找课，结果按全学期检查冲突</small></div><table class="week"><tr><th>节次</th>'+[...days].map(d=>'<th>周'+d+'</th>').join('')+'</tr>'
 for(let i=1;i<=max;i++)html+='<tr><th>'+i+'</th>'+[...days].map(d=>{
  const hits=all.filter(c=>c.slots.some(s=>s.d===d&&s.weeks.includes(week)&&s.a<=i&&s.b>=i))
  const clash=hits.filter(c=>!backups.includes(c)).length>1
  return '<td>'+(hits.length?hits.map(c=>'<div class="'+(backups.includes(c)?'reserve':clash?'warn':picks.includes(c)?'pick':'')+'">'+(backups.includes(c)?'备选 · ':clash?'冲突 · ':picks.includes(c)?'首选 · ':'')+esc(c.name)+'</div>').join(''):'<button aria-label="周'+d+'第'+i+'节找课" onclick="findSlot(days['+days.indexOf(d)+'],'+i+')">+</button>')+'</td>'
 }).join('')+'</tr>'
 return html+'</table>'
}
function plannerView(){
 return `<div class="sheet planning"><h2>从收藏生成方案</h2>
 <div class="line"><label>目标学分 <input id="target" type="number" min="0.5" step="0.5" max="100" value="6"></label>
 <label><input id="noEarly" type="checkbox">不要早八</label><label><input id="noWeekend" type="checkbox">周末留空</label><label><input id="freeFriday" type="checkbox">周五留空</label>
 <button onclick="generatePlans()">生成方案</button></div>
 <p class="sub">仅筛选新增课程。最多比较 16 个候选班次，优先接近目标学分，再减少上课天数和早课。</p>
 <div id="suggestions"></div>
 <div class="line"><select aria-label="方案槽位" id="variantKey">${['A','B','C'].map(k=>'<option value="'+k+'">方案 '+k+(p.variants?.[k]?' · 已保存':' · 空')+'</option>').join('')}</select>
 <button onclick="variant(true)">保存当前分组</button><button onclick="variant(false)">载入分组</button></div></div>`
}
function variant(save){
 const key=$('variantKey').value
 p.variants??={}
 if(save){
  if(p.variants[key]&&!confirm('覆盖方案 '+key+'？'))return
  p.variants[key]=structuredClone(p.groups)
 }else{
  if(!p.variants[key])return note('该位置还没有保存方案')
  restoreGroups(p,{...p,groups:p.variants[key]})
 }
 draw();$('variantKey').value=key
 note((save?'已保存':'已载入')+'方案 '+key+(p.demo?' · 仅本次演练有效':''))
}
let choices=[]
function generatePlans(){
 if(!$('target').reportValidity()||!$('target').value)return
 choices=recommendPlans(p.list,p.fixed,{target:+$('target').value,noEarly:$('noEarly').checked,noWeekend:$('noWeekend').checked,freeFriday:$('freeFriday').checked})
 $('suggestions').innerHTML=choices.map((v,i)=>'<div class="line option"><div><strong>'+v.credits+' 学分 · 每周最多 '+v.days+' 天有课</strong><p>'+v.ids.map(id=>esc(course(id).name)+' '+esc(id)).join('、')+'</p></div><button class="push" onclick="applyChoice('+i+')">采用方案 '+(i+1)+'</button></div>').join('')||'<p>没有可用组合，请放宽条件或添加收藏。</p>'
}
function applyChoice(i){
 if(!confirm('将推荐班次分别设为首选，其余收藏暂停。会替换当前分组，不会提交选课。'))return
 const ids=choices[i].ids
 p.groups=ids.map(id=>({ids:[id],on:true,mode:'first'})).concat(p.groups.map(g=>({...g,on:false,ids:g.ids.filter(id=>!ids.includes(id))})).filter(g=>g.ids.length))
 draw();note('方案已应用，请核对分组和课表。')
}
function filterList(){
 $('results').innerHTML=p.list.filter(c=>(!free||!fixedHits(c).length)&&[c.name,c.teacher,c.id,c.time].join(' ').includes(query)).map(row).join('')||(p.list.length?'<div class="note">没有匹配的班次</div>':'<div class="welcome">暂无收藏　<button onclick="go(4)">去找课</button></div>')
}
let persisted=''
function planData(){return {batch:p.batch,term:p.term,groups:p.groups,variants:p.variants||{}}}
async function savePlan(force=false){
 if(!host||!p||p.demo||p.stale||!p.batch)return
 const data=planData(),key=JSON.stringify(data)
 if(!force&&key===persisted)return
 persisted=key
 try{await rpc('save',{plan:data});if(force)note('已保存本批次志愿与方案')}
 catch(e){persisted='';note('本地保存失败：'+e.message)}
}
function draw(){
 if(!busy)savePlan()
 chromeUI()
 $('start').disabled=busy||p?.stale||!p?.groups.some(g=>g.on)
 $('start').textContent=(p?.demo?'模拟':'')+($('schedule').checked||$('at').value?'定时开始':'一键开始选课')
 for(const id of ['sync','demo','at'])$(id).disabled=busy
 $('stop').hidden=!busy
 $('view').inert=busy
 let html=''
 if(page===7)html=settings()
 else if(page===6)html=''
 else if(page===5)html=dashboard()
 else if(!p)html='<div class="sheet welcome"><h2>尚未同步课程</h2><p>登录后即可查看本学期课程，也可以先载入演练。</p><button class="primary" onclick="go(5)">返回控制台</button></div>'
 else if(page===0)html=plannerView()+'<div class="line"><h2>按组依次执行，每组最多选一门</h2><button class="push" id="save">保存顺序与策略</button></div><p class="sub">拖到另一班次前或用 ↑ ↓ 调整优先级，选择组号可跨组移动。取消勾选会跳过整组。</p>'+p.groups.map((g,i)=>`<div class="group"><div class="line"><label><input type="checkbox" ${g.on?'checked':''} onchange="p.groups[${i}].on=this.checked;draw()"> 第 ${i+1} 组</label><input aria-label="组名" maxlength="20" placeholder="自定义组名" value="${esc(g.name||'')}" oninput="p.groups[${i}].name=this.value;savePlan()"><small>${g.ids.length} 个志愿</small><select class="push" onchange="p.groups[${i}].mode=this.value;savePlan()">${options([['next','自动尝试备选'],['first','只接受首选'],['ask','每次询问']],g.mode)}</select></div>${g.ids.map(id=>row(course(id))).join('')}</div>`).join('')
 else if(page===1)html='<div class="line"><input placeholder="课程、教师、地点或班号" value="'+esc(query)+'" oninput="query=this.value;filterList()"><label><input type="checkbox" '+(free?'checked':'')+' onchange="free=this.checked;filterList()"> 隐藏与课表冲突的班次</label></div><div class="group" id="results"></div>'
 else html=page===4?catalogView():page===2?conflicts():timetable()
 $('view').innerHTML=html
 $('sync').disabled=busy||!!p?.demo
 if($('themeSlot'))$('themeSlot').append($('theme'))
 if($('matches'))catalogRows()
 if($('results'))filterList()
 if($('save'))$('save').onclick=()=>p.demo?note('演练配置仅本次有效'):savePlan(true)
}
function prepare(list,fixed,term,demo=false){
 for(const c of [...list,...fixed]){try{c.slots=parse(c.time)}catch(e){throw Error(c.name+' · '+e.message)}}
 return {list,fixed,term,demo,groups:suggest(list)}
}
$('demo').onclick=()=>{
 if(p&&!confirm('替换当前未保存的计划？'))return
 openWorkspace()
 $('favoritePopup').hidden=true
 clearTiming(true)
 p=prepare([['城市观察','1-12周 星期二 1-2节'],['世界建筑','2-16周 星期二 1-2节'],['声音与设计','1-8周 星期三 9-11节'],['电影赏析','3-10周 星期五 5-6节']].map(([name,time],i)=>({id:'TEST0'+i+'[01]',name,time,teacher:'示范教师',credit:2,full:i===0})),[{name:'基础实验',time:'5-7周 星期五 5-8节'}],'示例学期',true)
 resetCat();page=5;note('本地演练 · 不访问官网。首选模拟满员，可勾选其他班次测试。');draw()
}
async function favoritePage(batch,page,previous){
 await rpc('catalogPage',{section:'收藏课程',batch,page})
 for(let i=0;i<16;i++){
  await wait(250)
  if(cancel)throw Error('已停止翻页')
  let data
  try{data=await rpc('list')}catch{continue}
  if(data.batch===batch&&data.current===page&&data.list.length&&JSON.stringify(data.list)!==previous)return data
 }
 throw Error('收藏第 '+page+' 页未刷新，请同步重试')
}
async function favoriteAction(op,id){
 const index=p.pages.findIndex(rows=>rows.some(c=>c.id===id))
 if(index<0)throw Error('找不到原班次')
 const snapshot=JSON.stringify(p.pages[index])
 if(p.pages.length>1){
  let data=await rpc('list')
  if(data.batch!==p.batch)throw Error('选课批次已变更')
  if(data.current>index+1)data=await favoritePage(p.batch,1,JSON.stringify(data.list))
  while(data.current<index+1)data=await favoritePage(p.batch,data.current+1,JSON.stringify(data.list))
  if(data.current!==index+1||JSON.stringify(data.list)!==snapshot)throw Error('收藏已变更，请同步')
 }
 if(cancel)throw Error('已停止')
 return rpc(op,{id,batch:p.batch,snapshot})
}
async function read(){
 const {fixed,term}=await rpc('table')
 let data=await rpc('list')
 const batch=data.batch
 if(data.current>1)data=await favoritePage(batch,1,JSON.stringify(data.list))
 const pages=[data.list]
 while(data.more){
  if(pages.length>=100)throw Error('收藏页数异常')
  data=await favoritePage(batch,pages.length+1,JSON.stringify(data.list))
  pages.push(data.list)
 }
 const list=pages.flat()
 if(new Set(list.map(c=>c.id)).size!==list.length)throw Error('收藏分页重复，请稍后同步')
 const rawPages=structuredClone(pages)
 const snapshot=JSON.stringify(list),stamp=JSON.stringify(fixed)
 return {...prepare(list,fixed,term),snapshot,stamp,batch,pages:rawPages}
}
function restoreGroups(next,saved,skipId){
 if(saved?.batch!==next.batch||saved.term&&saved.term!==next.term||!Array.isArray(saved.groups))return
 next.variants=saved.variants||{}
 const ids=new Set(next.list.map(c=>c.id))
 ids.delete(skipId)
 const groups=saved.groups.map(g=>({...g,ids:g.ids.filter(id=>ids.delete(id))})).filter(g=>g.ids.length)
 next.groups=groups.concat(suggest(next.list.filter(c=>ids.has(c.id))))
}
$('sync').onclick=async()=>{
 if(busy||p?.demo)return
 if(host&&!connected)return openSchool()
 const entering=!$('entry').hidden
 if(entering){
  $('entryError').textContent='正在同步课表和收藏…'
  $('entry').querySelectorAll('button').forEach(b=>b.disabled=true)
 }
 $('sync').classList.add('loading')
 const old=p
 busy=true;cancel=false;draw();note('正在读取官网页面…')
 try{
  const next=await syncSchool()
  const saved=old?.batch===next.batch?old:(await rpc('load')).plan
  if(!old||old.batch!==next.batch)persisted=JSON.stringify({batch:next.batch,term:next.term,groups:next.groups,variants:{}})
  restoreGroups(next,saved)
  if(old?.batch!==next.batch||old?.term!==next.term)clearTiming(true)
  p=next
  openWorkspace()
  connected=true
  if($('schedule').checked&&(!$('at').value||$('timeHint').textContent.startsWith('当前批次'))){
   clearTiming()
   detectOpening()
  }
  resetCat()
  note('已读取当前列表 '+p.list.length+' 个班次。点击「找课与选课」查找剩余时间能上的课。')
 }catch(e){
  if(entering||!connected)showEntry('同步未完成 · '+e.message)
  else recovery(e.message)
 }finally{
  $('entry').querySelectorAll('button').forEach(b=>b.disabled=false)
  $('sync').classList.remove('loading');busy=false;draw()
 }
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function submit(c){
 if(p.demo){await wait(450);return c.full?'full':'ok'}
 await favoriteAction('select',c.id)
 return outcome()
}
async function outcome(){
 let result
 for(let i=0;i<80;i++){
  await wait(250)
  const {messages}=await rpc('result')
  if(!messages.length){if(result)return result;continue}
  const state=classify(messages.join(' '))
  if(state==='unknown'||result&&result!==state){log('官网提示 '+messages.join(' ').slice(0,120));return 'unknown'}
  result=state
 }
 return result||'unknown'
}
$('at').oninput=()=>{timeRequest++;$('timeHint').textContent='手动设置 · 本机时间'}
$('at').onchange=draw
$('stop').onclick=()=>{cancel=true;log('已请求停止，已提交的操作无法撤回')}
$('start').onclick=async()=>{
 if($('schedule').checked&&!$('at').value)return note('请填写开始时间，或关闭定时开始')
 const at=$('at').value?new Date($('at').value).getTime():0
 if($('at').value&&(!at||at<=Date.now()))return note('请选择未来时间，或清空时间立即执行')
 const names=p.groups.filter(g=>g.on).map(g=>g.ids.map(id=>course(id).name+' '+id).join(' → ')).join('\n')
 if(!p.demo&&!confirm('将通过官网提交真实选课，每组最多一门。请确认账号、学期及顺序。\n'+names+'\n'+(at?new Date(at).toLocaleString():'立即开始')))return
 busy=true;cancel=false;draw();note(p.demo?'演练中':'请保持客户端运行、电脑唤醒，勿操作官网')
 try{
  while(!cancel&&at>Date.now()){
   $('clock').textContent='距离开始 '+Math.ceil((at-Date.now())/1000)+' 秒'
   await wait(Math.min(500,at-Date.now()))
  }
  if(cancel)return
  if(at&&Date.now()-at>30000)throw Error('已错过定时时间，请重新设置')
  $('clock').textContent='执行中'
  if(!p.demo){
   const now=host?await syncSchool():await read()
   if(cancel)return
   if(at&&Date.now()-at>30000)throw Error('核对超时，请重新设置时间')
   if(['batch','snapshot','stamp','term'].some(k=>now[k]!==p[k]))throw Error('官网内容变化，请重新同步')
  }
  const done=await execute(p,submit,log,()=>cancel,c=>confirm(c.name+' 未选中，继续尝试下一志愿吗？'))
  const added=done.slice(p.fixed.length)
  if(!p.demo&&added.length){
   p.fixed.push(...added)
   if(!cancel&&host){
    const synced=await syncSchool()
    if(!p||p.batch!==synced.batch||p.term!==synced.term)throw Error('学期或批次变化')
    if(added.some(c=>!synced.fixed.some(f=>f.name===c.name&&overlap(c,f))))throw Error('课表尚未显示全部新选课程，勿重复提交')
    restoreGroups(synced,p);p=synced
   }else if(cancel)p.stale=true
  }
  note((p.demo?'演练':'本轮')+'已结束 · 新选中 '+added.length+' 门 '+added.map(c=>c.name).join('、')+(p.demo?'':'。请核对课表。'))
 }catch(e){log(e.message);note(e.message+'。请检查官网页面，核实已选结果后再同步。');if(p&&!p.demo)recovery(e.message+'。请同步核对后再继续。')}
 finally{if(host&&!p?.demo)rpc('notify').catch(()=>{});if(cancel)note('已停止后续操作，请核实已提交的结果');$('clock').textContent='';busy=false;draw()}
}
let themeName='pine'
async function forgetLocal(){
 if(busy||!host||p?.demo)return note('请在正式工作区清除本机数据')
 if(!confirm('清除本软件的本地登录数据、批次、志愿方案和偏好？无法撤销。学校的收藏和选课记录不受影响。'))return
 busy=true;draw()
 try{
  await rpc('forget')
  persisted='';cat=null;query='';choices=[];$('log').replaceChildren();$('resumeBatch').hidden=true
  showEntry('本机数据已清除');setTheme('pine')
 }catch(e){note('清除未完成：'+e.message)}
 finally{busy=false;draw()}
}
function setTheme(name,save=false){
 themeName=['pine','blue','white','dark'].includes(name)?name:'pine'
 for(const t of ['blue','white','dark'])document.body.classList.toggle(t,themeName===t)
 $('theme').textContent=themeName==='dark'?'切换浅色':'切换深色'
 if(save&&host)rpc('theme',{theme:themeName}).catch(e=>note(e.message))
}
setTheme('pine')
$('theme').onclick=()=>{setTheme(themeName==='dark'?'pine':'dark',true);draw()}
async function checkUpdate(){
 try{
  const {tag}=await rpc('updates')
  note('GitHub 最近发布：'+tag+' · 当前版本：v1.0.0-rc.1')
 }catch{note('暂时无法读取版本，请打开发布页查看。')}
}
draw()

setupLogin()
