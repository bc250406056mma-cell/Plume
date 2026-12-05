import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../../app/app_theme.dart';

class BrowserPage extends StatefulWidget {
  const BrowserPage({super.key});

  @override
  State<BrowserPage> createState() => _BrowserPageState();
}

class _BrowserPageState extends State<BrowserPage> {
  final _urlController = TextEditingController();
  late final WebViewController _webView;
  String? _error;
  bool _opened = false;

  @override
  void initState() {
    super.initState();
    _webView = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setNavigationDelegate(
        NavigationDelegate(
          onWebResourceError: (error) {
            if (mounted && error.isForMainFrame == true) {
              setState(() => _error = error.description);
            }
          },
        ),
      );
  }

  @override
  void dispose() {
    _urlController.dispose();
    super.dispose();
  }

  Future<void> _openUrl() async {
    var value = _urlController.text.trim();
    if (value.isEmpty) return;
    if (!value.contains('://')) value = 'https://$value';
    final uri = Uri.tryParse(value);
    if (uri == null ||
        !uri.hasAuthority ||
        (uri.scheme != 'http' && uri.scheme != 'https')) {
      setState(() => _error = 'Enter a valid http or https address.');
      return;
    }
    setState(() {
      _error = null;
      _opened = true;
    });
    try {
      await _webView.loadRequest(uri);
    } on PlatformException catch (error) {
      if (mounted) setState(() => _error = error.message ?? error.code);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 4),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _urlController,
                  keyboardType: TextInputType.url,
                  textInputAction: TextInputAction.go,
                  autocorrect: false,
                  onSubmitted: (_) => _openUrl(),
                  decoration: const InputDecoration(
                    hintText: 'Enter a web address',
                    prefixIcon: Icon(Icons.public),
                    contentPadding: EdgeInsets.symmetric(vertical: 12),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              IconButton.filled(
                tooltip: 'Open website',
                onPressed: _openUrl,
                icon: const Icon(Icons.arrow_forward),
              ),
            ],
          ),
        ),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
            child: Align(
              alignment: Alignment.centerLeft,
              child: Text(
                _error!,
                style: TextStyle(
                  color: PlumeColors.of(context).danger,
                  fontSize: 12.5,
                  height: 1.5,
                ),
              ),
            ),
          ),
        Expanded(
          child: _opened
              ? WebViewWidget(controller: _webView)
              : Center(
                  child: Text(
                    'Enter a URL above to open a website.',
                    style: TextStyle(
                      color: PlumeColors.of(context).muted,
                      fontSize: 12.5,
                      letterSpacing: -0.125,
                    ),
                  ),
                ),
        ),
      ],
    );
  }
}
