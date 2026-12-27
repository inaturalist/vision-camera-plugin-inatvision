package com.margelo.nitro.visioncameraplugininatvision

import androidx.annotation.Keep
import com.facebook.proguard.annotations.DoNotStrip
import com.margelo.nitro.core.Promise
import com.visioncameraplugininatvision.HybridNativeModel
import com.visioncameraplugininatvision.Logger

@DoNotStrip
@Keep
class HybridInatVisionFactory : HybridInatVisionFactorySpec() {
  @DoNotStrip
  @Keep
  override fun createModel(options: NativeModelOptions): Promise<HybridNativeModelSpec> {
    // Loading the model files takes a while, so not on the calling thread
    return Promise.async { HybridNativeModel(options) }
  }

  @DoNotStrip
  @Keep
  override fun addOnLogListener(callback: (event: CameraLogEvent) -> Unit): ListenerSubscription {
    val listener = Logger.Listener { log -> callback(CameraLogEvent(log)) }
    Logger.addListener(listener)
    return ListenerSubscription { Logger.removeListener(listener) }
  }
}
