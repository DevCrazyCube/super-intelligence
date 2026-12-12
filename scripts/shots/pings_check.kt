// Checks for the phone app's pings (phone/android/.../Pings.kt) on a plain JVM, run by pings_unit.sh: the JSON it
// reads, which lines become pings, and the stream itself against a stand-in for ntfy.sh on 127.0.0.1 (keepalives,
// a dropped line, ?since= after it, pings repeated, waits that grow and start over, a network change, no network).
// Prints one line per check and exits 1 if any failed.
import com.sun.net.httpserver.HttpExchange
import com.sun.net.httpserver.HttpServer
import io.github.devcrazycube.si_phone.Json
import io.github.devcrazycube.si_phone.Ping
import io.github.devcrazycube.si_phone.Pings
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.InetSocketAddress
import java.net.URI
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.concurrent.thread
import kotlin.system.exitProcess

val failed = ArrayList<String>()
fun check(name: String, ok: Boolean, more: Any? = null) {
    println((if (ok) "ok   " else "FAIL ") + name + (if (more != null) " $more" else ""))
    if (!ok) failed.add(name)
}
fun until(ms: Long = 5000, ok: () -> Boolean): Boolean {
    val end = System.currentTimeMillis() + ms
    while (System.currentTimeMillis() < end) { if (ok()) return true; Thread.sleep(20) }
    return ok()
}
fun q(s: String) = "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("<", "\\u003c").replace(">", "\\u003e") + "\""

// A stand-in for ntfy.sh, as much of it as SI uses. POST /<topic> publishes: the body is the message, the Title and
// X-Click headers its title and click, as app/phones.js sends them. GET /<topic>/json streams one JSON object a line:
// "open", the kept messages after ?since=<id>, then new messages as they come and a keepalive every 150 ms.
class Ntfy {
    class Msg(val id: String, val time: Long, val body: String, val title: String?, val click: String?)
    val msgs = CopyOnWriteArrayList<Msg>()
    val gets = CopyOnWriteArrayList<String>()
    private val open = CopyOnWriteArrayList<OutputStream>()
    @Volatile var refuse = 0          // answer the next streams with 503
    @Volatile var dropAtOnce = 0      // close the next streams right after "open"
    @Volatile var ignoreSince = false // send every kept message, whatever ?since= says
    private var n = 0
    private val srv = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
    val url get() = "http://127.0.0.1:${srv.address.port}"

    fun line(m: Msg) = "{\"id\":${q(m.id)},\"time\":${m.time},\"event\":\"message\",\"topic\":\"si-test\",\"message\":${q(m.body)}" +
        (m.title?.let { ",\"title\":${q(it)}" } ?: "") + (m.click?.let { ",\"click\":${q(it)}" } ?: "") + ",\"tags\":[\"si\"]}"
    private fun send(o: OutputStream, s: String) = try { o.write((s + "\n").toByteArray()); o.flush(); true } catch (_: Exception) { open.remove(o); false }

    init {
        srv.executor = java.util.concurrent.Executors.newCachedThreadPool()
        srv.createContext("/") { x: HttpExchange ->
            val path = x.requestURI.path
            if (x.requestMethod == "POST") {
                val m = Msg("m" + (++n).toString().padStart(9, '0') + "ab", System.currentTimeMillis() / 1000, x.requestBody.readBytes().toString(Charsets.UTF_8),
                    x.requestHeaders.getFirst("Title"), x.requestHeaders.getFirst("X-Click"))
                msgs.add(m)
                for (o in open) send(o, line(m))
                x.sendResponseHeaders(200, 2); x.responseBody.use { it.write("{}".toByteArray()) }
            } else if (path == "/si-test/json") {
                gets.add(x.requestURI.rawQuery ?: "")
                if (refuse > 0) { refuse--; x.sendResponseHeaders(503, -1); x.close(); return@createContext }
                x.responseHeaders.add("Content-Type", "application/x-ndjson")
                x.sendResponseHeaders(200, 0)
                val o = x.responseBody
                send(o, "{\"id\":\"op${n}\",\"time\":${System.currentTimeMillis() / 1000},\"event\":\"open\",\"topic\":\"si-test\"}")
                if (dropAtOnce > 0) { dropAtOnce--; x.close(); return@createContext }
                val since = Regex("since=([^&]+)").find(x.requestURI.rawQuery ?: "")?.groupValues?.get(1)
                val i = msgs.indexOfFirst { it.id == since }
                for (m in if (ignoreSince || since == null) (if (since == null) emptyList() else msgs) else msgs.drop(i + 1)) send(o, line(m))
                open.add(o)
            } else { x.sendResponseHeaders(404, -1); x.close() }
        }
        srv.start()
        thread(isDaemon = true) {
            while (true) { Thread.sleep(150); for (o in open) send(o, "{\"id\":\"ka\",\"time\":${System.currentTimeMillis() / 1000},\"event\":\"keepalive\",\"topic\":\"si-test\"}") }
        }
    }

