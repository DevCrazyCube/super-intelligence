import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:si_phone/core/server.dart';
import 'package:si_phone/core/shell.dart';

class MemStore implements Store {
  final m = <String, String>{};
  @override
  Future<String?> read(String key) async => m[key];
  @override
  Future<void> write(String key, String value) async => m[key] = value;
  @override
  Future<void> delete(String key) async => m.remove(key);
}

void main() {
  late LocalServer srv;
  final sockets = <WebSocket>[];
  setUp(() async {
    final files = {'index.html': '<!DOCTYPE html><p>SI', 'vendor/x.js': 'x()'};
    srv = LocalServer(asset: (p) async => files.containsKey(p) ? Uint8List.fromList(utf8.encode(files[p]!)) : null, onSocket: sockets.add);
    await srv.start();
  });
  tearDown(() async {
    for (final s in sockets) { await s.close(); }
    sockets.clear();
    await srv.stop();
  });

  Future<HttpClientResponse> get(String path) async => (await (HttpClient()..connectionTimeout = const Duration(seconds: 3)).getUrl(Uri.parse('${srv.origin}$path'))).close();

  test("serves SI's page and its files, only on 127.0.0.1", () async {
    final r = await get('/index.html?t=${srv.token}');
    expect(r.statusCode, 200);
    expect(r.headers.contentType?.mimeType, 'text/html');
    expect(await utf8.decodeStream(r), contains('SI'));
    expect((await get('/vendor/x.js')).headers.contentType?.mimeType, 'text/javascript');
    expect(srv.page.toString(), startsWith('http://127.0.0.1:'));
  });
  test("doesn't serve what isn't there, or what's outside the page's folder", () async {
    expect((await get('/nope.js')).statusCode, 404);
    // sent as they are: an HTTP client would tidy the dots away first
    Future<String> raw(String path) async {
      final s = await Socket.connect('127.0.0.1', srv.port);
      s.write('GET $path HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n');
      final r = await utf8.decodeStream(s);
      s.destroy();
      return r.split('\r\n').first;
    }
    expect(await raw('/../pubspec.yaml'), contains('404'));
    expect(await raw('/%2e%2e/%2e%2e/pubspec.yaml'), contains('404'));
    expect(await raw('/vendor/..%2f..%2fpubspec.yaml'), contains('404'));
    expect(await raw('/vendor/x.js'), contains('200'));
  });
  test('lets only its own page, with the token, open /rpc', () async {
    Future<bool> tryWs(String token, String origin) async {
      try {
        final ws = await WebSocket.connect('ws://127.0.0.1:${srv.port}/rpc?t=$token', headers: {'origin': origin});
        await ws.close();
        return true;
      } catch (_) {
        return false;
      }
    }
    expect(await tryWs('wrong', srv.origin), isFalse);
    expect(await tryWs(srv.token, 'http://evil.example'), isFalse);
    expect(await tryWs(srv.token, 'http://127.0.0.1:1'), isFalse);
    expect(await tryWs(srv.token, srv.origin), isTrue);
  });

  test('a page that is not paired yet is told so, and can open the camera', () async {
    var scanned = 0;
    final shell = Shell(store: MemStore(), scan: () async { scanned++; return null; }, paste: () async => null, open: (_) {});
    final s2 = LocalServer(asset: (_) async => null, onSocket: shell.attach);
    await s2.start();
    final ws = await WebSocket.connect('ws://127.0.0.1:${s2.port}/rpc?t=${s2.token}', headers: {'origin': s2.origin});
    final msgs = ws.map((m) => jsonDecode(m as String) as Map<String, dynamic>).asBroadcastStream();
    expect((await msgs.first)['a'], {'s': 'unpaired'});
    ws.add(jsonEncode({r'$': 'scan'}));
    await Future.delayed(const Duration(milliseconds: 200));
    expect(scanned, 1);
    ws.add(jsonEncode({r'$': 'scan'}));
    // a damaged code says so, and offers pairing again
    final opened = <String>[];
    final bad = Shell(store: MemStore(), scan: () async => 'si://pair?h=x', paste: () async => null, open: opened.add);
    final s3 = LocalServer(asset: (_) async => null, onSocket: bad.attach);
    await s3.start();
    final ws3 = await WebSocket.connect('ws://127.0.0.1:${s3.port}/rpc?t=${s3.token}', headers: {'origin': s3.origin});
    final m3 = ws3.map((m) => jsonDecode(m as String) as Map<String, dynamic>).asBroadcastStream();
    expect((await m3.first)['a']['s'], 'unpaired');
    ws3.add(jsonEncode({r'$': 'scan'}));
    final e = await m3.first;
    expect(e['a']['s'], 'error');
    expect(e['a']['why'], contains('damaged'));
    // links from pings reach the page, and only well-formed ones
    bad.deepLink('rpix1');
    expect(await m3.first, {r'$': 'link', 'a': {'id': 'rpix1'}});
    bad.deepLink('../x');
    ws3.add(jsonEncode({r'$': 'open', 'a': {'url': 'javascript:alert(1)'}}));
    ws3.add(jsonEncode({r'$': 'open', 'a': {'url': 'ntfy://ntfy.sh/si-abc'}}));
    ws3.add(jsonEncode({r'$': 'open', 'a': {'url': 'https://claude.ai/artifact/x'}}));
    await Future.delayed(const Duration(milliseconds: 200));
    expect(opened, ['https://claude.ai/artifact/x']);
    await ws.close();
    await ws3.close();
    await s2.stop();
    await s3.stop();
  });

  test("the app's own update: the page asks Android, and every page hears how it stands", () async {
    final asked = <String>[];
    Map<String, dynamic> st(String s) => {'current': '0.1.4', 'state': s, 'checked': 1, 'newer': true, 'latest': '0.1.5', 'error': null, 'progress': null};
    final shell = Shell(store: MemStore(), scan: () async => null, paste: () async => null, open: (_) {},
        update: (m) async { asked.add(m); return st(m == 'install' ? 'downloading' : 'idle'); });
    final s = LocalServer(asset: (_) async => null, onSocket: shell.attach);
    await s.start();
    // asked when the app starts, before any page: the page that comes is told at once
    await shell.updates('auto');
    expect(asked, ['auto']);
    final ws = await WebSocket.connect('ws://127.0.0.1:${s.port}/rpc?t=${s.token}', headers: {'origin': s.origin});
    final msgs = ws.map((m) => jsonDecode(m as String) as Map<String, dynamic>).asBroadcastStream();
    expect(await msgs.first, {r'$': 'update', 'a': st('idle')});
    // Update, Check now and What's new on the page reach Android; anything else from a page doesn't
    final going = msgs.firstWhere((m) => m[r'$'] == 'update' && m['a']['state'] == 'downloading');
    for (final d in ['install', 'auto', 'state', 'rm -rf', 'check', 'open']) { ws.add(jsonEncode({r'$': 'update', 'a': {'do': d}})); }
    ws.add(jsonEncode({r'$': 'update', 'a': 'install'}));
    expect((await going)['a']['latest'], '0.1.5');
    await Future.delayed(const Duration(milliseconds: 200));
    expect(asked, ['auto', 'install', 'check', 'open']);
    // Android saying how it goes on reaches the page; junk doesn't
    final next = msgs.firstWhere((m) => m[r'$'] == 'update' && m['a']['state'] == 'installing');
    shell.updateState('junk');
    shell.updateState(st('installing'));
    expect((await next)['a'], st('installing'));
    // back in front: Android is asked whether it's time to look again
    await shell.resume();
    expect(asked.last, 'auto');
    await ws.close();
    await s.stop();
  });

  test('pings: Android listens to the topic the computer gives while they are on, and asks once to show them', () async {
    final topics = <String?>[], modes = <String>[];
    final shell = Shell(store: MemStore(), scan: () async => null, paste: () async => null, open: (_) {},
        listen: (t) async => topics.add(t), notices: (m) async { modes.add(m); return m == 'check' ? 'ask' : 'no'; });
    final s = LocalServer(asset: (_) async => null, onSocket: shell.attach);
    await s.start();
    final ws = await WebSocket.connect('ws://127.0.0.1:${s.port}/rpc?t=${s.token}', headers: {'origin': s.origin});
    final msgs = ws.map((m) => jsonDecode(m as String) as Map<String, dynamic>).asBroadcastStream();
    expect((await msgs.first)['a'], {'s': 'unpaired'});
    // on: Android listens, asks whether it may show them, and the page's Settings hear what it said
    final told = msgs.firstWhere((m) => m[r'$'] == 'pings');
    await shell.pings({'pings': true, 'topic': 'si-abcDEF123_-', 'server': 'https://ntfy.sh'});
    expect(topics, ['https://ntfy.sh/si-abcDEF123_-']);
    expect(modes, ['auto']);
    expect(await told, {r'$': 'pings', 'a': {'allowed': 'no'}});
    // off on the computer, and answers that aren't a topic: nothing to listen to
    await shell.pings({'pings': false, 'topic': null, 'server': 'https://ntfy.sh'});
    await shell.pings({'pings': true, 'topic': '../x', 'server': 'https://ntfy.sh'});
    await shell.pings({'pings': true, 'topic': 'si-x', 'server': 'javascript:alert(1)'});
    await shell.pings({'pings': true, 'topic': 'si-x', 'server': 'https://ntfy.sh/a b'});
    expect(topics, ['https://ntfy.sh/si-abcDEF123_-', null, null, null, null]);
    expect(modes.skip(1), everyElement('check'));
    // an older SI that doesn't know the call, and junk: no change
    await shell.pings({'error': "SI on the computer doesn't know phone:topic. Update it."});
    await shell.pings('junk');
    expect(topics.length, 5);
    // with the app in the background it listens, but leaves Android's question for later
    shell.pause();
    await shell.pings({'pings': true, 'topic': 'si-x', 'server': 'http://127.0.0.1:8080'});
    expect(topics.last, 'http://127.0.0.1:8080/si-x');
    expect(modes.last, 'check');
    // back in front: now it asks
    await shell.resume();
    expect(modes.last, 'auto');
    // Allow, in the page's Settings
    ws.add(jsonEncode({r'$': 'allow'}));
    await Future.delayed(const Duration(milliseconds: 200));
    expect(modes.last, 'allow');
    // forgetting the computer stops them
    await shell.forget();
    expect(topics.last, isNull);
    await ws.close();
    await s.stop();
  });
}
