let connected=false
async function openSchool(){
 if(busy)return
 try{await rpc(connected?'account':'login')}catch(e){note(e.message)}
}
async function syncSchool(expectedId){
 if(!host&&!expectedId)return read()
 const session=await rpc('session')
 if(!session.active){connected=false;throw Error('请登录学校账号并选择批次')}
 if(expectedId&&p.batch!==session.batch)throw Error('选课批次已变化')
 if(p&&p.batch!==session.batch)p=null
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
   if(expectedId&&!next.list.some(c=>c.id===expectedId))throw Error('收藏列表尚未更新')
   return next
  }catch(e){last=e;await wait(400)}
 }
 throw last
}
function setupLogin(){
 $('login').onclick=()=>{
  if(p?.demo){p=null;note('');go(5);return}
  openSchool()
 }
 $('schedule').onchange=()=>{
  $('at').hidden=!$('schedule').checked
  if($('at').hidden)$('at').value=''
  draw()
 }
 host?.addEventListener('message',async e=>{
  if(e.data.event==='returned'&&!busy&&!p?.demo){
   let session
   try{session=await rpc('session')}catch{}
   connected=!!session?.active
   if(!connected||p&&p.batch!==session.batch){
    p=null;go(5);note(connected?'批次已变更，请同步课程。':'请从右上角登录并选择批次。')
  }else if(!p||p.stale)$('sync').click()
   else draw()
  }
  if(e.data.event==='ready'&&!busy&&!p?.demo){
   connected=true
   if(!p)$('sync').click()
  }
 })
 if(host&&!window.smokeTest)rpc('resume').catch(e=>note(e.message))
}
