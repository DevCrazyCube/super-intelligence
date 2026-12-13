package io.github.devcrazycube.si_phone

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import android.os.Handler
import android.os.Looper
import java.io.File
import java.util.concurrent.Executors

// The app updating itself, Android's side (Update.kt asks GitHub and checks the download). When the app comes to the
// front it asks GitHub, at most every six hours, and the page's Settings show a newer version with Update. Update
// downloads the APK into the app's own cache, checks it, and hands it to Android's PackageInstaller in a session.
// Android shows its own dialog to confirm (and the first time, asks to allow installs from SI), checks the APK is
// signed with the same key as this app, and replaces it in place, so its data and the pairing stay. Where things stand
// goes to the page through MainActivity: {"current", "state", "checked", "newer", "latest", "error", "progress",
// "confirm"}. Android won't show its dialog while the app is in the background (someone left during the download):
// then "confirm" is true, and Update again shows it.
object Updater {
    private val work = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    @Volatile private var state = "idle"
    @Volatile private var error: Map<String, String>? = null
    @Volatile private var progress: Double? = null
    // the session being installed, and Android's dialog to confirm it once Android asks for that
    @Volatile private var session = -1
    @Volatile private var confirm: Intent? = null
    /** MainActivity, while it's there: told whenever something changes */
    @Volatile var listener: ((Map<String, Any?>) -> Unit)? = null

    private fun prefs(c: Context) = c.getSharedPreferences("update", Context.MODE_PRIVATE)
    private fun dir(c: Context) = File(c.cacheDir, "update")

    fun current(c: Context): String = try { c.packageManager.getPackageInfo(c.packageName, 0).versionName ?: "" } catch (_: Exception) { "" }

    // the newer app GitHub last told of, kept so the app knows it without asking again
    private fun latest(c: Context): Release? {
        val p = prefs(c)
        val v = p.getString("version", null) ?: return null
        val r = Release(v, p.getString("tag", "")!!, p.getString("url", "")!!, p.getLong("size", 0), p.getString("sha256", "")!!, p.getString("page", "")!!)
        return r.takeIf { Update.compare(it.version, current(c)) == 1 }
    }
    private fun keep(c: Context, r: Release?) {
        val e = prefs(c).edit().putLong("checked", System.currentTimeMillis())
        if (r == null) e.remove("version") else e.putString("version", r.version).putString("tag", r.tag).putString("url", r.url)
            .putLong("size", r.size).putString("sha256", r.sha256).putString("page", r.page)
        e.apply()
    }

    fun state(c: Context): Map<String, Any?> {
        val l = latest(c)
        val checked = prefs(c).getLong("checked", 0)
        return mapOf("current" to current(c), "state" to state, "checked" to (if (checked > 0) checked else null), "newer" to (l != null),
            "latest" to l?.version, "error" to error, "progress" to progress, "confirm" to (state == "installing" && confirm != null))
    }
    private fun tell(c: Context) { val s = state(c); main.post { listener?.invoke(s) } }
    private fun set(c: Context, s: String, err: Map<String, String>? = error, p: Double? = null) { state = s; error = err; progress = p; tell(c) }
    private fun oops(w: String, e: Exception) = mapOf("when" to w, "text" to (if (e is UpdateError) e.message ?: "" else "Something went wrong: ${e.message}"))

    /** what the page asks: "state", "auto" (when the app comes to the front), "check" (Check now) or "install"; answers
     *  with where things stand, and tells the listener as it goes on */
    fun ask(c0: Context, mode: String): Map<String, Any?> {
        val c = c0.applicationContext
        val now = System.currentTimeMillis()
        // back at the front with the session gone: Android dropped it without saying so
        if (mode == "auto" && state == "installing" && confirm != null && session >= 0 &&
            (try { c.packageManager.packageInstaller.getSessionInfo(session) } catch (_: Exception) { null }) == null) done(c, ABORTED)
        when (mode) {
            "auto", "check" -> if (state == "idle" && Update.due(prefs(c).getLong("checked", 0), now, if (mode == "auto") Update.EVERY else Update.AGAIN)) {
                set(c, "checking", null)
                work.execute {
                    try { keep(c, Update.check(current(c))); set(c, "idle", null) }
                    catch (e: Exception) { prefs(c).edit().putLong("checked", System.currentTimeMillis()).apply(); set(c, "idle", oops("check", e)) }
                }
            }
            "install" -> {
                val r = latest(c)
                if (state == "idle" && r != null) { set(c, "downloading", null, 0.0); work.execute { install(c, r) } }
                else if (state == "installing") confirm?.let { show(c, it) }
            }
        }
        return state(c)
    }

