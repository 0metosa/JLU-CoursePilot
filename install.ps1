#Requires -Version 5.1
<#
.SYNOPSIS
    Optional per-user installer for JLU CoursePilot.
.DESCRIPTION
    Verifies that the fixed set of application files shipped together with
    this script (normally inside dist) is complete, copies only those files
    into the current user's LocalApplicationData\Programs\JLU.CoursePilot
    folder, and creates Start Menu and Desktop shortcuts.

    The installer does not download anything, change permissions, delete
    files, or launch the application. Use -WhatIf to preview its actions.
#>
[CmdletBinding(SupportsShouldProcess = $true, ConfirmImpact = 'Medium')]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$appName = 'JLU.CoursePilot'
$shortcutName = 'JLU CoursePilot.lnk'
$requiredFiles = @(
    'CoursePilot.exe',
    'CoursePilot.exe.config',
    'Microsoft.Web.WebView2.Core.dll',
    'Microsoft.Web.WebView2.WinForms.dll',
    'WebView2Loader.dll'
)

# Locate the payload: either next to this script (packaged in dist) or in a
# sibling dist folder (when run from the repository root).
$distDir = Join-Path $PSScriptRoot 'dist'
$sourceDir = $null
foreach ($candidate in @($PSScriptRoot, $distDir)) {
    if (-not (Test-Path -LiteralPath $candidate -PathType Container)) {
        continue
    }
    $complete = $true
    foreach ($name in $requiredFiles) {
        if (-not (Test-Path -LiteralPath (Join-Path $candidate $name) -PathType Leaf)) {
            $complete = $false
            break
        }
    }
    if ($complete) {
        $sourceDir = $candidate
        break
    }
}

if ($null -eq $sourceDir) {
    $sourceDir = $PSScriptRoot
    if (-not (Test-Path -LiteralPath (Join-Path $sourceDir 'CoursePilot.exe') -PathType Leaf) -and
        (Test-Path -LiteralPath $distDir -PathType Container)) {
        $sourceDir = $distDir
    }
    $missing = @()
    foreach ($name in $requiredFiles) {
        if (-not (Test-Path -LiteralPath (Join-Path $sourceDir $name) -PathType Leaf)) {
            $missing += $name
        }
    }
    throw ("Required program files are missing from '{0}': {1}" -f $sourceDir, ($missing -join ', '))
}

$localAppData = [Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData)
$startMenuDir = [Environment]::GetFolderPath([Environment+SpecialFolder]::Programs)
$desktopDir = [Environment]::GetFolderPath([Environment+SpecialFolder]::DesktopDirectory)
if ([string]::IsNullOrWhiteSpace($localAppData) -or
    [string]::IsNullOrWhiteSpace($startMenuDir) -or
    [string]::IsNullOrWhiteSpace($desktopDir)) {
    throw 'Unable to determine the current user''s profile folders.'
}

$installDir = Join-Path $localAppData 'Programs\JLU.CoursePilot'
$targetExe = Join-Path $installDir 'CoursePilot.exe'

if (-not (Test-Path -LiteralPath $installDir -PathType Container)) {
    if (Test-Path -LiteralPath $installDir) {
        throw "Installation path exists but is not a directory: $installDir"
    }
    if ($PSCmdlet.ShouldProcess($installDir, 'Create installation directory')) {
        New-Item -ItemType Directory -Path $installDir -Force | Out-Null
    }
}

foreach ($name in $requiredFiles) {
    $sourcePath = Join-Path $sourceDir $name
    $targetPath = Join-Path $installDir $name
    if ([string]::Equals(
            [System.IO.Path]::GetFullPath($sourcePath),
            [System.IO.Path]::GetFullPath($targetPath),
            [System.StringComparison]::OrdinalIgnoreCase)) {
        continue
    }
    if ($PSCmdlet.ShouldProcess($targetPath, "Copy $name")) {
        Copy-Item -LiteralPath $sourcePath -Destination $targetPath -Force
    }
}

$shortcutPaths = @(
    (Join-Path $startMenuDir $shortcutName),
    (Join-Path $desktopDir $shortcutName)
)
foreach ($shortcutPath in $shortcutPaths) {
    if (-not $PSCmdlet.ShouldProcess($shortcutPath, 'Create application shortcut')) {
        continue
    }
    $shortcutDir = Split-Path -Parent $shortcutPath
    if (-not (Test-Path -LiteralPath $shortcutDir -PathType Container)) {
        New-Item -ItemType Directory -Path $shortcutDir -Force | Out-Null
    }
    $wshShell = $null
    $shortcut = $null
    try {
        $wshShell = New-Object -ComObject WScript.Shell
        $shortcut = $wshShell.CreateShortcut($shortcutPath)
        $shortcut.TargetPath = $targetExe
        $shortcut.WorkingDirectory = $installDir
        $shortcut.IconLocation = "$targetExe,0"
        $shortcut.Description = 'JLU CoursePilot'
        $shortcut.Save()
    }
    finally {
        if ($null -ne $shortcut) {
            [void][System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($shortcut)
        }
        if ($null -ne $wshShell) {
            [void][System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($wshShell)
        }
    }
}
