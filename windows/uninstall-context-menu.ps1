foreach ($e in 'jpg jpeg png gif webp bmp avif mp4 m4v webm mov ogv pdf txt md csv doc docx xls xlsx ppt pptx'.Split(' ')) {
  Remove-Item -Path "HKCU:\Software\Classes\SystemFileAssociations\.$e\shell\SmartLibraryMove" -Recurse -Force -ErrorAction SilentlyContinue
}
Write-Host "تمت إزالة الخيار من قائمة الفأرة اليمنى."
