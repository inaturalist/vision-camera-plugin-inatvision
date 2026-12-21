import NitroModules

class HybridInatVisionFactory: HybridInatVisionFactorySpec {
  func createModel(options: NativeModelOptions) throws -> Promise<any HybridNativeModelSpec> {
    // Loading the model files takes a while, so not on the calling thread
    return Promise.parallel {
      return try HybridNativeModel(options: options)
    }
  }

  func addOnLogListener(callback: @escaping (CameraLogEvent) -> Void) throws -> ListenerSubscription {
    // Only Android has log lines to pass on
    return ListenerSubscription(remove: {})
  }
}
