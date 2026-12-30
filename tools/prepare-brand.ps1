Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
public class BrandMatte {
 public static void Extract(string input,string output,bool dark) {
 using(var source=new Bitmap(input)) using(var result=new Bitmap(source.Width,source.Height,PixelFormat.Format32bppArgb)) {
 int left=source.Width,top=source.Height,right=0,bottom=0;
 var bg=source.GetPixel(2,2);
 for(int y=0;y<source.Height;y++) for(int x=0;x<source.Width;x++) {
 var c=source.GetPixel(x,y);
 double strength=dark ? Math.Max(c.R,Math.Max(c.G,c.B))-45 : 245-Math.Min(c.R,Math.Min(c.G,c.B));
 double a=Math.Max(0,Math.Min(1,strength/100.0));
 if(a<.03) continue;
 int r=(int)Math.Max(0,Math.Min(255,(c.R-(1-a)*bg.R)/a));
 int g=(int)Math.Max(0,Math.Min(255,(c.G-(1-a)*bg.G)/a));
 int b=(int)Math.Max(0,Math.Min(255,(c.B-(1-a)*bg.B)/a));
 result.SetPixel(x,y,Color.FromArgb((int)(a*255),r,g,b));
 if(a>.15){left=Math.Min(left,x);top=Math.Min(top,y);right=Math.Max(right,x);bottom=Math.Max(bottom,y);}
 }
 int pad=12;left=Math.Max(0,left-pad);top=Math.Max(0,top-pad);right=Math.Min(source.Width-1,right+pad);bottom=Math.Min(source.Height-1,bottom+pad);
 using(var crop=result.Clone(new Rectangle(left,top,right-left+1,bottom-top+1),PixelFormat.Format32bppArgb))crop.Save(output,ImageFormat.Png);
 }
 }
}
"@
$taskRoot=(Get-Location).Path
[BrandMatte]::Extract("$taskRoot/assets/aha-logo-dark-original.png","$taskRoot/assets/aha-logo-on-dark.png",$true)
[BrandMatte]::Extract("$taskRoot/assets/aha-icon-dark-original.png","$taskRoot/assets/aha-icon-on-dark.png",$true)
[BrandMatte]::Extract("$taskRoot/assets/aha-logo.png","$taskRoot/assets/aha-logo-on-light.png",$false)
[BrandMatte]::Extract("$taskRoot/assets/aha-icon.png","$taskRoot/assets/aha-icon-on-light.png",$false)
