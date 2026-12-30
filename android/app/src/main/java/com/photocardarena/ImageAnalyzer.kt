package com.photocardarena

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.media.ExifInterface
import kotlin.math.abs
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Reads the photo pixels on the device and turns them into the raw facts that
 * the TypeScript scorer uses. Everything here runs offline.
 */
object ImageAnalyzer {

    data class Metrics(
        val width: Int,
        val height: Int,
        val laplacianVariance: Double,
        val meanLuma: Double,
        val stdLuma: Double,
        val meanSaturation: Double,
        val colorfulness: Double,
        val thirdsBalance: Double,
        val darkRatio: Double,
        val brightRatio: Double,
        val capturedAt: Long,
        val exifTime: Boolean,
        val dominantColors: List<String>,
    )

    private const val PREVIEW = 320

    fun loadPreview(path: String): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(path, bounds)
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
            return null
        }
        var sample = 1
        while (bounds.outWidth / (sample * 2) >= PREVIEW &&
            bounds.outHeight / (sample * 2) >= PREVIEW
        ) {
            sample *= 2
        }
        val opts = BitmapFactory.Options().apply {
            inSampleSize = sample
            inPreferredConfig = Bitmap.Config.ARGB_8888
        }
        val decoded = BitmapFactory.decodeFile(path, opts) ?: return null
        val scale = min(1f, PREVIEW.toFloat() / max(decoded.width, decoded.height))
        if (scale >= 1f) {
            return decoded
        }
        val w = max(1, (decoded.width * scale).toInt())
        val h = max(1, (decoded.height * scale).toInt())
        val scaled = Bitmap.createScaledBitmap(decoded, w, h, true)
        if (scaled !== decoded) {
            decoded.recycle()
        }
        return scaled
    }

    fun analyze(path: String): Pair<Metrics, Bitmap>? {
        val bitmap = loadPreview(path) ?: return null
        val w = bitmap.width
        val h = bitmap.height
        val pixels = IntArray(w * h)
        bitmap.getPixels(pixels, 0, w, 0, 0, w, h)

        val luma = DoubleArray(w * h)
        var sum = 0.0
        var sumSat = 0.0
        var dark = 0
        var bright = 0
        var sumRg = 0.0
        var sumYb = 0.0
        var sumRg2 = 0.0
        var sumYb2 = 0.0

        for (i in pixels.indices) {
            val color = pixels[i]
            val r = (color shr 16) and 0xFF
            val g = (color shr 8) and 0xFF
            val b = color and 0xFF
            val y = 0.2126 * r + 0.7152 * g + 0.0722 * b
            luma[i] = y
            sum += y
            if (y < 40) dark++
            if (y > 225) bright++

            val mx = max(r, max(g, b)).toDouble()
            val mn = min(r, min(g, b)).toDouble()
            sumSat += if (mx <= 0.0) 0.0 else (mx - mn) / mx

            val rg = (r - g).toDouble()
            val yb = 0.5 * (r + g) - b
            sumRg += rg
            sumYb += yb
            sumRg2 += rg * rg
            sumYb2 += yb * yb
        }

        val n = pixels.size.toDouble()
        val meanLuma = sum / n
        var variance = 0.0
        for (value in luma) {
            val diff = value - meanLuma
            variance += diff * diff
        }
        val stdLuma = sqrt(variance / n)

        val meanRg = sumRg / n
        val meanYb = sumYb / n
        val stdRg = sqrt(max(0.0, sumRg2 / n - meanRg * meanRg))
        val stdYb = sqrt(max(0.0, sumYb2 / n - meanYb * meanYb))
        val colorfulness = sqrt(stdRg * stdRg + stdYb * stdYb) +
            0.3 * sqrt(meanRg * meanRg + meanYb * meanYb)

        // Laplacian variance: the classic blur / detail measure.
        var lapSum = 0.0
        var lapSum2 = 0.0
        var lapCount = 0.0
        val gridEnergy = DoubleArray(9)
        for (y in 1 until h - 1) {
            for (x in 1 until w - 1) {
                val i = y * w + x
                val lap = 4 * luma[i] - luma[i - 1] - luma[i + 1] -
                    luma[i - w] - luma[i + w]
                lapSum += lap
                lapSum2 += lap * lap
                lapCount += 1
                val gx = min(2, x * 3 / w)
                val gy = min(2, y * 3 / h)
                gridEnergy[gy * 3 + gx] += abs(lap)
            }
        }
        val lapMean = if (lapCount > 0) lapSum / lapCount else 0.0
        val laplacianVariance =
            if (lapCount > 0) (lapSum2 / lapCount) - (lapMean * lapMean) else 0.0

        // Composition: spread of edge energy over a 3x3 grid.
        // A photo with all its detail in one corner scores low.
        val totalEnergy = gridEnergy.sum()
        var entropy = 0.0
        if (totalEnergy > 0.0) {
            for (energy in gridEnergy) {
                val p = energy / totalEnergy
                if (p > 0.0) {
                    entropy -= p * ln(p)
                }
            }
        }
        val entropyNorm = if (totalEnergy > 0.0) entropy / ln(9.0) else 0.0

        var exifTime = false
        var capturedAt = 0L
        try {
            val exif = ExifInterface(path)
            val raw = exif.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL)
                ?: exif.getAttribute(ExifInterface.TAG_DATETIME)
            if (raw != null) {
                val parsed = java.text.SimpleDateFormat("yyyy:MM:dd HH:mm:ss", java.util.Locale.US)
                    .parse(raw)
                if (parsed != null) {
                    capturedAt = parsed.time
                    exifTime = true
                }
            }
        } catch (_: Exception) {
            // No EXIF. Fall back to the file date.
        }
        if (capturedAt == 0L) {
            capturedAt = java.io.File(path).lastModified()
            if (capturedAt == 0L) {
                capturedAt = System.currentTimeMillis()
            }
        }

        val colors = dominantColors(bitmap)

        return Pair(Metrics(
            width = w,
            height = h,
            laplacianVariance = laplacianVariance,
            meanLuma = meanLuma,
            stdLuma = stdLuma,
            meanSaturation = sumSat / n,
            colorfulness = colorfulness,
            thirdsBalance = entropyNorm,
            darkRatio = dark / n,
            brightRatio = bright / n,
            capturedAt = capturedAt,
            exifTime = exifTime,
            dominantColors = colors,
        ), bitmap)
    }

    private fun dominantColors(bitmap: Bitmap): List<String> {
        val small = Bitmap.createScaledBitmap(bitmap, 48, 48, false)
        val pixels = IntArray(48 * 48)
        small.getPixels(pixels, 0, 48, 0, 0, 48, 48)
        if (small !== bitmap) {
            small.recycle()
        }
        val buckets = HashMap<Int, Int>()
        for (color in pixels) {
            val r = (color shr 16) and 0xFF
            val g = (color shr 8) and 0xFF
            val b = color and 0xFF
            val key = ((r shr 4) shl 8) or ((g shr 4) shl 4) or (b shr 4)
            buckets[key] = (buckets[key] ?: 0) + 1
        }
        val sorted = buckets.entries.sortedByDescending { it.value }
        val result = ArrayList<String>()
        for (entry in sorted) {
            val key = entry.key
            val r = ((key shr 8) and 0xF) * 17
            val g = ((key shr 4) and 0xF) * 17
            val b = (key and 0xF) * 17
            val hex = String.format("#%02X%02X%02X", r, g, b)
            if (result.none { distance(it, hex) < 60 }) {
                result.add(hex)
            }
            if (result.size >= 4) break
        }
        if (result.isEmpty()) {
            result.add(String.format("#%06X", 0xFFFFFF and Color.GRAY))
        }
        return result
    }

    private fun distance(a: String, b: String): Int {
        val ar = a.substring(1, 3).toInt(16)
        val ag = a.substring(3, 5).toInt(16)
        val ab = a.substring(5, 7).toInt(16)
        val br = b.substring(1, 3).toInt(16)
        val bg = b.substring(3, 5).toInt(16)
        val bb = b.substring(5, 7).toInt(16)
        return abs(ar - br) + abs(ag - bg) + abs(ab - bb)
    }
}
