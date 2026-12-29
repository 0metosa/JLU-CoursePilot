const {chromium}=require('playwright-core'),read=f=>require('fs').readFileSync(f,'utf8').trim(),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const main=await b.newPage({viewport:{width:1180,height:780}})
 main.setDefaultTimeout(5000)
 main.on('pageerror',e=>{throw e})
 const fixture=await b.newPage()
 const fake='https://icourses.jlu.edu.cn/xsxk/'
 await fixture.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:r.request().url().includes('curriculum')?
 '<h2>2030-2031学年第1学期</h2><table><tr><td>节次</td><td>星期一</td><td>星期二</td></tr><tr><td>第一节</td><td></td><td>示范课-01<br>1-12周 1-2节<br>地点</td></tr></table>':
 '<table>'+[1,2].map(i=>'<tr><td>TEST[0'+i+' ]<br>练习'+i+'</td><td>教师</td><td>1-12周 星期三 第1节-第2节</td><td>2</td><td><a onclick="document.querySelector(\'div\').innerText=\''+(i===1?'课容量已满':'选课成功')+'\'">选课</a> 取消收藏</td></tr>').join('')+'</table><div class="el-message" style="display:inline"></div>'}))
 const run=req=>fixture.evaluate(read('bridge.js')+'('+JSON.stringify(req)+')')
 await fixture.goto(fake+'web/curriculum')
 const {fixed}=await run({op:'table'})
 assert.equal(fixed[0].time.includes('星期二'),true)
 await fixture.goto(fake+'elective/grablessons?batchId=test')
 const {list,batch}=await run({op:'list'})
 assert.equal(list.length,2)
 const select={op:'select',id:list[0].id,batch,snapshot:JSON.stringify(list)}
 assert.ok((await run({...select,batch:'wrong'})).error)
 assert.ok((await run(select)).sent)
 assert.deepEqual((await run({op:'result'})).messages,['课容量已满'])
 await main.setContent(read('index.html').replace('/*ENGINE*/',read('engine.js')).replace('/*APP*/',read('app.js')))
 await main.click('#demo')
 await main.screenshot({path:'pine.png'})
 await main.click('#start')
 await main.waitForSelector('text=演练已结束')
 assert.match(await main.innerText('#status'),/世界建筑、声音与设计/)
 await main.click('#theme')
 await main.setViewportSize({width:850,height:640})
 for(const n of [1,2,3,0]){
  await main.locator('nav button').nth(n).click()
  assert.ok(await main.evaluate(()=>document.body.scrollWidth<=innerWidth))
 }
 await main.screenshot({path:'dark.png'})
 await main.evaluate(()=>{let d=new Date(Date.now()+4000);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());document.querySelector('#at').value=d.toISOString().slice(0,19)})
 await main.click('#start')
 await main.waitForSelector('text=距离开始')
 await main.click('#stop')
 await main.waitForSelector('text=已停止后续操作')
 const clicks=[]
 await main.exposeFunction('simulate',async(op,args)=>{
  if(op==='table')return {fixed,term:'test'}
  if(op==='load')return {plan:null}
  if(op==='select')clicks.push(args.id)
  const res=await run({op,...args})
  if(op==='result')await fixture.evaluate(()=>document.querySelector('div').innerText='')
  return res
 })
 await fixture.reload()
 await main.evaluate(()=>{rpc=window.simulate;document.querySelector('#at').value=''})
 main.on('dialog',d=>d.accept())
 await main.click('#sync')
 await main.waitForSelector('text=已读取当前列表')
 await main.click('#start')
 await main.waitForSelector('text=本轮已结束')
 assert.deepEqual(clicks,list.map(c=>c.id))
 assert.match(await main.innerText('#status'),/新选中 1 门 练习2/)
 console.log('OK')
 }finally{await b.close()}
})()
