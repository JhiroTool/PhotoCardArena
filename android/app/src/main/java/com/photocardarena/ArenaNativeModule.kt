package com.photocardarena

import android.app.Activity
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.MediaStore
import android.util.Base64
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.label.ImageLabeler
import com.google.mlkit.vision.label.ImageLabeling
import com.google.mlkit.vision.label.defaults.ImageLabelerOptions
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.roundToInt

class ArenaNativeModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private val executor = Executors.newSingleThreadExecutor()
    private val labeler: ImageLabeler by lazy {
        ImageLabeling.getClient(ImageLabelerOptions.DEFAULT_OPTIONS)
    }

    override fun getName(): String = "ArenaNative"

    // ------------------------------------------------------------ analysis

    @ReactMethod
    fun analyzeImage(path: String, promise: Promise) {
        executor.execute {
            try {
                val result = ImageAnalyzer.analyze(path)
                if (result == null) {
                    promise.reject("decode_failed", "The photo could not be read.")
                    return@execute
                }
                val (m, bitmap) = result
                val map = Arguments.createMap().apply {
                    putString("uri", path)
                    putInt("width", m.width)
                    putInt("height", m.height)
                    putDouble("capturedAt", m.capturedAt.toDouble())
                    putBoolean("exifTime", m.exifTime)
                    putDouble("laplacianVariance", m.laplacianVariance)
                    putDouble("meanLuma", m.meanLuma)
                    putDouble("stdLuma", m.stdLuma)
                    putDouble("meanSaturation", m.meanSaturation)
                    putDouble("colorfulness", m.colorfulness)
                    putDouble("thirdsBalance", m.thirdsBalance)
                    putDouble("darkRatio", m.darkRatio)
                    putDouble("brightRatio", m.brightRatio)
                    putArray("labels", Arguments.createArray())
                    val colors = Arguments.createArray()
                    m.dominantColors.forEach { colors.pushString(it) }
                    putArray("dominantColors", colors)
                }

                try {
                    labeler.process(InputImage.fromBitmap(bitmap, 0))
                        .addOnSuccessListener { labels: List<com.google.mlkit.vision.label.ImageLabel> ->
                            val array = Arguments.createArray()
                            labels
                                .sortedByDescending { it.confidence }
                                .take(8)
                                .forEach { label ->
                                    val item = Arguments.createMap()
                                    item.putString("text", label.text)
                                    item.putDouble("confidence", label.confidence.toDouble())
                                    array.pushMap(item)
                                }
                            map.putArray("labels", array)
                            if (!bitmap.isRecycled) bitmap.recycle()
                            promise.resolve(map)
                        }
                        .addOnFailureListener {
                            // Detector unavailable: the scorer falls back to colour + light.
                            if (!bitmap.isRecycled) bitmap.recycle()
                            promise.resolve(map)
                        }
                } catch (e: Exception) {
                    if (!bitmap.isRecycled) bitmap.recycle()
                    promise.resolve(map)
                }
            } catch (e: Exception) {
                promise.reject("analyze_failed", e.message ?: "Could not analyse the photo.", e)
            }
        }
    }

    @ReactMethod
    fun readExifTime(path: String, promise: Promise) {
        try {
            val exif = ExifInterface(path)
            val raw = exif.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL)
                ?: exif.getAttribute(ExifInterface.TAG_DATETIME)
            if (raw == null) {
                promise.resolve(null)
                return
            }
            val parsed = java.text.SimpleDateFormat("yyyy:MM:dd HH:mm:ss", java.util.Locale.US)
                .parse(raw)
            promise.resolve(parsed?.time?.toDouble())
        } catch (e: Exception) {
            promise.resolve(null)
        }
    }

    @ReactMethod
    fun getDetectorInfo(promise: Promise) {
        val map = Arguments.createMap().apply {
            putString("detector", "ML Kit Image Labeling (bundled model)")
            putBoolean("bundled", true)
            putBoolean("offline", true)
            putString(
                "details",
                "com.google.mlkit:image-labeling 17.0.9. The label model ships inside the APK, so labelling runs with no network."
            )
        }
        promise.resolve(map)
    }

    // -------------------------------------------------------------- files

    @ReactMethod
    fun importToCollection(sourcePath: String, id: String, promise: Promise) {
        executor.execute {
            try {
                val dir = File(reactContext.filesDir, "cards")
                if (!dir.exists()) dir.mkdirs()
                val target = File(dir, "$id.jpg")
                if (!target.exists()) {
                    var bitmap = decodeRotated(sourcePath, 1600)
                        ?: throw IllegalStateException("Could not decode $sourcePath")
                    var scaled = bitmap
                    val longest = max(bitmap.width, bitmap.height)
                    if (longest > 1600) {
                        val ratio = 1600f / longest
                        scaled = Bitmap.createScaledBitmap(
                            bitmap,
                            max(1, (bitmap.width * ratio).roundToInt()),
                            max(1, (bitmap.height * ratio).roundToInt()),
                            true
                        )
                    }
                    FileOutputStream(target).use { out ->
                        scaled.compress(Bitmap.CompressFormat.JPEG, 92, out)
                    }
                    if (scaled !== bitmap) scaled.recycle()
                    bitmap.recycle()
                }
                promise.resolve(target.absolutePath)
            } catch (e: Exception) {
                promise.reject("import_failed", e.message ?: "Could not store the photo.", e)
            }
        }
    }

    private fun decodeRotated(path: String, maxSide: Int): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(path, bounds)
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
        var sample = 1
        while (max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxSide) {
            sample *= 2
        }
        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
        val decoded = BitmapFactory.decodeFile(path, opts) ?: return null
        val rotation = try {
            when (ExifInterface(path).getAttributeInt(
                ExifInterface.TAG_ORIENTATION,
                ExifInterface.ORIENTATION_NORMAL
            )) {
                ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                else -> 0f
            }
        } catch (_: Exception) {
            0f
        }
        if (rotation == 0f) return decoded
        val matrix = Matrix().apply { postRotate(rotation) }
        val rotated = Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)
        if (rotated !== decoded) decoded.recycle()
        return rotated
    }

    @ReactMethod
    fun deleteFile(path: String, promise: Promise) {
        try {
            val file = File(path)
            val insideApp = file.canonicalPath.startsWith(reactContext.filesDir.canonicalPath) ||
                file.canonicalPath.startsWith(reactContext.cacheDir.canonicalPath)
            if (insideApp && file.exists()) {
                file.delete()
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("delete_failed", e.message, e)
        }
    }

    // ------------------------------------------------------------- picker

    @ReactMethod
    fun pickImage(promise: Promise) {
        val activity = currentActivity
        if (activity == null) {
            promise.reject("no_activity", "The app is not in the foreground.")
            return
        }
        pendingPick = promise
        val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
            type = "image/*"
            addCategory(Intent.CATEGORY_OPENABLE)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        try {
            activity.startActivityForResult(Intent.createChooser(intent, "Pick a photo"), REQUEST_PICK)
        } catch (e: Exception) {
            pendingPick = null
            promise.reject("picker_failed", e.message, e)
        }
    }

    // -------------------------------------------------------------- store

    @ReactMethod
    fun readStore(promise: Promise) {
        try {
            val file = File(reactContext.filesDir, "arena-store.json")
            if (!file.exists()) {
                promise.resolve(null)
            } else {
                promise.resolve(file.readText())
            }
        } catch (e: Exception) {
            promise.reject("read_failed", e.message, e)
        }
    }

    @ReactMethod
    fun writeStore(json: String, promise: Promise) {
        executor.execute {
            try {
                val temp = File(reactContext.filesDir, "arena-store.json.tmp")
                temp.writeText(json)
                val target = File(reactContext.filesDir, "arena-store.json")
                if (!temp.renameTo(target)) {
                    target.writeText(json)
                    temp.delete()
                }
                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("write_failed", e.message, e)
            }
        }
    }

    @ReactMethod
    fun readAuthSession(promise: Promise) {
        try {
            val file = File(reactContext.filesDir, "auth-session.json")
            if (!file.exists()) {
                promise.resolve(null)
            } else {
                promise.resolve(file.readText())
            }
        } catch (e: Exception) {
            promise.reject("read_failed", e.message, e)
        }
    }

    @ReactMethod
    fun writeAuthSession(json: String, promise: Promise) {
        executor.execute {
            try {
                val temp = File(reactContext.filesDir, "auth-session.json.tmp")
                temp.writeText(json)
                val target = File(reactContext.filesDir, "auth-session.json")
                if (!temp.renameTo(target)) {
                    target.writeText(json)
                    temp.delete()
                }
                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("write_failed", e.message, e)
            }
        }
    }

    @ReactMethod
    fun readCardFileBase64(path: String, promise: Promise) {
        executor.execute {
            try {
                val clean = if (path.startsWith("file://")) path.removePrefix("file://") else path
                val file = File(clean)
                if (!file.exists()) {
                    promise.reject("missing_file", "The card photo file is missing.")
                    return@execute
                }
                val bytes = file.readBytes()
                promise.resolve(Base64.encodeToString(bytes, Base64.NO_WRAP))
            } catch (e: Exception) {
                promise.reject("read_failed", e.message, e)
            }
        }
    }

    // ------------------------------------------------------ save / share

    @ReactMethod
    fun saveToGallery(path: String, fileName: String, promise: Promise) {
        try {
            val source = File(path)
            if (!source.exists()) {
                promise.reject("missing_file", "The rendered card file is missing.")
                return
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val resolver = reactContext.contentResolver
                val values = ContentValues().apply {
                    put(MediaStore.Images.Media.DISPLAY_NAME, fileName)
                    put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                    put(
                        MediaStore.Images.Media.RELATIVE_PATH,
                        Environment.DIRECTORY_PICTURES + "/PhotoCardArena"
                    )
                    put(MediaStore.Images.Media.IS_PENDING, 1)
                }
                val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                    ?: throw IllegalStateException("The gallery refused the file.")
                resolver.openOutputStream(uri)?.use { out ->
                    FileInputStream(source).use { input -> input.copyTo(out) }
                } ?: throw IllegalStateException("Could not open the gallery file.")
                values.clear()
                values.put(MediaStore.Images.Media.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
                promise.resolve(uri.toString())
            } else {
                val dir = File(
                    Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
                    "PhotoCardArena"
                )
                if (!dir.exists()) dir.mkdirs()
                val target = File(dir, fileName)
                FileInputStream(source).use { input ->
                    FileOutputStream(target).use { out -> input.copyTo(out) }
                }
                MediaScannerConnection.scanFile(
                    reactContext,
                    arrayOf(target.absolutePath),
                    arrayOf("image/png"),
                    null
                )
                promise.resolve(Uri.fromFile(target).toString())
            }
        } catch (e: Exception) {
            promise.reject("save_failed", e.message ?: "Could not save to the gallery.", e)
        }
    }

    @ReactMethod
    fun shareFile(path: String, mime: String, title: String, promise: Promise) {
        try {
            val file = File(path)
            if (!file.exists()) {
                promise.reject("missing_file", "The card file is missing.")
                return
            }
            val uri = FileProvider.getUriForFile(
                reactContext,
                "${reactContext.packageName}.fileprovider",
                file
            )
            val send = Intent(Intent.ACTION_SEND).apply {
                type = mime
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(Intent.EXTRA_TEXT, title)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            val chooser = Intent.createChooser(send, title).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            reactContext.startActivity(chooser)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("share_failed", e.message ?: "No app can share this card.", e)
        }
    }

    @ReactMethod
    fun hapticTick() {
        try {
            val vibrator = reactContext.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createOneShot(12, 90))
                } else {
                    @Suppress("DEPRECATION")
                    vibrator.vibrate(12)
                }
            }
        } catch (_: Exception) {
            // Haptics are optional.
        }
    }

    companion object {
        const val REQUEST_PICK = 48211
        private var pendingPick: Promise? = null

        fun onActivityResult(context: Context, requestCode: Int, resultCode: Int, data: Intent?) {
            if (requestCode != REQUEST_PICK) return
            val promise = pendingPick ?: return
            pendingPick = null
            if (resultCode != Activity.RESULT_OK || data?.data == null) {
                promise.resolve(null)
                return
            }
            val uri = data.data!!
            try {
                val dir = File(context.cacheDir, "picked")
                if (!dir.exists()) dir.mkdirs()
                val target = File(dir, "pick-${System.currentTimeMillis()}.jpg")
                context.contentResolver.openInputStream(uri)?.use { input ->
                    FileOutputStream(target).use { out -> input.copyTo(out) }
                } ?: throw IllegalStateException("Could not open the picked photo.")
                promise.resolve(target.absolutePath)
            } catch (e: Exception) {
                promise.reject("pick_failed", e.message ?: "Could not read the picked photo.", e)
            }
        }
    }
}
