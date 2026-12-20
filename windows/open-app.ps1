# يفتح التطبيق مرة واحدة بالطريقة التي تفضّلها (open-mode.txt): file = index.html مباشرة (الافتراضي) | http = العنوان المحلي
$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$app = Split-Path -Parent $root
$port = 3000; $cfg = Join-Path $root 'port.txt'
if (Test-Path $cfg) { $port = [int](Get-Content $cfg -Raw).Trim() }
$mode = 'file'; $mf = Join-Path $root 'open-mode.txt'
if (Test-Path $mf) { $mode = (Get-Content $mf -Raw).Trim().ToLower() }
if ($mode -eq 'http') { Start-Process "http://127.0.0.1:$port/"; exit }
$tf = Join-Path $app '.pair-token'
for ($i = 0; $i -lt 20 -and -not (Test-Path $tf); $i++) { Start-Sleep -Milliseconds 500 }
$tok = ''; if (Test-Path $tf) { $tok = (Get-Content $tf -Raw).Trim() }
$idx = Join-Path $app 'public\index.html'
$u = ([Uri]$idx).AbsoluteUri
Start-Process "$u#pair=$tok&port=$port"
