package com.photocardarena

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ViewManager
import com.facebook.react.uimanager.annotations.ReactProp
import androidx.camera.core.CameraSelector
import java.lang.ref.WeakReference

class ArenaCameraViewManager : SimpleViewManager<ArenaCameraView>() {
    override fun getName(): String = "ArenaCameraView"

    override fun createViewInstance(context: ThemedReactContext): ArenaCameraView {
        val view = ArenaCameraView(context)
        currentView = WeakReference(view)
        return view
    }

    @ReactProp(name = "active")
    fun setActive(view: ArenaCameraView, active: Boolean) {
        view.setActive(active)
    }

    companion object {
        var currentView: WeakReference<ArenaCameraView>? = null
    }
}

class ArenaCameraModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context) {

    override fun getName(): String = "ArenaCamera"

    @ReactMethod
    fun capturePhoto(promise: Promise) {
        val view = ArenaCameraViewManager.currentView?.get()
        if (view == null) {
            promise.reject("no_camera_view", "The camera preview is not on screen yet.")
            return
        }
        view.capture(promise)
    }

    @ReactMethod
    fun setFacing(facing: String) {
        val view = ArenaCameraViewManager.currentView?.get() ?: return
        if (facing == "front") {
            view.setLensFacing(1)
        } else {
            view.setLensFacing(0)
        }
    }
}

class ArenaPackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
        listOf(ArenaNativeModule(context), ArenaCameraModule(context))

    override fun createViewManagers(
        context: ReactApplicationContext
    ): List<ViewManager<*, *>> = listOf(ArenaCameraViewManager())
}
