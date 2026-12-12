package io.github.devcrazycube.si_phone

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI
import java.net.URLEncoder

// Pings from the computer, through ntfy. When a session needs you, SI on the computer posts one generic line to a
// random topic (app/phones.js); this reads that topic's JSON stream (GET <server>/<topic>/json), one JSON object a
// line, and hands each new ping on. ntfy sends "open" when the stream starts, "keepalive" about every 45 s and
// "message" for a ping; after a drop it asks again with ?since=<the last ping's id>, so what came meanwhile isn't
// lost, and drops any ping it has already handed on. Plain JVM, no Android, so scripts/shots/pings_unit.sh runs it
// against a stand-in server; PingService runs it on the phone.

/** a ping to show: the line SI sent, and the session it's about (null: open SI's home) */
class Ping(val id: String, val time: Long, val text: String, val session: String?)

class Pings(
    /** <server>/<topic>, as the computer gave it */
    val topic: String,
    /** the last ping handed on, from an earlier run: the stream picks up after it */
    private var lastId: String? = null,
    private var lastTime: Long = 0,
    private val show: (Ping) -> Unit,
    /** keeps the last ping's id and time, for the next run */
    private val keep: (String, Long) -> Unit = { _, _ -> },
    /** whether the phone has a network at all: without one it waits for kick() */
    private val online: () -> Boolean = { true },
    /** how long to wait before the next try, after that many tries that didn't last */
    private val wait: (Int) -> Long = ::backoff,
    /** a line that stayed up this long was a good one: the next try starts from the shortest wait again */
    private val healthy: Long = 60_000,
    /** ntfy sends a keepalive about every 45 s: a line quiet for longer than this is dead */
    private val readTimeout: Int = 100_000,
) {
    companion object {
        /** what SI on the computer sends: a ping, and Settings → Phone → Test. Anyone who learns the topic can post to
         *  it, so anything else shows as the first */
        val TEXTS = listOf("Something needs you in SI.", "This is how SI lets you know.")
        private val SESSION = Regex("^si://session/([\\w-]{1,64})$")
        private val WAITS = longArrayOf(1, 2, 5, 10, 30, 60, 120, 300)

        fun backoff(tries: Int): Long = WAITS[tries.coerceIn(0, WAITS.size - 1)] * 1000
        fun session(click: String?): String? = click?.let { SESSION.matchEntire(it)?.groupValues?.get(1) }
    }

    @Volatile private var running = true
    @Volatile private var conn: HttpURLConnection? = null
    private val lock = Object()
    private var kicked = false
    @Volatile private var tries = 0
    // the ids handed on lately, newest last: a stream that repeats one (since= on an id the server forgot) shows it once
    private val seen = LinkedHashSet<String>()

    /** the stream's address, picking up after the last ping */
    fun url(): String = "$topic/json" + (lastId?.let { "?since=" + URLEncoder.encode(it, "UTF-8") } ?: "")

    /** reads the topic until stop(): reconnects when the line drops, waiting longer each time it drops again soon */
    fun run() {
        while (running) {
            if (!online()) { pause(15 * 60_000L); continue }
            val began = System.nanoTime()
            try { read() } catch (_: IOException) { } catch (_: RuntimeException) { }
            if (!running) break
            if ((System.nanoTime() - began) / 1_000_000 >= healthy) tries = 0
            pause(wait(tries++))
        }
    }

    private fun read() {
        val c = URI.create(url()).toURL().openConnection() as HttpURLConnection
        conn = c
        try {
            c.connectTimeout = 20_000
            c.readTimeout = readTimeout
            c.useCaches = false
            c.setRequestProperty("User-Agent", "SI phone")
            if (!running || c.responseCode != 200) return
            c.inputStream.bufferedReader(Charsets.UTF_8).use { r ->
                while (running) {
                    val p = take(r.readLine() ?: break) ?: continue
                    try { show(p) } catch (_: RuntimeException) { }
                }
            }
        } finally {
            conn = null
            c.disconnect()
        }
    }

    /** one line of the stream: a ping to show, or null for the rest (open, keepalive, a ping already shown, junk) */
    fun take(line: String): Ping? {
        val m = Json.parse(line) as? Map<*, *> ?: return null
        if (m["event"] != "message") return null
        val id = m["id"] as? String ?: return null
        val time = (m["time"] as? Number)?.toLong() ?: 0L
        if (id in seen || time < lastTime) return null
        seen.add(id)
        if (seen.size > 200) seen.remove(seen.first())
        lastId = id
        lastTime = time
        keep(id, time)
        val text = (m["message"] as? String)?.takeIf { it in TEXTS } ?: TEXTS[0]
        return Ping(id, time, text, session(m["click"] as? String))
    }

    private fun pause(ms: Long) = synchronized(lock) {
        if (!kicked && running && ms > 0) lock.wait(ms)
        kicked = false
    }

    /** the network changed: drop the line, which may be on the old network, and reach the topic again now */
    fun kick() {
        synchronized(lock) { tries = 0; kicked = true; lock.notifyAll() }
        conn?.disconnect()
    }

    fun stop() {
        running = false
        kick()
    }
}

