// What the phone app does for SI's page: pairs, reaches the computer, and passes the page's /rpc lines to `si rpc`
// there and back. It tells the page where things stand with {"$":"state"} messages, and the page asks it for what
// only the app can do ({"$":"scan"}, "retry", "launch", "forget", "open", "allow", "update"). It also learns from the
// computer where pings come from, for Android to keep a line open to them, and tells the page whether Android lets SI
// show them ({"$":"pings"}), and how the app's own update stands ({"$":"update"}). scripts/shots/relay.js does the same
// with OpenSSH, for testing in a desktop browser. Plain Dart, so tests run it.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:dartssh2/dartssh2.dart';

import 'link.dart';
import 'pairing.dart';

/// Where the phone keeps the computer it's paired with and its key: the Android keystore, in the app.
abstract class Store {
  Future<String?> read(String key);
  Future<void> write(String key, String value);
  Future<void> delete(String key);
}

class Shell {
  final Store store;
  /// the phone's camera, or the clipboard: the text of a pairing code, or null if the person backed out
  final Future<String?> Function() scan, paste;
  final void Function(String url) open;
  final String deviceName;
  /// tests connect to 127.0.0.1 instead of the computer's Tailscale name, and as the user their SSH server runs as
  final String? address, user;
  /// pings, which Android keeps (PingService): listen to the computer's ntfy topic, `<server>/<topic>`, or stop with null
  final Future<void> Function(String? topic) listen;
  /// whether Android lets SI show pings: 'yes', 'no', or 'ask' before it has asked. 'check' only says; 'auto' asks
  /// once, the first time pings are on; 'allow' is the person tapping Allow, which asks again or opens Android's settings
  final Future<String> Function(String mode) notices;
  /// the app's own updates, which Android does (Updater.kt): 'state', 'auto' (asks GitHub once six hours have gone
  /// by), 'check' (Check now), 'install' (Android asks to confirm) or 'open' (the release's page). Each answers with
  /// where things stand, and Android says so again as an update goes on ([updateState])
  final Future<Object?> Function(String mode) update;

  Shell({required this.store, required this.scan, required this.paste, required this.open, this.deviceName = 'Phone', this.address, this.user,
      this.listen = _noListen, this.notices = _noNotices, this.update = _noUpdate});

  static Future<void> _noListen(String? topic) async {}
  static Future<String> _noNotices(String mode) async => 'yes';
  static Future<Object?> _noUpdate(String mode) async => null;

  Link? _link;
  final _pages = <_Page>{};
  bool _paused = false, _pingsOn = false;
  String _allowed = 'yes';
  String? _pendingLink, _pendingPair;
  Map<String, dynamic>? _update;
  Timer? _updates;

  Future<(Computer, PhoneKey)?> _paired() async {
    final c = await store.read('computer'), k = await store.read('key');
    if (c == null || k == null) return null;
    try {
      return (Computer.fromJson(jsonDecode(c) as Map<String, dynamic>), PhoneKey.fromPem(k));
    } catch (_) {
      return null;
    }
  }

  Future<Link?> link() async {
    final p = await _paired();
    if (p == null) return null;
    final (c, k) = p;
    if (_link == null || _link!.computer.fingerprint != c.fingerprint || _link!.computer.host != c.host) {
      _link?.close();
      _link = Link(c, k, address: address, user: user);
    }
    return _link;
  }

  Future<void> forget() async {
    _link?.close();
    _link = null;
    await store.delete('computer');
    await store.delete('key');
    // its pings went with it
    _pingsOn = false;
    try { await listen(null); } catch (_) {}
  }

  static final _topic = RegExp(r'^[\w-]{1,64}$'), _server = RegExp(r'^https?://[^\s/?#]+(/[^\s?#]*)?$');

  /// what the computer says about pings (phone:topic: asked when a page reaches it, and sent again when they're turned
  /// on or off there). Android listens to the topic while they're on, and stops when they're off
  Future<void> pings(Object? r) async {
    if (r is! Map || r['error'] != null) return;
    final t = r['topic'], s = r['server'];
    final topic = r['pings'] == true && t is String && s is String && _topic.hasMatch(t) && _server.hasMatch(s) ? '$s/$t' : null;
    _pingsOn = topic != null;
    try { await listen(topic); } catch (_) {}
    await notice(_pingsOn && !_paused ? 'auto' : 'check');
  }

