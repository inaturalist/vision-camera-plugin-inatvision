import AVFoundation
import NitroModules
import VisionCamera

/// Holds the models of one set of model files until it is disposed.
final class HybridNativeModel: HybridNativeModelSpec {
  private var model: VCPInatVisionModel?
  private let lock = NSLock()

  init(options: NativeModelOptions) throws {
    self.model = try VCPInatVisionModel(
      modelPath: options.modelPath,
      taxonomyPath: options.taxonomyPath,
      geomodelPath: options.geomodelPath
    )
    super.init()
  }

  func dispose() {
    lock.lock()
    defer { lock.unlock() }
    model = nil
  }

  func predictFrame(frame: any HybridFrameSpec, options: NativeFrameOptions) throws -> NativeResult {
    lock.lock()
    defer { lock.unlock() }
    guard let model else {
      throw RuntimeError.error(withMessage: "This model has already been disposed!")
    }
    if options.location != nil && !model.hasGeomodel {
      throw RuntimeError.error(
        withMessage: "Geomodel scoring requested but the model was created without a geomodelPath")
    }
    let pixelBuffer = try frame.toPixelBuffer()
    let location = options.location
    let response = model.predictPixelBuffer(
      pixelBuffer,
      latitude: location.map { NSNumber(value: $0.latitude) },
      longitude: location.map { NSNumber(value: $0.longitude) },
      elevation: location.map { NSNumber(value: $0.elevation) },
      taxonomyRollupCutoff: options.taxonomyRollupCutoff.map { NSNumber(value: $0) }
    )
    return NativeResult(dictionary: response)
  }

  func predictImage(options: NativeImageOptions) throws -> Promise<NativeResult> {
    return Promise.parallel { [self] in
      lock.lock()
      defer { lock.unlock() }
      guard let model else {
        throw RuntimeError.error(withMessage: "This model has already been disposed!")
      }
      if options.location != nil && !model.hasGeomodel {
        throw RuntimeError.error(
          withMessage: "Geomodel scoring requested but the model was created without a geomodelPath")
      }
      let location = options.location
      let response = try model.predictImage(
        atUri: options.uri,
        latitude: location.map { NSNumber(value: $0.latitude) },
        longitude: location.map { NSNumber(value: $0.longitude) },
        elevation: location.map { NSNumber(value: $0.elevation) },
        commonAncestor: options.commonAncestor
      )
      return NativeResult(dictionary: response)
    }
  }

  func predictLocation(location: NativeLocation) throws -> Promise<NativeResult> {
    return Promise.parallel { [self] in
      lock.lock()
      defer { lock.unlock() }
      guard let model else {
        throw RuntimeError.error(withMessage: "This model has already been disposed!")
      }
      guard model.hasGeomodel else {
        throw RuntimeError.error(
          withMessage: "Geomodel scoring requested but the model was created without a geomodelPath")
      }
      let response = model.predictLocation(
        withLatitude: location.latitude,
        longitude: location.longitude,
        elevation: location.elevation
      )
      return NativeResult(dictionary: response)
    }
  }
}
