package io.github.devcrazycube.si_phone

import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

// The app's own updates, from the same GitHub releases as SI on the computer: the newest si-phone-<version>-arm64.apk
// in the latest release, when it's newer than this app. The download is checked against what GitHub's API says about
// it (its size and sha256) before Android is asked to install it, and Android itself checks that it's signed with the
// same key as this app. Only https, and only to GitHub: the API, the release's download, and the two hosts GitHub
// sends a download on to; a redirect anywhere else stops it. Releases aren't signed, so this trusts GitHub's checksum
// over TLS. Plain JVM, no Android, so scripts/shots/phone_update_unit.sh runs it against a stand-in; Updater.kt runs
// it on the phone.

/** what went wrong, said plainly, for Settings */
class UpdateError(message: String) : Exception(message)

/** a newer app: its version, the release's tag, the APK's link, size and sha256, and the release's page */
class Release(val version: String, val tag: String, val url: String, val size: Long, val sha256: String, val page: String)

object Update {
    const val REPO = "DevCrazyCube/super-intelligence"
    const val API = "https://api.github.com/repos/$REPO/releases/latest"
    const val WEB = "https://github.com"
    val HOSTS = setOf("api.github.com", "github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com")
    /** how often: when the app comes to the front, once six hours have gone by since it last asked; Check now once a minute */
    const val EVERY = 6 * 3600_000L
    const val AGAIN = 60_000L
    const val MAX = 512L shl 20

    const val OFFLINE = "SI couldn’t reach GitHub. Check the connection and try again."
    const val FOREIGN = "GitHub sent the download somewhere SI doesn’t trust, so it stopped."
    const val SIZE = "The download wasn’t the size GitHub gave, so SI didn’t install it."
    const val SUM = "The download didn’t match GitHub’s checksum, so SI didn’t install it."
    const val LIMITED = "GitHub is limiting how often SI may ask. It tries again later."

    private val VER = Regex("^(\\d{1,4})\\.(\\d{1,4})\\.(\\d{1,4})$")
    private val TAG = Regex("^v(\\d{1,4})\\.(\\d{1,4})\\.(\\d{1,4})$")
    private val APK = Regex("^si-phone-(\\d{1,4})\\.(\\d{1,4})\\.(\\d{1,4})-arm64\\.apk$")
    private val DIGEST = Regex("^sha256:([0-9a-f]{64})$")

    private fun parts(v: String?): List<Int>? = VER.matchEntire(v ?: "")?.groupValues?.drop(1)?.map { it.toInt() }

    /** 1 if a is newer than b, -1 if older, 0 if the same; null if either isn't a plain version (versionName "0.1.4") */
    fun compare(a: String?, b: String?): Int? {
        val x = parts(a) ?: return null
        val y = parts(b) ?: return null
        for (i in 0..2) if (x[i] != y[i]) return if (x[i] > y[i]) 1 else -1
        return 0
    }

    /** a link the app may follow: https to GitHub's own hosts, on the standard port, with nothing hidden in it */
    fun github(u: URL): Boolean = u.protocol == "https" && u.port == -1 && u.userInfo == null && u.host in HOSTS

    /** whether it's time to ask again: that long since the last time (or the clock went back) */
    fun due(last: Long, now: Long, every: Long = EVERY): Boolean = now < last || now - last >= every

    /** the newest app in a release (/releases/latest's JSON) when it's newer than current; never a draft, a pre-release,
     *  a tag that isn't a plain vX.Y.Z, or an APK without a checksum or not at the release's own link */
    fun pick(json: String, current: String, web: String = WEB): Release? {
        val r = Json.parse(json) as? Map<*, *> ?: return null
        if (r["draft"] == true || r["prerelease"] == true) return null
        val tag = r["tag_name"] as? String ?: return null
        if (TAG.matchEntire(tag) == null) return null
        var best: Release? = null
        for (a in r["assets"] as? List<*> ?: emptyList<Any?>()) {
            val m = a as? Map<*, *> ?: continue
            val name = m["name"] as? String ?: continue
            val g = APK.matchEntire(name) ?: continue
            val v = g.groupValues.drop(1).joinToString(".") { it.toInt().toString() }
            val url = m["browser_download_url"] as? String ?: continue
            if (url != "$web/$REPO/releases/download/$tag/$name") continue
            val size = (m["size"] as? Double)?.toLong() ?: continue
            val sha = DIGEST.matchEntire(m["digest"] as? String ?: "")?.groupValues?.get(1) ?: continue
            if (size <= 0 || size > MAX) continue
            if (best == null || compare(v, best.version) == 1) best = Release(v, tag, url, size, sha, "$web/$REPO/releases/tag/$tag")
        }
        return best?.takeIf { compare(it.version, current) == 1 }
    }

