param(
  [string]$SourcePath = (Join-Path $PSScriptRoot '..\resources\project-spine-icon.png'),
  [string]$OutputPath = (Join-Path $PSScriptRoot '..\resources\project-spine.ico'),
  [string]$PreviewDirectory = ''
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$sizes = @(16, 24, 32, 48, 64, 128, 256)
$source = [System.Drawing.Image]::FromFile((Resolve-Path -LiteralPath $SourcePath))

try {
  if ($source.Width -ne $source.Height) {
    throw "Icon source must be square. Actual size: $($source.Width)x$($source.Height)."
  }

  $frames = foreach ($size in $sizes) {
    $bitmap = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    try {
      $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
      try {
        $graphics.Clear([System.Drawing.Color]::Transparent)
        $graphics.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
        $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $graphics.DrawImage($source, 0, 0, $size, $size)
      } finally {
        $graphics.Dispose()
      }

      $memory = New-Object System.IO.MemoryStream
      try {
        $bitmap.Save($memory, [System.Drawing.Imaging.ImageFormat]::Png)
        $bytes = $memory.ToArray()
      } finally {
        $memory.Dispose()
      }

      if ($PreviewDirectory) {
        [System.IO.Directory]::CreateDirectory($PreviewDirectory) | Out-Null
        $previewPath = Join-Path $PreviewDirectory "project-spine-$size.png"
        [System.IO.File]::WriteAllBytes($previewPath, $bytes)
      }

      [pscustomobject]@{ Size = $size; Bytes = $bytes }
    } finally {
      $bitmap.Dispose()
    }
  }

  $outputDirectory = Split-Path -Parent $OutputPath
  [System.IO.Directory]::CreateDirectory($outputDirectory) | Out-Null
  $stream = [System.IO.File]::Open($OutputPath, [System.IO.FileMode]::Create)
  $writer = New-Object System.IO.BinaryWriter($stream)
  try {
    $writer.Write([uint16]0)
    $writer.Write([uint16]1)
    $writer.Write([uint16]$frames.Count)

    $offset = 6 + (16 * $frames.Count)
    foreach ($frame in $frames) {
      $dimension = if ($frame.Size -eq 256) { 0 } else { $frame.Size }
      $writer.Write([byte]$dimension)
      $writer.Write([byte]$dimension)
      $writer.Write([byte]0)
      $writer.Write([byte]0)
      $writer.Write([uint16]1)
      $writer.Write([uint16]32)
      $writer.Write([uint32]$frame.Bytes.Length)
      $writer.Write([uint32]$offset)
      $offset += $frame.Bytes.Length
    }

    foreach ($frame in $frames) {
      $writer.Write([byte[]]$frame.Bytes)
    }
  } finally {
    $writer.Dispose()
    $stream.Dispose()
  }

  Write-Output "Generated $OutputPath with sizes: $($sizes -join ', ')"
} finally {
  $source.Dispose()
}
