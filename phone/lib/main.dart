// SI on your phone: a thin shell around SI's own page. The page (assets/ui, built by scripts/build.py phone) is the
// desktop's, in a WebView; this app serves it on the phone, and passes its calls over SSH to SI on the computer
// (lib/core). Only what a page can't do lives here: the camera for pairing, the key in the Android keystore, the back
// button, pings (Android keeps a line open to them: PingService.kt) and the links in them, reaching the computer
// again when the phone wakes, the app's own updates (Updater.kt), and the phone's picker for a file input (Picks.kt).
import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import 'core/server.dart';
import 'core/shell.dart';

const _android = MethodChannel('si/android');

class _Keystore implements Store {
  final _s = const FlutterSecureStorage();
  @override
  Future<String?> read(String key) => _s.read(key: key);
  @override
  Future<void> write(String key, String value) => _s.write(key: key, value: value);
  @override
  Future<void> delete(String key) => _s.delete(key: key);
}

final _nav = GlobalKey<NavigatorState>();

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const SiApp());
}

class SiApp extends StatelessWidget {
  const SiApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'SI',
        navigatorKey: _nav,
        debugShowCheckedModeBanner: false,
        theme: ThemeData(brightness: Brightness.light, scaffoldBackgroundColor: const Color(0xfff6f5f9), useMaterial3: true),
        darkTheme: ThemeData(brightness: Brightness.dark, scaffoldBackgroundColor: const Color(0xff121017), useMaterial3: true),
        home: const Home(),
      );
}

class Home extends StatefulWidget {
  const Home({super.key});
  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> with WidgetsBindingObserver {
  late final Shell shell;
  late final LocalServer server;
  WebViewController? web;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _start();
  }

  Future<void> _start() async {
    final model = await _android.invokeMethod<String>('model').catchError((_) => null);
    shell = Shell(
      store: _Keystore(),
      scan: () => _nav.currentState!.push<String>(MaterialPageRoute(builder: (_) => const ScanPage())),
      paste: () async => (await Clipboard.getData(Clipboard.kTextPlain))?.text,
      open: (url) => _android.invokeMethod('open', url),
      deviceName: (model == null || model.isEmpty) ? 'Phone' : model,
      listen: (topic) => _android.invokeMethod('pings', topic),
      notices: (mode) async => await _android.invokeMethod<String>('notices', mode) ?? 'yes',
      update: (mode) => _android.invokeMethod<Object?>('update', mode),
    );
    server = LocalServer(
      asset: (path) async {
        try {
          return (await rootBundle.load('assets/ui/$path')).buffer.asUint8List();
        } catch (_) {
          return null;
        }
      },
      onSocket: shell.attach,
    );
    await server.start();
    final c = WebViewController();
    await c.setJavaScriptMode(JavaScriptMode.unrestricted);
    await c.setBackgroundColor(const Color(0xff121017));
    await c.setNavigationDelegate(NavigationDelegate(onNavigationRequest: (r) {
      if (r.url.startsWith('${server.origin}/')) return NavigationDecision.navigate;
      // a link out of SI: the phone's browser, or the app it belongs to
      if (RegExp(r'^https?://').hasMatch(r.url)) _android.invokeMethod('open', r.url);
      return NavigationDecision.prevent;
    }));
    final p = c.platform;
    if (p is AndroidWebViewController) {
      await AndroidWebViewController.enableDebugging(false);
      await p.setMediaPlaybackRequiresUserGesture(true);
      // a file input on the page (the chat's paperclip): the phone's own picker (MainActivity.pick, Picks.kt)
      await p.setOnShowFileSelector((params) async =>
          await _android.invokeListMethod<String>('pick', {
            'multiple': params.mode == FileSelectorMode.openMultiple,
            'images': params.acceptTypes.isNotEmpty && params.acceptTypes.every((t) => t.startsWith('image/')),
          }) ??
          const <String>[]);
    }
    await c.loadRequest(server.page);
    // si://session/<id> from a ping: the one the app opened with, and any that come while it runs
    _android.setMethodCallHandler((call) async {
      if (call.method == 'link') _deepLink(call.arguments as String?);
      // how the app's own update goes on (Updater.kt)
      if (call.method == 'update') shell.updateState(call.arguments);
    });
    _deepLink(await _android.invokeMethod<String>('initialLink').catchError((_) => null));
    shell.watchUpdates();
    setState(() => web = c);
  }

