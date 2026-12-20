$ErrorActionPreference = 'Stop'
$ps1 = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'send-to-library.ps1'
$label = 'نقل إلى مكتبتي الذكية'
$cmd = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $ps1 + '" "%1"'
foreach ($e in 'jpg jpeg png gif webp bmp avif mp4 m4v webm mov ogv pdf txt md csv doc docx xls xlsx ppt pptx'.Split(' ')) {
  $k = "HKCU:\Software\Classes\SystemFileAssociations\.$e\shell\SmartLibraryMove"
  New-Item -Path "$k\command" -Force | Out-Null
  Set-ItemProperty -Path $k -Name '(default)' -Value $label
  Set-ItemProperty -Path "$k\command" -Name '(default)' -Value $cmd
}
Write-Host "تم التثبيت. انقر بزر الفأرة الأيمن على أي صورة أو فيديو أو مستند واختر: $label"
Write-Host "(في ويندوز 11: إظهار خيارات إضافية)"
