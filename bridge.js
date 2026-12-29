(request=>{
 try{
 const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'
 const all=(sel,root=document)=>[...root.querySelectorAll(sel)].filter(visible)
 const lines=e=>e.innerText.split(/\n+/).map(x=>x.trim()).filter(Boolean)
 const fail=msg=>{throw Error(msg)}
 if(location.origin!=='https://icourses.jlu.edu.cn')fail('请先登录吉大选课网站')
 if(request.op==='table'){
  if(location.pathname!=='/xsxk/web/curriculum')fail('请打开我的课表')
  const t=all('table').find(t=>t.innerText.includes('星期一'))
  if(!t)fail('请等待课表加载')
  const header=[...t.rows[0].cells],fixed=[]
  for(const row of [...t.rows].slice(1))for(const cell of [...row.cells].slice(1)){
   const l=lines(cell)
   if(!l.length)continue
   const h=header.find(h=>Math.abs(h.getBoundingClientRect().left-cell.getBoundingClientRect().left)<4)
   const d=h?.innerText.match(/星期([一二三四五六日])/)?.[1]
   if(!d)fail('无法确定星期')
   let count=0
   l.forEach((v,i)=>{
    if(!/周/.test(v)||!/\d节/.test(v))return
    const time=v.replace(/(第?\d+(?:-第?\d+)?节)/,' 星期'+d+' $1')
    if(!i||!time.includes('星期'))fail('无法识别课表单元格')
    fixed.push({name:l[i-1].replace(/-\d+.*$/,''),time});count++
   })
   if(!count)fail('无法识别 '+l[0]+' 的时间')
  }
  if(!fixed.length)fail('没有读到已排课程')
  return {fixed,term:document.body.innerText.match(/\d{4}-\d{4}学年第\d学期/)?.[0]||'当前学期'}
 }
 const batch=new URL(location.href).searchParams.get('batchId')
 if(request.op==='session')return {batch,active:!!batch&&location.pathname==='/xsxk/elective/grablessons'&&document.body.innerText.includes('收藏课程')&&document.body.innerText.includes('退出')}
 if(location.pathname!=='/xsxk/elective/grablessons'||!batch)fail('请进入选课批次并打开「收藏课程」')
 if(request.op==='opening'){
  if(request.batch!==batch)fail('批次已变更，请重新同步')
  const starts=new Set()
  const text=document.body.innerText.replace(/[ \t]+/g,' ')
  const pattern=/(?:选课(?:开放|起止|开始)?时间|选课时段|选课开始|批次开始时间|开放选课时间|(?:^|\n)\s*开始时间)\s*[:：]?\s*(20\d\d)[年./-](\d{1,2})[月./-](\d{1,2})日?[T\s]+(\d{1,2})[:：](\d\d)(?:[:：](\d\d))?(?![\d:：])/g
  for(const [,year,month,day,h,m,s='00'] of text.matchAll(pattern)){
   const values=[year,month,day,h,m,s].map(Number)
   const utc=new Date(Date.UTC(+year,month-1,+day,+h,+m,+s))
   if([utc.getUTCFullYear(),utc.getUTCMonth()+1,utc.getUTCDate(),utc.getUTCHours(),utc.getUTCMinutes(),utc.getUTCSeconds()].every((n,i)=>n===values[i]))starts.add(utc.getTime()-8*3600000)
  }
  return {batch,opening:starts.size===1?[...starts][0]:null}
 }
 const messages=()=>all('.el-message,.el-notification,.el-message-box,.el-dialog,[role=alert]').map(e=>e.innerText.trim()).filter(Boolean)
 const dialogSelector='.el-message-box,.el-dialog,[role=dialog],[role=alertdialog]'
 const dialogs=all(dialogSelector).filter(e=>!all(dialogSelector,e).length)
 const prompt=dialogs[0]?.innerText.trim()
 if(request.op==='confirmFavorite'||request.op==='confirmRemove'){
  const box=dialogs[0]
  if(!box)return {confirmed:false}
  const content=box.querySelector('.el-message-box__content,.el-dialog__body')||box.querySelector('.el-message-box__message')
  const compact=s=>s.replace(/\s/g,'')
  const question=compact((content||box).innerText)
  const buttons=all('button',box).filter(b=>/^(确定|确认)$/.test(compact(b.innerText))&&!b.matches(':disabled,[aria-disabled=true],.is-disabled'))
  const expected=request.op==='confirmRemove'?/^(?:提醒|提示)?(?:确认|确定)(?:要)?取消收藏(?:(?:该|此)?课程)?吗[？?]?(?:取消)?(?:确定|确认)?$/:content?/^确认收藏该课程吗[？?]?$/:/^(?:提醒|提示)?确认收藏该课程吗[？?]?(?:取消)?(?:确定|确认)$/
  if(batch!==request.batch||dialogs.length!==1||!expected.test(question)||buttons.length!==1||all('input,textarea,select,iframe,[contenteditable=true]',box).length)fail('未能识别收藏提示：'+prompt.slice(0,100))
  buttons[0].click()
  return {confirmed:true}
 }
 if(request.op==='result')return {messages:messages(),prompt}
 if(dialogs.length)fail('官网有待处理的提示，请点击「查看官网提示」')
 if(messages().some(m=>!/^(取消收藏成功|收藏成功|成功收藏|选课成功)[！!。]?$/.test(m)))fail('官网提示：'+messages()[0].slice(0,100))
 function pageControl(favorite){
  const panel=favorite?all('tr').find(r=>r.innerText.includes('取消收藏'))?.closest('[role=tabpanel],.el-tab-pane'):null
  const controls=all('.el-pagination',panel||document).filter(e=>!favorite||!e.closest('[role=tabpanel],.el-tab-pane')||e.closest('[role=tabpanel],.el-tab-pane')===panel)
  if(controls.length>1)fail('无法确定当前分页，请核对官网栏目')
  return controls[0]
 }
 if(request.op.startsWith('catalog')){
  if(request.batch!==batch)fail('选课批次有变，请重新同步')
  const labels=['推荐课程','全校课程查询','通识教育核心课','通识教育非核心课','美育类课程','思政选择性必修课','收藏课程']
  const tabs=all('.el-menu-item,[role=menuitem],.el-tabs__item,li').filter(e=>labels.includes(e.innerText.trim()))
  const tab=tabs.find(e=>e.innerText.trim()===request.section)
  if(!tab)fail('未找到该栏目，请检查当前批次开放的类别')
  const active=e=>e.classList.contains('is-active')||e.getAttribute('aria-selected')==='true'||e.classList.contains('active')
  if(request.op==='catalogOpen'){
   if(!active(tab))tab.click()
   return {switched:true}
  }
  if(tabs.some(active)&&!active(tab))fail('官网栏目已变化，请重新读取')
  if(all('.el-loading-mask,.el-loading-spinner').length)return {loading:true}
  if(request.op==='catalogSearch'){
   const input=all('input').find(x=>x.placeholder.includes('关键词')&&!x.readOnly)
   const button=all('button').find(x=>x.innerText.trim()==='搜索')
   if(!input||!button){if(request.keyword)fail('该栏目不支持关键词搜索');return {searched:false}}
   input.value=request.keyword
   input.dispatchEvent(new Event('input',{bubbles:true}))
   button.click()
   return {searched:true}
  }
  const pager=pageControl(request.section==='收藏课程')
  const current=Number(pager?.querySelector('.el-pager .active,.el-pager .is-active')?.innerText||1)
  const next=pager?.querySelector('.btn-next')
  const more=!!next&&!next.disabled&&!next.classList.contains('disabled')&&next.getAttribute('aria-disabled')!=='true'
  if(request.op==='catalogPage'){
   const dest=Number(request.page)
   if(dest===current)return {current}
   if(!pager)fail('当前栏目没有分页')
   const btn=all('.el-pager li',pager).find(e=>Number(e.innerText)===dest)||(dest===current+1&&more?next:null)
   if(!btn)fail('无法切换到第 '+dest+' 页，请重新读取')
   btn.click()
   return {current}
  }
  const rows=[],actions=[]
  const links=(r,text)=>all('a,button,[role=button]',r).filter(e=>(e.innerText.trim()===text||e.title===text)&&!e.disabled&&!e.classList.contains('is-disabled'))
  const parents=all('tr').filter(r=>r.querySelector('.el-table__expand-icon'))
  const codes=parents.map(r=>lines(r.cells[0])[0])
  if(request.op==='catalogExpand'){
   const r=parents[codes.indexOf(request.code)]
   if(!r)fail('课程列表变化，请重新读取')
   const toggle=r.querySelector('.el-table__expand-icon')
   if(!toggle.classList.contains('el-table__expand-icon--expanded'))toggle.click()
   return {expanded:true}
  }
  for(const r of parents){
   if(!r.querySelector('.el-table__expand-icon--expanded'))continue
   const detail=r.nextElementSibling
   if(!detail||detail.cells.length!==1)continue
   const blocks=detail.innerText.trim().split(/(?=^\s*\[[\w -]+\])/m).map(x=>x.trim()).filter(Boolean)
   const controls=all('button',detail).filter(b=>['收藏','取消收藏'].includes(b.title))
   const choose=all('button',detail).filter(b=>b.innerText.trim()==='选择')
   for(const [j,block] of blocks.entries()){
    const m=block.match(/^\[([\w -]+)\]\s*([^\n]*)\n([\s\S]*?)(?:课容量|已选人数|教学班详情|$)/)
    if(!m)continue
    const code=lines(r.cells[0])[0],id=code+'['+m[1].trim()+']'
    const select=choose.length===blocks.length&&!choose[j].disabled?[choose[j]]:[]
    const save=controls.length===blocks.length&&controls[j].title==='收藏'?[controls[j]]:[]
    rows.push({code,id,name:lines(r.cells[1])[0],teacher:m[2].trim(),time:m[3].trim(),credit:r.cells[6].innerText,extra:'',canSave:!!save.length,canSelect:!!select.length})
    actions.push({save,select})
   }
  }
  for(const r of all('tr')){
   const cells=[...r.cells].map(e=>e.innerText.trim())
   if(!r.querySelector('td')||cells.length<4)continue
   const headers=[...(r.closest('.el-table')||r.closest('table')).querySelectorAll('thead tr:first-child th')].map(e=>e.innerText.trim())
   const field=re=>cells[headers.findIndex(h=>re.test(h))]
   const code=cells.findIndex(s=>/^[\w.-]+\s*\[[\w. -]+\]/.test(s))
   const serial=field(/^课序号$/),number=field(/^课程号$/)
   if(code<0&&(!serial||!number))continue
   const id=code<0?number+'['+serial+']':cells[code].match(/^[\w.-]+\s*\[[\w. -]+\]/)[0].replace(/\s/g,'')
   const name=(field(/^课程名称$/)||cells[code+1]).replace(/\s*课程冲突\s*$/,'').trim()
   const time=field(/时间地点|上课时间/)||cells.find(t=>t.includes('星期'))||''
   const teacher=field(/教师|老师/)||cells[code+1]||''
   const credit=field(/学分/)||cells[code+3]||''
   const save=links(r,'收藏'),select=[...links(r,'选课'),...links(r,'选择')]
   const capacity=field(/^课容量$/),taken=field(/^已选人数$/)
   const remaining=/^\d+$/.test(capacity)&&/^\d+$/.test(taken)?Math.max(0,+capacity-+taken):null
   const extra=cells.filter((s,i)=>/校区|余量|容量|类别/.test(headers[i])).join(' · ')
   rows.push({id,name,teacher,time,credit,extra,remaining,canSave:save.length===1,canSelect:select.length===1})
   actions.push({save,select})
  }
  if(request.op==='catalogAct'){
   const indexes=rows.map((c,i)=>c.id===request.id?i:-1).filter(i=>i>=0)
   if(indexes.length!==1)fail('班号变化或重复，请重新查询')
   const i=indexes[0],c=rows[i]
   if(c.name!==request.name||c.time!==request.time||c.teacher!==request.teacher||current!==request.page)fail('班次信息发生变化，请重新查询')
   const btn=request.save?actions[i].save:actions[i].select
   if(btn.length!==1)fail('当前班次未开放操作')
   btn[0].click()
   return {sent:true}
  }
  return {rows,current,more,codes,empty:all('.el-table__empty-text').length>0}
 }

 const list=[],buttons=[],removals=[]
 if(all('.el-loading-mask,.el-loading-spinner').length)fail('收藏正在加载')
 const tabs=all('.el-menu-item,.el-tabs__item,[role=menuitem],[role=tab]').filter(e=>e.classList.contains('is-active')||e.getAttribute('aria-selected')==='true')
 const favorites=tabs.some(e=>e.innerText.trim()==='收藏课程')
 if(tabs.length&&!favorites)fail('请同步收藏课程')
 for(const r of all('tr')){
  const cells=[...r.cells]
  if(!cells.length||!r.innerText.includes('取消收藏'))continue
  const first=lines(cells[0]),id=first[0].replace(/\s/g,'')
  if(!/^[\w.-]+\[[\w.-]+\]$/.test(id)||!first[1])fail('请核对收藏课程号及班号')
  const button=all('a,button',r).filter(b=>b.innerText.trim()==='选课')
  removals.push(all('a,button,[role=button]',r).filter(b=>b.innerText.trim()==='取消收藏'&&!b.matches(':disabled,.is-disabled,[aria-disabled=true]')))
  buttons.push(button.length===1?button[0]:null)
  list.push({id,name:first[1],teacher:cells[1].innerText,time:cells[2].innerText,credit:cells[3].innerText})
 }
 if(!list.length&&favorites&&all('.el-table__empty-text,.el-empty').some(e=>/暂无|没有|无数据/.test(e.innerText)))return {list,batch}
 if(!list.length||new Set(list.map(c=>c.id)).size!==list.length)fail('请打开有课程的「收藏课程」列表，确保班号唯一')
 if(request.op==='select'||request.op==='removeFavorite'){
  if(batch!==request.batch||JSON.stringify(list)!==request.snapshot)fail('批次或收藏列表变化，请重新同步')
  const i=list.findIndex(c=>c.id===request.id)
  if(i<0)fail('未找到班次')
  if(request.op==='removeFavorite'){
   if(removals[i].length!==1)fail('未找到唯一取消收藏按钮')
   removals[i][0].click()
  }else{
   if(!buttons[i])fail('未找到唯一选课按钮')
   buttons[i].click()
  }
  return {sent:true}
 }
 const pager=pageControl(true)
 const current=Number(pager?.querySelector('.el-pager .active,.el-pager .is-active')?.innerText||1)
 const next=pager?.querySelector('.btn-next')
 const more=!!next&&!next.matches(':disabled,.disabled,.is-disabled,[aria-disabled=true]')
 return {list,batch,current,more}
 }catch(e){return {error:e.message}}
})
