package com.photocardarena

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.ImageFormat
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureRequest
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.util.Log
import android.view.Gravity
import android.view.Surface
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import android.widget.FrameLayout
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import java.io.File
import java.io.FileOutputStream

@SuppressLint("ViewConstructor")
class ArenaCameraView(context: Context) : FrameLayout(context), SurfaceHolder.Callback, ImageReader.OnImageAvailableListener {
    companion object {
        private const val TAG = "ArenaCameraView"
    }

    private val cameraManager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
    private val cameraThread = HandlerThread("ArenaCameraThread").also { it.start() }
    private val cameraHandler = Handler(cameraThread.looper)
    private val mainHandler = Handler(Looper.getMainLooper())

    private val surfaceView = PreviewSurfaceView(context).apply {
        layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT, Gravity.CENTER)
    }

    /** SurfaceView that keeps the camera preview aspect ratio instead of stretching. */
    private inner class PreviewSurfaceView(context: Context) : SurfaceView(context) {
        private var aspectRatio = 0f

        fun setAspectRatio(ratio: Float) {
            if (ratio > 0f && aspectRatio != ratio) {
                aspectRatio = ratio
                requestLayout()
            }
        }

        override fun onMeasure(widthSpec: Int, heightSpec: Int) {
            val width = View.MeasureSpec.getSize(widthSpec)
            val height = View.MeasureSpec.getSize(heightSpec)
            if (aspectRatio == 0f || width == 0 || height == 0) {
                super.onMeasure(widthSpec, heightSpec)
                return
            }
            var measuredWidth = width
            var measuredHeight = (width / aspectRatio).toInt()
            if (measuredHeight > height) {
                measuredHeight = height
                measuredWidth = (height * aspectRatio).toInt()
            }
            setMeasuredDimension(measuredWidth, measuredHeight)
        }
    }

    private var cameraDevice: CameraDevice? = null
    private var cameraCaptureSession: CameraCaptureSession? = null
    private var imageReader: ImageReader? = null
    private var captureBuilder: CaptureRequest.Builder? = null

    @Volatile
    private var pendingPhotoPromise: Promise? = null

    private var captureTimeout: Runnable? = null

    private var cameraId: String? = null
    private var desiredLens = CameraCharacteristics.LENS_FACING_BACK
    private var sensorOrientation = 0
    private var surfaceReady = false
    private var cameraOpened = false

    init {
        addView(surfaceView)
        surfaceView.holder.addCallback(this)
    }

    fun setActive(active: Boolean) {
        if (active) {
            if (surfaceReady) startCamera() else cameraOpened = true
        } else {
            closeCamera()
            cameraOpened = false
        }
    }

    fun setLensFacing(facing: Int) {
        val charFacing = if (facing == 0) CameraCharacteristics.LENS_FACING_BACK else CameraCharacteristics.LENS_FACING_FRONT
        if (charFacing == desiredLens) return
        desiredLens = charFacing
        if (cameraDevice != null) {
            closeCamera()
            startCamera()
        }
    }

    fun capture(promise: Promise) {
        val device = cameraDevice
        val reader = imageReader
        val session = cameraCaptureSession
        if (device == null || reader == null || session == null) {
            promise.reject("camera_not_ready", "The camera is not ready yet.")
            return
        }
        if (pendingPhotoPromise != null) {
            promise.reject("capture_in_progress", "A photo capture is already in progress.")
            return
        }
        pendingPhotoPromise = promise
        val timeout = Runnable {
            val p = pendingPhotoPromise
            if (p != null) {
                pendingPhotoPromise = null
                captureTimeout = null
                Log.e(TAG, "Capture timed out waiting for onImageAvailable")
                mainHandler.post { p.reject("capture_timeout", "The camera did not return a photo in time. Try again.") }
            }
        }
        captureTimeout = timeout
        cameraHandler.postDelayed(timeout, 12000)
        try {
            val builder = device.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE).apply {
                addTarget(reader.surface)
                set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO)
                set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE)
                set(CaptureRequest.CONTROL_AE_MODE, CaptureRequest.CONTROL_AE_MODE_ON)
                set(CaptureRequest.JPEG_QUALITY, 95.toByte())
                set(CaptureRequest.JPEG_ORIENTATION, this@ArenaCameraView.sensorOrientation)
            }
            session.capture(builder.build(), object : CameraCaptureSession.CaptureCallback() {
                override fun onCaptureCompleted(s: CameraCaptureSession, r: CaptureRequest, result: android.hardware.camera2.TotalCaptureResult) {
                    Log.d(TAG, "still capture completed")
                }
                override fun onCaptureFailed(s: CameraCaptureSession, r: CaptureRequest, failure: android.hardware.camera2.CaptureFailure) {
                    Log.e(TAG, "still capture failed: ${failure.reason}")
                }
            }, cameraHandler)
        } catch (e: Exception) {
            cameraHandler.removeCallbacks(timeout)
            captureTimeout = null
            pendingPhotoPromise = null
            Log.e(TAG, "Capture failed", e)
            promise.reject("capture_failed", e.message ?: "Could not take the photo.", e)
        }
    }

    override fun surfaceCreated(holder: SurfaceHolder) {
        surfaceReady = true
        if (cameraOpened) startCamera()
    }

    override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) = Unit

    override fun surfaceDestroyed(holder: SurfaceHolder) {
        surfaceReady = false
        closeCamera()
    }

    @SuppressLint("MissingPermission")
    private fun startCamera() {
        if (cameraDevice != null) return
        if (!surfaceView.holder.surface.isValid) return
        cameraOpened = true
        try {
            val id = cameraManager.cameraIdList.firstOrNull { cid ->
                cameraManager.getCameraCharacteristics(cid)[CameraCharacteristics.LENS_FACING] == desiredLens
            } ?: cameraManager.cameraIdList.firstOrNull()
            if (id == null) {
                Log.e(TAG, "No camera found")
                return
            }
            cameraId = id
            cameraManager.openCamera(id, deviceCallback, cameraHandler)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to open camera", e)
        }
    }

    private fun sameAspect(a: android.util.Size, b: android.util.Size): Boolean {
        val ratioA = a.width.toFloat() / a.height.toFloat()
        val ratioB = b.width.toFloat() / b.height.toFloat()
        return kotlin.math.abs(ratioA - ratioB) < 0.02f
    }

    private val deviceCallback = object : CameraDevice.StateCallback() {
        override fun onOpened(camera: CameraDevice) {
            val openedFacing = cameraManager
                .getCameraCharacteristics(camera.id)[CameraCharacteristics.LENS_FACING]
            val wantedFacingExists = cameraManager.cameraIdList.any { cid ->
                cameraManager
                    .getCameraCharacteristics(cid)[CameraCharacteristics.LENS_FACING] == desiredLens
            }
            if (wantedFacingExists && openedFacing != desiredLens) {
                // The user flipped while this camera was opening: close it and open the other lens.
                camera.close()
                startCamera()
                return
            }
            cameraId = camera.id
            cameraDevice = camera
            val characteristics = cameraManager.getCameraCharacteristics(camera.id)
            sensorOrientation = characteristics.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 0
            val map = characteristics.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
            val sizes = map?.getOutputSizes(ImageFormat.JPEG) ?: emptyArray()
            val jpegSize = sizes
                .filter { it.width * it.height <= 2_000_000 }
                .maxByOrNull { it.width * it.height }
                ?: sizes.minByOrNull { it.width * it.height }
                ?: android.util.Size(1280, 720)
            Log.d(TAG, "JPEG size: ${jpegSize.width}x${jpegSize.height}")

            // Pick a preview size with the same shape as the photo, then size the
            // SurfaceView to that shape so the preview is not stretched.
            val previewSizes = map?.getOutputSizes(SurfaceHolder::class.java) ?: emptyArray()
            val sameShape = previewSizes.filter { sameAspect(it, jpegSize) }
            val pool = if (sameShape.isNotEmpty()) sameShape else previewSizes.toList()
            val previewSize = pool
                .filter { it.width * it.height <= 2_000_000 }
                .maxByOrNull { it.width * it.height }
                ?: pool.minByOrNull { it.width * it.height }
                ?: android.util.Size(1280, 720)
            val rotated = sensorOrientation == 90 || sensorOrientation == 270
            val previewAspect = if (rotated) {
                previewSize.height.toFloat() / previewSize.width.toFloat()
            } else {
                previewSize.width.toFloat() / previewSize.height.toFloat()
            }
            Log.d(TAG, "Preview size: ${previewSize.width}x${previewSize.height}, aspect=$previewAspect")
            // Lock the preview buffer to the camera size before the session starts,
            // so changing the view bounds later only scales the image evenly.
            surfaceView.holder.setFixedSize(previewSize.width, previewSize.height)
            mainHandler.post { surfaceView.setAspectRatio(previewAspect) }

            val reader = ImageReader.newInstance(jpegSize.width, jpegSize.height, ImageFormat.JPEG, 10)
            imageReader = reader
            reader.setOnImageAvailableListener(this@ArenaCameraView, cameraHandler)
            try {
                val previewSurface = surfaceView.holder.surface
                val builder = camera.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply {
                    addTarget(previewSurface)
                    set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE)
                    set(CaptureRequest.CONTROL_AE_MODE, CaptureRequest.CONTROL_AE_MODE_ON)
                }
                captureBuilder = builder
                camera.createCaptureSession(
                    listOf(previewSurface, reader.surface),
                    sessionCallback,
                    cameraHandler
                )
            } catch (e: Exception) {
                Log.e(TAG, "Failed to create session", e)
            }
        }

        override fun onDisconnected(camera: CameraDevice) {
            camera.close()
            cameraDevice = null
        }

        override fun onError(camera: CameraDevice, error: Int) {
            camera.close()
            cameraDevice = null
            Log.e(TAG, "Camera error: $error")
        }
    }

    private val sessionCallback = object : CameraCaptureSession.StateCallback() {
        override fun onConfigured(session: CameraCaptureSession) {
            cameraCaptureSession = session
            Log.d(TAG, "session configured")
            try {
                val builder = captureBuilder ?: return
                session.setRepeatingRequest(builder.build(), null, cameraHandler)
            } catch (e: Exception) {
                Log.e(TAG, "Failed to start preview", e)
            }
        }

        override fun onConfigureFailed(session: CameraCaptureSession) {
            Log.e(TAG, "Failed to configure session")
        }
    }

    override fun onImageAvailable(reader: ImageReader) {
        Log.d(TAG, "onImageAvailable fired, pending=${pendingPhotoPromise != null}")
        // Drain any images that arrive when no capture is pending (e.g. stray preview frames).
        cameraHandler.removeCallbacks(captureTimeout ?: Runnable {})
        captureTimeout = null
        val promise = pendingPhotoPromise
        if (promise == null) {
            var img = reader.acquireLatestImage()
            while (img != null) {
                img.close()
                img = reader.acquireLatestImage()
            }
            return
        }
        pendingPhotoPromise = null
        val image = reader.acquireLatestImage()
        if (image == null) {
            Log.e(TAG, "acquireLatestImage returned null")
            mainHandler.post { promise.reject("capture_failed", "No image data returned.") }
            return
        }
        try {
            val buffer = image.planes[0].buffer
            val bytes = ByteArray(buffer.remaining())
            buffer.get(bytes)
            val file = File(context.cacheDir, "arena-${System.currentTimeMillis()}.jpg")
            FileOutputStream(file).use { it.write(bytes) }
            val result = Arguments.createMap().apply {
                putString("path", file.absolutePath)
                putDouble("capturedAt", System.currentTimeMillis().toDouble())
            }
            mainHandler.post { promise.resolve(result) }
            Log.d(TAG, "photo saved: ${file.absolutePath}")
        } catch (e: Exception) {
            Log.e(TAG, "Save failed", e)
            mainHandler.post { promise.reject("capture_failed", e.message ?: "Could not save the photo.", e) }
        } finally {
            image.close()
        }
    }

    private fun closeCamera() {
        cameraHandler.removeCallbacks(captureTimeout ?: Runnable {})
        captureTimeout = null
        val pending = pendingPhotoPromise
        pendingPhotoPromise = null
        if (pending != null) {
            mainHandler.post { pending.reject("camera_closed", "The camera was closed before the photo was captured.") }
        }
        try {
            cameraCaptureSession?.stopRepeating()
        } catch (_: Exception) {}
        try {
            cameraCaptureSession?.close()
        } catch (_: Exception) {}
        cameraCaptureSession = null
        try {
            cameraDevice?.close()
        } catch (_: Exception) {}
        cameraDevice = null
        try {
            imageReader?.close()
        } catch (_: Exception) {}
        imageReader = null
        captureBuilder = null
    }

    override fun onDetachedFromWindow() {
        closeCamera()
        super.onDetachedFromWindow()
        cameraThread.quitSafely()
    }
}
