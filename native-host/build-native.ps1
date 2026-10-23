param(
    [switch]$SkipWebBuild = $false
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

if (-not $SkipWebBuild) {
    $oldAssets = Join-Path $ProjectRoot "dist\assets"
    if (Test-Path $oldAssets) {
        Remove-Item -Path "$oldAssets\*" -Recurse -Force -ErrorAction SilentlyContinue
    }
    Write-Host "[1/3] Building React + Tailwind + Framer Motion frontend via Vite..." -ForegroundColor Cyan
    npm run build
    if ($LASTEXITCODE -ne 0) {
        throw "Frontend build failed with exit code $LASTEXITCODE"
    }
}

$cscPath = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $cscPath)) {
    throw "C# compiler not found at $cscPath"
}

$libDir = Join-Path $PSScriptRoot "lib"
$coreDll = Join-Path $libDir "Microsoft.Web.WebView2.Core.dll"
$winFormsDll = Join-Path $libDir "Microsoft.Web.WebView2.WinForms.dll"
$loaderDll = Join-Path $libDir "WebView2Loader.dll"

$distDir = Join-Path $ProjectRoot "dist"
$indexHtml = Join-Path $distDir "index.html"
if (-not (Test-Path $indexHtml)) {
    throw "dist/index.html not found! Run Vite build first."
}

$outRootExe = Join-Path $ProjectRoot "yt-dlp-Studio.exe"
$outPortableExe = Join-Path $distDir "yt-dlp-Studio-Portable.exe"
$iconPath = Join-Path $ProjectRoot "build\icon.ico"

Write-Host "[2/3] Compiling native C# + WebView2 executable..." -ForegroundColor Cyan

$cscArgs = @(
    "/nologo",
    "/target:winexe",
    "/platform:x64",
    "/optimize+",
    "/out:$outRootExe",
    "/r:System.dll",
    "/r:System.Core.dll",
    "/r:System.Drawing.dll",
    "/r:System.Windows.Forms.dll",
    "/r:System.Net.Http.dll",
    "/r:System.Web.Extensions.dll",
    "/r:$coreDll",
    "/r:$winFormsDll",
    "/res:$coreDll,dll/Microsoft.Web.WebView2.Core.dll",
    "/res:$winFormsDll,dll/Microsoft.Web.WebView2.WinForms.dll",
    "/res:$loaderDll,dll/WebView2Loader.dll",
    "/res:$indexHtml,web/index.html"
)

if (Test-Path $iconPath) {
    $cscArgs += "/win32icon:$iconPath"
}

$assetsDir = Join-Path $distDir "assets"
if (Test-Path $assetsDir) {
    Get-ChildItem -Path $assetsDir -File -Recurse | ForEach-Object {
        $rel = $_.FullName.Substring($distDir.Length).TrimStart('\', '/').Replace('\', '/')
        $resId = "web/$rel"
        $cscArgs += "/res:$($_.FullName),$resId"
    }
}

$programCs = Join-Path $PSScriptRoot "Program.cs"
$cscArgs += $programCs

& $cscPath @cscArgs
if ($LASTEXITCODE -ne 0) {
    throw "C# compilation failed with exit code $LASTEXITCODE"
}

Write-Host "[3/3] Updating dist\yt-dlp-Studio-Portable.exe..." -ForegroundColor Cyan
Copy-Item -Path $outRootExe -Destination $outPortableExe -Force

$desktopPortable = Join-Path ([Environment]::GetFolderPath("Desktop")) "yt-dlp-Studio-Portable.exe"
if (Test-Path $desktopPortable) {
    try {
        Copy-Item -Path $outRootExe -Destination $desktopPortable -Force -ErrorAction Stop
        Write-Host "  -> $desktopPortable (updated)" -ForegroundColor Green
    } catch {
        Write-Host "  -> Note: $desktopPortable is currently running, close it to overwrite." -ForegroundColor Yellow
    }
}

$sizeKB = [math]::Round((Get-Item $outRootExe).Length / 1KB, 1)
$sizeMB = [math]::Round((Get-Item $outRootExe).Length / 1MB, 2)
Write-Host "Done! Native C# + WebView2 build succeeded:" -ForegroundColor Green
Write-Host "  -> $outRootExe ($sizeMB MB / $sizeKB KB)" -ForegroundColor Green
Write-Host "  -> $outPortableExe ($sizeMB MB / $sizeKB KB)" -ForegroundColor Green
