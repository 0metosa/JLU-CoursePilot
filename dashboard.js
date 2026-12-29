const routes=[
 [5,'控制台','M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
 [3,'我的课表','M4 5h16v16H4z M8 3v4m8-4v4M4 10h16M9 14h1m4 0h1m-6 3h1'],
 [4,'找课与选课','M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0M16 16l6 6'],
 [1,'收藏课程','M12 2l3 6.5 7 1-5 5 1.2 7-6.2-3.4-6.2 3.4 1.2-7-5-5 7-1z'],
 [0,'志愿管理','M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1'],
 [2,'冲突检测','M12 3 2 21h20ZM12 9v5m0 3v.1'],
 [6,'运行日志','M3 12a9 9 0 1 0 3-7L3 8m0-5v5h5m4-1v6l3 2'],
 [7,'设置','M4 6h7m4 0h5M4 12h2m4 0h10M4 18h10m4 0h2M11 4h4v4h-4zM6 10h4v4H6zM14 16h4v4h-4z']
]
const icon=d=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>'
function go(n){$('favoritePopup').hidden=true;page=n;draw();window.scrollTo(0,0)}
function chromeUI(){
 $('controls').append($('theme'))
 $('nav').innerHTML=routes.map(([i,t,d])=>'<button '+(page===i?'class="active" aria-current="page"':'')+' onclick="go('+i+')">'+icon(d)+t+'</button>').join('')
 $('title').textContent=routes.find(x=>x[0]===page)[1]
 $('stats').textContent=p?.term||'吉林大学'
 $('login').textContent=p?.demo?'退出演练':connected?'已登录 · 账号':'登录吉大'
 $('login').className=(connected&&!p?.demo?'pill plain':'')
 $('login').disabled=busy
 $('log').hidden=page!==6
 $('running').hidden=!busy
 document.querySelector('footer').hidden=page!==5||!p
 $('schedule').disabled=busy
 $('timing').hidden=!$('schedule').checked
 $('detect').disabled=busy||!!p?.demo
}
function dashboard(){
 const groups=p?.groups||[],active=groups.filter(g=>g.on)
 const picks=active.map(g=>course(g.ids[0]))
 const credits=picks.reduce((v,c)=>v+parseFloat(c.credit),0)
 const issues=picks.filter((c,i)=>fixedHits(c).length||picks.slice(0,i).some(x=>overlap(x,c))).length
 $('checks').innerHTML=!p?'':issues?'<button class="plain warn" onclick="go(2)">首选存在时间冲突，查看明细 →</button>':'<strong>✓　首选时间无冲突</strong>'
 const metrics=[['收藏班次',p?.list.length,3],['目标课程',active.length,4],['预计学分',Number.isFinite(credits)?+credits.toFixed(2):'—',1]]
 return '<div class="metrics">'+metrics.map(([title,n,i])=>'<div class="metric"><span class="tile">'+icon(routes[i][2])+'</span><div>'+title+'<b>'+(p?n:'—')+'</b></div></div>').join('')+'</div>'+
 '<div class="sheet"><div class="line"><h2>选课计划</h2></div>'+
 (!p?'<div class="welcome"><h2>'+(connected?'同步本学期课程':'登录后查看选课计划')+'</h2><p>'+(connected?'自动读取已排课表和收藏班次。':'使用学校账号登录并选择批次，课表与收藏会自动同步。')+'</p><button class="primary" onclick="'+(connected?"$('sync').click()":"$('login').click()")+'">'+(connected?'同步我的课程':'登录吉林大学')+'</button></div>':
 !groups.length?'<div class="welcome"><h2>还没有收藏课程</h2><p>收藏班次后即可安排志愿。</p><button class="primary" onclick="go(4)">去找课</button></div>':
 groups.map((g,i)=>{
 const c=course(g.ids[0]),selected=g.ids.some(id=>p.fixed.some(x=>x.id===id||x.name===course(id).name))
 const status=!g.on?'已跳过':selected?'已在课表':fixedHits(c).length||picks.some(x=>x!==c&&overlap(c,x))?'有冲突':'待执行'
 return `<div class="plan"><label><input type="checkbox" ${g.on?'checked':''} onchange="p.groups[${i}].on=this.checked;draw()"><span>${esc(g.name||c.name)}</span></label><small>${g.ids.length} 个志愿</small><span class="pill ${status==='有冲突'?'warn':status==='已跳过'?'subdued':''}">${status}</span><button class="plain" aria-label="编辑第${i+1}组" onclick="go(0);document.querySelectorAll('.group')[${i}].scrollIntoView()">›</button></div>`
 }).join('')+'<div class="line" style="border-top:1px solid var(--line);padding:10px 0"><small>按各组首选估算学分</small><button class="push plain" onclick="go(0)">调整志愿顺序 →</button></div>')+'</div>'
}
function settings(){
 return '<div class="sheet"><div class="line"><h2>外观</h2><select aria-label="主题" onchange="setTheme(this.value,true)">'+options([['pine','松绿'],['dark','深色'],['blue','校园蓝'],['white','简白']],themeName)+'</select><div class="push" id="themeSlot"></div></div><div class="line"><h2>版本 1.0.0-rc.1</h2><button class="push" onclick="checkUpdate()">检查更新</button><button onclick="rpc(\'releases\').catch(e=>note(e.message))">打开发布页</button></div><div class="line"><h2>学校账号</h2><button class="push" onclick="openSchool()">查看登录与批次</button><button onclick="rpc(\'showTable\').catch(e=>note(e.message))">查看官网课表</button></div><p class="sub" style="padding-bottom:20px">在登录面板勾选「允许提示保存账号和密码」，登录后按提示保存。关闭提示不会删除已保存的密码。学校会话有效时自动复用。切换账号请先在学校页面退出，再重新登录。</p><div class="line"><h2>本机数据</h2><button class="push warn" onclick="forgetLocal()">清除登录与本机计划</button></div></div>'
}
