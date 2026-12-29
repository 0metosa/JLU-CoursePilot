const sections=['通识教育核心课','通识教育非核心课','美育类课程','思政选择性必修课','全校课程查询','推荐课程']
let cat
function resetCat(){
 cat={rows:p?.demo?demoCatalog():[],mode:'all',period:'',credit:'',campus:'',early:false,weekend:false,type:0,key:'',keyword:'',day:'',filter:'free',pages:0}
}
function catalogView(){
 return `<div class="line"><h2>找空闲时间的课</h2>
 <select aria-label="课程范围" onchange="cat.type=+this.value;cat.rows=[];cat.pages=0;draw()">${options(sections.map((s,i)=>[i,s]),cat.type)}</select>
 <input aria-label="官网关键词" id="kw" placeholder="官网关键词（可留空）" value="${esc(cat.keyword)}">
 <button class="primary" onclick="scan()">查询并筛选</button></div>
 ${cat.type===4?'<small>全校目录仅供查询，建议填写关键词。提交选课请切换到对应课程类别。</small>':''}
 <div class="line" style="margin:15px 0"><select aria-label="避开范围" onchange="cat.mode=this.value;catalogRows()">${options([['all','避开已排课和全部收藏'],['first','避开已排课和启用的首选'],['fixed','仅避开已排课']],cat.mode)}</select>
 <select aria-label="结果类型" onchange="cat.filter=this.value;catalogRows()">${options([['free','仅看空闲新课'],['all','全部班次'],['unknown','时间待核对']],cat.filter)}</select>
 <select aria-label="星期" onchange="cat.day=this.value;catalogRows()">${options([['','星期不限'],...[...days].map(d=>[d,'周'+d])],cat.day)}</select>
 <input aria-label="查找班次" placeholder="课程、班号、教师或地点" value="${esc(cat.key)}" oninput="cat.key=this.value;catalogRows()"></div>
 <div class="line filters">
 <select aria-label="节次" onchange="cat.period=this.value;catalogRows()">${options([['','节次不限'],...Array.from({length:20},(_,i)=>[i+1,'第 '+(i+1)+' 节'])],cat.period)}</select>
 <input aria-label="学分" type="number" min="0" step="0.5" placeholder="学分" value="${esc(cat.credit)}" oninput="cat.credit=this.value;catalogRows()">
 <input aria-label="校区" placeholder="校区或教学楼" value="${esc(cat.campus)}" oninput="cat.campus=this.value;catalogRows()">
 <label><input type="checkbox" ${cat.early?'checked':''} onchange="cat.early=this.checked;catalogRows()">排除早八</label>
 <label><input type="checkbox" ${cat.weekend?'checked':''} onchange="cat.weekend=this.checked;catalogRows()">排除周末</label>
 <button onclick="clearFilters()">重置筛选</button></div>
 <p class="sub" id="summary"></p><div id="matches"></div>`
}
function clearFilters(){
 const {type,keyword,rows,pages}=cat
 resetCat();Object.assign(cat,{type,keyword,rows,pages});draw()
}
function catalogRows(){
 let count=0,unknown=0,clear=0,html=''
 cat.rows.forEach((c,i)=>{
  const state=inspectCourse(c,p,cat.mode)
  if(state.unknown)unknown++
  if(state.clear)clear++
  if(cat.filter==='free'&&!state.clear||cat.filter==='unknown'&&!state.unknown||(cat.day||cat.period)&&!c.slots.some(s=>(!cat.day||s.d===cat.day)&&(!cat.period||s.a<=+cat.period&&s.b>=+cat.period))||
     cat.credit!==''&&parseFloat(c.credit)!==+cat.credit||cat.campus&&![c.extra,c.time].join(' ').includes(cat.campus.trim())||
     (cat.early||cat.weekend)&&(state.unknown||c.slots.some(s=>cat.early&&s.a===1||cat.weekend&&'六日'.includes(s.d)))||![c.name,c.teacher,c.id,c.time,c.extra].join(' ').toLowerCase().includes(cat.key.trim().toLowerCase()))return
  count++
  const reason=state.enrolled?'已在课表':state.saved?'已收藏':state.unknown?'时间待核对':state.blocked.join('；')||'时间合适'
  html+=`<article style="border-bottom:1px solid var(--line);padding:16px 0;overflow-wrap:anywhere">
  <div class="line"><h2>${esc(c.name)}</h2><small>${esc(c.id)} · ${esc(c.credit||'—')} 学分</small>
  <strong class="push ${state.clear?'':'warn'}">${esc(reason)}</strong></div>
  <div class="sub">${esc(c.teacher)}　${esc(c.extra||'')}${c.remaining!=null?' · 查询时余量 '+esc(c.remaining):''}</div>
  <p>${esc(c.time||'未安排时间')}</p><div class="line" style="margin-top:8px">
  ${c.canSave&&!state.saved&&!state.enrolled&&!state.unknown?'<button onclick="act('+i+',true)">收藏并加入志愿</button>':''}
  ${c.canSelect&&state.clear?'<button class="primary" onclick="act('+i+',false)">'+(p.demo?'模拟选课':'直接选课')+'</button>':''}
  ${!c.canSave&&!c.canSelect?'<small>此栏目未提供操作，请改查对应课程类别</small>':''}</div></article>`
 })
 $('summary').textContent='已读 '+cat.pages+' 页 · '+cat.rows.length+' 个班次 · 空闲新课 '+clear+' · 时间待核对 '+unknown+' · 当前显示 '+count
 $('matches').innerHTML=html||'<p class="note">'+(cat.rows.length?'没有匹配班次，可切换到全部班次查看原因。':'选择类别后点击「查询并筛选」。')+'</p>'
}
const category=()=>sections[cat.type]
function catalogRpc(op,args={}){
 return rpc('catalog'+op,{section:category(),batch:p.batch,...args})
}
async function enterCatalog(){
 await catalogRpc('Open')
 await wait(600)
 for(let j=0;j<20;j++){
  const response=await catalogRpc('Search',{keyword:cat.keyword})
  if(!response.loading)break
  if(j===19)throw Error('官网加载超时')
  await wait(350)
 }
 await wait(450)
 const data=await catalogRpc('Read')
 if(data.current>1){await catalogRpc('Page',{page:1});await wait(450)}
}
async function readPage(n,previous=''){
 let last=''
 for(let j=0;j<32;j++){
  if(cancel)throw Error('读取已停止')
  const data=await catalogRpc('Read')
  if(data.current===n){
   const key=JSON.stringify(data.codes?.length?data.codes:data.rows)
   if(key!==previous&&key===last&&(data.rows.length||data.codes?.length||data.empty))return data
   last=key
  }
  await wait(300)
 }
 throw Error('无法识别第 '+n+' 页的班次或页面未加载完成，已保留读取结果')
}
async function expandCourse(code){
 await catalogRpc('Expand',{code})
 for(let j=0;j<25;j++){
  await wait(300)
  if(cancel)throw Error('已停止')
  const data=await catalogRpc('Read')
  const group=data.rows?.filter(x=>x.code===code)
  if(group?.length)return group
 }
 throw Error('教学班未能加载 '+code)
}
async function restoreFavorites(){
 await catalogRpc('Open',{section:'收藏课程'})
 await wait(500)
 for(let j=0;j<15;j++){
  try{
   const d=await rpc('list')
   if(d.batch===p.batch)return d
  }catch{}
  await wait(300)
 }
 throw Error('请检查官网收藏列表并重新同步')
}
async function scan(){
 if(busy)return
 cat.keyword=$('kw').value.trim()
 if(p.demo){cat.rows=demoCatalog().filter(x=>x.name.includes(cat.keyword));cat.pages=1;draw();return}
 if(cat.type===4&&!cat.keyword&&!confirm('全校目录可能有数百页，读取会耗时较长。确认继续？'))return
 busy=true;cancel=false;cat.rows=[];cat.pages=0;draw()
 const seen=new Set()
 try{
  await enterCatalog()
  let previous=''
  for(let n=1;!cancel;n++){
   note('正在读取'+category()+'第 '+n+' 页 · 可随时停止')
   if(n>1){await catalogRpc('Page',{page:n});await wait(500)}
   const data=await readPage(n,previous)
   previous=JSON.stringify(data.codes?.length?data.codes:data.rows)
   if(data.codes?.length){
    data.rows=[]
    for(const code of data.codes)data.rows.push(...await expandCourse(code))
   }
   for(const c of data.rows)if(!seen.has(c.id)){
    seen.add(c.id);cat.rows.push(normalizeCourse({...c,n}))
   }
   cat.pages=n
   if($('matches'))catalogRows()
   if(!data.more||!data.rows.length)break
  }
  note((cancel?'已停止，保留部分结果':'已读取 '+category())+' · '+cat.pages+' 页，按当前课表和收藏筛选')
 }catch(e){note(e.message)}
 finally{
  try{await restoreFavorites()}catch(e){note(e.message)}
  busy=false;draw()
 }
}
let popupTimer
function favoritePopup(title,detail){
 clearTimeout(popupTimer)
 $('favoriteTitle').textContent=title
 $('favoriteDetail').textContent=detail
 $('favoritePopup').hidden=false
 popupTimer=setTimeout(()=>$('favoritePopup').hidden=true,4500)
}
async function act(i,save){
 if(busy)return
 if(p.stale)return recovery('请先回控制台同步课程，再继续操作。')
 const c=cat.rows[i],state=inspectCourse(c,p,cat.mode)
 if(!save&&!state.clear||state.saved||state.enrolled||state.unknown)return
 if(!p.demo&&!save&&!confirm('立即提交这一班次的真实选课\n'+c.name+' '+c.id+' '+c.teacher+'\n'+c.time))return
 busy=true;cancel=false;draw()
 $('favoritePopup').hidden=true
 let sent=false,success=false
 try{
  if(!p.demo){
   note('正在核对课表、收藏和班次…')
   const now=await read()
   if(['batch','snapshot','stamp','term'].some(k=>now[k]!==p[k]))throw Error('课表或收藏变化，请重新同步')
   await enterCatalog()
   let previous=''
   for(let n=1;n<=c.n;n++){
    if(n>1){await catalogRpc('Page',{page:n});await wait(500)}
    const data=await readPage(n,previous)
    previous=JSON.stringify(data.codes?.length?data.codes:data.rows)
   }
   if(c.code)await expandCourse(c.code)
   if(cancel)return
   sent=true
   const result=await catalogRpc('Act',{id:c.id,name:c.name,teacher:c.teacher,time:c.time,page:c.n,save})
   if(!result.sent)throw Error('班次仍在加载，请稍后重试')
  }
  if(save){
   let item=c
   if(!p.demo){
    note('正在收藏 '+c.name+'…')
    let confirmed=false
    const deadline=Date.now()+9000
    while(Date.now()<deadline){
     await wait(200)
     const {messages,prompt}=await rpc('result')
     if(prompt){
      if(cancel)throw Error('已停止，请核对官网提示')
      if(!confirmed){
       const reply=await rpc('confirmFavorite',{batch:p.batch})
       confirmed=reply.confirmed
       if(confirmed)note('已确认收藏，正在核对 '+c.name+'…')
      }
      continue
     }
     if(!messages.length){if(success)break;continue}
     if(!messages.every(s=>/^(收藏成功|成功收藏)[！!。]?$/.test(s)))throw Error(messages.join(' '))
     success=true
     if(confirmed)break
    }
    note('正在同步课表和收藏课程…')
    if(success)favoritePopup('收藏成功',c.name+' · 正在同步课表和收藏…')
    const next=await syncSchool(c.id)
    item=next.list.find(x=>x.id===c.id)
    success=true
    if(!item.slots.length)throw Error('收藏时间待核对')
    restoreGroups(next,p,c.id)
    p=next
   }else p.list.push(item)
   const g=p.groups.find(g=>g.ids.every(id=>overlap(item,course(id))||item.name===course(id).name))
   if(g)g.ids.push(item.id)
   else p.groups.push({ids:[item.id],mode:'next',on:true})
   const detail=item.name+' · 已加入第 '+(groupOf(item)+1)+' 组'
   note((p.demo?'模拟':'')+'已收藏 '+detail)
   favoritePopup(p.demo?'模拟收藏成功':'收藏成功，课表和收藏已同步',detail)
  }else{
   const result=p.demo?'ok':await outcome()
   if(result==='unknown')throw Error('提交结果未确认')
   if(result==='ok')p.fixed.push(c)
   if(!p.demo)await restoreFavorites()
   note((p.demo?'模拟':'')+c.name+(result==='ok'?' 已选中，已更新冲突筛选':' 名额已满'))
  }
 }catch(e){
  if(!p.demo&&!sent)try{await restoreFavorites()}catch{}
  if(success){
   favoritePopup('收藏成功，同步未完成',c.name+' · 请在控制台重新同步')
   recovery('已收藏 '+c.name+'，无需重复收藏。'+e.message+'，请重新同步课程。')
  }else if(sent){recovery(e.message+'。请先重新同步课程，核对结果。')}
  else note(e.message)
 }finally{busy=false;draw()}
}

