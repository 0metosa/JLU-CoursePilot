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
 if(location.pathname!=='/xsxk/elective/grablessons'||!batch)fail('请进入选课批次并打开「收藏课程」')
 const messages=()=>all('.el-message,.el-notification,.el-message-box,.el-dialog,[role=alert]').map(e=>e.innerText.trim()).filter(Boolean)
 if(request.op==='result')return {messages:messages()}
 if(messages().length)fail('请先检查并关闭官网提示框')
 const list=[],buttons=[]
 for(const r of all('tr')){
  const cells=[...r.cells]
  if(!cells.length||!r.innerText.includes('取消收藏'))continue
  const first=lines(cells[0]),id=first[0].replace(/\s/g,'')
  if(!/^[\w.-]+\[[\w.-]+\]$/.test(id)||!first[1])fail('请核对收藏课程号及班号')
  const button=all('a,button',r).filter(b=>b.innerText.trim()==='选课')
  if(button.length!==1)fail('未找到唯一选课按钮，请核对 '+id)
  buttons.push(button[0])
  list.push({id,name:first[1],teacher:cells[1].innerText,time:cells[2].innerText,credit:cells[3].innerText})
 }
 if(!list.length||new Set(list.map(c=>c.id)).size!==list.length)fail('请打开有课程的「收藏课程」列表，确保班号唯一')
 if(request.op==='select'){
  if(batch!==request.batch||JSON.stringify(list)!==request.snapshot)fail('批次或收藏列表变化，请重新同步')
  const i=list.findIndex(c=>c.id===request.id)
  if(i<0)fail('未找到班次')
  buttons[i].click()
  return {sent:true}
 }
 return {list,batch}
 }catch(e){return {error:e.message}}
})
