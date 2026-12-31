Add-Type -AssemblyName System.Drawing
$root = Split-Path $PSScriptRoot -Parent
$assets = Join-Path $root 'assets'
$items = @(
  @('aha-logo-on-light.png', 'aha-logo-on-light-small.png', 640),
  @('aha-logo-on-dark.png', 'aha-logo-on-dark-small.png', 640),
  @('aha-icon-on-light.png', 'aha-icon-on-light-small.png', 128),
  @('aha-icon-on-dark.png', 'aha-icon-on-dark-small.png', 128)
)
foreach ($item in $items) {
  $source = [Drawing.Image]::FromFile((Join-Path $assets $item[0]))
  try {
    $width = [int]$item[2]
    $height = [int][Math]::Round($source.Height * $width / $source.Width)
    $output = [Drawing.Bitmap]::new($width, $height, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
    try {
      $output.SetResolution(96, 96)
      $graphics = [Drawing.Graphics]::FromImage($output)
      try {
        $graphics.Clear([Drawing.Color]::Transparent)
        $graphics.CompositingMode = [Drawing.Drawing2D.CompositingMode]::SourceOver
        $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $graphics.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::HighQuality
        $graphics.DrawImage($source, [Drawing.Rectangle]::new(0, 0, $width, $height))
      } finally { $graphics.Dispose() }
      $output.Save((Join-Path $assets $item[1]), [Drawing.Imaging.ImageFormat]::Png)
    } finally { $output.Dispose() }
  } finally { $source.Dispose() }
}
