// Package the first card and a 30 fps video without using the user's photo library.
import Foundation
import AppKit
import AVFoundation
import ImageIO
import Photos

func require(_ ok: Bool, _ message: String) {
    if !ok { print(message); exit(1) }
}

let root = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let dir = root.appendingPathComponent("Live.pvt", isDirectory: true)
try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: false)
let photo = dir.appendingPathComponent("Live.jpg")
let movie = dir.appendingPathComponent("Live.mov")
let id = UUID().uuidString
let source = CGImageSourceCreateWithURL(root.appendingPathComponent("cover.png") as CFURL, nil)!
let jpg = CGImageDestinationCreateWithURL(photo as CFURL, "public.jpeg" as CFString, 1, nil)!
let properties: [CFString: Any] = [kCGImagePropertyMakerAppleDictionary: ["17": id],
                                   kCGImageDestinationLossyCompressionQuality: 0.97]
CGImageDestinationAddImageFromSource(jpg, source, 0, properties as CFDictionary)
require(CGImageDestinationFinalize(jpg), "JPEG 写入失败")

let asset = AVURLAsset(url: root.appendingPathComponent("preview.mp4"))
let track = asset.tracks(withMediaType: .video)[0]
let reader = try AVAssetReader(asset: asset)
let packets = AVAssetReaderTrackOutput(track: track, outputSettings: nil)
reader.add(packets)
let writer = try AVAssetWriter(outputURL: movie, fileType: .mov)
let video = AVAssetWriterInput(mediaType: .video, outputSettings: nil,
                               sourceFormatHint: track.formatDescriptions[0] as! CMFormatDescription)
writer.add(video)
let identifier = AVMutableMetadataItem()
identifier.identifier = .quickTimeMetadataContentIdentifier
identifier.value = id as NSString
identifier.dataType = kCMMetadataBaseDataType_UTF8 as String
writer.metadata = [identifier]

// The timed marker belongs on a separate metadata track, while page one is stationary.
let key = "com.apple.quicktime.still-image-time"
let spec = [kCMMetadataFormatDescriptionMetadataSpecificationKey_Identifier as String: "mdta/" + key,
            kCMMetadataFormatDescriptionMetadataSpecificationKey_DataType as String: kCMMetadataBaseDataType_SInt8 as String]
var format: CMMetadataFormatDescription?
let result = CMMetadataFormatDescriptionCreateWithMetadataSpecifications(
    allocator: nil, metadataType: kCMMetadataFormatType_Boxed,
    metadataSpecifications: [spec] as CFArray, formatDescriptionOut: &format)
require(result == 0, "无法创建封面轨道")
let marker = AVAssetWriterInput(mediaType: .metadata, outputSettings: nil, sourceFormatHint: format)
let adaptor = AVAssetWriterInputMetadataAdaptor(assetWriterInput: marker)
writer.add(marker)
require(writer.startWriting() && reader.startReading(), "无法开始封装")
writer.startSession(atSourceTime: .zero)
let tag = AVMutableMetadataItem()
tag.keySpace = .quickTimeMetadata
tag.key = key as NSString
tag.dataType = kCMMetadataBaseDataType_SInt8 as String
tag.value = NSNumber(value: Int8(0))
let time = CMTimeRange(start: CMTime(value: 8, timescale: 30), duration: CMTime(value: 1, timescale: 30))
require(adaptor.append(AVTimedMetadataGroup(items: [tag], timeRange: time)), "封面时间写入失败")
marker.markAsFinished()
while let sample = packets.copyNextSampleBuffer() {
    let deadline = Date().addingTimeInterval(10)
    while !video.isReadyForMoreMediaData {
        require(writer.status == .writing && Date() < deadline, "视频轨道中断")
        Thread.sleep(forTimeInterval: 0.002)
    }
    require(video.append(sample), "视频样本写入失败")
}
require(reader.status == .completed, "源视频读取失败")
video.markAsFinished()
writer.endSession(atSourceTime: asset.duration)
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
require(done.wait(timeout: .now() + 20) == .success && writer.status == .completed, "MOV 封装失败")
// Finder's AirDrop reader compares the version as a string. An integer crashes the share extension.
let plist = try PropertyListSerialization.data(fromPropertyList: ["PFVideoComplementMetadataVersionKey": "1"],
                                                 format: .xml, options: 0)
try plist.write(to: dir.appendingPathComponent("metadata.plist"))
PHLivePhoto.request(withResourceFileURLs: [photo, movie], placeholderImage: nil,
                    targetSize: .zero, contentMode: .aspectFit) { pair, info in
    if info[PHLivePhotoInfoIsDegradedKey] as? Bool == true { return }
    guard let pair else { print(info); exit(1) }
    print("PHLivePhoto OK", pair.size, id)
    exit(0)
}
DispatchQueue.main.asyncAfter(deadline: .now() + 15) { print("实况配对验证超时"); exit(2) }
RunLoop.main.run()