  /// asks Android whether SI may show pings (see [notices]), and tells the pages, for Settings
  Future<void> notice(String mode) async {
    try { _allowed = await notices(mode); } catch (_) {}
    for (final p in _pages.where((p) => !p.closed)) { p.pingState(); }
  }

  static const _updateModes = {'state', 'auto', 'check', 'install', 'open'};

  /// asks Android about the app's own updates (see [update]) and tells the pages
  Future<void> updates(String mode) async {
    if (!_updateModes.contains(mode)) return;
    try { updateState(await update(mode)); } catch (_) {}
  }

  /// where the app's own update stands, for Settings on every page
  void updateState(Object? s) {
    if (s is! Map) return;
    _update = jsonDecode(jsonEncode(s)) as Map<String, dynamic>;
    for (final p in _pages.where((p) => !p.closed)) { p.send({r'$': 'update', 'a': _update}); }
  }

  /// looks for an update now (Android asks GitHub only once six hours have gone by) and every hour while in front
  void watchUpdates() {
    updates('auto');
    _updates?.cancel();
    _updates = Timer.periodic(const Duration(hours: 1), (_) { if (!_paused) updates('auto'); });
  }

  /// a page connected to /rpc
  void attach(WebSocket ws) {
    final p = _Page(this, ws);
    _pages.add(p);
    if (_update != null) p.send({r'$': 'update', 'a': _update});
    if (_pendingLink != null) { p.send({r'$': 'link', 'a': {'id': _pendingLink}}); _pendingLink = null; }
    p.start();
    if (_pendingPair != null) { final t = _pendingPair!; _pendingPair = null; p._pair(t); }
  }

  /// `si://session/<id>` from a ping
  void deepLink(String id) {
    if (!RegExp(r'^[\w-]{1,64}$').hasMatch(id)) return;
    final live = _pages.where((p) => !p.closed);
    if (live.isEmpty) { _pendingLink = id; return; }
    for (final p in live) { p.send({r'$': 'link', 'a': {'id': id}}); }
  }

  /// a pairing code that came as a link (the phone's camera app, or a pasted link): pairs on the page that's open
  void pairLink(String text) {
    final live = _pages.where((p) => !p.closed);
    if (live.isEmpty) { _pendingPair = text; return; }
    live.first._pair(text);
  }

  /// the app went to the background: stop trying to reach the computer until it's back
  void pause() => _paused = true;

  /// back in front: check the line, and reach the computer again if it dropped while the phone slept. Ask again where
  /// pings come from, and what Android allows now (SI's notification settings may be where the person just was)
  Future<void> resume() async {
    _paused = false;
    final l = _link;
    final ok = l != null && await l.alive();
    for (final p in _pages.where((p) => !p.closed)) {
      if (!ok || !p.up) { p.connect(); } else { p.askPings(); }
    }
    await notice(_pingsOn ? 'auto' : 'check');
    await updates('auto');
  }
}

class _Page {
  final Shell shell;
  final WebSocket ws;
  SSHSession? _session;
  StreamSubscription? _out;
  bool up = false, closed = false, _down = false;
  Timer? _retry;
  int _tries = 0;
  _Page(this.shell, this.ws);

  void send(Map<String, dynamic> o) { if (!closed) ws.add(jsonEncode(o)); }
  void state(String s, [Map<String, dynamic> more = const {}]) => send({r'$': 'state', 'a': {'s': s, ...more}});

  void start() {
    ws.listen(_fromPage, onDone: _bye, onError: (_) => _bye(), cancelOnError: true);
    connect();
  }

  void _bye() {
    closed = true;
    shell._pages.remove(this);
    _stop();
  }

  void _stop() {
    _retry?.cancel();
    _out?.cancel();
    _out = null;
    try { _session?.close(); } catch (_) {}
    _session = null;
    up = false;
  }

