// Listens while someone dictates, and writes what it hears as one line of JSON at a time.
// Speech is turned into words on this Mac by Apple's own transcriber. Nothing is recorded or sent.
// Stops when its input closes, so it can never outlive the app that started it.
import AVFoundation
import Foundation
import Speech

let lock = NSLock()
func say(_ line: [String: Any]) {
  guard let data = try? JSONSerialization.data(withJSONObject: line) else { return }
  lock.lock(); FileHandle.standardOutput.write(data + Data([10])); lock.unlock()
}
func fail(_ why: String) -> Never { say(["state": "off", "why": why]); exit(0) }

@available(macOS 26.0, *)
final class Feed: @unchecked Sendable {
  let into: AsyncStream<AnalyzerInput>.Continuation, format: AVAudioFormat
  private var converter: AVAudioConverter?, told = Date.distantPast
  init(into: AsyncStream<AnalyzerInput>.Continuation, format: AVAudioFormat) { self.into = into; self.format = format }

  func take(_ buffer: AVAudioPCMBuffer) {
    if Date().timeIntervalSince(told) > 0.05 { told = Date(); say(["level": level(buffer)]) }
    if converter?.inputFormat != buffer.format { converter = AVAudioConverter(from: buffer.format, to: format); converter?.primeMethod = .none }
    let room = AVAudioFrameCount(Double(buffer.frameLength) * format.sampleRate / buffer.format.sampleRate) + 32
    guard let converter, let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: room) else { return }
    var given = false
    converter.convert(to: out, error: nil) { _, status in
      if given { status.pointee = .noDataNow; return nil }
      given = true; status.pointee = .haveData; return buffer
    }
    if out.frameLength > 0 { into.yield(AnalyzerInput(buffer: out)) }
  }
  /// How loud it is right now, from 0 to 1, for the moving bars.
  private func level(_ b: AVAudioPCMBuffer) -> Double {
    guard let x = b.floatChannelData?[0], b.frameLength > 0 else { return 0 }
    var sum: Float = 0
    for i in 0..<Int(b.frameLength) { sum += x[i] * x[i] }
    let db = 20 * log10(max(1e-7, Double((sum / Float(b.frameLength)).squareRoot())))
    return (min(1, max(0, (db + 52) / 40)) * 100).rounded() / 100
  }
}

@available(macOS 26.0, *)
func listen(file: String?) async throws {
  guard SpeechTranscriber.isAvailable, let locale = await SpeechTranscriber.supportedLocale(equivalentTo: Locale.current) else { fail("unsupported") }
  if file == nil {
    if AVCaptureDevice.authorizationStatus(for: .audio) == .notDetermined { say(["state": "asking"]) }
    guard await AVCaptureDevice.requestAccess(for: .audio) else { fail("denied") }
  }
  let words = SpeechTranscriber(locale: locale, transcriptionOptions: [], reportingOptions: [.volatileResults, .fastResults], attributeOptions: [])
  // The first time, macOS may need to fetch the language it listens for.
  if let request = try await AssetInventory.assetInstallationRequest(supporting: [words]) { say(["state": "fetching"]); try await request.downloadAndInstall() }
  guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [words]) else { fail("unsupported") }

  let (sound, into) = AsyncStream<AnalyzerInput>.makeStream()
  let analyzer = SpeechAnalyzer(modules: [words]), feed = Feed(into: into, format: format)
  let heard = Task {
    var kept = ""
    for try await r in words.results {
      let text = String(r.text.characters)
      if r.isFinal { kept += text }
      say(["text": r.isFinal ? kept : kept + text])
    }
  }
  try await analyzer.start(inputSequence: sound)

  let engine = AVAudioEngine()
  if let file {
    let audio = try AVAudioFile(forReading: URL(fileURLWithPath: file))
    say(["state": "on"])
    while audio.framePosition < audio.length {
      guard let b = AVAudioPCMBuffer(pcmFormat: audio.processingFormat, frameCapacity: 4096) else { break }
      try audio.read(into: b); feed.take(b)
      try await Task.sleep(for: .seconds(Double(b.frameLength) / audio.processingFormat.sampleRate))
    }
  } else {
    let mic = engine.inputNode, from = mic.outputFormat(forBus: 0)
    guard from.sampleRate > 0, from.channelCount > 0 else { fail("nomic") }
    mic.installTap(onBus: 0, bufferSize: 2048, format: from) { b, _ in feed.take(b) }
    engine.prepare(); try engine.start(); say(["state": "on"])
    // Until the app says stop, or goes away
    await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
      DispatchQueue.global().async { while readLine() != nil {}; done.resume() }
    }
    engine.stop(); mic.removeTap(onBus: 0)
  }
  into.finish()
  // The last words settle in a moment. Never keep someone waiting for them.
  let late = Task { try await Task.sleep(for: .seconds(3)); say(["state": "off"]); exit(0) }
  try await analyzer.finalizeAndFinishThroughEndOfInput()
  try await heard.value
  late.cancel()
  say(["state": "off"])
}

let args = CommandLine.arguments
if #available(macOS 26.0, *) {
  do { try await listen(file: args.count == 3 && args[1] == "--file" ? args[2] : nil) } catch { FileHandle.standardError.write(Data("\(error)\n".utf8)); fail("failed") }
} else { fail("unsupported") }
