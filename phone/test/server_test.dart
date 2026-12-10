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
    await Future.delayed(const Duration(milliseconds: 200));
    expect(opened, ['ntfy://ntfy.sh/si-abc']);
    await ws.close();
    await ws3.close();
    await s2.stop();
    await s3.stop();
  });
}
