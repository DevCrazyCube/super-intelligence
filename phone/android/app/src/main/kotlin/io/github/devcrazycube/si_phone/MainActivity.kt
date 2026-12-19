package io.github.devcrazycube.si_phone

import android.app.NotificationManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

// What SI on the phone needs from Android itself: links from pings (si://session/<id>), opening links in other apps,
// going to the background on Back, the phone's name for pairing, the left edge for opening SI's sidebar, pings: the
// topic they come from (PingService) and whether Android lets SI show them, the app's own updates (Updater), and the
// phone's own picker for the chat's paperclip (Picks).
class MainActivity : FlutterActivity() {
    private var channel: MethodChannel? = null
    private var asking: MethodChannel.Result? = null
    private var picking: MethodChannel.Result? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        PingService.channels(this)
        Updater.tidy(this)
    }

    // pings that were on when SI last ran: waiting for them again, if Android stopped that (after boot it's PingsStart)
    override fun onResume() {
        super.onResume()
        PingService.sync(this)
    }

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
                    // <server>/<topic> while pings are on, null when they're off or the phone forgot the computer
                    "pings" -> { PingService.set(this, call.arguments as? String); result.success(true) }
                    "notices" -> notices(call.arguments as? String ?: "check", result)
                    // the page's file input: {"multiple": bool, "images": bool}; answers the picked files' addresses
                    "pick" -> pick(call.argument<Boolean>("multiple") == true, call.argument<Boolean>("images") != false, result)
                    "version" -> result.success(Updater.current(this))
                    // the app's own updates: "state", "auto", "check", "install", or "open" for the release's page
                    "update" -> {
                        val mode = call.arguments as? String ?: "state"
                        if (mode == "open") Updater.page(this)?.let { u ->
                            try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: ActivityNotFoundException) { }
                        }
                        result.success(Updater.ask(this, mode))
                    }
                    else -> result.notImplemented()
                }
            }
        }
        // how an update goes on, as it goes
        Updater.listener = { s -> channel?.invokeMethod("update", s) }
    }

    // Whether Android lets SI show pings: "yes", "no", or "ask" before SI has asked (Android 13 and later). "check"
    // only says; "auto" asks once, the first time pings are on; "allow" is the person tapping Allow in SI's Settings:
    // Android's question again if it still asks, or else its notification settings for SI.
    private fun notices(mode: String, result: MethodChannel.Result) {
        val now = noticeState()
        if (now == "yes" || mode == "check") return result.success(now)
        val p = PingService.prefs(this)
        val asked = p.getBoolean("asked", false)
        val canAsk = Build.VERSION.SDK_INT >= 33 && checkSelfPermission(NOTIFY) != PackageManager.PERMISSION_GRANTED &&
            (!asked || shouldShowRequestPermissionRationale(NOTIFY))
        if (mode == "auto" && asked) return result.success(now)
        if (canAsk && asking == null) {
            p.edit().putBoolean("asked", true).apply()
            asking = result
            requestPermissions(arrayOf(NOTIFY), ASK)
            return
        }
        if (mode == "allow") noticeSettings()
        result.success(now)
    }

    private fun noticeState(): String {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(NOTIFY) != PackageManager.PERMISSION_GRANTED)
            return if (PingService.prefs(this).getBoolean("asked", false)) "no" else "ask"
        val nm = getSystemService(NotificationManager::class.java)
        if (!nm.areNotificationsEnabled()) return "no"
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(PingService.NEEDS)?.importance == NotificationManager.IMPORTANCE_NONE) return "no"
        return "yes"
    }

    // SI's notifications in Android's settings, or only "Needs you" when that's the one turned off
    private fun noticeSettings() {
        val nm = getSystemService(NotificationManager::class.java)
        val i = when {
            Build.VERSION.SDK_INT >= 26 && nm.areNotificationsEnabled() -> Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, packageName).putExtra(Settings.EXTRA_CHANNEL_ID, PingService.NEEDS)
            Build.VERSION.SDK_INT >= 26 -> Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
            else -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
        }
        try { startActivity(i) } catch (_: ActivityNotFoundException) { }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != ASK) return
        asking?.success(noticeState())
        asking = null
    }

    // Android's own picker: the phone's pictures and files (Google Photos, Downloads, Drive), never the computer's
    private fun pick(multiple: Boolean, images: Boolean, result: MethodChannel.Result) {
        picking?.success(emptyList<String>())
        picking = result
        val i = Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(if (images) "image/*" else "*/*")
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple)
        try {
            startActivityForResult(i, PICK)
        } catch (_: ActivityNotFoundException) {
            picking = null
            result.success(emptyList<String>())
        }
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != PICK) return
        val r = picking ?: return
        picking = null
        val got = mutableListOf<Uri>()
        val clip = data?.clipData
        if (resultCode == RESULT_OK && clip != null) for (k in 0 until clip.itemCount) clip.getItemAt(k).uri?.let { got += it }
        else if (resultCode == RESULT_OK) data?.data?.let { got += it }
        if (got.isEmpty()) return r.success(emptyList<String>())
        // copies of what SI can't take are made off the main thread
        Thread { val out = Picks.ready(this, got.take(10)); runOnUiThread { r.success(out) } }.start()
    }

    override fun onDestroy() {
        asking?.success(noticeState())
        asking = null
        picking?.success(emptyList<String>())
        picking = null
        Updater.listener = null
        super.onDestroy()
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

    private companion object {
        const val NOTIFY = "android.permission.POST_NOTIFICATIONS"
        const val ASK = 7
        const val PICK = 0x5106
    }
}
