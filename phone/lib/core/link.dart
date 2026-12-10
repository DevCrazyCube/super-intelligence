// The phone's line to the computer: one SSH connection, pinned to the host key the pairing code gave, over which
// each page gets its own `si rpc` (see app/remote.js on the computer). Plain Dart, so tests run it.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:dartssh2/dartssh2.dart';

import 'pairing.dart';

class LinkError implements Exception {
  final String message;
  /// true when only pairing again can help: the computer doesn't know this phone's key, or isn't the same computer
  final bool repair;
  LinkError(this.message, {this.repair = false});
  @override
  String toString() => message;
}

class Link {
  final Computer computer;
  final PhoneKey key;
  /// where to connect, and as whom: the computer's name and the user in the code, unless a test says otherwise
  final String? address, user;
  final Duration timeout;
  SSHClient? _client;
  Future<SSHClient>? _opening;

  Link(this.computer, this.key, {this.address, this.user, this.timeout = const Duration(seconds: 10)});

  bool get open => _client != null && !_client!.isClosed;

  Future<SSHClient> client() {
    if (open) return Future.value(_client!);
    return _opening ??= _connect().whenComplete(() => _opening = null);
  }

  Future<SSHClient> _connect() async {
    SSHSocket socket;
    try {
      socket = await SSHSocket.connect(address ?? computer.host, computer.port, timeout: timeout);
    } on SocketException catch (e) {
      throw LinkError(e.osError?.errorCode == 7 || '$e'.contains('lookup')
          ? "Can't find ${computer.name}. Is Tailscale on, on this phone?"
          : "Can't reach ${computer.name}. It may be asleep or off, or not on Tailscale.");
    } on TimeoutException {
      throw LinkError("${computer.name} didn't answer. It may be asleep, or not on Tailscale.");
    }
    var hostOk = true;
    final c = SSHClient(
      socket,
      username: user ?? computer.user,
      identities: [key.pair],
      onVerifyHostKey: (type, fp) => hostOk = utf8.decode(fp) == computer.fingerprint,
      keepAliveInterval: const Duration(seconds: 10),
    );
    try {
      await c.authenticated.timeout(timeout);
    } catch (e) {
      c.close();
      if (!hostOk) throw LinkError("${computer.name}'s SSH key changed since pairing. Pair again if you expected that.", repair: true);
      if (e is SSHAuthError) throw LinkError("${computer.name} doesn't know this phone any more. Pair again.", repair: true);
      if (e is TimeoutException) throw LinkError("${computer.name} didn't answer in time.");
      throw LinkError("Couldn't open SSH to ${computer.name}: $e");
    }
    _client = c;
    c.done.whenComplete(() { if (identical(_client, c)) _client = null; });
    return c;
  }

  /// `si rpc` on the computer: JSON lines both ways
  Future<SSHSession> rpc() async => (await client()).execute('si rpc');

  /// `si launch`: opens SI on the computer's desktop and waits until it answers
  Future<Map<String, dynamic>> launch() async {
    final s = await (await client()).execute('si launch');
    s.stdin.close();
    final out = await utf8.decodeStream(s.stdout).timeout(const Duration(seconds: 40));
    try {
      return jsonDecode(out.trim().split('\n').last) as Map<String, dynamic>;
    } catch (_) {
      return {'error': "SI on the computer didn't say whether it opened."};
    }
  }

  /// checks the connection is still alive, after the phone slept
  Future<bool> alive() async {
    if (!open) return false;
    try {
      await _client!.ping().timeout(const Duration(seconds: 5));
      return true;
    } catch (_) {
      close();
      return false;
    }
  }

  void close() {
    _client?.close();
    _client = null;
  }
}
