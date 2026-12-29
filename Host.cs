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
  foreach(var label in new[]{"选课计划","官网 · 登录与批次","官网 · 我的课表","刷新当前官网页"}){
   var b=new Button{Text=label,AutoSize=true,AutoSizeMode=AutoSizeMode.GrowAndShrink,Padding=new Padding(6,2,6,2),FlatStyle=FlatStyle.Flat,ForeColor=Color.White,Font=new Font("Microsoft YaHei UI",10)};
   b.FlatAppearance.BorderSize=0;bar.Controls.Add(b);
   b.Click+=delegate{
    if(label=="选课计划"){ui.BringToFront();return;}
    if(!online)return;
    if(label.StartsWith("刷新")){if(pages.Controls.GetChildIndex(site)==0)site.Reload();else if(pages.Controls.GetChildIndex(table)==0)table.Reload();return;}
    var target=label.EndsWith("课表")?table:site;
    if(target.Source==null||target.Source.ToString()=="about:blank")target.Source=new Uri(origin+(target==table?"web/curriculum":"profile/index.html"));
    target.BringToFront();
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
    ui.CoreWebView2.WebMessageReceived+=async(s,e)=>{
     var req=json.Deserialize<System.Collections.Generic.Dictionary<string,object>>(e.WebMessageAsJson);
     try{
      if((string)req["op"]=="save"||(string)req["op"]=="load"){
       var path=Path.Combine(root,"plan.json");
       if((string)req["op"]=="save")File.WriteAllText(path,json.Serialize(req["plan"]));
       ui.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {key=req["key"],data=new {plan=File.Exists(path)?json.DeserializeObject(File.ReadAllText(path)):null}}));
       return;
      }
      var v=(string)req["op"]=="table"?table:site;
      if(v.Source==null||v.Source.GetLeftPart(UriPartial.Authority)!="https://icourses.jlu.edu.cn")throw new Exception("请在顶部依次打开官网收藏列表和我的课表，登录后再同步");
      var result=await v.ExecuteScriptAsync(bridge.Trim()+"("+e.WebMessageAsJson+")");
      if(!IsDisposed)ui.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {key=req["key"],data=json.DeserializeObject(result)}));
     }catch(Exception ex){if(!IsDisposed)ui.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {key=req["key"],data=new {error=ex.Message}}));}
    };
    ui.BringToFront();
    if(Array.IndexOf(Environment.GetCommandLineArgs(),"--smoke")>=0){
     ui.NavigationCompleted+=async(s,e)=>{
      var result=await ui.ExecuteScriptAsync("document.querySelector('#demo').click();document.querySelectorAll('.row').length");
      var ratio=await ui.ExecuteScriptAsync("window.devicePixelRatio");
      using(var graphics=CreateGraphics()){
       Console.WriteLine("PerMonitorV2: "+AreDpiAwarenessContextsEqual(GetThreadDpiAwarenessContext(),new IntPtr(-4)));
       Console.WriteLine("Windows DPI {0}, WebView scale {1}, page width {2}, toolbar {3}, last button {4}",graphics.DpiX,ratio,pages.Width,bar.Height,bar.Controls[3].Bottom);
       Environment.ExitCode=result=="4"&&pages.Top>=bar.Height&&bar.Controls[3].Bottom<=bar.Height&&Math.Abs(graphics.DpiX/96.0-double.Parse(ratio,System.Globalization.CultureInfo.InvariantCulture))<0.01?0:2;
      }
      Close();
     };
    }
    ui.NavigateToString(Read("index").Replace("/*ENGINE*/",Read("engine")).Replace("/*APP*/",Read("catalog")+"\n"+Read("catalogUI")+"\n"+Read("app")));
    online=true;
   }catch(Exception ex){MessageBox.Show("请确认已安装 Edge WebView2 运行时。\n"+ex.Message);Close();}
  };
 }
 [STAThread]static void Main(){Application.EnableVisualStyles();Application.Run(new Pilot());}
}