  Future<void> connect() async {
    _stop();
    _down = false;
    final link = await shell.link();
    if (closed) return;
    if (link == null) return state('unpaired');
    final host = link.computer.name;
    state('connecting', {'host': host});
    try {
      final s = _session = await link.rpc();
      var first = true;
      _out = s.stdout.cast<List<int>>().transform(utf8.decoder).transform(const LineSplitter()).listen((String line) {
        if (first) {
          first = false;
          if (_isDown(line)) { _down = true; state('down', {'host': host}); return; }
          up = true;
          _tries = 0;
          state('up', {'host': host});
          send0(line);
          pingState();
          askPings();
          return;
        }
        if (_pings(line)) return;
        send0(line);
      });
      s.done.whenComplete(() {
        if (closed || !identical(_session, s)) return;
        _session = null;
        if (_down) return;
        final was = up;
        up = false;
        if (!was) { state('off', {'host': host}); return; }
        state('connecting', {'host': host});
        _again();
      });
    } on LinkError catch (e) {
      if (closed) return;
      state(e.repair ? 'error' : 'off', {'host': host, 'why': e.message, if (e.repair) 'repair': true});
      if (!e.repair) _again();
    } catch (e) {
      if (!closed) state('error', {'host': host, 'why': '$e'});
    }
  }

  // try again on its own while the app is in front: soon at first, then every half minute
  void _again() {
    _retry?.cancel();
    if (shell._paused || closed) return;
    final s = [2, 4, 8, 15, 30][_tries < 4 ? _tries : 4];
    _tries++;
    _retry = Timer(Duration(seconds: s), connect);
  }

  void send0(String line) { if (!closed) ws.add(line); }

  void pingState() => send({r'$': 'pings', 'a': {'allowed': shell._allowed}});

  /// where pings come from: phone:topic, asked on this page's own line under an id the page never uses
  void askPings() {
    final s = _session;
    if (up && s != null) s.stdin.add(utf8.encode('{"i":"si-pings","c":"phone:topic","a":[]}\n'));
  }

  // the answer to askPings, which the page doesn't see, and the computer saying pings were turned on or off, which
  // it does
  bool _pings(String line) {
    final mine = line.startsWith('{"i":"si-pings"');
    if (!mine && !line.startsWith('{"e":"phone:topic"')) return false;
    try {
      final o = jsonDecode(line) as Map<String, dynamic>;
      shell.pings(mine ? o['r'] : (o['a'] as List).first);
    } catch (_) {}
    return mine;
  }

  Future<void> _fromPage(dynamic data) async {
    if (data is! String) return;
    if (data.startsWith(r'{"$"')) {
      Map<String, dynamic> m;
      try { m = jsonDecode(data) as Map<String, dynamic>; } catch (_) { return; }
      final a = m['a'] is Map ? (m['a'] as Map).cast<String, dynamic>() : const <String, dynamic>{};
      switch (m[r'$']) {
        case 'scan':
        case 'paste':
          final text = await (m[r'$'] == 'scan' ? shell.scan() : shell.paste());
          if (text == null || closed) return;
          await _pair(text);
        case 'retry':
          _tries = 0;
          await connect();
        case 'forget':
          _stop();
          await shell.forget();
          state('unpaired');
        case 'launch':
          final link = await shell.link();
          if (link == null) return state('unpaired');
          state('launching', {'host': link.computer.name});
          try {
            final r = await link.launch();
            if (r['running'] == true) { await connect(); } else { state('error', {'host': link.computer.name, 'why': r['error'] ?? "SI didn't open."}); }
          } on LinkError catch (e) {
            state('off', {'host': link.computer.name, 'why': e.message});
          } catch (e) {
            state('error', {'host': link.computer.name, 'why': '$e'});
          }
        case 'open':
          final url = a['url'];
          if (url is String && RegExp(r'^https?://').hasMatch(url)) shell.open(url);
        case 'allow':
          await shell.notice('allow');
        case 'update':
          final d = a['do'];
          if (d is String && d != 'auto' && d != 'state') await shell.updates(d);
      }
      return;
    }
    final s = _session;
    if (up && s != null) s.stdin.add(utf8.encode('$data\n'));
  }

  Future<void> _pair(String text) async {
    try {
      final l = PairLink.parse(text);
      state('pairing', {'host': l.host.split('.').first});
      final key = PhoneKey.generate('si-phone');
      final c = await pair(l, key, name: shell.deviceName);
      await shell.forget();
      await shell.store.write('key', key.toPem());
      await shell.store.write('computer', jsonEncode(c.toJson()));
      await connect();
    } on PairError catch (e) {
      state('error', {'why': e.message, 'repair': true});
    } catch (e) {
      state('error', {'why': "Pairing didn't work: $e", 'repair': true});
    }
  }
}

/// si rpc's first line is SI's hello, or this: SI isn't running on the computer
bool _isDown(String line) {
  try {
    final o = jsonDecode(line);
    return o is Map && o['e'] == 'down';
  } catch (_) {
    return false;
  }
}
