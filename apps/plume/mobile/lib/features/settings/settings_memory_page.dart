import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../app/app_theme.dart';
import '../../core/api_service.dart';

class SettingsMemoryPage extends StatefulWidget {
  const SettingsMemoryPage({required this.api, super.key});

  final ApiService api;

  @override
  State<SettingsMemoryPage> createState() => _SettingsMemoryPageState();
}

class _SettingsMemoryPageState extends State<SettingsMemoryPage> {
  final _contentController = TextEditingController();
  List<MemoryRecord> _memories = [];
  String _type = 'fact';
  bool _enabled = true;
  bool _loading = true;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _contentController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final preferences = await SharedPreferences.getInstance();
      _enabled = preferences.getBool('settings.memory.enabled') ?? true;
      if (_enabled) _memories = await widget.api.getMemories();
    } on ApiException catch (error) {
      _error = error.message;
    } on Exception catch (error) {
      _error = 'Could not load memories: $error';
    }
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _setEnabled(bool value) async {
    final oldValue = _enabled;
    setState(() {
      _enabled = value;
      _error = null;
    });
    try {
      final preferences = await SharedPreferences.getInstance();
      final saved = await preferences.setBool('settings.memory.enabled', value);
      if (!saved) throw StateError('Preference could not be saved.');
      if (value) {
        await _refresh();
      } else {
        setState(() => _memories = []);
      }
    } on Exception catch (error) {
      if (!mounted) return;
      setState(() {
        _enabled = oldValue;
        _error = 'Could not update memory setting: $error';
      });
    }
  }

  Future<void> _refresh() async {
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final memories = await widget.api.getMemories();
      if (mounted) setState(() => _memories = memories);
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } on Exception catch (error) {
      if (mounted) setState(() => _error = 'Could not load memories: $error');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _addMemory() async {
    final content = _contentController.text.trim();
    if (content.isEmpty || _saving) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final memory = await widget.api.addMemory(content, type: _type);
      if (!mounted) return;
      _contentController.clear();
      setState(() => _memories = [memory, ..._memories]);
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } on Exception catch (error) {
      if (mounted) setState(() => _error = 'Could not save memory: $error');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _deleteMemory(MemoryRecord memory) async {
    final shouldDelete = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete memory?'),
        content: Text('Remove “${memory.content}” from stored memories?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (shouldDelete != true) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.api.deleteMemory(memory.id);
      if (mounted) {
        setState(() {
          _memories = _memories.where((item) => item.id != memory.id).toList();
        });
      }
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } on Exception catch (error) {
      if (mounted) setState(() => _error = 'Could not delete memory: $error');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return Center(
        child: CircularProgressIndicator(color: PlumeColors.of(context).accent),
      );
    }
    return ListView(
      padding: const EdgeInsets.fromLTRB(18, 12, 18, 28),
      children: [
        _MemoryCard(
          title: 'Memory',
          description:
              'Store facts and preferences on the configured Plume backend.',
          child: SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Enable memory'),
            subtitle: const Text(
              'When disabled, stored records are hidden from this client.',
            ),
            value: _enabled,
            onChanged: _saving ? null : _setEnabled,
          ),
        ),
        if (_enabled) ...[
          const SizedBox(height: 14),
          _MemoryCard(
            title: 'Add memory',
            description: 'Memory content is saved through the backend API.',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                DropdownButtonFormField<String>(
                  initialValue: _type,
                  decoration: const InputDecoration(labelText: 'Type'),
                  items: const [
                    DropdownMenuItem(value: 'fact', child: Text('Fact')),
                    DropdownMenuItem(
                      value: 'preference',
                      child: Text('Preference'),
                    ),
                    DropdownMenuItem(value: 'summary', child: Text('Summary')),
                  ],
                  onChanged: _saving
                      ? null
                      : (value) {
                          if (value != null) setState(() => _type = value);
                        },
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _contentController,
                  minLines: 2,
                  maxLines: 5,
                  maxLength: 20000,
                  decoration: const InputDecoration(
                    hintText: 'What should Plume remember?',
                  ),
                ),
                Align(
                  alignment: Alignment.centerRight,
                  child: FilledButton.icon(
                    onPressed: _saving ? null : _addMemory,
                    icon: const Icon(Icons.add, size: 18),
                    label: Text(_saving ? 'Saving…' : 'Save memory'),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          _MemoryCard(
            title: 'Stored memories',
            description: '${_memories.length} saved',
            trailing: IconButton(
              tooltip: 'Refresh memories',
              onPressed: _saving ? null : _refresh,
              icon: const Icon(Icons.refresh),
            ),
            child: _memories.isEmpty
                ? Padding(
                    padding: EdgeInsets.symmetric(vertical: 18),
                    child: Center(
                      child: Text(
                        'No memories saved yet.',
                        style: TextStyle(color: PlumeColors.of(context).muted),
                      ),
                    ),
                  )
                : Column(
                    children: [
                      for (final memory in _memories)
                        ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text(memory.content),
                          subtitle: Text(
                            '${memory.type} · ${memory.createdAt?.toLocal().toString().split('.').first ?? 'Date unavailable'}',
                          ),
                          trailing: IconButton(
                            tooltip: 'Delete memory',
                            onPressed: _saving
                                ? null
                                : () => _deleteMemory(memory),
                            icon: Icon(
                              Icons.delete_outline,
                              color: PlumeColors.of(context).danger,
                            ),
                          ),
                        ),
                    ],
                  ),
          ),
        ],
        if (_error != null) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: PlumeColors.of(context).errorBg,
              borderRadius: BorderRadius.circular(PlumeMetrics.radius),
              border: Border.all(color: PlumeColors.of(context).errorBorder),
            ),
            child: Text(
              _error!,
              style: TextStyle(
                color: PlumeColors.of(context).danger,
                fontSize: 12.5,
                height: 1.5,
                letterSpacing: -0.125,
              ),
            ),
          ),
        ],
      ],
    );
  }
}

class _MemoryCard extends StatelessWidget {
  const _MemoryCard({
    required this.title,
    required this.description,
    required this.child,
    this.trailing,
  });

  final String title;
  final String description;
  final Widget child;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: PlumeColors.of(context).panel,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: PlumeColors.of(context).outline),
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        description,
                        style: TextStyle(
                          color: PlumeColors.of(context).muted,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                ),
                ?trailing,
              ],
            ),
            const SizedBox(height: 10),
            child,
          ],
        ),
      ),
    );
  }
}