    /** a GET, following redirects only where allow says; the connection, once it answers something other than a redirect */
    fun open(url: String, allow: (URL) -> Boolean, accept: String, timeout: Int = 20_000): HttpURLConnection {
        var u = try { URL(url) } catch (_: Exception) { throw UpdateError(FOREIGN) }
        for (hop in 0..5) {
            if (!allow(u)) throw UpdateError(FOREIGN)
            val c = u.openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false
            c.connectTimeout = timeout
            c.readTimeout = timeout
            c.setRequestProperty("User-Agent", "SI-updater")
            c.setRequestProperty("Accept", accept)
            val code = try { c.responseCode } catch (_: IOException) { c.disconnect(); throw UpdateError(OFFLINE) }
            if (code !in setOf(301, 302, 303, 307, 308)) return c
            val to = c.getHeaderField("Location")
            c.disconnect()
            u = try { URL(u, to) } catch (_: Exception) { throw UpdateError(FOREIGN) }
        }
        throw UpdateError("GitHub sent the download around too many times, so SI stopped.")
    }

    private fun failed(c: HttpURLConnection, code: Int): Nothing {
        val limited = (code == 403 || code == 429) && c.getHeaderField("X-RateLimit-Remaining") == "0"
        c.disconnect()
        throw UpdateError(if (limited) LIMITED else "GitHub answered $code. SI tries again later.")
    }

    /** asks GitHub for its latest release: the newer app in it, or null when there's none (or no release at all) */
    fun check(current: String, api: String = API, web: String = WEB, allow: (URL) -> Boolean = ::github): Release? {
        val c = open(api, allow, "application/vnd.github+json")
        try {
            val code = c.responseCode
            if (code == 404) return null
            if (code != 200) failed(c, code)
            val body = try { read(c, 4 shl 20) } catch (_: IOException) { throw UpdateError(OFFLINE) }
            return pick(body, current, web)
        } finally { c.disconnect() }
    }

    private fun read(c: HttpURLConnection, max: Int): String {
        val out = java.io.ByteArrayOutputStream()
        c.inputStream.use { inp ->
            val buf = ByteArray(16 shl 10)
            while (true) {
                val k = inp.read(buf)
                if (k < 0) break
                out.write(buf, 0, k)
                if (out.size() > max) throw UpdateError("GitHub answered with more than SI expected.")
            }
        }
        return out.toString("UTF-8")
    }

    /** downloads the APK into a file in dir, checking its size and sha256 on the way: the file, or UpdateError and no
     *  file. progress gets the bytes so far and the size */
    fun download(r: Release, dir: File, allow: (URL) -> Boolean = ::github, progress: (Long, Long) -> Unit = { _, _ -> }): File {
        dir.mkdirs()
        dir.listFiles()?.forEach { it.delete() }
        val f = File(dir, "si-phone-${r.version}.apk")
        try {
            val c = open(r.url, allow, "application/octet-stream")
            try {
                val code = c.responseCode
                if (code != 200) failed(c, code)
                val md = MessageDigest.getInstance("SHA-256")
                var n = 0L
                c.inputStream.use { inp ->
                    f.outputStream().use { out ->
                        val buf = ByteArray(64 shl 10)
                        while (true) {
                            val k = try { inp.read(buf) } catch (_: IOException) { throw UpdateError(OFFLINE) }
                            if (k < 0) break
                            n += k
                            if (n > r.size) throw UpdateError(SIZE)
                            md.update(buf, 0, k)
                            out.write(buf, 0, k)
                            progress(n, r.size)
                        }
                    }
                }
                if (n != r.size) throw UpdateError(SIZE)
                if (md.digest().joinToString("") { "%02x".format(it) } != r.sha256) throw UpdateError(SUM)
                return f
            } finally { c.disconnect() }
        } catch (e: Exception) {
            f.delete()
            throw if (e is UpdateError) e else if (e is IOException) UpdateError(OFFLINE) else UpdateError("Something went wrong: ${e.message}")
        }
    }
}