    /** the newer release's page, for What's new: GitHub's own, or nothing */
    fun page(c: Context): String? = latest(c)?.page?.takeIf { it.startsWith("${Update.WEB}/${Update.REPO}/releases/tag/") }

    private fun install(c: Context, r: Release) {
        try {
            var shown = -1
            val f = Update.download(r, dir(c)) { n, size -> val p = (100 * n / size).toInt(); if (p != shown) { shown = p; set(c, "downloading", null, n.toDouble() / size) } }
            // checked on the way: its size and sha256 are GitHub's
            set(c, "installing")
            val pi = c.packageManager.packageInstaller
            val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
            params.setAppPackageName(c.packageName)
            params.setSize(f.length())
            val id = pi.createSession(params)
            session = id
            pi.openSession(id).use { s ->
                s.openWrite("si-phone.apk", 0, f.length()).use { out -> f.inputStream().use { it.copyTo(out) }; s.fsync(out) }
                // Android's answer comes to UpdateResult: first that it needs the person to confirm, then how it went
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
                s.commit(PendingIntent.getBroadcast(c, id, Intent(c, UpdateResult::class.java), flags).intentSender)
            }
        } catch (e: Exception) {
            if (session >= 0) try { c.packageManager.packageInstaller.abandonSession(session) } catch (_: Exception) { }
            session = -1; confirm = null
            dir(c).deleteRecursively()
            set(c, "idle", oops("install", e))
        }
    }

    /** PackageInstaller's answer: Android's dialog to confirm, or how the install went */
    fun result(c0: Context, i: Intent) {
        val c = c0.applicationContext
        val st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            @Suppress("DEPRECATION")
            val confirm = if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java) else i.getParcelableExtra(Intent.EXTRA_INTENT)
            if (confirm == null) return done(c, "Android couldn’t show its dialog to confirm the update.")
            this.confirm = confirm
            tell(c)
            return show(c, confirm)
        }
        done(c, when (st) {
            PackageInstaller.STATUS_SUCCESS -> null
            PackageInstaller.STATUS_FAILURE_ABORTED -> ABORTED
            PackageInstaller.STATUS_FAILURE_BLOCKED -> "Android blocked the update."
            PackageInstaller.STATUS_FAILURE_CONFLICT -> "Android refused it: it isn’t signed like this app, or conflicts with it."
            PackageInstaller.STATUS_FAILURE_INCOMPATIBLE -> "This phone can’t run that version."
            PackageInstaller.STATUS_FAILURE_INVALID -> "Android says the download isn’t a valid app."
            PackageInstaller.STATUS_FAILURE_STORAGE -> "There isn’t enough room on this phone for the update."
            else -> "Android couldn’t install it" + (i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)?.let { ": $it" } ?: ".")
        })
    }
    private const val ABORTED = "The update was cancelled, so nothing changed."
    private fun show(c: Context, confirm: Intent) {
        try { c.startActivity(Intent(confirm).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: Exception) { }
    }
    private fun done(c: Context, err: String?) {
        session = -1; confirm = null
        dir(c).deleteRecursively()
        set(c, "idle", err?.let { mapOf("when" to "install", "text" to it) })
    }

    /** a download an earlier run left behind */
    fun tidy(c: Context) { if (state == "idle") dir(c).deleteRecursively() }
}

/** where PackageInstaller answers (not exported: only Android, through the session's PendingIntent, reaches it) */
class UpdateResult : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) = Updater.result(c, i)
}
