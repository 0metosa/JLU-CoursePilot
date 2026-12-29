using System;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using System.Reflection;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
[assembly:System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]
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
  foreach(var v in new[]{ui,site,table}){v.Dock=DockStyle.Fill;pages.Controls.Add(v);}
  var bar=new FlowLayoutPanel{Dock=DockStyle.Top,AutoSize=true,AutoSizeMode=AutoSizeMode.GrowAndShrink,BackColor=Color.FromArgb(16,60,50),Padding=new Padding(8,4,0,4)};
  Controls.Add(bar);bar.SendToBack();
  bar.Visible=false;
  Action back=()=>{ui.BringToFront();bar.Visible=false;};
  Action<WebView2> show=v=>{bar.Visible=true;v.BringToFront();};
  foreach(var label in new[]{"返回助手","登录与批次","我的课表","刷新当前官网页"}){
   var b=new Button{Text=label,AutoSize=true,AutoSizeMode=AutoSizeMode.GrowAndShrink,Padding=new Padding(6,2,6,2),FlatStyle=FlatStyle.Flat,ForeColor=Color.White,Font=new Font("Microsoft YaHei UI",10)};
   b.FlatAppearance.BorderSize=0;bar.Controls.Add(b);
   b.Click+=delegate{
    if(label=="返回助手"){back();return;}
    if(!online)return;
    if(label.StartsWith("刷新")){if(pages.Controls.GetChildIndex(site)==0)site.Reload();else if(pages.Controls.GetChildIndex(table)==0)table.Reload();return;}
    var target=label.EndsWith("课表")?table:site;
    if(target.Source==null||target.Source.ToString()=="about:blank")target.Source=new Uri(origin+(target==table?"web/curriculum":"profile/index.html"));
    show(target);
   };
  }
  ResumeLayout(true);
  Shown+=async delegate{
   try{
    var env=await CoreWebView2Environment.CreateAsync(null,root);
    foreach(var v in new[]{ui,site,table}){
     await v.EnsureCoreWebView2Async(env);
     v.CoreWebView2.Settings.IsPasswordAutosaveEnabled=false;
     v.CoreWebView2.Settings.IsWebMessageEnabled=v==ui;
    }
    site.CoreWebView2.NewWindowRequested+=(s,e)=>{
     Uri u;
     if(Uri.TryCreate(e.Uri,UriKind.Absolute,out u)&&u.Scheme=="https"&&u.Host.EndsWith(".jlu.edu.cn")){
      e.Handled=true;(u.AbsolutePath.EndsWith("/curriculum")?table:site).Source=u;
     }
    };
    ui.CoreWebView2.NavigationStarting+=(s,e)=>{if(e.Uri!="about:blank"&&!e.Uri.StartsWith("data:text/html"))e.Cancel=true;};
    ui.CoreWebView2.NewWindowRequested+=(s,e)=>{e.Handled=true;};
    string last=Path.Combine(root,"batch.txt");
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
      if(op=="login"||op=="resume"||op=="showTable"||op=="refreshTable"||op=="account"){
       if(op=="showTable"||op=="refreshTable"){
        if(op=="showTable")show(table);
        if(table.Source!=null&&table.Source.AbsolutePath=="/xsxk/web/curriculum")table.Reload();
        else table.Source=new Uri(origin+"web/curriculum");
       }else if(op=="resume"){
        var saved=File.Exists(last)?File.ReadAllText(last):"";
        if(System.Text.RegularExpressions.Regex.IsMatch(saved,@"^[a-zA-Z0-9_-]+$")){
         site.Source=new Uri(origin+"elective/grablessons?batchId="+saved);
         signing=true;timer.Start();
        }
       }else{
        timer.Stop();
        if(site.Source==null||site.Source.ToString()=="about:blank"||op=="login"&&site.Source.AbsolutePath=="/xsxk/elective/grablessons")
         site.Source=new Uri(origin+"profile/index.html");
        show(site);
        signing=op=="login";if(signing)timer.Start();else timer.Stop();
       }
       ui.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {key=req["key"],data=new {ok=true}}));
       return;
      }
      if((string)req["op"]=="save"||(string)req["op"]=="load"){
       var path=Path.Combine(root,"plan.json");
       if((string)req["op"]=="save")File.WriteAllText(path,json.Serialize(req["plan"]));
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
       var fits=bar.Height>=bar.Controls[3].Bottom&&pages.Top>=bar.Height;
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
