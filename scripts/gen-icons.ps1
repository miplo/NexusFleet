Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $root "src-tauri\icons"
function Render-Png([int]$size) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $s = $size / 256.0
  function X([double]$v) { return [float]($v * $s) }
  $bg = [System.Drawing.Color]::FromArgb(255, 14, 47, 68)
  $teal = [System.Drawing.Color]::FromArgb(255, 98, 166, 167)
  $white = [System.Drawing.Color]::White
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $r = X(56)
  $path.AddArc(0, 0, $r, $r, 180, 90); $path.AddArc($size - $r, 0, $r, $r, 270, 90)
  $path.AddArc($size - $r, $size - $r, $r, $r, 0, 90); $path.AddArc(0, $size - $r, $r, $r, 90, 90); $path.CloseFigure()
  $g.FillPath((New-Object System.Drawing.SolidBrush($bg)), $path)
  $pen = New-Object System.Drawing.Pen($teal, (X(16)))
  $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round; $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pts = @([System.Drawing.PointF]::new((X(40)), (X(152))), [System.Drawing.PointF]::new((X(68)), (X(100))), [System.Drawing.PointF]::new((X(124)), (X(100))), [System.Drawing.PointF]::new((X(144)), (X(132))), [System.Drawing.PointF]::new((X(200)), (X(132))), [System.Drawing.PointF]::new((X(216)), (X(148))), [System.Drawing.PointF]::new((X(216)), (X(168))), [System.Drawing.PointF]::new((X(192)), (X(168))))
  $g.DrawLines($pen, $pts)
  $g.DrawLine($pen, (X(100)), (X(168)), (X(176)), (X(168)))
  foreach ($cx in 80, 176) {
    $g.FillEllipse((New-Object System.Drawing.SolidBrush($white)), (X($cx - 20)), (X(148)), (X(40)), (X(40)))
  }
  $pen2 = New-Object System.Drawing.Pen($teal, (X(12)))
  $pen2.StartCap = [System.Drawing.Drawing2D.LineCap]::Round; $pen2.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawArc($pen2, (X(164)), (X(28)), (X(64)), (X(64)), -80, 140)
  $g.DrawArc($pen2, (X(176)), (X(48)), (X(40)), (X(40)), -80, 140)
  $g.FillEllipse((New-Object System.Drawing.SolidBrush($teal)), (X(180)), (X(72)), (X(16)), (X(16)))
  $g.Dispose()
  $ms = New-Object System.IO.MemoryStream
  $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  $bytes = $ms.ToArray(); $ms.Dispose(); $bmp.Dispose()
  return $bytes
}
function Save-Png([string]$name, [int]$size) { [IO.File]::WriteAllBytes((Join-Path $outDir $name), (Render-Png $size)); Write-Host "$name $size" }
Save-Png "32x32.png" 32; Save-Png "128x128.png" 128; Save-Png "128x128@2x.png" 256; Save-Png "icon.png" 256; Save-Png "64x64.png" 64
Save-Png "Square30x30Logo.png" 30; Save-Png "Square44x44Logo.png" 44; Save-Png "Square71x71Logo.png" 71; Save-Png "Square89x89Logo.png" 89; Save-Png "Square107x107Logo.png" 107; Save-Png "Square142x142Logo.png" 142; Save-Png "Square150x150Logo.png" 150; Save-Png "Square284x284Logo.png" 284; Save-Png "Square310x310Logo.png" 310; Save-Png "StoreLogo.png" 50
$sizes = @(16, 32, 48, 64, 128, 256); $imgs = @()
foreach ($z in $sizes) { $imgs += ,@(Render-Png $z) }
$bw = New-Object IO.BinaryWriter([IO.File]::Create((Join-Path $outDir "icon.ico")))
$bw.Write([UInt16]0); $bw.Write([UInt16]1); $bw.Write([UInt16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $z = $sizes[$i]; $d = [byte[]]$imgs[$i]
  $dim = if ($z -ge 256) { 0 } else { $z }
  $bw.Write([byte]$dim); $bw.Write([byte]$dim); $bw.Write([byte]0); $bw.Write([byte]0)
  $bw.Write([UInt16]1); $bw.Write([UInt16]32); $bw.Write([UInt32]$d.Length); $bw.Write([UInt32]$offset); $offset += $d.Length
}
foreach ($d in $imgs) { $bw.Write([byte[]]$d) }
$bw.Close(); Write-Host "icon.ico OK"
