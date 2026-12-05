import 'package:flutter/material.dart';

import '../../app/app_theme.dart';
import '../../core/api_service.dart';

class WorkspacePage extends StatefulWidget {
  const WorkspacePage({required this.api, super.key});

  final ApiService api;

  @override
  State<WorkspacePage> createState() => _WorkspacePageState();
}

class _WorkspacePageState extends State<WorkspacePage> {
  List<WorkspaceEntry> _entries = [];
  String _path = '';
  String? _rootName;
  String? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load([String? nextPath]) async {
    setState(() {
      _loading = true;
      _error = null;
      if (nextPath != null) _path = nextPath;
    });
    try {
      final result = await widget.api.listWorkspace(_path);
      if (!mounted) return;
      setState(() {
        _entries = result.entries;
        _rootName = result.rootName;
      });
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } catch (error) {
      if (mounted) setState(() => _error = '$error');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _openFile(WorkspaceEntry entry) async {
    if (entry.isDirectory) {
      final path = _path.isEmpty ? entry.path : '$_path/${entry.name}';
      await _load(path);
      return;
    }
    try {
      final content = await widget.api.readFile(entry.path);
      if (!mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => FileEditorPage(
            api: widget.api,
            path: entry.path,
            initialContent: content,
          ),
        ),
      );
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final crumbs = _path.split('/').where((part) => part.isNotEmpty).toList();
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 12, 12),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      _rootName ?? 'Workspace',
                      style: TextStyle(
                        fontWeight: FontWeight.w500,
                        fontSize: 13.5,
                        letterSpacing: -0.135,
                        color: PlumeColors.of(context).text,
                      ),
                    ),
                    Text(
                      _path.isEmpty ? 'Project files' : _path,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: PlumeColors.of(context).muted,
                        fontSize: 11.5,
                        letterSpacing: -0.115,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                tooltip: 'Refresh',
                onPressed: _loading ? null : () => _load(),
                icon: const Icon(Icons.refresh),
              ),
              if (_path.isNotEmpty)
                IconButton(
                  tooltip: 'Back to project root',
                  onPressed: () => _load(''),
                  icon: const Icon(Icons.drive_file_move_outline),
                ),
            ],
          ),
        ),
        if (crumbs.isNotEmpty)
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Row(
              children: [
                TextButton(
                  onPressed: () => _load(''),
                  child: const Text('Root'),
                ),
                for (var i = 0; i < crumbs.length; i++)
                  TextButton(
                    onPressed: () => _load(crumbs.take(i + 1).join('/')),
                    child: Text(crumbs[i]),
                  ),
              ],
            ),
          ),
        Divider(height: 1, color: PlumeColors.of(context).outline),
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _error != null
              ? _ErrorPanel(message: _error!, onRetry: () => _load())
              : _entries.isEmpty
              ? Center(
                  child: Text(
                    'No files here',
                    style: TextStyle(
                      color: PlumeColors.of(context).subtle,
                      fontSize: 11.5,
                    ),
                  ),
                )
              : ListView.separated(
                  itemCount: _entries.length,
                  separatorBuilder: (context, index) =>
                      const Divider(height: 1, indent: 58),
                  itemBuilder: (context, index) {
                    final entry = _entries[index];
                    return ListTile(
                      leading: Icon(
                        entry.isDirectory
                            ? Icons.folder
                            : Icons.description_outlined,
                        color: entry.isDirectory
                            ? const Color(0xFF81C8F0)
                            : PlumeColors.of(context).muted,
                      ),
                      title: Text(entry.name, maxLines: 1),
                      subtitle: entry.isDirectory
                          ? null
                          : Text(_formatBytes(entry.size)),
                      trailing: Icon(
                        Icons.chevron_right,
                        color: PlumeColors.of(context).subtle,
                      ),
                      onTap: () => _openFile(entry),
                    );
                  },
                ),
        ),
      ],
    );
  }
}

class FileEditorPage extends StatefulWidget {
  const FileEditorPage({
    required this.api,
    required this.path,
    required this.initialContent,
    super.key,
  });

  final ApiService api;
  final String path;
  final String initialContent;

  @override
  State<FileEditorPage> createState() => _FileEditorPageState();
}

class _FileEditorPageState extends State<FileEditorPage> {
  late final TextEditingController _controller;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.initialContent);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.api.writeFile(widget.path, _controller.text);
      if (mounted) Navigator.of(context).pop();
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.path.split('/').last),
        actions: [
          TextButton.icon(
            onPressed: _saving ? null : _save,
            icon: _saving
                ? const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.save_outlined),
            label: const Text('Save'),
          ),
        ],
      ),
      body: Column(
        children: [
          if (_error != null)
            Padding(
              padding: const EdgeInsets.all(12),
              child: Text(
                _error!,
                style: TextStyle(color: PlumeColors.of(context).danger),
              ),
            ),
          Expanded(
            child: TextField(
              controller: _controller,
              expands: true,
              maxLines: null,
              minLines: null,
              keyboardType: TextInputType.multiline,
              textAlignVertical: TextAlignVertical.top,
              style: const TextStyle(fontFamily: 'monospace', fontSize: 13),
              decoration: const InputDecoration(
                contentPadding: EdgeInsets.all(16),
                border: InputBorder.none,
                fillColor: Colors.transparent,
                filled: true,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ErrorPanel extends StatelessWidget {
  const _ErrorPanel({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              Icons.cloud_off_outlined,
              size: 36,
              color: PlumeColors.of(context).subtle,
            ),
            const SizedBox(height: 12),
            Text(message, textAlign: TextAlign.center),
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: onRetry,
              icon: const Icon(Icons.refresh),
              label: const Text('Retry'),
            ),
          ],
        ),
      ),
    );
  }
}

String _formatBytes(int bytes) {
  if (bytes < 1024) return '$bytes B';
  if (bytes < 1024 * 1024) return '${(bytes / 1024).toStringAsFixed(1)} KB';
  return '${(bytes / (1024 * 1024)).toStringAsFixed(1)} MB';
}
