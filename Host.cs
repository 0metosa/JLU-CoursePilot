using System;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using System.Reflection;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
[assembly:System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]
[assembly:AssemblyFileVersion("1.0.0.0")]
[assembly:AssemblyInformationalVersion("1.0.0-rc.1")]
class Pilot:Form{
 [System.Runtime.InteropServices.DllImport("user32.dll")] static extern IntPtr GetThreadDpiAwarenessContext();
 [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool AreDpiAwarenessContextsEqual(IntPtr left, IntPtr right);
 readonly WebView2 ui=new WebView2(),site=new WebView2(),table=new WebView2();
 readonly JavaScriptSerializer json=new JavaScriptSerializer();
 readonly string root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"JLU.CoursePilot");
 static string Read(string file){using(var s=new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream(file)))return s.ReadToEnd();}
 string bridge=Read("bridge");
 string origin="https://icourses.jlu.edu.cn/xsxk/";
 bool online=false;
 Pilot(){
  Text="CoursePilot   /   吉大选课助手";Width=1280;Height=860;MinimumSize=new Size(850,630);
  StartPosition=FormStartPosition.CenterScreen;
  SuspendLayout();
  AutoScaleDimensions=new SizeF(96,96);
  AutoScaleMode=AutoScaleMode.Dpi;
  var pages=new Panel{Dock=DockStyle.Fill};
  Controls.Add(pages);
  ui.Dock=DockStyle.Fill;pages.Controls.Add(ui);
  var overlay=new Panel{BackColor=Color.FromArgb(16,60,50),Padding=new Padding(2),Visible=false};
  pages.Controls.Add(overlay);
  var body=new Panel{Dock=DockStyle.Fill};
  overlay.Controls.Add(body);
  foreach(var v in new[]{site,table}){v.Dock=DockStyle.Fill;body.Controls.Add(v);}
  Action layoutPanel=()=>{
   int top=(int)Math.Round(73*ui.DeviceDpi/96.0);
   int margin=Math.Max(8,pages.Width/40);
   overlay.SetBounds(margin,top+8,pages.Width-2*margin,Math.Max(1,pages.Height-top-16));
  };
  pages.Resize+=(s,e)=>layoutPanel();
  var bar=new FlowLayoutPanel{Dock=DockStyle.Top,AutoSize=true,AutoSizeMode=AutoSizeMode.GrowAndShrink,BackColor=Color.FromArgb(16,60,50),Padding=new Padding(8,4,0,4)};
  overlay.Controls.Add(bar);bar.SendToBack();
  bar.Visible=false;
  Action back=()=>{overlay.Visible=false;ui.Enabled=true;ui.BringToFront();bar.Visible=false;ui.Focus();};
  Action<WebView2> show=v=>{layoutPanel();overlay.Visible=true;overlay.BringToFront();ui.Enabled=false;bar.Visible=true;v.BringToFront();v.Focus();};
  foreach(var label in new[]{"返回助手","登录与批次","我的课表","刷新当前官网页"}){
   var b=new Button{Text=label,AutoSize=true,AutoSizeMode=AutoSizeMode.GrowAndShrink,Padding=new Padding(6,2,6,2),FlatStyle=FlatStyle.Flat,ForeColor=Color.White,Font=new Font("Microsoft YaHei UI",10)};
   b.FlatAppearance.BorderSize=0;bar.Controls.Add(b);
   b.Click+=delegate{
    if(label=="返回助手"){back();return;}
    if(!online)return;
    if(label.StartsWith("刷新")){if(body.Controls.GetChildIndex(site)==0)site.Reload();else if(body.Controls.GetChildIndex(table)==0)table.Reload();return;}
    var target=label.EndsWith("课表")?table:site;
    if(target==site||target.Source==null||target.Source.ToString()=="about:blank")target.Source=new Uri(origin+(target==table?"web/curriculum":"profile/index.html"));
    show(target);
   };
  }
  var remember=new CheckBox{Text="允许提示保存账号和密码",AutoSize=true,ForeColor=Color.White,Font=new Font("Microsoft YaHei UI",10),Margin=new Padding(8,9,4,3)};
  bar.Controls.Add(remember);
  ResumeLayout(true);
  Shown+=async delegate{
   try{
    var env=await CoreWebView2Environment.CreateAsync(null,root);
    foreach(var v in new[]{ui,site,table}){
     await v.EnsureCoreWebView2Async(env);
     v.CoreWebView2.Settings.IsPasswordAutosaveEnabled=File.Exists(Path.Combine(root,"remember.enabled"));
     v.CoreWebView2.Settings.IsWebMessageEnabled=v==ui;
    }
    remember.Checked=site.CoreWebView2.Settings.IsPasswordAutosaveEnabled;
    remember.CheckedChanged+=delegate{
     var path=Path.Combine(root,"remember.enabled");
     if(remember.Checked)File.WriteAllText(path,"yes");else File.Delete(path);
     site.CoreWebView2.Settings.IsPasswordAutosaveEnabled=remember.Checked;
    };
    foreach(var web in new[]{site,table})web.CoreWebView2.NewWindowRequested+=(s,e)=>{
     e.Handled=true;
     Uri u;
     if(Uri.TryCreate(e.Uri,UriKind.Absolute,out u)&&u.Scheme=="https"&&u.Host.EndsWith(".jlu.edu.cn")){
      e.Handled=true;(u.AbsolutePath.EndsWith("/curriculum")?table:site).Source=u;
     }
    };
    ui.CoreWebView2.NavigationStarting+=(s,e)=>{if(e.Uri!="about:blank"&&!e.Uri.StartsWith("data:text/html"))e.Cancel=true;};
    ui.CoreWebView2.NewWindowRequested+=(s,e)=>{e.Handled=true;};
    string last=Path.Combine(root,"batch.txt");
    Func<string> savedBatch=()=>{
     var id=File.Exists(last)?File.ReadAllText(last):"";
     return System.Text.RegularExpressions.Regex.IsMatch(id,@"^[a-zA-Z0-9_-]+$")?id:"";
    };
    bool signing=false,checking=false;
    var timer=new Timer{Interval=850};
    FormClosed+=(s,e)=>timer.Dispose();
    timer.Tick+=async(s,e)=>{
     if(checking||!signing||site.Source==null)return;
     checking=true;
     try{
      var address=site.Source;
      if(address.GetLeftPart(UriPartial.Authority)!="https://icourses.jlu.edu.cn"||address.AbsolutePath!="/xsxk/elective/grablessons")return;
      var id=System.Text.RegularExpressions.Regex.Match(address.Query,@"[?&]batchId=([a-zA-Z0-9_-]+)(&|$)");
      if(!id.Success||await site.ExecuteScriptAsync("document.body.innerText.includes('收藏课程') && document.body.innerText.includes('退出')")!="true")return;
      if(!signing||site.Source!=address)return;
      var failed=await site.ExecuteScriptAsync("document.querySelectorAll('.el-message--error,.el-message--warning,.el-notification--error').length>0 || document.body.innerText.includes('选课服务正忙')");
      if(!signing||site.Source!=address||failed!="false")return;
      signing=false;timer.Stop();
      File.WriteAllText(last,id.Groups[1].Value);
      back();
      ui.CoreWebView2.PostWebMessageAsJson("{\"event\":\"ready\"}");
     }catch(Exception){timer.Stop();signing=false;}
     finally{checking=false;}
    };
    bar.Controls[0].Click+=(s,e)=>{
     timer.Stop();signing=false;
     ui.CoreWebView2.PostWebMessageAsJson("{\"event\":\"returned\"}");
    };
    ui.CoreWebView2.WebMessageReceived+=async(s,e)=>{
     var req=json.Deserialize<System.Collections.Generic.Dictionary<string,object>>(e.WebMessageAsJson);
     try{
      var op=(string)req["op"];
      if(op=="forget"){
       signing=false;timer.Stop();
       site.Source=new Uri("about:blank");table.Source=new Uri("about:blank");
       await site.CoreWebView2.Profile.ClearBrowsingDataAsync(CoreWebView2BrowsingDataKinds.AllProfile);
       remember.Checked=false;
       foreach(var file in new[]{"plan.json","batch.txt","theme.txt","remember.enabled"})File.Delete(Path.Combine(root,file));
       ui.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {key=req["key"],data=new {ok=true}}));
       return;
      }
      var themePath=Path.Combine(root,"theme.txt");
      if(op=="theme"){
       var theme=(string)req["theme"];
       if(Array.IndexOf(new[]{"pine","dark","blue","white"},theme)<0)throw new Exception("主题无效");
       File.WriteAllText(themePath,theme);
       ui.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {key=req["key"],data=new {ok=true}}));
       return;
      }
      if(op=="updates"||op=="releases"||op=="notify"){
       string tag="";
       if(op=="updates"){
        using(var client=new System.Net.WebClient()){
         client.Headers["User-Agent"]="JLU-CoursePilot";
         var raw=await client.DownloadStringTaskAsync(new Uri("https://api.github.com/repos/0metosa/JLU-CoursePilot/releases?per_page=1"));
         tag=json.Deserialize<System.Collections.Generic.Dictionary<string,object>[]>(raw)[0]["tag_name"].ToString();
        }
       }else if(op=="releases")System.Diagnostics.Process.Start("https://github.com/0metosa/JLU-CoursePilot/releases");
       else if(WindowState==FormWindowState.Minimized||!ContainsFocus){
        var tray=new NotifyIcon{Icon=Icon,Visible=true,Text="CoursePilot"};
        tray.ShowBalloonTip(5000,"CoursePilot","本轮已停止或结束，请核对运行日志和课表。",ToolTipIcon.Info);
        var hide=new Timer{Interval=8000};hide.Tick+=delegate{tray.Dispose();hide.Dispose();};hide.Start();
       }
       ui.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {key=req["key"],data=new {tag=tag}}));
       return;
      }
      if(op=="startup"){
       ui.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {key=req["key"],data=new {saved=savedBatch()!="",theme=File.Exists(themePath)?File.ReadAllText(themePath):"pine"}}));
       return;
      }
      if(op=="login"||op=="resume"||op=="showTable"||op=="refreshTable"||op=="account"){
       if(op=="showTable"||op=="refreshTable"){
        if(op=="showTable")show(table);
        if(table.Source!=null&&table.Source.AbsolutePath=="/xsxk/web/curriculum")table.Reload();
        else table.Source=new Uri(origin+"web/curriculum");
       }else if(op=="resume"){
        var saved=savedBatch();
        if(saved=="")throw new Exception("没有可恢复的批次，请登录吉大");
        site.Source=new Uri(origin+"elective/grablessons?batchId="+saved);
        show(site);
        signing=true;timer.Start();
       }else{
        timer.Stop();
        if(op=="login"||site.Source==null||site.Source.ToString()=="about:blank")
         site.Source=new Uri(origin+"profile/index.html");
        show(site);
        signing=op=="login";if(signing)timer.Start();else timer.Stop();
       }
       ui.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {key=req["key"],data=new {ok=true}}));
       return;
      }
      if((string)req["op"]=="save"||(string)req["op"]=="load"){
       var path=Path.Combine(root,"plan.json");
       if(op=="save"){
        string tmp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
        File.WriteAllText(tmp,json.Serialize(req["plan"]));
        if(File.Exists(path))File.Replace(tmp,path,null);else File.Move(tmp,path);
       }
       ui.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {key=req["key"],data=new {plan=File.Exists(path)?json.DeserializeObject(File.ReadAllText(path)):null}}));
       return;
      }
      var v=(string)req["op"]=="table"?table:site;
      if(v.Source==null||v.Source.GetLeftPart(UriPartial.Authority)!="https://icourses.jlu.edu.cn")throw new Exception("请从右上角登录并选择选课批次");
      var result=await v.ExecuteScriptAsync(bridge.Trim()+"("+e.WebMessageAsJson+")");
      if(!IsDisposed)ui.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {key=req["key"],data=json.DeserializeObject(result)}));
     }catch(Exception ex){if(!IsDisposed)ui.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {key=req["key"],data=new {error=ex.Message}}));}
    };
    ui.BringToFront();
    if(Array.IndexOf(Environment.GetCommandLineArgs(),"--smoke")>=0){
     ui.NavigationCompleted+=async(s,e)=>{
      var result=await ui.ExecuteScriptAsync("document.querySelector('#demo').click();document.querySelectorAll('.plan').length");
      var ratio=await ui.ExecuteScriptAsync("window.devicePixelRatio");
      show(site);PerformLayout();bar.PerformLayout();
      using(var graphics=CreateGraphics()){
       Console.WriteLine("PerMonitorV2: "+AreDpiAwarenessContextsEqual(GetThreadDpiAwarenessContext(),new IntPtr(-4)));
       Console.WriteLine("Windows DPI {0}, WebView scale {1}, page width {2}, toolbar {3}, last button {4}",graphics.DpiX,ratio,pages.Width,bar.Height,bar.Controls[3].Bottom);
       var fits=bar.Height>=remember.Bottom&&body.Top>=bar.Height&&overlay.Top>0;
       back();
       Environment.ExitCode=result=="3"&&fits&&!bar.Visible&&Math.Abs(graphics.DpiX/96.0-double.Parse(ratio,System.Globalization.CultureInfo.InvariantCulture))<0.01?0:2;
      }
      Close();
     };
    }
    ui.NavigateToString(Read("index").Replace("/*SMOKE*/",Array.IndexOf(Environment.GetCommandLineArgs(),"--smoke")>=0?"window.smokeTest=true;":"").Replace("/*ENGINE*/",Read("engine")).Replace("/*APP*/",Read("catalog")+"\n"+Read("catalogUI")+"\n"+Read("dashboard")+"\n"+Read("session")+"\n"+Read("app")));
    online=true;
   }catch(Exception ex){MessageBox.Show("请确认已安装 Edge WebView2 运行时。\n"+ex.Message);Close();}
  };
 }
 [STAThread]static void Main(){Application.EnableVisualStyles();Application.Run(new Pilot());}
}