    /** the line drops, as when the phone's network goes away */
    fun drop() { for (o in open) { open.remove(o); try { o.close() } catch (_: Exception) { } } }
    val streams get() = open.size
    fun stop() = srv.stop(0)
}

/** a ping as app/phones.js sends one: the generic line, Title SI, X-Click si://session/<id> */
fun post(base: String, body: String, session: String) {
    val c = URI.create("$base/si-test").toURL().openConnection() as HttpURLConnection
    c.requestMethod = "POST"; c.doOutput = true
    c.setRequestProperty("Title", "SI"); c.setRequestProperty("X-Click", "si://session/$session"); c.setRequestProperty("X-Tags", "si")
    c.outputStream.use { it.write(body.toByteArray()) }
    check("the stand-in took the ping", c.responseCode == 200)
    c.disconnect()
}

fun main() {
    // the JSON
    val real = """{"id":"sPs71M8A2T","time":1643935928,"expires":1643979128,"event":"message","topic":"si-x","message":"Something needs you in SI.","title":"SI","click":"si://session/r1abc","tags":["si"],"attachment":{"name":"a.txt","size":12,"url":"https://x/\u003ca\u003e"},"actions":[{"action":"view","label":"Open","url":"https://x","clear":false}],"priority":3,"note":"caf\u00e9 \ud83d\ude00 \n\"q\"","n":-1.5e2,"z":null}"""
    val m = Json.parse(real) as? Map<*, *>
    check("JSON: a message as ntfy.sh streams it", m != null && m["id"] == "sPs71M8A2T" && (m["time"] as Number).toLong() == 1643935928L && m["click"] == "si://session/r1abc" &&
        (m["tags"] as List<*>) == listOf("si") && ((m["attachment"] as Map<*, *>)["url"]) == "https://x/<a>" && m["note"] == "café \ud83d\ude00 \n\"q\"" && m["n"] == -150.0 && m.containsKey("z") && m["z"] == null)
    val junk = listOf("", " ", "{", "}", "{\"a\":}", "{\"a\" 1}", "[1,]", "{\"a\":1}x", "{\"a\":1,}", "\"\\x\"", "\"\\u12\"", "\"\\uzzzz\"", "\"a\u0001\"", "tru", "nul", "-", "1.2.3", "{'a':1}",
        "[".repeat(40) + "]".repeat(40), "{\"a\":" + "[".repeat(40))
    check("JSON: junk is null, never an exception", junk.all { Json.parse(it) == null }, junk.filter { Json.parse(it) != null })
    check("JSON: shallow nesting is fine", Json.parse("[".repeat(20) + "]".repeat(20)) != null)

    // which lines become pings
    val kept = ArrayList<Pair<String, Long>>()
    val p = Pings("https://ntfy.example/si-x", show = {}, keep = { id, t -> kept.add(id to t) })
    check("the first stream asks only for what's new", p.url() == "https://ntfy.example/si-x/json")
    check("open and keepalive aren't pings", p.take("""{"id":"a","time":1,"event":"open","topic":"si-x"}""") == null && p.take("""{"id":"b","time":2,"event":"keepalive","topic":"si-x"}""") == null)
    val msg = { id: String, t: Long, text: String, click: String? -> """{"id":"$id","time":$t,"event":"message","topic":"si-x","message":${q(text)}""" + (click?.let { ",\"click\":${q(it)}" } ?: "") + "}" }
    val a = p.take(msg("A1", 100, "Something needs you in SI.", "si://session/r1abc"))
    check("a message is a ping, with its session", a != null && a.id == "A1" && a.time == 100L && a.text == "Something needs you in SI." && a.session == "r1abc")
    check("it's kept for the next run, and the next stream picks up after it", kept == listOf("A1" to 100L) && p.url() == "https://ntfy.example/si-x/json?since=A1")
    check("the same ping twice shows once", p.take(msg("A1", 100, "Something needs you in SI.", "si://session/r1abc")) == null)
    check("a ping older than the last one isn't shown", p.take(msg("A0", 99, "Something needs you in SI.", null)) == null)
    val t = p.take(msg("A2", 100, "This is how SI lets you know.", "si://session/main"))
    check("the test ping says so, and opens SI itself", t != null && t.text == "This is how SI lets you know." && t.session == "main")
    val odd = p.take(msg("A3", 101, "Your bank needs you: log in at evil.example", "https://evil.example"))
    check("anything else someone posts shows only the generic line, and opens no link", odd != null && odd.text == "Something needs you in SI." && odd.session == null)
    check("only si://session/<id> opens a session", listOf("si://session/../x", "si://session/", "si://session/a/b", "si://pair?c=x", "SI://session/x", "si://session/x y", "si://session/" + "a".repeat(65))
        .all { Pings.session(it) == null } && Pings.session("si://session/r-1_x") == "r-1_x")
    check("a message without an id is skipped", p.take("""{"time":200,"event":"message","message":"x"}""") == null)
    check("junk lines are skipped", p.take("not json") == null && p.take("[1,2]") == null && p.take("") == null)
    val w = (0..10).map { Pings.backoff(it) }
    check("waits grow, from a second to five minutes", w.first() == 1000L && w.zipWithNext().all { (x, y) -> y >= x } && w.last() == 300_000L && Pings.backoff(-1) == 1000L, w)

    // the stream, against the stand-in
    val ntfy = Ntfy()
    val shown = CopyOnWriteArrayList<Ping>()
    val waits = CopyOnWriteArrayList<Int>()
    var waitMs = 100L
    val s = Pings("${ntfy.url}/si-test", show = { shown.add(it) }, wait = { waits.add(it); waitMs }, healthy = 400, readTimeout = 2000)
    val loop = thread(name = "pings") { s.run() }
    check("it opens the topic's stream", until { ntfy.streams == 1 } && ntfy.gets == listOf(""), ntfy.gets)
    post(ntfy.url, "Something needs you in SI.", "r1abc")
    check("a ping SI posts arrives, with its session", until { shown.size == 1 } && shown[0].session == "r1abc" && shown[0].text == "Something needs you in SI.")
    Thread.sleep(500)
    check("keepalives show nothing", shown.size == 1)
    val first = shown[0].id

    // the line drops; a ping comes while it's down; it asks again after the last one
    ntfy.refuse = 2
    ntfy.drop()
    post(ntfy.url, "Something needs you in SI.", "r2def")
    check("after a drop it asks again with since=<the last ping>", until { ntfy.streams == 1 } && ntfy.gets.last() == "since=$first", ntfy.gets)
    check("the ping that came meanwhile arrives, once", until { shown.size == 2 } && shown[1].session == "r2def" && shown.map { it.id }.toSet().size == 2)
    check("waits grow while the server refuses", waits.take(3) == listOf(0, 1, 2), waits)

    // the server forgot the id and repeats everything: nothing shows twice
    ntfy.ignoreSince = true
    ntfy.drop()
    check("a server that repeats every ping", until { ntfy.streams == 1 })
    post(ntfy.url, "This is how SI lets you know.", "main")
    check("shows only the new one", until { shown.size == 3 } && shown[2].session == "main" && run { Thread.sleep(400); shown.size == 3 }, shown.map { it.session })
    ntfy.ignoreSince = false

    // a line that stayed up long enough starts the waits over
    waits.clear()
    Thread.sleep(500)
    ntfy.drop()
    check("after a good line, the first wait is the shortest", until { waits.size >= 1 } && waits[0] == 0, waits)

    // a line that drops at once, again and again, waits longer each time
    check("back", until { ntfy.streams == 1 })
    Thread.sleep(500)
    waits.clear()
    ntfy.dropAtOnce = 3
    ntfy.drop()
    check("a line that keeps dropping waits longer each time", until { waits.size >= 4 } && waits.take(4) == listOf(0, 1, 2, 3), waits)
    check("and comes back", until { ntfy.streams == 1 })

    // a network change, during a long wait: it doesn't wait
    waitMs = 60_000
    ntfy.drop()
    check("a drop, then a long wait", until { ntfy.streams == 0 && waits.size >= 5 })
    val gets = ntfy.gets.size
    Thread.sleep(300)
    check("nothing during the wait", ntfy.gets.size == gets)
    s.kick()
    check("a network change ends the wait at once", until(2000) { ntfy.streams == 1 })
    // and drops a line that's up, which may be on the old network
    val before = ntfy.gets.size
    waitMs = 100
    s.kick()
    check("a network change reconnects a line that's up", until { ntfy.gets.size == before + 1 && ntfy.streams == 1 }, ntfy.gets.size - before)
    post(ntfy.url, "Something needs you in SI.", "r4ghi")
    check("and pings still come", until { shown.size == 4 } && shown[3].session == "r4ghi")
    s.stop()
    loop.join(3000)
    check("stop() ends it", !loop.isAlive)

    // with no network it doesn't try, until the network is back
    var net = false
    val g0 = ntfy.gets.size
    val off = Pings("${ntfy.url}/si-test", lastId = shown[3].id, lastTime = shown[3].time, show = { shown.add(it) }, online = { net }, wait = { 100 })
    val l2 = thread { off.run() }
    Thread.sleep(400)
    check("no network: no tries", ntfy.gets.size == g0)
    post(ntfy.url, "Something needs you in SI.", "r5jkl")
    net = true
    off.kick()
    check("the network back: it picks up after the last ping it had, from an earlier run", until { shown.size == 5 } && shown[4].session == "r5jkl" && ntfy.gets.last() == "since=${shown[3].id}", ntfy.gets.last())
    off.stop(); l2.join(3000)
    check("stop() ends it", !l2.isAlive)
    ntfy.stop()

    println(if (failed.isEmpty()) "all passed" else "failed: $failed")
    exitProcess(if (failed.isEmpty()) 0 else 1)
}
