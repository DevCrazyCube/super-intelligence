package io.github.devcrazycube.si_phone

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import java.io.File
import java.io.FileOutputStream
import kotlin.math.roundToInt

// Photos and files picked on the phone for a chat (the paperclip), made ready for the page, which sends them over the
// line to SI on the computer. SI shows PNG, JPEG, WebP and GIF as pictures; a photo it can't (HEIC, say), or one too
// big to send quickly, becomes a JPEG of at most 2048 px on its long side, turned the way the camera held it. Other
// files go as they are. Each pick clears the last one's copies.
object Picks {
    private val TAKES = setOf("image/png", "image/jpeg", "image/webp", "image/gif")
    private const val BIG = 5L * 1024 * 1024
    private const val EDGE = 2048

    fun ready(c: Context, picked: List<Uri>): List<String> {
        val dir = File(c.cacheDir, "picks").apply { deleteRecursively(); mkdirs() }
        return picked.mapIndexed { n, u -> try { one(c, u, File(dir, "picture-${n + 1}.jpg")) } catch (_: Exception) { u.toString() } }
    }

    private fun one(c: Context, u: Uri, out: File): String {
        val type = c.contentResolver.getType(u) ?: return u.toString()
        if (!type.startsWith("image/")) return u.toString()
        val size = c.contentResolver.query(u, arrayOf(OpenableColumns.SIZE), null, null, null)?.use {
            if (it.moveToFirst() && !it.isNull(0)) it.getLong(0) else -1L
        } ?: -1L
        if (type in TAKES && size in 1..BIG) return u.toString()
        val b = decode(c, u) ?: return u.toString()
        FileOutputStream(out).use { b.compress(Bitmap.CompressFormat.JPEG, 88, it) }
        b.recycle()
        return Uri.fromFile(out).toString()
    }

    private fun decode(c: Context, u: Uri): Bitmap? {
        if (Build.VERSION.SDK_INT >= 28) return ImageDecoder.decodeBitmap(ImageDecoder.createSource(c.contentResolver, u)) { d, info, _ ->
            val w = info.size.width
            val h = info.size.height
            val k = EDGE.toFloat() / maxOf(w, h)
            if (k < 1) d.setTargetSize(maxOf(1, (w * k).roundToInt()), maxOf(1, (h * k).roundToInt()))
            d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        }
        // before Android 9: decode at a power of two near the size, then scale and turn it as the camera held it
        val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        c.contentResolver.openInputStream(u)?.use { BitmapFactory.decodeStream(it, null, o) }
        if (o.outWidth <= 0 || o.outHeight <= 0) return null
        var s = 1
        while (maxOf(o.outWidth, o.outHeight) / (s * 2) >= EDGE) s *= 2
        val b = c.contentResolver.openInputStream(u)?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = s }) } ?: return null
        val turn = c.contentResolver.openInputStream(u)?.use {
            when (ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                else -> 0f
            }
        } ?: 0f
        val k = minOf(1f, EDGE.toFloat() / maxOf(b.width, b.height))
        if (turn == 0f && k == 1f) return b
        val m = Matrix().apply { postScale(k, k); postRotate(turn) }
        return Bitmap.createBitmap(b, 0, 0, b.width, b.height, m, true).also { if (it !== b) b.recycle() }
    }
}
