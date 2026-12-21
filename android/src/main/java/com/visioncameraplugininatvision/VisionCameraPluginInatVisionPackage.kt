package com.visioncameraplugininatvision

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.margelo.nitro.visioncameraplugininatvision.VisionCameraPluginInatVisionOnLoad

/**
 * Has no native modules: it only loads the Nitro library, which registers the hybrid objects.
 * Autolinking looks for it in the namespace of the library, so it is not next to them.
 */
class VisionCameraPluginInatVisionPackage : BaseReactPackage() {
  override fun getModule(
    name: String,
    reactContext: ReactApplicationContext,
  ): NativeModule? = null

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider = ReactModuleInfoProvider { HashMap() }

  companion object {
    init {
      VisionCameraPluginInatVisionOnLoad.initializeNative()
    }
  }
}
