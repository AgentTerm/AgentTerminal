import CoreGraphics
import Foundation
import ImageIO
let root = URL(fileURLWithPath: CommandLine.arguments[1])
let space = CGColorSpace(name: CGColorSpace.sRGB)!
for size in [16,32,128,256,512] {
    for scale in [1,2] {
        let px = size * scale
        let c = CGContext(data: nil, width: px, height: px, bitsPerComponent: 8, bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        c.scaleBy(x: CGFloat(px)/100, y: CGFloat(px)/100)
        let path = CGPath(roundedRect: CGRect(x: 8, y: 8, width: 84, height: 84), cornerWidth: 19, cornerHeight: 19, transform:nil)
        c.addPath(path)
        c.clip()
        let g = CGGradient(colorSpace: space, colorComponents:[0.74,1,0.9,1,0.26,0.79,0.66,1], locations:[0,1], count:2)!
        c.drawLinearGradient(g,start:CGPoint(x:10,y:90),end:CGPoint(x:90,y:10),options:[.drawsBeforeStartLocation,.drawsAfterEndLocation])
        c.setStrokeColor(red:0.035,green:0.19,blue:0.16,alpha:1)
        c.setLineJoin(.round)
        c.setLineCap(.round)
        c.setLineWidth(7)
        c.move(to: CGPoint(x:27,y:68));c.addLine(to:CGPoint(x:45,y:50));c.addLine(to:CGPoint(x:27,y:32))
        c.move(to: CGPoint(x:52,y:32));c.addLine(to:CGPoint(x:72,y:32));c.strokePath()
        c.setAlpha(0.5)
        c.move(to: CGPoint(x:51,y:68));c.addLine(to:CGPoint(x:64,y:55));c.strokePath()
        let name = "icon_\(size)x\(size)" + (scale == 2 ? "@2x" : "") + ".png"
        let dest = CGImageDestinationCreateWithURL(root.appendingPathComponent(name) as CFURL, "public.png" as CFString, 1, nil)!
        CGImageDestinationAddImage(dest,c.makeImage()!,nil)
        precondition(CGImageDestinationFinalize(dest))
    }
}

// Bundle the PNG representations directly. This avoids relying on a running
// macOS icon service in headless builds.
func word(_ n: Int) -> Data {
    var size = UInt32(n).bigEndian
    return withUnsafeBytes(of: &size) { Data($0) }
}
var body = Data()
for (code, file) in [("icp4","16x16"),("ic11","16x16@2x"),("icp5","32x32"),("ic12","32x32@2x"),
                     ("ic07","128x128"),("ic13","128x128@2x"),("ic08","256x256"),("ic14","256x256@2x"),
                     ("ic09","512x512"),("ic10","512x512@2x")] {
    let bytes = try Data(contentsOf: root.appendingPathComponent("icon_" + file + ".png"))
    body += Data(code.utf8) + word(bytes.count+8) + bytes
}
try (Data("icns".utf8) + word(body.count+8) + body).write(to: URL(fileURLWithPath: CommandLine.arguments[2]), options:.atomic)
