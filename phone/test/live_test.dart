// The phone app's own code against a real SI: pairs with the code SI showed, reaches it with dartssh2 over SSH, and
// talks to it through the page's /rpc, as the WebView would. scripts/shots/phone.sh runs it inside its test world
// (SI offscreen, an SSH server of the test's own); on its own it's skipped.
//   SI_LIVE_LINK=<file with the pairing link> SI_LIVE_ADDR=127.0.0.1 flutter test test/live_test.dart
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:si_phone/core/server.dart';
import 'package:si_phone/core/shell.dart';

import 'server_test.dart' show MemStore;

void main() {
  final file = Platform.environment['SI_LIVE_LINK'];
  test('pairs with SI, reaches it over SSH, and makes its calls', () async {
    final store = MemStore();
    final shell = Shell(store: store, scan: () async => File(file!).readAsStringSync().trim(), paste: () async => null, open: (_) {},
        deviceName: 'Dart test', address: Platform.environment['SI_LIVE_ADDR'], user: Platform.environment['SI_LIVE_USER']);
    final srv = LocalServer(asset: (_) async => null, onSocket: shell.attach);
    await srv.start();
    final ws = await WebSocket.connect('ws://127.0.0.1:${srv.port}/rpc?t=${srv.token}', headers: {'origin': srv.origin});
    final seen = <String>[];
    final q = StreamController<Map<String, dynamic>>.broadcast();
    ws.listen((m) { final o = jsonDecode(m as String) as Map<String, dynamic>; seen.add(o[r'$'] == 'state' ? 'state:${o['a']['s']}' : o['e'] != null ? 'e:${o['e']}' : 'r:${o['i']}'); q.add(o); });
    Future<Map<String, dynamic>> next(bool Function(Map<String, dynamic>) ok, [int s = 30]) => q.stream.firstWhere(ok).timeout(Duration(seconds: s));

    await Future.delayed(const Duration(milliseconds: 300));
    expect(seen.first, 'state:unpaired');
    final hello = next((o) => o['e'] == 'hello', 60);
    ws.add(jsonEncode({r'$': 'scan'}));
    final h = await hello;
    expect(seen, containsAllInOrder(['state:pairing', 'state:connecting', 'state:up', 'e:hello']));
    expect(h['a'][0]['host'], 'workstation');
    expect(store.m['key'], contains('OPENSSH PRIVATE KEY'));

    // a call through SSH to SI's own handlers, and one only the computer may make
    final which = next((o) => o['i'] == 1);
    ws.add(jsonEncode({'i': 1, 'c': 'which', 'a': []}));
    expect((await which)['r']['tmux'], isTrue);
    final refused = next((o) => o['i'] == 2);
    ws.add(jsonEncode({'i': 2, 'c': 'pickFolder', 'a': []}));
    expect((await refused)['r']['error'], contains('computer itself'));

    // si launch over the same line: SI is open already, so it only says so
    final link = await shell.link();
    expect((await link!.launch())['running'], isTrue);

    // after the phone slept: the line is checked, and it's still there
    await shell.resume();
    expect(await link.alive(), isTrue);

    await ws.close();
    await srv.stop();
    link.close();
  }, skip: file == null ? 'needs SI_LIVE_LINK (scripts/shots/phone.sh)' : false, timeout: const Timeout(Duration(minutes: 3)));
}
