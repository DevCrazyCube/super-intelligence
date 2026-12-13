// Checks for the phone app's own updates (phone/android/.../Update.kt) on a plain JVM, run by phone_update_unit.sh:
// which APK in a release counts as newer than this app (never older, a draft, a pre-release or an odd tag), how often
// it asks, which links it follows, and the download against a stand-in for GitHub on 127.0.0.1: the right file, the
// wrong checksum or size refused (and no file left), a redirect to another host refused before reaching it, GitHub
// refusing, and no network. Prints one line per check and exits 1 if any failed.
import com.sun.net.httpserver.HttpExchange
import com.sun.net.httpserver.HttpServer
import io.github.devcrazycube.si_phone.Release
import io.github.devcrazycube.si_phone.Update
import io.github.devcrazycube.si_phone.UpdateError
import java.io.File
import java.net.InetSocketAddress
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.system.exitProcess

val failed = ArrayList<String>()
fun check(name: String, ok: Boolean, more: Any? = null) {
    println((if (ok) "ok   " else "FAIL ") + name + (if (!ok && more != null) " $more" else ""))
    if (!ok) failed.add(name)
}
fun sha(b: ByteArray) = MessageDigest.getInstance("SHA-256").digest(b).joinToString("") { "%02x".format(it) }
fun err(f: () -> Unit): String? = try { f(); null } catch (e: UpdateError) { e.message }

const val REPO = "DevCrazyCube/super-intelligence"
// a release as GitHub's API gives it, with the APKs given as name to (bytes' sha256, size)
fun release(web: String, tag: String, apks: Map<String, Pair<String?, Long>>, more: String = ""): String =
    "{\"tag_name\":\"$tag\",\"draft\":false,\"prerelease\":false$more,\"assets\":[" +
        "{\"name\":\"si-0.9.0-1-any.pkg.tar.zst\",\"size\":10,\"digest\":\"sha256:${"b".repeat(64)}\",\"browser_download_url\":\"$web/$REPO/releases/download/$tag/si-0.9.0-1-any.pkg.tar.zst\"}," +
        apks.entries.joinToString(",") { (n, v) -> "{\"name\":\"$n\",\"size\":${v.second}," + (v.first?.let { "\"digest\":\"sha256:$it\"," } ?: "") + "\"browser_download_url\":\"$web/$REPO/releases/download/$tag/$n\"}" } + "]}"

// A stand-in for GitHub: the API's latest release, and downloads that redirect once, as github.com's do. What it
// serves is set by the checks; every request is written down
class GitHub {
    val hits = CopyOnWriteArrayList<String>()
    @Volatile var latest = "{}"
    @Volatile var latestCode = 200
    @Volatile var redirectTo: String? = null
    val files = HashMap<String, ByteArray>()
    private val srv = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
    val url get() = "http://127.0.0.1:${srv.address.port}"
    private fun send(x: HttpExchange, code: Int, b: ByteArray = ByteArray(0), h: Map<String, String> = emptyMap()) {
        for ((k, v) in h) x.responseHeaders.add(k, v)
        x.sendResponseHeaders(code, if (b.isEmpty()) -1 else b.size.toLong()); if (b.isNotEmpty()) x.responseBody.use { it.write(b) }; x.close()
    }
    init {
        srv.createContext("/") { x ->
            val p = x.requestURI.path
            hits.add(p + " " + (x.requestHeaders.getFirst("User-Agent") ?: ""))
            when {
                p == "/repos/$REPO/releases/latest" -> send(x, latestCode, if (latestCode == 200) latest.toByteArray() else "{}".toByteArray(), if (latestCode == 403) mapOf("X-RateLimit-Remaining" to "0") else emptyMap())
                p.startsWith("/$REPO/releases/download/") -> send(x, 302, h = mapOf("Location" to (redirectTo ?: "/release-assets/${p.substringAfterLast('/')}?sig=x")))
                p.startsWith("/release-assets/") -> files[p.removePrefix("/release-assets/")]?.let { send(x, 200, it) } ?: send(x, 404)
                else -> send(x, 404)
            }
        }
        srv.start()
    }
    fun stop() = srv.stop(0)
}

