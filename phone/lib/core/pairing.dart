// Pairing this phone with a computer running SI. The computer shows a code (Settings → Phone → Pair) holding a
// link: where to reach it over SSH, its host key, and where to send this phone's key once, with a one-time secret.
// The phone makes a new key, sends the public half, and from then on reaches SI with it. Plain Dart, so tests run it.
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:dartssh2/dartssh2.dart';
import 'package:pinenacl/ed25519.dart' as ed;

class PairError implements Exception {
  final String message;
  PairError(this.message);
  @override
  String toString() => message;
}

/// What the code on the computer's screen says: si://pair?h=&u=&p=&k=&a=&c=
class PairLink {
  final String host, user, fingerprint, listener, code;
  final int port;
  PairLink({required this.host, required this.user, required this.port, required this.fingerprint, required this.listener, required this.code});

  static final _host = RegExp(r'^[A-Za-z0-9][A-Za-z0-9.-]{0,252}$');
  static final _user = RegExp(r'^[a-z_][a-z0-9_.-]{0,31}\$?$', caseSensitive: false);
  static final _fp = RegExp(r'^SHA256:[A-Za-z0-9+/]{43}$');
  static final _listener = RegExp(r'^(\d{1,3}\.){3}\d{1,3}:\d{1,5}$');
  static final _code = RegExp(r'^[A-Za-z0-9_-]{16,64}$');

  static PairLink parse(String text) {
    final u = Uri.tryParse(text.trim());
    if (u == null || u.scheme != 'si' || u.host != 'pair') throw PairError("That isn't the code from SI's Settings.");
    final q = u.queryParameters;
    final port = int.tryParse(q['p'] ?? '22') ?? 0;
    final l = PairLink(host: q['h'] ?? '', user: q['u'] ?? '', port: port, fingerprint: q['k'] ?? '', listener: q['a'] ?? '', code: q['c'] ?? '');
    if (!_host.hasMatch(l.host) || !_user.hasMatch(l.user) || port < 1 || port > 65535 || !_fp.hasMatch(l.fingerprint) ||
        !_listener.hasMatch(l.listener) || !_code.hasMatch(l.code)) {
      throw PairError("That code is damaged. Pair again on the computer.");
    }
    return l;
  }
}

/// The computer this phone is paired with.
class Computer {
  final String host, user, fingerprint;
  final int port;
  Computer({required this.host, required this.user, required this.port, required this.fingerprint});
  Map<String, dynamic> toJson() => {'host': host, 'user': user, 'port': port, 'fp': fingerprint};
  factory Computer.fromJson(Map<String, dynamic> j) => Computer(host: j['host'], user: j['user'], port: j['port'], fingerprint: j['fp']);
  /// the short name, as Tailscale shows it: archlinux.tail1234.ts.net → archlinux
  String get name => RegExp(r'^[\d.]+$').hasMatch(host) ? host : host.split('.').first;
}

/// This phone's SSH key: ed25519, made on the phone, never leaves it.
class PhoneKey {
  final OpenSSHEd25519KeyPair pair;
  PhoneKey(this.pair);

  factory PhoneKey.generate([String comment = 'si-phone']) {
    final sk = ed.SigningKey.generate();
    return PhoneKey(OpenSSHEd25519KeyPair(Uint8List.fromList(sk.verifyKey.asTypedList), Uint8List.fromList(sk.asTypedList), comment));
  }

  factory PhoneKey.fromPem(String pem) {
    final k = SSHKeyPair.fromPem(pem);
    if (k.isEmpty || k.first is! OpenSSHEd25519KeyPair) throw PairError("This phone's key is unreadable. Pair again.");
    return PhoneKey(k.first as OpenSSHEd25519KeyPair);
  }

  String toPem() => pair.toPem();

  /// as a line of authorized_keys: "ssh-ed25519 AAAA… si-phone"
  String get publicLine => 'ssh-ed25519 ${base64.encode(pair.toPublicKey().encode())} ${pair.comment}';
}

/// Sends this phone's public key to the computer's pairing listener with the code's secret.
Future<Computer> pair(PairLink link, PhoneKey key, {String name = 'Phone', Duration timeout = const Duration(seconds: 15)}) async {
  final client = HttpClient()..connectionTimeout = timeout;
  try {
    final req = await client.postUrl(Uri.parse('http://${link.listener}/pair')).timeout(timeout);
    req.headers.contentType = ContentType.json;
    req.write(jsonEncode({'code': link.code, 'key': key.publicLine, 'name': name}));
    final res = await req.close().timeout(timeout);
    final body = await utf8.decodeStream(res).timeout(timeout);
    Map<String, dynamic> o = {};
    try {
      o = jsonDecode(body) as Map<String, dynamic>;
    } catch (_) {}
    if (res.statusCode != 200 || o['ok'] != true) {
      throw PairError((o['error'] as String?) ?? "The computer didn't accept this phone (${res.statusCode}).");
    }
    return Computer(host: link.host, user: link.user, port: link.port, fingerprint: link.fingerprint);
  } on SocketException {
    throw PairError("Can't reach the computer to pair. Is Tailscale on, on this phone too?");
  } on HttpException {
    throw PairError("The computer closed the connection. Pair again.");
  } finally {
    client.close(force: true);
  }
}
