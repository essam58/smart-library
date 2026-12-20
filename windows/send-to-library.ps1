# يُستدعى من قائمة الفأرة اليمنى: ينقل الملف إلى «مكتبتي الذكية» (يرسله ثم يحذف الأصل بعد النجاح)
param([Parameter(Mandatory = $true, ValueFromRemainingArguments = $true)][string[]]$Paths)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = 3000
$cfg = Join-Path $root 'port.txt'
if (Test-Path $cfg) { $port = [int](Get-Content $cfg -Raw).Trim() }
$base = "http://127.0.0.1:$port"
$startBat = Join-Path (Split-Path -Parent $root) 'start.bat'

function Test-Server {
  try { $r = Invoke-WebRequest -UseBasicParsing -Uri "$base/api/health" -TimeoutSec 2; return ($r.StatusCode -eq 200) } catch { return $false }
}

$startedNow = $false
if (-not (Test-Server)) {
  if (Test-Path $startBat) {
    Start-Process -FilePath $startBat -WorkingDirectory (Split-Path -Parent $startBat) -WindowStyle Minimized
    $startedNow = $true
    for ($i = 0; $i -lt 30 -and -not (Test-Server); $i++) { Start-Sleep -Milliseconds 500 }
  }
}
if (-not (Test-Server)) {
  [System.Windows.Forms.MessageBox]::Show("تعذّر الوصول إلى مكتبتي الذكية. شغّلها أولاً (start.bat) ثم أعد المحاولة.", "مكتبتي الذكية") | Out-Null
  exit 1
}

$ok = 0; $fail = @()
foreach ($p in $Paths) {
  if (-not (Test-Path -LiteralPath $p -PathType Leaf)) { continue }
  $name = [uri]::EscapeDataString([IO.Path]::GetFileName($p))
  # curl.exe (مضمّن في ويندوز 10/11) يبثّ الملف دون تحميله كله في الذاكرة
  & curl.exe -s -f -X POST --data-binary "@$p" "$base/api/inbox?name=$name" -o NUL
  if ($LASTEXITCODE -eq 0) {
    try { Remove-Item -LiteralPath $p -Force; $ok++ } catch { $fail += "$p (تعذّر حذف الأصل)" }
  } else { $fail += $p }
}
# لا نفتح صفحة جديدة إذا كان التطبيق مفتوحاً أصلاً في المتصفح (يلتقط الملفات تلقائياً خلال ثوانٍ)،
# وإلا فتحنا صفحة واحدة فقط حتى لو نُقل عدة ملفات (تُستدعى النافذة مرة لكل ملف).
if ($ok -gt 0) {
  $appOpen = $false
  try { $h = Invoke-RestMethod -UseBasicParsing -Uri "$base/api/health" -TimeoutSec 2; if ($null -ne $h.appAge -and $h.appAge -lt 150) { $appOpen = $true } } catch {}
  if (-not $appOpen) {
    $lock = Join-Path $env:TEMP 'smartlibrary-open.lock'
    $recent = (Test-Path $lock) -and ((Get-Date) - (Get-Item $lock).LastWriteTime).TotalSeconds -lt 25
    if (-not $recent) { Set-Content -Path $lock -Value (Get-Date); & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'open-app.ps1') }
  }
}
if ($fail.Count -gt 0) {
  [System.Windows.Forms.MessageBox]::Show("لم تُنقل هذه الملفات:`n" + ($fail -join "`n"), "مكتبتي الذكية") | Out-Null
}
