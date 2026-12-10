import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:si_phone/core/pairing.dart';

const fp = 'SHA256:abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ';
String link({String h = 'archlinux.tail1234.ts.net', String u = 'sam', String p = '22', String k = fp, String a = '100.64.0.7:41234', String c = 'Zk3p9QmT2xVb7LwN1sR4yA'}) =>
    'si://pair?${Uri(queryParameters: {'h': h, 'u': u, 'p': p, 'k': k, 'a': a, 'c': c}).query}';

void main() {
  group('the code on the computer', () {
    test('reads every part', () {
      final l = PairLink.parse(link());
      expect(l.host, 'archlinux.tail1234.ts.net');
      expect(l.user, 'sam');
      expect(l.port, 22);
      expect(l.fingerprint, fp);
      expect(l.listener, '100.64.0.7:41234');
      expect(l.code, 'Zk3p9QmT2xVb7LwN1sR4yA');
    });
    test('refuses what isn’t a pairing code', () {
      for (final t in ['https://example.com', 'si://session/x', 'hello', '']) {
        expect(() => PairLink.parse(t), throwsA(isA<PairError>()), reason: t);
      }
    });
    test('refuses a damaged or doctored one', () {
      for (final l in [
        link(h: 'bad host'), link(u: 'sam;rm'), link(p: '0'), link(p: '70000'), link(k: 'MD5:aa'), link(a: 'evil.example:80'),
        link(a: '100.64.0.7'), link(c: 'short'), link(c: 'has spaces in it!!!'),
      ]) {
        expect(() => PairLink.parse(l), throwsA(isA<PairError>()), reason: l);
      }
    });
  });

  group("the phone's key", () {
    test('is a new ed25519 key each time, written the way authorized_keys wants it', () {
      final a = PhoneKey.generate(), b = PhoneKey.generate();
      expect(a.publicLine, matches(RegExp(r'^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI[A-Za-z0-9+/]{43} si-phone$')));
      expect(a.publicLine, isNot(b.publicLine));
    });
    test('survives being stored and read back', () {
      final a = PhoneKey.generate();
      final b = PhoneKey.fromPem(a.toPem());
      expect(b.publicLine, a.publicLine);
      expect(b.pair.sign(utf8.encode('x')).encode(), a.pair.sign(utf8.encode('x')).encode());
    });
    test('is one OpenSSH reads too', () async {
      final d = await Directory.systemTemp.createTemp('si-key');
      try {
        final f = File('${d.path}/k.pub')..writeAsStringSync('${PhoneKey.generate().publicLine}\n');
        final r = await Process.run('ssh-keygen', ['-l', '-f', f.path]);
        expect(r.exitCode, 0, reason: '${r.stderr}');
        expect('${r.stdout}', contains('(ED25519)'));
      } finally {
        await d.delete(recursive: true);
      }
    }, skip: Process.runSync('sh', ['-c', 'command -v ssh-keygen']).exitCode != 0 ? 'no ssh-keygen here' : false);
  });

  group('sending it to the computer', () {
    late HttpServer srv;
    late List<Map<String, dynamic>> got;
    setUp(() async {
      got = [];
      srv = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
      srv.listen((req) async {
        final o = jsonDecode(await utf8.decodeStream(req)) as Map<String, dynamic>;
        got.add(o);
        final ok = req.uri.path == '/pair' && o['code'] == 'Zk3p9QmT2xVb7LwN1sR4yA';
        req.response.statusCode = ok ? 200 : 403;
        req.response.write(jsonEncode(ok ? {'ok': true} : {'error': "That code isn't right."}));
        await req.response.close();
      });
    });
    tearDown(() => srv.close(force: true));

    test('pairs with the right code, sending only the public key', () async {
      final k = PhoneKey.generate();
      final c = await pair(PairLink.parse(link(a: '127.0.0.1:${srv.port}')), k, name: 'Pixel 8');
      expect(c.host, 'archlinux.tail1234.ts.net');
      expect(c.name, 'archlinux');
      expect(c.fingerprint, fp);
      expect(got.single, {'code': 'Zk3p9QmT2xVb7LwN1sR4yA', 'key': k.publicLine, 'name': 'Pixel 8'});
      expect(jsonEncode(got.single), isNot(contains('PRIVATE')));
    });
    test("says what the computer said when it's refused", () async {
      expect(() => pair(PairLink.parse(link(a: '127.0.0.1:${srv.port}', c: 'WrongCodeWrongCode12')), PhoneKey.generate()),
          throwsA(isA<PairError>().having((e) => e.message, 'message', "That code isn't right.")));
    });
    test('says when the computer is out of reach', () async {
      final s = await ServerSocket.bind(InternetAddress.loopbackIPv4, 0);
      final port = s.port;
      await s.close();
      expect(() => pair(PairLink.parse(link(a: '127.0.0.1:$port')), PhoneKey.generate()),
          throwsA(isA<PairError>().having((e) => e.message, 'message', contains('Tailscale'))));
    });
  });
}
