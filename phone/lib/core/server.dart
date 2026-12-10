// SI's page served on the phone itself, at a random port of 127.0.0.1, with its /rpc WebSocket. Only a page this app
// opened has the token, and only a page from this server's own origin may connect. Plain Dart, so tests run it.
import 'dart:async';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

typedef AssetReader = Future<Uint8List?> Function(String path);

String randomToken([int bytes = 24]) {
  final r = Random.secure();
  return List.generate(bytes, (_) => r.nextInt(256).toRadixString(16).padLeft(2, '0')).join();
}

class LocalServer {
  final AssetReader asset;
  final void Function(WebSocket socket) onSocket;
  final String token;
  HttpServer? _server;

  LocalServer({required this.asset, required this.onSocket, String? token}) : token = token ?? randomToken();

  int get port => _server!.port;
  String get origin => 'http://127.0.0.1:$port';
  Uri get page => Uri.parse('$origin/index.html?t=$token');

  static const _types = {
    'html': 'text/html; charset=utf-8', 'js': 'text/javascript; charset=utf-8', 'css': 'text/css; charset=utf-8',
    'svg': 'image/svg+xml', 'woff2': 'font/woff2', 'png': 'image/png', 'json': 'application/json', 'txt': 'text/plain',
  };

  Future<void> start() async {
    _server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    _server!.listen(_handle, onError: (_) {});
  }

  Future<void> _handle(HttpRequest req) async {
    final res = req.response;
    try {
      if (req.uri.path == '/rpc') {
        if (req.uri.queryParameters['t'] != token || req.headers.value('origin') != origin || !WebSocketTransformer.isUpgradeRequest(req)) {
          res.statusCode = HttpStatus.forbidden;
          await res.close();
          return;
        }
        onSocket(await WebSocketTransformer.upgrade(req));
        return;
      }
      var path = Uri.decodeComponent(req.uri.path);
      if (path == '/') path = '/index.html';
      final parts = path.split('/').where((p) => p.isNotEmpty).toList();
      if (req.method != 'GET' || parts.isEmpty || parts.any((p) => p == '..' || p == '.')) {
        res.statusCode = HttpStatus.notFound;
        await res.close();
        return;
      }
      final data = await asset(parts.join('/'));
      if (data == null) {
        res.statusCode = HttpStatus.notFound;
      } else {
        final ext = parts.last.contains('.') ? parts.last.split('.').last : '';
        res.headers.set(HttpHeaders.contentTypeHeader, _types[ext] ?? 'application/octet-stream');
        res.headers.set(HttpHeaders.cacheControlHeader, 'no-store');
        res.add(data);
      }
      await res.close();
    } catch (_) {
      try { await res.close(); } catch (_) {}
    }
  }

  Future<void> stop() async => _server?.close(force: true);
}