async function removeFavorite(index){
 if(busy||!p)return
 if(p.stale)return note('请先同步课程')
 const item=p.list[index]
 if(!item||!confirm('取消收藏 '+item.name+' '+item.id+' · '+item.teacher+'？\n同时从志愿组移除，不会退选已选课程。'))return
 busy=true;cancel=false;draw()
 try{
  let next
  if(p.demo)next={...p,list:p.list.filter(c=>c!==item)}
  else{
   note('正在取消收藏 '+item.name+'…')
   const {sent}=await favoriteAction('removeFavorite',item.id)
   if(!sent)throw Error('收藏列表已变化')
   let confirmed=false
   for(let i=0;i<32;i++){
    await wait(200)
    if(cancel)throw Error('已停止')
    const {prompt,messages}=await rpc('result')
    if(prompt){
     if(!confirmed)confirmed=(await rpc('confirmRemove',{batch:p.batch})).confirmed
    }else if(messages.length){
     if(!messages.every(m=>/^取消收藏成功[！!。]?$/.test(m)))throw Error(messages.join(' '))
     break
    }else if(i>=4){
     const check=await rpc('list')
     if(check.batch===p.batch&&!check.list.some(c=>c.id===item.id))break
    }
   }
   next=await syncSchool(item.id,true)
  }
  restoreGroups(next,p)
  p=next
  note('已取消收藏 '+item.name+' · 剩余 '+p.list.length+' 个班次')
  favoritePopup('已取消收藏',item.name+' · '+item.id)
 }catch(e){recovery(e.message+'，请同步核对收藏列表。')}
 finally{busy=false;draw()}
}