/** the little JSON ntfy sends: objects become maps, arrays lists, numbers doubles; anything malformed is null */
object Json {
    fun parse(s: String): Any? = try {
        val p = Parser(s)
        val v = p.value(0)
        p.ws()
        if (p.i == s.length) v else null
    } catch (_: RuntimeException) {
        null
    }

    private class Parser(val s: String) {
        var i = 0
        fun ws() { while (i < s.length && (s[i] == ' ' || s[i] == '\t' || s[i] == '\n' || s[i] == '\r')) i++ }
        fun bad(): Nothing = throw IllegalArgumentException("bad JSON at $i")

        fun value(depth: Int): Any? {
            if (depth > 32) bad()
            ws()
            return when (val c = s[i]) {
                '{' -> obj(depth)
                '[' -> arr(depth)
                '"' -> str()
                't' -> word("true", true)
                'f' -> word("false", false)
                'n' -> word("null", null)
                else -> if (c == '-' || c in '0'..'9') num() else bad()
            }
        }

        fun obj(depth: Int): Map<String, Any?> {
            i++
            val m = HashMap<String, Any?>()
            ws()
            if (s[i] == '}') { i++; return m }
            while (true) {
                ws()
                if (s[i] != '"') bad()
                val k = str()
                ws()
                if (s[i++] != ':') bad()
                m[k] = value(depth + 1)
                ws()
                when (s[i++]) { ',' -> continue; '}' -> return m; else -> bad() }
            }
        }

        fun arr(depth: Int): List<Any?> {
            i++
            val l = ArrayList<Any?>()
            ws()
            if (s[i] == ']') { i++; return l }
            while (true) {
                l.add(value(depth + 1))
                ws()
                when (s[i++]) { ',' -> continue; ']' -> return l; else -> bad() }
            }
        }

        fun str(): String {
            i++
            val b = StringBuilder()
            while (true) {
                when (val c = s[i++]) {
                    '"' -> return b.toString()
                    '\\' -> when (val e = s[i++]) {
                        '"', '\\', '/' -> b.append(e)
                        'n' -> b.append('\n')
                        't' -> b.append('\t')
                        'r' -> b.append('\r')
                        'b' -> b.append('\b')
                        'f' -> b.append('\u000c')
                        'u' -> { b.append(s.substring(i, i + 4).toInt(16).toChar()); i += 4 }
                        else -> bad()
                    }
                    else -> if (c < ' ') bad() else b.append(c)
                }
            }
        }

        fun num(): Double {
            val start = i
            while (i < s.length && s[i] in "+-0123456789.eE") i++
            return s.substring(start, i).toDouble()
        }

        fun word(w: String, v: Any?): Any? {
            if (!s.startsWith(w, i)) bad()
            i += w.length
            return v
        }
    }
}
