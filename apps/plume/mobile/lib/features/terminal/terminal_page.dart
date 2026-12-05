import 'package:flutter/material.dart';

import '../../core/api_service.dart';
import '../shared/feature_error.dart';

class TerminalPage extends StatefulWidget {
  const TerminalPage({required this.api, super.key});

  final ApiService api;

  @override
  State<TerminalPage> createState() => _TerminalPageState();
}

class _TerminalPageState extends State<TerminalPage> {
  late Future<ShellStatus> _status;

  @override
  void initState() {
    super.initState();
    _status = widget.api.getShellStatus();
  }

  void _refresh() {
    setState(() => _status = widget.api.getShellStatus());
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<ShellStatus>(
      future: _status,
      builder: (context, snapshot) {
        final shell = snapshot.data;
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    'Terminal',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                ),
                IconButton(
                  tooltip: 'Refresh',
                  onPressed: _refresh,
                  icon: const Icon(Icons.refresh),
                ),
              ],
            ),
            if (snapshot.connectionState == ConnectionState.waiting)
              const LinearProgressIndicator()
            else if (snapshot.hasError)
              FeatureError(message: '${snapshot.error}', onRetry: _refresh)
            else if (shell != null)
              Card(
                child: ListTile(
                  leading: Icon(
                    shell.supported ? Icons.terminal : Icons.info_outline,
                  ),
                  title: Text(
                    shell.supported
                        ? 'Terminal service available'
                        : 'Interactive terminal unavailable',
                  ),
                  subtitle: Text(shell.reason),
                ),
              ),
          ],
        );
      },
    );
  }
}
