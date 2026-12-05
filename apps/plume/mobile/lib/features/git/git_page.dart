import 'package:flutter/material.dart';

import '../../core/api_service.dart';
import '../shared/feature_error.dart';

class GitPage extends StatefulWidget {
  const GitPage({required this.api, super.key});

  final ApiService api;

  @override
  State<GitPage> createState() => _GitPageState();
}

class _GitPageState extends State<GitPage> {
  GitStatus? _status;
  String? _error;
  String? _diff;
  bool _loading = true;
  bool _loadingDiff = false;

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  Future<void> _refresh() async {
    setState(() {
      _loading = true;
      _error = null;
      _diff = null;
    });
    try {
      final status = await widget.api.getGitStatus();
      if (mounted) setState(() => _status = status);
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadDiff() async {
    setState(() {
      _loadingDiff = true;
      _error = null;
    });
    try {
      final diff = await widget.api.getGitDiff();
      if (mounted) setState(() => _diff = diff);
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _loadingDiff = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final status = _status;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                'Source Control',
                style: Theme.of(context).textTheme.titleLarge,
              ),
            ),
            IconButton(
              tooltip: 'Refresh',
              onPressed: _loading ? null : _refresh,
              icon: const Icon(Icons.refresh),
            ),
          ],
        ),
        if (_loading)
          const LinearProgressIndicator()
        else if (_error == null && status != null)
          Card(
            child: ListTile(
              leading: Icon(
                status.isRepository ? Icons.account_tree : Icons.info_outline,
              ),
              title: Text(
                !status.available
                    ? 'Git is unavailable'
                    : status.isRepository
                    ? 'Repository detected'
                    : 'No repository detected',
              ),
              subtitle: status.output.isEmpty ? null : Text(status.output),
            ),
          ),
        if (_error != null) FeatureError(message: _error!, onRetry: _refresh),
        const SizedBox(height: 8),
        FilledButton.icon(
          onPressed: _loadingDiff ? null : _loadDiff,
          icon: _loadingDiff
              ? const SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Icon(Icons.difference_outlined),
          label: const Text('Show working-tree diff'),
        ),
        if (_diff != null) ...[
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: _diff!.isEmpty
                  ? const Text('No changes to show.')
                  : SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: SelectableText(
                        _diff!,
                        style: const TextStyle(
                          fontFamily: 'monospace',
                          fontSize: 12,
                          height: 1.5,
                        ),
                      ),
                    ),
            ),
          ),
        ],
      ],
    );
  }
}
