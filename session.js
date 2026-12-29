let connected=false
function showEntry(message=''){
 connected=false
 p=null
 clearTiming(true)
 $('entryError').textContent=message
 $('entry').hidden=false
 document.querySelector('main').hidden=true
 document.querySelector('aside').hidden=true
 $('favoritePopup').hidden=true
 note('')
 window.scrollTo(0,0)
}
function openWorkspace(){
 $('entry').hidden=true
 document.querySelector('main').hidden=false
 document.querySelector('aside').hidden=false
}
async function openSchool(){
 if(busy)return
 try{await rpc(connected?'account':'login')}catch(e){note(e.message)}
}
async function syncSchool(expectedId,remove=false){
 if(!host&&!expectedId)return read()
 const session=await rpc('session')
 if(!session.active){connected=false;throw Error('请登录学校账号并选择批次')}
 if(expectedId&&p.batch!==session.batch)throw Error('选课批次已变化')
 if(p&&p.batch!==session.batch)throw Error('选课批次已变化，请从账号入口重新选择批次')
 connected=true
 await rpc('refreshTable')
 await rpc('catalogOpen',{batch:session.batch,section:'收藏课程'})
 await wait(850)
 let last
 for(let i=0;i<18;i++){
  if(cancel)throw Error('同步已停止')
  try{
   const next=await read()
   if(expectedId&&(next.batch!==p.batch||next.term!==p.term))throw Error('学期或批次已变化')
   if(expectedId&&next.list.some(c=>c.id===expectedId)===remove)throw Error('收藏列表尚未更新')
   return next
  }catch(e){last=e;await wait(400)}
 }
 throw last
}
function setupLogin(){
 async function startLogin(op){
  $('entryError').textContent=''
  try{await rpc(op)}catch(e){$('entryError').textContent=e.message}
 }
 $('signIn').onclick=()=>startLogin('login')
 $('resumeBatch').onclick=()=>startLogin('resume')
 $('tryDemo').onclick=()=>$('demo').click()
 $('login').onclick=()=>{
  if(p?.demo){showEntry();return}
  openSchool()
 }
 $('schedule').onchange=()=>{
  clearTiming()
  if($('schedule').checked)detectOpening()
  draw()
 }
 $('detect').onclick=()=>detectOpening(true)
 host?.addEventListener('message',async e=>{
  if(e.data.event==='returned'&&!busy&&!p?.demo){
   if(!$('entry').hidden)return
   let session
   try{session=await rpc('session')}catch{}
   connected=!!session?.active
   if(!connected)return showEntry('请重新登录并选择选课批次。')
   if(p&&p.batch!==session.batch){
    clearTiming(true);p=null;go(5);note(connected?'批次已变更，请同步课程。':'请从右上角登录并选择批次。')
  }else if(!p||p.stale)$('sync').click()
   else draw()
  }
  if(e.data.event==='ready'&&!busy&&!p?.demo){
   $('resumeBatch').hidden=false
   connected=true
   page=5
   $('sync').click()
  }
 })
 if(host&&!window.smokeTest)rpc('startup').then(d=>{$('resumeBatch').hidden=!d.saved;setTheme(d.theme)}).catch(e=>$('entryError').textContent=e.message)
}

let timeRequest=0
function clearTiming(disable=false){
 timeRequest++
 if(disable)$('schedule').checked=false
 $('at').value=''
 $('timeHint').textContent=''
}
async function detectOpening(replace=false){
 const ticket=++timeRequest,plan=p
 const hint=$('timeHint')
 if(!plan||plan.demo){hint.textContent='演练请手动填写本机时间';return}
 hint.textContent='正在读取当前批次…'
 try{
  const {opening,batch}=await rpc('opening',{batch:plan.batch})
  if(ticket!==timeRequest||plan.batch!==p?.batch||!$('schedule').checked)return
  if(batch!==plan.batch||!opening)throw Error('未识别到唯一开始时间')
  if(opening<=Date.now())throw Error('该批次开始时间已过')
  const local=new Date(opening)
  const value=new Date(opening-local.getTimezoneOffset()*60000).toISOString().slice(0,19)
  if(new Date(value).getTime()!==opening)throw Error('时区转换存在歧义')
  if(replace||!$('at').value)$('at').value=value
  hint.textContent='当前批次 · 已换算为本机时间，请核对'
  draw()
 }catch(e){
  if(ticket===timeRequest)hint.textContent=e.message+'，请手动核对本机时间'
 }
}
