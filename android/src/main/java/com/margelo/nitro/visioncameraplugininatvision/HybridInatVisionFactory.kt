package com.margelo.nitro.visioncameraplugininatvision

import androidx.annotation.Keep
import com.facebook.proguard.annotations.DoNotStrip
import com.margelo.nitro.core.Promise

@DoNotStrip
@Keep
class HybridInatVisionFactory : HybridInatVisionFactorySpec() {
  @DoNotStrip
  @Keep
  override fun createModel(options: NativeModelOptions): Promise<HybridNativeModelSpec> {
    // Loading the model files takes a while, so not on the calling thread
    return Promise.async { HybridNativeModel(options) }
  }
}
