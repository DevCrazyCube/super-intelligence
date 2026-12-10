package io.github.devcrazycube.si_phone

import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

// What SI on the phone needs from Android itself: links from pings (si://session/<id>), opening links in other apps,
// going to the background on Back, the phone's name for pairing, and the left edge for opening SI's sidebar.
class MainActivity : FlutterActivity() {
    private var channel: MethodChannel? = null

    override fun configureFlutterEngine(engine: FlutterEngine) {
        super.configureFlutterEngine(engine)
        channel = MethodChannel(engine.dartExecutor.binaryMessenger, "si/android").also {
            it.setMethodCallHandler { call, result ->
                when (call.method) {
                    "initialLink" -> result.success(intent?.data?.toString())
                    "model" -> result.success(Build.MODEL)
                    "background" -> { moveTaskToBack(true); result.success(true) }
                    "open" -> {
                        val url = call.arguments as? String
                        try {
                            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                            result.success(true)
                        } catch (e: ActivityNotFoundException) {
                            result.success(false)
                        }
                    }
                    else -> result.notImplemented()
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        intent.data?.let { channel?.invokeMethod("link", it.toString()) }
    }

    // Android's back gesture starts at the screen's edges; keep a band of the left edge for swiping SI's sidebar open
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (!hasFocus || Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
        val v = window.decorView
        val d = resources.displayMetrics.density
        val h = (200 * d).toInt()
        val top = (v.height - h) / 2
        v.systemGestureExclusionRects = listOf(Rect(0, top, (32 * d).toInt(), top + h))
    }
}
