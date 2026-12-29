const {chromium}=require('playwright-core'),read=f=>require('fs').readFileSync(f,'utf8').trim(),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const main=await b.newPage({viewport:{width:1180,height:780},deviceScaleFactor:2})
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
 await fixture.evaluate(()=>document.body.insertAdjacentHTML('afterbegin','<p>选课时间：2030-02-18 09:00:00 至 2030-03-01 10:00:00</p>'))
 assert.equal((await run({op:'opening',batch:'test'})).opening,Date.parse('2030-02-18T09:00:00+08:00'))
 await fixture.evaluate(()=>document.body.insertAdjacentHTML('afterbegin','<p>选课开始时间：2030年2月19日 10:00</p>'))
 assert.equal((await run({op:'opening',batch:'test'})).opening,null)
 const {list,batch}=await run({op:'list'})
 assert.equal(list.length,2)
 const select={op:'select',id:list[0].id,batch,snapshot:JSON.stringify(list)}
 assert.ok((await run({...select,batch:'wrong'})).error)
 assert.ok((await run(select)).sent)
 assert.deepEqual((await run({op:'result'})).messages,['课容量已满'])
 await main.setContent(read('index.html').replace('/*ENGINE*/',read('engine.js')).replace('/*APP*/',[read('catalog.js'),read('catalog-ui.js'),read('dashboard.js'),read('session.js'),read('app.js')].join('\n')))
 await main.click('#tryDemo')
 await main.locator('nav').getByText('找课与选课',{exact:true}).click()
 assert.equal(await main.locator('article').count(),2)
 await main.getByLabel('结果类型').selectOption('all')
 assert.match(await main.innerText('#matches'),/收藏 · 城市观察/)
 assert.match(await main.innerText('#matches'),/已排 · 基础实验/)
 await main.getByLabel('结果类型').selectOption('unknown')
 assert.equal(await main.locator('article').count(),1)
 await main.getByLabel('结果类型').selectOption('free')
 await main.locator('article').first().getByText('模拟选课').click()
 assert.equal(await main.locator('article').count(),1)
 await main.getByText('收藏并加入志愿').click()
 assert.equal(await main.locator('article').count(),0)
 main.once('dialog',d=>d.accept())
 await main.click('#demo')
 await main.screenshot({path:'pine.png'})
 await main.getByText('我的课表',{exact:true}).click()
 await main.getByLabel('周四第3节找课').click()
 assert.equal(await main.getByLabel('节次').inputValue(),'3')
 assert.equal(await main.locator('article').count(),1)
 await main.getByLabel('学分',{exact:true}).fill('4')
 assert.equal(await main.locator('article').count(),0)
 await main.getByText('志愿管理',{exact:true}).click()
 const rows=main.locator('.group .row')
 await rows.nth(1).dragTo(rows.first())
 assert.equal(await main.evaluate(()=>p.groups[0].ids[0]),'TEST01[01]')
 await rows.nth(1).dragTo(rows.first())
 await main.getByText('保存当前分组').click()
 await main.getByText('生成方案',{exact:true}).click()
 await main.waitForSelector('.option')
 await main.screenshot({path:'.cache/planner.png'})
 main.once('dialog',d=>d.accept())
 await main.getByText('采用方案 1').click()
 await main.getByText('载入分组').click()
 assert.equal(await main.evaluate(()=>p.groups[0].ids.length),2)
 await main.locator('nav button').nth(3).click()
 main.once('dialog',d=>d.accept())
 await main.locator('.remove').first().click()
 assert.equal(await main.locator('.row').count(),3)
 assert.equal(await main.evaluate(()=>p.groups[0].ids[0]),'TEST01[01]')
 main.once('dialog',d=>d.accept())
 await main.click('#demo')
 await main.click('#start')
 await main.waitForSelector('text=演练已结束')
 assert.match(await main.innerText('#status'),/世界建筑、声音与设计/)
 await main.locator('nav button').last().click()
 for(const theme of ['blue','white','pine']){
  await main.getByLabel('主题',{exact:true}).selectOption(theme)
  assert.equal(await main.evaluate(()=>themeName),theme)
 }
 await main.click('#theme')
 await main.setViewportSize({width:850,height:640})
 for(const n of [1,2,3,0]){
  await main.locator('nav button').nth(n).click()
  assert.ok(await main.evaluate(()=>{window.scrollTo(0,300);return document.body.scrollWidth<=innerWidth&&document.querySelector('header').getBoundingClientRect().top===0&&document.querySelector('header #sync').offsetWidth>0}))
 }
 await main.screenshot({path:'dark.png'})
 await main.getByText('志愿管理',{exact:true}).click()
 assert.ok(await main.evaluate(()=>document.body.scrollWidth<=innerWidth))
 await main.screenshot({path:'.cache/narrow.png'})
 await main.locator('nav button').first().click()
 await main.evaluate(()=>{let d=new Date(Date.now()+4000);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());document.querySelector('#at').value=d.toISOString().slice(0,19)})
 await main.click('#start')
 await main.waitForSelector('text=距离开始')
 await main.click('#stop')
 await main.waitForSelector('text=已停止后续操作')
 const clicks=[]
 let refreshes=0
 await main.exposeFunction('simulate',async(op,args)=>{
  if(op==='session')return {active:true,batch}
  if(op==='refreshTable'){
   refreshes++
   fixed.push({name:'同步新增课程',time:'1-8周 星期五 3-4节'})
   return {ok:true}
  }
  if(op==='table')return {fixed,term:'test'}
  if(op==='load')return {plan:null}
  if(op==='select')clicks.push(args.id)
  const res=await run({op,...args})
  if(op==='result')await fixture.evaluate(()=>document.querySelectorAll('.el-message').forEach(e=>e.innerText=''))
  return res
 })
 await fixture.reload()
 await main.evaluate(()=>{rpc=window.simulate;document.querySelector('#at').value=''})
 let dialogs=0
 main.on('dialog',d=>{dialogs++;return d.accept()})
 await main.click('#login')
 await main.evaluate(()=>openWorkspace())
 await main.locator('nav button').first().click()
 await main.click('#sync')
 await main.waitForSelector('text=已读取当前列表')
 await main.click('#start')
 await main.waitForSelector('text=本轮已结束')
 assert.deepEqual(clicks,list.map(c=>c.id))
 assert.match(await main.innerText('#status'),/新选中 1 门 练习2/)
 await fixture.setContent(`<ul><li class="el-menu-item is-active">通识教育核心课</li><li class="el-menu-item">收藏课程</li></ul>
 <input placeholder="请输入关键词"><button onclick="show(1)">搜索</button>
 <table><thead><tr><th>课程号</th><th>课程名称</th><th>上课教师</th><th>上课时间地点</th><th>课容量</th><th>已选人数</th><th>校公选课类别</th><th>学分</th><th>操作</th></tr></thead><tbody></tbody></table>
 <div class="el-pagination"><ul class="el-pager"><li class="active">1</li></ul><button class="btn-next" onclick="show(2)">下一页</button></div><div id="toast"></div>
 <script>
 let fav='<tr><td>FA[01]<br>示范</td><td>教师</td><td>1-10周 星期三 1-2节</td><td>2</td><td><a>选课</a> 取消收藏</td></tr>'
 const tbody=document.querySelector('tbody')
 function show(n){
 document.querySelector('.el-pager li').innerText=n
 document.querySelector('.btn-next').disabled=n===2
 tbody.innerHTML='<tr><td>X'+n+' [01]<br>课程详情<br>教学班详情</td><td>绘画'+n+'</td><td>教师</td><td>2-8周 星期'+(n===1?'三':'四')+' 第1节-第2节</td><td>100</td><td>0</td><td>美育</td><td>2</td><td><button onclick="success()">选择</button><button onclick="star()" title="收藏"></button></td></tr>'
 }
 function star(){
  document.querySelector('#toast').innerHTML='<div role="dialog"><div class="el-message-box"><div class="el-message-box__content"><div class="el-message-box__message">确认收藏该课程吗？</div><div style="display:none"><input></div></div><button>取消</button><button onclick="saveStar()">确 定</button></div></div>'
 }
 function saveStar(){
  document.querySelector('#toast').innerHTML='<div class="el-message">收藏成功</div>'
  fav+='<tr><td>X2[01]<br>绘画2</td><td>教师</td><td>2-8周 星期四 第1节-第2节</td><td>2</td><td><a>选课</a> 取消收藏</td></tr>'
 }
 function success(){document.querySelector('#toast').innerHTML='<div class="el-message">选课成功</div>'}
 const tabs=document.querySelectorAll('.el-menu-item')
 tabs.forEach((e,i)=>e.onclick=()=>{tabs.forEach(x=>x.classList.remove('is-active'));e.classList.add('is-active');document.querySelector('.el-pagination').hidden=!!i;if(i)tbody.innerHTML=fav;else show(1)})
 show(1)
 </script>`)
 const firstPage=await run({op:'catalogRead',batch,section:'通识教育核心课'})
 assert.equal(firstPage.rows[0].name,'绘画1')
 assert.equal(firstPage.rows[0].remaining,100)
 assert.ok(firstPage.rows[0].canSave&&firstPage.more)
 await fixture.getByText('收藏课程').click()
 await main.locator('nav button').first().click()
 await main.click('#sync')
 await main.locator('nav').getByText('找课与选课',{exact:true}).click()
 await main.getByText('查询并筛选',{exact:true}).click()
 await main.waitForSelector('text=已读取 通识教育核心课',{timeout:10000})
 assert.equal(await main.locator('article').count(),1)
 assert.match(await main.innerText('#matches'),/绘画2/)
 await main.getByText('直接选课',{exact:true}).click()
 await main.waitForSelector('text=绘画2 已选中',{timeout:12000})
 await main.locator('nav button').first().click()
 await main.click('#sync')
 await main.locator('nav').getByText('找课与选课',{exact:true}).click()
 await main.getByText('查询并筛选',{exact:true}).click()
 await main.waitForSelector('text=已读取 通识教育核心课',{timeout:10000})
 const before=dialogs
 await main.waitForFunction(()=>!busy&&!document.querySelector('#view').inert)
 await main.getByLabel('查找班次').fill('绘画')
 assert.equal(await main.evaluate(()=>cat.key),'绘画')
 await main.evaluate(()=>p.groups[0].mode='ask')
 await fixture.evaluate(()=>{
  const original=star
  star=()=>setTimeout(original,1800)
  const open=document.querySelectorAll('.el-menu-item')[1]
  const refresh=open.onclick
  open.onclick=()=>{refresh();tbody.lastElementChild.remove();setTimeout(refresh,950)}
 })
 await main.getByText('收藏并加入志愿').click()
 await main.waitForSelector('text=已收藏 绘画2',{timeout:12000})
 assert.equal(refreshes,1)
 assert.match(await main.innerText('#favoritePopup'),/收藏成功，课表和收藏已同步/)
 assert.match(await main.innerText('#favoritePopup'),/绘画2 · 已加入第 2 组/)
 assert.equal(await main.getByLabel('查找班次').inputValue(),'绘画')
 assert.deepEqual(await main.evaluate(()=>[p.fixed.at(-1).name,p.groups[0].mode,p.list.length]),['同步新增课程','ask',2])
 await main.locator('#favoritePopup').screenshot({path:'favorite.png'})
 await main.getByLabel('关闭收藏提示').click()
 assert.ok(await main.isHidden('#favoritePopup'))
 assert.equal(dialogs,before)
 await main.locator('nav').getByText('志愿管理',{exact:true}).click()
 assert.equal(await main.locator('.group').count(),2)
 await fixture.evaluate(()=>star())
 await fixture.waitForSelector('.el-message-box')
 assert.ok((await run({op:'confirmFavorite',batch:'other'})).error)
 await fixture.evaluate(()=>document.querySelector('.el-message-box input').parentElement.style.display='block')
 assert.ok((await run({op:'confirmFavorite',batch})).error)
 await fixture.evaluate(()=>{document.querySelector('.el-message-box input').remove();document.querySelector('.el-message-box__message').innerText='确认选课吗？'})
 assert.ok((await run({op:'confirmFavorite',batch})).error)
 await main.locator('nav button').first().click()
 await main.click('#sync')
 await main.waitForSelector('button:text("查看官网提示")')
 assert.equal(await main.locator('.plan').count(),2)
 assert.ok(await main.isDisabled('#start'))
 await fixture.setContent('<li class="el-menu-item is-active">收藏课程</li><table><tr><td>X[01]<br>课程甲</td><td>教师</td><td>1-8周 星期一 1-2节</td><td>2</td><td><button onclick="this.closest(\'tr\').remove();document.querySelector(\'div\').hidden=false">取消收藏</button></td></tr></table><div hidden class="el-table__empty-text">暂无数据</div>')
 await fixture.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<div role="tabpanel"><div class="el-pagination"><ul class="el-pager"><li class="active">2</li></ul><button class="btn-next">下一页</button></div></div>'))
 assert.equal((await run({op:'list'})).more,false)
 const removal={op:'removeFavorite',batch,id:'X[01]',snapshot:JSON.stringify((await run({op:'list'})).list)}
 assert.ok((await run({...removal,id:'wrong'})).error)
 assert.ok((await run(removal)).sent)
 assert.deepEqual((await run({op:'list'})).list,[])
 await fixture.setContent('<li class="el-menu-item is-active">推荐课程</li><table><tr><td>XX<br>课程详情</td><td>写作</td><td>2</td><td></td><td></td><td></td><td>2</td><td><div class="el-table__expand-icon el-table__expand-icon--expanded"></div></td></tr><tr><td colspan="8">'+[1,2].map(n=>'[0'+n+' ]教师'+n+'<br>1-16周 星期二 1-2节<br>课容量: 10人<br><button>选择</button><button title="收藏"></button><br>').join('')+'</td></tr></table>')
 const nested=await run({op:'catalogRead',batch,section:'推荐课程'})
 assert.deepEqual(nested.rows.map(x=>x.id),['XX[01]','XX[02]'])
 assert.ok(nested.rows[1].canSelect)
 await fixture.setContent('<li class="el-menu-item is-active">全校课程查询</li><table><thead><tr><th>操作</th><th>课程号</th><th>课程名称</th><th>课序号</th><th>上课时间地点</th><th>学分</th><th>上课教师</th></tr></thead><tbody><tr><td><button>检查</button></td><td>ABC</td><td>阅读</td><td>03</td><td>1-2周 星期二 1-2节</td><td>2</td><td>示范</td></tr></tbody></table>')
 const globalRows=await run({op:'catalogRead',batch,section:'全校课程查询'})
 assert.equal(globalRows.rows[0].id,'ABC[03]')
 assert.equal(globalRows.rows[0].canSelect,false)
 await fixture.setContent(`<li class="el-menu-item is-active">收藏课程</li><table><tr><td id="code">X[01]<br>甲</td><td>教师</td><td>1-8周 星期一 1-2节</td><td>2</td><td><button onclick="window.removed=document.querySelector('#code').innerText">取消收藏</button></td></tr></table>
 <div class="el-pagination"><ul class="el-pager"><li class="active" onclick="turn(1)">1</li><li onclick="turn(2)">2</li></ul><button class="btn-next">下一页</button></div>
 <script>function turn(n){document.querySelectorAll('ul li').forEach((el,i)=>el.classList.toggle('active',n===i+1));document.querySelector('.btn-next').disabled=n===2;setTimeout(()=>document.querySelector('#code').innerHTML=n===1?'X[01]<br>甲':'Y[01]<br>乙',350)}</script>`)
 assert.deepEqual(await main.evaluate(async()=>{cancel=false;p=await read();return p.list.map(c=>c.id)}),['X[01]','Y[01]'])
 await main.evaluate(()=>favoriteAction('removeFavorite','X[01]'))
 assert.match(await fixture.evaluate(()=>window.removed),/^X/)
 const auth=await b.newPage()
 await auth.addInitScript(()=>{
  window.calls=[]
  window.chrome.webview=new EventTarget()
  window.chrome.webview.postMessage=({op,key,plan})=>{
   window.calls.push(op)
   if(op==='save')localStorage.setItem('plan',JSON.stringify(plan))
   if(op==='select'){window.chosen=true;window.resultPending=true}
   const data=window.serviceBusy&&op==='catalogOpen'?{error:'官网提示：选课服务正忙，请稍后再试！'}:{load:{plan:JSON.parse(localStorage.getItem('plan'))},result:{messages:window.resultPending?['选课成功']:[]},startup:{saved:true},opening:{batch:'example',opening:Date.parse('2035-03-01T09:30:00+08:00')},session:{active:!window.expired,batch:'example'},table:{fixed:[{name:'实验',time:'1-3周 星期四 1-2节'}],term:'模拟学期'},list:{batch:'example',list:[{id:'EX[01]',name:'选修',credit:'2',time:'1-3周 星期一 1-2节'}]}}[op]||{}
   if(op==='result')window.resultPending=false
   if(op==='table'&&window.chosen)data.fixed.push({name:'选修',time:'1-3周 星期一 1-2节'})
   setTimeout(()=>window.chrome.webview.dispatchEvent(new MessageEvent('message',{data:{key,data}})),0)
  }
 })
 await auth.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:read('index.html').replace('/*ENGINE*/',read('engine.js')).replace('/*SMOKE*/ /*APP*/',['catalog.js','catalog-ui.js','dashboard.js','session.js','app.js'].map(read).join('\n'))}))
 await auth.goto('https://example.invalid/')
 await auth.waitForSelector('#resumeBatch')
 assert.ok(await auth.isHidden('main'))
 assert.deepEqual(await auth.evaluate(()=>window.calls),['startup'])
 await auth.click('#signIn',{timeout:3000})
 const signal=event=>auth.evaluate(event=>window.chrome.webview.dispatchEvent(new MessageEvent('message',{data:{event}})),event)
 await signal('ready')
 await auth.waitForSelector('.plan',{timeout:4000})
 assert.deepEqual(await auth.evaluate(()=>window.calls),['startup','login','session','refreshTable','catalogOpen','table','list','load'])
 await auth.locator('.plan input').uncheck()
 await auth.waitForFunction(()=>window.calls.includes('save'))
 await auth.locator('.plan input').check()
 await auth.check('#schedule')
 await auth.waitForFunction(()=>!!document.querySelector('#at').value)
 assert.equal(await auth.evaluate(()=>new Date(document.querySelector('#at').value).getTime()),Date.parse('2035-03-01T09:30:00+08:00'))
 await auth.fill('#at','2035-03-02T10:00')
 await auth.locator('nav button').nth(3).click()
 await auth.click('#sync')
 await auth.waitForFunction(()=>!document.querySelector('#sync').disabled)
 assert.equal(await auth.innerText('#title'),'收藏课程')
 assert.match(await auth.inputValue('#at'),/^2035-03-02T10:00/)
 await auth.locator('nav button').nth(4).click()
 await auth.getByLabel('组名').first().fill('模拟分组')
 await auth.reload()
 await auth.click('#resumeBatch')
 await signal('ready')
 await auth.waitForSelector('.plan',{timeout:4000})
 assert.ok(!(await auth.evaluate(()=>window.calls)).includes('login'))
 assert.match(await auth.innerText('.plan'),/模拟分组/)
 auth.once('dialog',d=>d.accept())
 await auth.click('#start')
 await auth.waitForSelector('text=本轮已结束',{timeout:6000})
 assert.equal(await auth.evaluate(()=>window.calls.filter(x=>x==='select').length),1)
 assert.equal(await auth.evaluate(()=>p.fixed.length),2)
 assert.equal(await auth.evaluate(()=>p.stale),undefined)
 await auth.evaluate(()=>window.expired=true)
 await signal('returned')
 await auth.waitForSelector('#signIn',{timeout:2000})
 assert.ok(await auth.isHidden('main'))
 await auth.evaluate(()=>{window.expired=false;window.serviceBusy=true})
 await auth.click('#resumeBatch')
 await signal('ready')
 await auth.waitForSelector('text=同步未完成')
 assert.ok(await auth.isHidden('main'))
 assert.ok(await auth.isEnabled('#signIn'))
 await auth.screenshot({path:'.cache/login.png'})

 console.log('OK')
 }finally{await b.close()}
})()