  void _deepLink(String? url) {
    final u = url == null ? null : Uri.tryParse(url);
    if (u == null || u.scheme != 'si') return;
    if (u.host == 'session' && u.pathSegments.isNotEmpty) shell.deepLink(u.pathSegments.first);
    if (u.host == 'pair') shell.pairLink(url!);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    if (web == null) return;
    if (s == AppLifecycleState.resumed) shell.resume();
    if (s == AppLifecycleState.paused) shell.pause();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    server.stop();
    super.dispose();
  }

  // Android's back: the page closes what's open or goes back a page; on SI's home the app goes to the background
  Future<void> _back() async {
    final c = web;
    if (c == null) return;
    final r = await c.runJavaScriptReturningResult('window.__siBack ? window.__siBack() : false').catchError((_) => false);
    if (r != true && '$r' != 'true') await _android.invokeMethod('background');
  }

  @override
  Widget build(BuildContext context) {
    final dark = MediaQuery.platformBrightnessOf(context) == Brightness.dark;
    final bg = dark ? const Color(0xff121017) : const Color(0xfff6f5f9);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: (dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark).copyWith(statusBarColor: bg, systemNavigationBarColor: bg),
      child: PopScope(
        canPop: false,
        onPopInvokedWithResult: (didPop, _) { if (!didPop) _back(); },
        child: Scaffold(
          backgroundColor: bg,
          body: SafeArea(child: web == null ? const SizedBox.expand() : WebViewWidget(controller: web!)),
        ),
      ),
    );
  }
}

/// the camera, for the code on the computer's screen
class ScanPage extends StatefulWidget {
  const ScanPage({super.key});
  @override
  State<ScanPage> createState() => _ScanPageState();
}

class _ScanPageState extends State<ScanPage> {
  final cam = MobileScannerController(formats: const [BarcodeFormat.qrCode]);
  bool done = false;

  @override
  void dispose() {
    cam.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(children: [
        MobileScanner(
          controller: cam,
          onDetect: (c) {
            if (done) return;
            for (final b in c.barcodes) {
              final v = b.rawValue;
              if (v != null && v.startsWith('si://pair?')) {
                done = true;
                HapticFeedback.mediumImpact();
                Navigator.of(context).pop(v);
                return;
              }
            }
          },
          errorBuilder: (context, e) => Center(
            child: Padding(
              padding: const EdgeInsets.all(32),
              child: Text(e.errorCode == MobileScannerErrorCode.permissionDenied ? 'SI needs the camera to scan the code. Allow it in Android’s settings for SI.' : 'The camera didn’t start.',
                  textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w500, height: 1.5)),
            ),
          ),
        ),
        Center(
          child: Container(
            width: 240,
            height: 240,
            decoration: BoxDecoration(border: Border.all(color: Colors.white.withValues(alpha: .85), width: 2), borderRadius: BorderRadius.circular(24)),
          ),
        ),
        SafeArea(
          child: Column(children: [
            Align(
              alignment: Alignment.topLeft,
              child: IconButton(icon: const Icon(Icons.close, color: Colors.white), tooltip: 'Close', onPressed: () => Navigator.of(context).pop()),
            ),
            const Spacer(),
            const Padding(
              padding: EdgeInsets.fromLTRB(32, 0, 32, 48),
              child: Text('Scan the code in SI’s Settings, under Phone, on your computer.',
                  textAlign: TextAlign.center, style: TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w500, height: 1.5)),
            ),
          ]),
        ),
      ]),
    );
  }
}

