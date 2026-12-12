package io.github.devcrazycube.si_phone

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.Network
import android.net.Uri
import android.os.Build
import android.os.IBinder

// While pings are on, keeps a line open to the computer's ntfy topic (Pings.kt), so they come with SI closed and the
// phone asleep, and shows each one on the "Needs you" channel; a tap opens the session it's about. It's a foreground
// service of type remoteMessaging: it carries messages from the person's own computer to their phone, it has no daily
// time limit (dataSync gets six hours a day from Android 15), it needs no other permission first (connectedDevice
// wants Bluetooth, USB or the like), and Android lets it start after the phone boots. Its ongoing notice is on a
// silent channel of its own, "Ready for pings", which can be turned off without stopping the pings.
class PingService : Service() {
    companion object {
        const val NEEDS = "needs"
        const val READY = "ready"
        @Volatile private var live: PingService? = null

        fun prefs(c: Context): SharedPreferences = c.getSharedPreferences("pings", Context.MODE_PRIVATE)

        /** where pings come from, as the computer said (phone:topic): <server>/<topic>, or null when they're off */
        fun set(c: Context, url: String?) {
            val p = prefs(c)
            if (url != p.getString("url", null)) p.edit().putString("url", url).remove("id").remove("time").apply()
            sync(c)
        }

        /** runs the service while there's a topic, and stops it when there isn't */
        fun sync(c: Context) {
            val i = Intent(c, PingService::class.java)
            if (prefs(c).getString("url", null) == null) { c.stopService(i); return }
            live?.let { it.listen(); return }
            try {
                if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i) else c.startService(i)
            } catch (_: Exception) {
                // Android 12 and later don't let an app in the background start one: it starts when SI next opens
            }
        }

        fun channels(c: Context) {
            if (Build.VERSION.SDK_INT < 26) return
            val nm = c.getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(NotificationChannel(NEEDS, "Needs you", NotificationManager.IMPORTANCE_HIGH).apply {
                description = "A session on your computer needs you"
            })
            nm.createNotificationChannel(NotificationChannel(READY, "Ready for pings", NotificationManager.IMPORTANCE_MIN).apply {
                description = "Shows while SI waits for pings. Turn it off to hide it; pings still come."
                setShowBadge(false)
            })
        }
    }

    private var pings: Pings? = null
    @Volatile private var net: Network? = null
    private val cm by lazy { getSystemService(ConnectivityManager::class.java) }
    // a new network (Wi-Fi to mobile data and back, or back after none): the line may be on the old one, so reach the
    // topic again at once instead of waiting for it to time out
    private val watch = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(n: Network) { val was = net; net = n; if (was != n) pings?.kick() }
        override fun onLost(n: Network) { if (n == net) { net = null; pings?.kick() } }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        channels(this)
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(1, ready(), ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING)
            else startForeground(1, ready())
        } catch (_: Exception) {
            stopSelf()
            return
        }
        live = this
        net = cm.activeNetwork
        try { cm.registerDefaultNetworkCallback(watch) } catch (_: Exception) { }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (live !== this) return START_NOT_STICKY
        listen()
        return START_STICKY
    }

    /** reads the topic the computer gave, and starts over on a new one */
    @Synchronized fun listen() {
        val p = prefs(this)
        val url = p.getString("url", null)
        if (url == null) { stopSelf(); return }
        if (pings?.topic == url) return
        pings?.stop()
        val n = Pings(url, p.getString("id", null), p.getLong("time", 0), show = ::show,
            keep = { id, t -> p.edit().putString("id", id).putLong("time", t).apply() },
            online = { cm.activeNetwork != null })
        pings = n
        Thread(n::run, "si-pings").apply { isDaemon = true; start() }
    }

    override fun onDestroy() {
        if (live === this) live = null
        pings?.stop()
        pings = null
        try { cm.unregisterNetworkCallback(watch) } catch (_: Exception) { }
        super.onDestroy()
    }

    @Suppress("DEPRECATION")
    private fun builder(channel: String): Notification.Builder =
        if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, channel) else Notification.Builder(this)

    @Suppress("DEPRECATION")
    private fun ready(): Notification {
        val tap = PendingIntent.getActivity(this, 1, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        return builder(READY)
            .setSmallIcon(R.drawable.ic_ping)
            .setContentTitle("Ready for pings")
            .setContentText("Hold to hide this. Pings still come.")
            .setOngoing(true)
            .setShowWhen(false)
            .setContentIntent(tap)
            .setPriority(Notification.PRIORITY_MIN)
            .build()
    }

    // one notification a session: a newer ping for it takes the place of the one before. Only the generic line shows,
    // so the lock screen may show it too
    @Suppress("DEPRECATION")
    private fun show(p: Ping) {
        val session = p.session ?: "main"
        val open = Intent(this, MainActivity::class.java)
            .setAction(Intent.ACTION_VIEW)
            .setData(Uri.parse("si://session/$session"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val tap = PendingIntent.getActivity(this, 2, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = builder(NEEDS)
            .setSmallIcon(R.drawable.ic_ping)
            .setContentTitle("SI")
            .setContentText(p.text)
            .setWhen(if (p.time > 0) p.time * 1000 else System.currentTimeMillis())
            .setShowWhen(true)
            .setAutoCancel(true)
            .setContentIntent(tap)
            .setCategory(Notification.CATEGORY_MESSAGE)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setPriority(Notification.PRIORITY_HIGH)
            .build()
        try { getSystemService(NotificationManager::class.java).notify(session, 2, n) } catch (_: Exception) { }
    }
}

/** after the phone starts, and after SI is updated: back to waiting for pings, if they're on */
class PingsStart : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (i.action == Intent.ACTION_BOOT_COMPLETED || i.action == Intent.ACTION_MY_PACKAGE_REPLACED) PingService.sync(c)
    }
}
