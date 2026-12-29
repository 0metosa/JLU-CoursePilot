$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force .cache,dist | Out-Null
$version='1.0.4402.50'
if(!(Test-Path .cache/wv/lib/net462/Microsoft.Web.WebView2.Core.dll)){
 Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile .cache/wv.zip
 Expand-Archive .cache/wv.zip .cache/wv -Force
}
Copy-Item .cache/wv/lib/net462/*.dll dist
Copy-Item .cache/wv/runtimes/win-x64/native/WebView2Loader.dll dist
Copy-Item .cache/wv/LICENSE.txt dist
if($args -contains '-deps'){return}
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /win32manifest:app.manifest /codepage:65001 /target:winexe /platform:x64 /out:dist/CoursePilot.exe /r:dist/Microsoft.Web.WebView2.Core.dll /r:dist/Microsoft.Web.WebView2.WinForms.dll /r:System.Web.Extensions.dll /resource:index.html,index /resource:app.js,app /resource:dashboard.js,dashboard /resource:session.js,session /resource:catalog.js,catalog /resource:catalog-ui.js,catalogUI /resource:engine.js,engine /resource:bridge.js,bridge Host.cs
if($LASTEXITCODE){throw 'Build failed'}
Copy-Item README.md,install.ps1,CoursePilot.exe.config dist
Compress-Archive dist/* CoursePilot-win-x64.zip -Force
