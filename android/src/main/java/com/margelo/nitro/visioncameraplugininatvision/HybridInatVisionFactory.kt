package com.margelo.nitro.visioncameraplugininatvision

import androidx.annotation.Keep
import com.facebook.proguard.annotations.DoNotStrip
import com.margelo.nitro.core.Promise
import com.visioncameraplugininatvision.HybridNativeModel
import com.visioncameraplugininatvision.LogEventTree
import timber.log.Timber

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
    val tree = LogEventTree { log -> callback(CameraLogEvent(log)) }
    Timber.plant(tree)
    return ListenerSubscription {
      // Uprooting a tree that is not planted throws
      if (Timber.forest().contains(tree)) {
        Timber.uproot(tree)
      }
    }
  }
}
