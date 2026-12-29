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
 return `<div class="row"><strong>${j?'备选 '+j:'首选'}</strong><div><b>${esc(c.name)}</b>　<small>${esc(c.credit)} 学分</small><div class="sub">${esc(c.teacher)} · ${esc(c.id)}</div>${esc(times(c))}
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
function timetable(){
 const picks=p.groups.filter(g=>g.on).map(g=>course(g.ids[0]))
 let html='<label>预览第 <select onchange="week=+this.value;draw()">'+options(Array.from({length:30},(_,i)=>[i+1,i+1]),week)+'</select> 周　绿色为首选，黑色为已排课程</label><table><tr><th>节次</th>'+[...days].map(d=>'<th>周'+d+'</th>').join('')+'</tr>'
 for(let i=1;i<=12;i++)html+='<tr><th>'+i+'</th>'+[...days].map(d=>'<td>'+[...p.fixed,...picks].filter(c=>c.slots.some(s=>s.d===d&&s.weeks.includes(week)&&s.a<=i&&s.b>=i)).map(c=>picks.includes(c)?'<strong>'+esc(c.name)+'</strong>':esc(c.name)).join('<br>')+'</td>').join('')+'</tr>'
 return html+'</table>'
}
function filterList(){
 $('results').innerHTML=p.list.filter(c=>(!free||!fixedHits(c).length)&&[c.name,c.teacher,c.id,c.time].join(' ').includes(query)).map(row).join('')||(p.list.length?'<div class="note">没有匹配的班次</div>':'<div class="welcome">暂无收藏　<button onclick="go(4)">去找课</button></div>')
}
function draw(){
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
 else if(page===0)html='<div class="line"><h2>按组依次执行，每组最多选一门</h2><button class="push" id="save">保存顺序与策略</button></div><p class="sub">↑ ↓ 调整优先级，选择组号可跨组移动。取消勾选会跳过整组。</p>'+p.groups.map((g,i)=>`<div class="group"><div class="line"><label><input type="checkbox" ${g.on?'checked':''} onchange="p.groups[${i}].on=this.checked;draw()"> 第 ${i+1} 组</label><small>${g.ids.length} 个志愿</small><select class="push" onchange="p.groups[${i}].mode=this.value">${options([['next','自动尝试备选'],['first','只接受首选'],['ask','每次询问']],g.mode)}</select></div>${g.ids.map(id=>row(course(id))).join('')}</div>`).join('')
 else if(page===1)html='<div class="line"><input placeholder="课程、教师、地点或班号" value="'+esc(query)+'" oninput="query=this.value;filterList()"><label><input type="checkbox" '+(free?'checked':'')+' onchange="free=this.checked;filterList()"> 隐藏与课表冲突的班次</label></div><div class="group" id="results"></div>'
 else html=page===4?catalogView():page===2?conflicts():timetable()
 $('view').innerHTML=html
 $('sync').disabled=busy||!!p?.demo
 if($('themeSlot'))$('themeSlot').append($('theme'))
 if($('matches'))catalogRows()
 if($('results'))filterList()
 if($('save'))$('save').onclick=async()=>{try{if(p.demo)throw Error('演练配置仅本次有效');await rpc('save',{plan:{batch:p.batch,groups:p.groups}});note('已保存本机最近一份计划，同批次相同班次重新同步时恢复')}catch(e){note(e.message)}}
}
function prepare(list,fixed,term,demo=false){
 for(const c of [...list,...fixed]){try{c.slots=parse(c.time)}catch(e){throw Error(c.name+' · '+e.message)}}
 return {list,fixed,term,demo,groups:suggest(list)}
}
$('demo').onclick=()=>{
 if(p&&!confirm('替换当前未保存的计划？'))return
 openWorkspace()
 clearTiming(true)
 p=prepare([['城市观察','1-12周 星期二 1-2节'],['世界建筑','2-16周 星期二 1-2节'],['声音与设计','1-8周 星期三 9-11节'],['电影赏析','3-10周 星期五 5-6节']].map(([name,time],i)=>({id:'TEST0'+i+'[01]',name,time,teacher:'示范教师',credit:2,full:i===0})),[{name:'基础实验',time:'5-7周 星期五 5-8节'}],'示例学期',true)
 resetCat();page=5;note('本地演练 · 不访问官网。首选模拟满员，可勾选其他班次测试。');draw()
}
async function read(){
 const {fixed,term}=await rpc('table'),{list,batch}=await rpc('list')
 const snapshot=JSON.stringify(list),stamp=JSON.stringify(fixed)
 return {...prepare(list,fixed,term),snapshot,stamp,batch}
}
function restoreGroups(next,saved,skipId){
 if(saved?.batch!==next.batch)return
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
 await rpc('select',{batch:p.batch,snapshot:p.snapshot,id:c.id})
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
   const now=await read()
   if(['batch','snapshot','stamp','term'].some(k=>now[k]!==p[k]))throw Error('官网内容变化，请重新同步')
  }
  const done=await execute(p,submit,log,()=>cancel,c=>confirm(c.name+' 未选中，继续尝试下一志愿吗？'))
  const added=done.slice(p.fixed.length)
  if(!p.demo)p.fixed.push(...added)
  note((p.demo?'演练':'本轮')+'已结束 · 新选中 '+added.length+' 门 '+added.map(c=>c.name).join('、')+(p.demo?'':'。请刷新官网课表并重新同步。'))
 }catch(e){log(e.message);note(e.message+'。请检查官网页面，核实已选结果后再同步。');if(!p.demo)p=null}
 finally{if(cancel)note('已停止后续操作，请核实已提交的结果');$('clock').textContent='';busy=false;draw()}
}
$('theme').onclick=()=>{$('theme').textContent=document.body.classList.toggle('dark')?'切换浅色':'切换深色'}
draw()

setupLogin()