fun main() {
    // versions
    check("a newer version is newer, the same and older ones are not", Update.compare("0.1.5", "0.1.4") == 1 && Update.compare("0.1.4", "0.1.4") == 0 &&
        Update.compare("0.1.3", "0.1.4") == -1 && Update.compare("0.10.0", "0.9.9") == 1 && Update.compare("1.0.0", "0.99.99") == 1)
    check("anything that isn't a plain version compares as nothing", listOf("0.1.5-rc.1", "v0.1.5", "", "0.1", "0.1.5+6").all { Update.compare(it, "0.1.4") == null } && Update.compare("0.1.5", null) == null)

    // which APK counts
    val web = "https://github.com"
    val h = "a".repeat(64)
    val one = release(web, "v0.4.2", mapOf("si-phone-0.1.5-arm64.apk" to (h to 1000L)))
    val r = Update.pick(one, "0.1.4")
    check("a newer APK in the latest release is offered, with its link, size, checksum and page", r != null && r.version == "0.1.5" && r.tag == "v0.4.2" && r.size == 1000L && r.sha256 == h &&
        r.url == "$web/$REPO/releases/download/v0.4.2/si-phone-0.1.5-arm64.apk" && r.page == "$web/$REPO/releases/tag/v0.4.2", r?.url)
    check("the same version or an older one is not", Update.pick(one, "0.1.5") == null && Update.pick(one, "0.1.6") == null)
    check("a pre-release or a draft is not", Update.pick(release(web, "v0.4.2", mapOf("si-phone-0.1.5-arm64.apk" to (h to 1000L)), ",\"prerelease\":true"), "0.1.4") == null &&
        Update.pick(release(web, "v0.4.2", mapOf("si-phone-0.1.5-arm64.apk" to (h to 1000L)), ",\"draft\":true"), "0.1.4") == null)
    check("a release whose tag isn't a plain vX.Y.Z is not", listOf("v0.4.2-rc.1", "0.4.2", "v0.4", "latest").all { Update.pick(release(web, it, mapOf("si-phone-0.1.5-arm64.apk" to (h to 1000L))), "0.1.4") == null })
    val two = release(web, "v0.4.2", mapOf("si-phone-0.1.5-arm64.apk" to (h to 1000L), "si-phone-0.1.7-arm64.apk" to (h to 1000L), "si-phone-0.1.6-arm64.apk" to (h to 1000L), "si-phone-0.2.0-armv7.apk" to (h to 1000L), "si-phone-0.3.0-arm64.apk.sig" to (h to 10L)))
    check("of several APKs the newest arm64 one", Update.pick(two, "0.1.4")?.version == "0.1.7")
    check("an APK with no checksum, a bad one, no size or one too big is not offered", Update.pick(release(web, "v0.4.2", mapOf("si-phone-0.1.5-arm64.apk" to (null to 1000L))), "0.1.4") == null &&
        Update.pick(release(web, "v0.4.2", mapOf("si-phone-0.1.5-arm64.apk" to ("xyz" to 1000L))), "0.1.4") == null &&
        Update.pick(release(web, "v0.4.2", mapOf("si-phone-0.1.5-arm64.apk" to (h to 0L))), "0.1.4") == null &&
        Update.pick(release(web, "v0.4.2", mapOf("si-phone-0.1.5-arm64.apk" to (h to (1L shl 40)))), "0.1.4") == null)
    check("an APK whose link isn't the release's own file on GitHub is not offered", Update.pick(one.replace("$web/$REPO/releases/download/v0.4.2/si-phone", "https://example.com/si-phone"), "0.1.4") == null &&
        Update.pick(one.replace("releases/download/v0.4.2/si-phone", "releases/download/v0.4.1/si-phone"), "0.1.4") == null)
    check("junk is nothing, never an exception", listOf("", "[]", "{", "{\"tag_name\":5}", "{\"tag_name\":\"v1.0.0\",\"assets\":\"x\"}", "{\"tag_name\":\"v1.0.0\",\"assets\":[1,null,{}]}").all { Update.pick(it, "0.1.4") == null })

    // how often
    val H = 3600_000L
    check("it asks when it never has, and once six hours have gone by", Update.due(0, 10 * H) && !Update.due(10 * H, 15 * H) && Update.due(10 * H, 16 * H))
    check("Check now: once a minute", !Update.due(1000, 30_000, Update.AGAIN) && Update.due(1000, 61_000, Update.AGAIN))
    check("a clock that went back asks again", Update.due(10 * H, 9 * H))

    // links
    val yes = listOf("https://api.github.com/repos/x", "https://github.com/x", "https://objects.githubusercontent.com/x", "https://release-assets.githubusercontent.com/x?sig=1")
    val no = listOf("http://github.com/x", "http://api.github.com/x", "https://github.com:8443/x", "https://github.com.example.com/x", "https://example.com/x", "https://u:p@github.com/x", "https://raw.githubusercontent.com/x", "file:///etc/passwd")
    check("only https to GitHub's own hosts is followed", yes.all { Update.github(URL(it)) } && no.none { Update.github(URL(it)) }, no.filter { Update.github(URL(it)) })

    // against the stand-in
    val gh = GitHub()
    val local: (URL) -> Boolean = { it.protocol == "http" && it.host == "127.0.0.1" && it.port == URL(gh.url).port }
    val apk = ByteArray(300_000) { (it * 31 % 251).toByte() }
    gh.files["si-phone-0.1.5-arm64.apk"] = apk
    val api = "${gh.url}/repos/$REPO/releases/latest"
    gh.latest = release(gh.url, "v0.4.2", mapOf("si-phone-0.1.5-arm64.apk" to (sha(apk) to apk.size.toLong())))
    val got = Update.check("0.1.4", api, gh.url, local)
    check("it asks GitHub, as SI-updater, and finds the newer APK", got?.version == "0.1.5" && gh.hits.last().endsWith(" SI-updater"), gh.hits)
    check("up to date: nothing", Update.check("0.1.5", api, gh.url, local) == null)
    gh.latestCode = 404; check("no release yet: nothing, and no error", Update.check("0.1.4", api, gh.url, local) == null)
    gh.latestCode = 403; check("the hourly limit used up: said plainly", err { Update.check("0.1.4", api, gh.url, local) } == Update.LIMITED)
    gh.latestCode = 500; check("GitHub failing: said plainly", err { Update.check("0.1.4", api, gh.url, local) }?.startsWith("GitHub answered 500") == true)
    gh.latestCode = 200
    check("no network: said plainly", err { Update.check("0.1.4", "http://127.0.0.1:9/repos/x", gh.url, { true }) } == Update.OFFLINE)
    check("the real API isn't asked through a stand-in's rules, nor a stand-in through GitHub's", err { Update.check("0.1.4", api) } == Update.FOREIGN)

    val dir = File(System.getProperty("java.io.tmpdir"), "si-phone-update-" + System.nanoTime())
    val seen = ArrayList<Long>()
    val f = Update.download(got!!, dir, local) { n, size -> if (size == apk.size.toLong()) seen.add(n) }
    check("the download is the APK, whole", f.isFile && f.readBytes().contentEquals(apk) && f.parentFile == dir && f.name == "si-phone-0.1.5.apk")
    check("with its progress, to the end", seen.isNotEmpty() && seen.zipWithNext().all { (a, b) -> b > a } && seen.last() == apk.size.toLong())
    val bad = Release("0.1.5", "v0.4.2", got.url, got.size, sha(apk + 1), got.page)
    check("the wrong checksum: refused, and the file is gone", err { Update.download(bad, dir, local) } == Update.SUM && dir.listFiles()!!.isEmpty())
    gh.files["si-phone-0.1.5-arm64.apk"] = apk.copyOf().also { it[it.size / 2] = (it[it.size / 2] + 1).toByte() }
    check("the download changed on the way: refused", err { Update.download(got, dir, local) } == Update.SUM && dir.listFiles()!!.isEmpty())
    gh.files["si-phone-0.1.5-arm64.apk"] = apk
    check("longer than GitHub said: refused", err { Update.download(Release("0.1.5", "v0.4.2", got.url, got.size - 1, got.sha256, got.page), dir, local) } == Update.SIZE && dir.listFiles()!!.isEmpty())
    check("shorter than GitHub said: refused", err { Update.download(Release("0.1.5", "v0.4.2", got.url, got.size + 1, got.sha256, got.page), dir, local) } == Update.SIZE && dir.listFiles()!!.isEmpty())
    val other = GitHub()
    other.files["si-phone-0.1.5-arm64.apk"] = apk
    gh.redirectTo = "${other.url}/release-assets/si-phone-0.1.5-arm64.apk"
    check("a redirect to another host: refused, and that host is never reached", err { Update.download(got, dir, local) } == Update.FOREIGN && other.hits.isEmpty() && dir.listFiles()!!.isEmpty())
    gh.redirectTo = "http://github.com/x"
    check("a redirect from https to http on GitHub would be refused too", !Update.github(URL("http://github.com/x")) && err { Update.download(got, dir, local) } == Update.FOREIGN)
    gh.redirectTo = null
    check("a link that isn't GitHub's isn't even tried", err { Update.download(Release("0.1.5", "v0.4.2", "${gh.url}/$REPO/releases/download/v0.4.2/si-phone-0.1.5-arm64.apk", got.size, got.sha256, got.page), dir) } == Update.FOREIGN)
    check("gone from GitHub: said plainly", err { Update.download(Release("0.1.6", "v0.4.2", "${gh.url}/$REPO/releases/download/v0.4.2/si-phone-0.1.6-arm64.apk", 10, got.sha256, got.page), dir, local) }?.startsWith("GitHub answered 404") == true)
    check("no network: said plainly, and no file", err { Update.download(Release("0.1.5", "v0.4.2", "http://127.0.0.1:9/x.apk", 10, got.sha256, got.page), dir, { true }) } == Update.OFFLINE && dir.listFiles()!!.isEmpty())
    check("a fresh download replaces what an earlier one left", Update.download(got, dir, local).let { dir.listFiles()!!.size == 1 && it.readBytes().contentEquals(apk) })

    gh.stop(); other.stop(); dir.deleteRecursively()
    println(if (failed.isEmpty()) "all passed" else "${failed.size} failed")
    exitProcess(if (failed.isEmpty()) 0 else 1)
}
