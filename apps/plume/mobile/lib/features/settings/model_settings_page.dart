import 'package:flutter/material.dart';

import '../../app/app_theme.dart';
import '../../core/api_service.dart';
import '../customize/customize_page.dart' show accentChoices;

class ModelConnectionSettingsPage extends StatefulWidget {
  const ModelConnectionSettingsPage({
    required this.api,
    required this.keyStore,
    required this.providerId,
    required this.model,
    required this.accent,
    required this.onAiChoiceChanged,
    required this.onAccentChanged,
    super.key,
  });

  final ApiService api;
  final ProviderKeyStore keyStore;
  final String providerId;
  final String model;
  final Color accent;
  final void Function(String providerId, String model) onAiChoiceChanged;
  final ValueChanged<Color> onAccentChanged;

  @override
  State<ModelConnectionSettingsPage> createState() =>
      _ModelConnectionSettingsPageState();
}

class _ModelConnectionSettingsPageState
    extends State<ModelConnectionSettingsPage> {
  late final TextEditingController _backendTokenController;
  bool _checking = false;
  String? _status;
  bool _connected = false;
  bool _savingToken = false;
  String _providerId = '';
  String _model = '';
  bool _showBackendToken = false;

  @override
  void initState() {
    super.initState();
    _backendTokenController = TextEditingController();
    _providerId = widget.providerId;
    _model = widget.model;
    _check();
  }

  @override
  void dispose() {
    _backendTokenController.dispose();
    super.dispose();
  }

  Future<void> _saveBackendToken() async {
    setState(() => _savingToken = true);
    try {
      final token = _backendTokenController.text.trim();
      if (token.isEmpty) {
        await widget.keyStore.deleteBackendToken();
        widget.api.backendToken = null;
      } else {
        await widget.keyStore.writeBackendToken(token);
        widget.api.backendToken = token;
      }
      _backendTokenController.clear();
      await _check();
    } finally {
      if (mounted) setState(() => _savingToken = false);
    }
  }

  Future<void> _check() async {
    setState(() {
      _checking = true;
      _status = null;
    });
    try {
      final result = await widget.api.getServerInfo();
      if (!mounted) return;
      setState(() {
        _connected = true;
        _status = 'Connected to ${result.service}';
      });
    } on ApiException catch (error) {
      if (mounted) {
        setState(() {
          _connected = false;
          _status = error.message;
        });
      }
    } finally {
      if (mounted) setState(() => _checking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(18),
      children: [
        Text('Connection', style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 6),
        Text(
          'This app build uses its configured Plume backend. The server '
          'address is managed by the app and cannot be edited here.',
          style: TextStyle(
            color: PlumeColors.of(context).muted,
            fontSize: 12.5,
            height: 1.5,
            letterSpacing: -0.125,
          ),
        ),
        const SizedBox(height: 16),
        Card(
          color: PlumeColors.of(context).panel,
          child: const ListTile(
            leading: Icon(Icons.lock_outline),
            title: Text('Backend endpoint'),
            subtitle: Text('Managed by this app build'),
          ),
        ),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          onPressed: _checking ? null : _check,
          icon: _checking
              ? const SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Icon(Icons.wifi_tethering),
          label: Text(_checking ? 'Checking…' : 'Check connection'),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _backendTokenController,
          obscureText: !_showBackendToken,
          autocorrect: false,
          decoration: InputDecoration(
            labelText: 'Backend access token (optional)',
            helperText: 'Required when the server is exposed to your network.',
            prefixIcon: const Icon(Icons.key_outlined),
            suffixIcon: IconButton(
              tooltip: _showBackendToken ? 'Hide token' : 'Show token',
              onPressed: () =>
                  setState(() => _showBackendToken = !_showBackendToken),
              icon: Icon(
                _showBackendToken ? Icons.visibility_off : Icons.visibility,
              ),
            ),
          ),
        ),
        const SizedBox(height: 8),
        OutlinedButton(
          onPressed: _savingToken ? null : _saveBackendToken,
          child: Text(_savingToken ? 'Saving…' : 'Save backend token'),
        ),
        if (_status != null) ...[
          const SizedBox(height: 12),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(
                _connected ? Icons.check_circle : Icons.error_outline,
                size: 18,
                color: _connected
                    ? PlumeColors.of(context).green
                    : PlumeColors.of(context).warning,
              ),
              const SizedBox(width: 8),
              Expanded(child: Text(_status!)),
            ],
          ),
        ],
        const SizedBox(height: 28),
        Text('AI model', style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          initialValue: aiProviders.any((item) => item.id == _providerId)
              ? _providerId
              : aiProviders.first.id,
          decoration: const InputDecoration(
            labelText: 'Provider',
            prefixIcon: Icon(Icons.smart_toy_outlined),
          ),
          items: [
            for (final provider in aiProviders)
              DropdownMenuItem(value: provider.id, child: Text(provider.name)),
          ],
          onChanged: (value) {
            if (value == null) return;
            final provider = aiProviders.firstWhere((item) => item.id == value);
            setState(() {
              _providerId = value;
              _model = provider.models.first;
            });
            widget.onAiChoiceChanged(_providerId, _model);
          },
        ),
        const SizedBox(height: 10),
        DropdownButtonFormField<String>(
          initialValue:
              aiProviders
                  .firstWhere((item) => item.id == _providerId)
                  .models
                  .contains(_model)
              ? _model
              : aiProviders
                    .firstWhere((item) => item.id == _providerId)
                    .models
                    .first,
          decoration: const InputDecoration(
            labelText: 'Model',
            prefixIcon: Icon(Icons.memory_outlined),
          ),
          items: [
            for (final model
                in aiProviders
                    .firstWhere((item) => item.id == _providerId)
                    .models)
              DropdownMenuItem(value: model, child: Text(model)),
          ],
          onChanged: (value) {
            if (value == null) return;
            setState(() => _model = value);
            widget.onAiChoiceChanged(_providerId, value);
          },
        ),
        const SizedBox(height: 28),
        Text('AI provider keys', style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 5),
        Text(
          'Choose from the built-in providers below. Keys are masked while '
          'entering, stored in Android secure storage, and sent directly to '
          'the selected provider over HTTPS. They are never sent to the '
          'Plume backend.',
          style: TextStyle(
            color: PlumeColors.of(context).muted,
            fontSize: 12.5,
            height: 1.5,
            letterSpacing: -0.125,
          ),
        ),
        const SizedBox(height: 12),
        for (final provider in aiProviders)
          ProviderKeyField(provider: provider, keyStore: widget.keyStore),
        const SizedBox(height: 28),
        Text('Accent color', style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 8),
        Wrap(
          spacing: 10,
          runSpacing: 10,
          children: [
            for (final color in accentChoices)
              IconButton(
                tooltip: 'Select accent color',
                onPressed: () => widget.onAccentChanged(color),
                style: IconButton.styleFrom(
                  backgroundColor: color.withValues(alpha: 0.18),
                  foregroundColor: color,
                ),
                icon: Icon(
                  widget.accent.toARGB32() == color.toARGB32()
                      ? Icons.check_circle
                      : Icons.circle,
                ),
              ),
          ],
        ),
        const SizedBox(height: 28),
        Text('About', style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 8),
        const ListTile(
          contentPadding: EdgeInsets.zero,
          leading: Icon(Icons.auto_awesome),
          title: Text('Plume Code for Android'),
          subtitle: Text('Flutter client · Dart API service'),
        ),
      ],
    );
  }
}

class ProviderKeyField extends StatefulWidget {
  const ProviderKeyField({
    required this.provider,
    required this.keyStore,
    super.key,
  });

  final AiProvider provider;
  final ProviderKeyStore keyStore;

  @override
  State<ProviderKeyField> createState() => _ProviderKeyFieldState();
}

class _ProviderKeyFieldState extends State<ProviderKeyField> {
  final _controller = TextEditingController();
  bool _configured = false;
  bool _showKey = false;
  bool _saving = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    final value = await widget.keyStore.read(widget.provider.id);
    if (mounted) setState(() => _configured = value?.isNotEmpty == true);
  }

  Future<void> _save() async {
    final value = _controller.text.trim();
    if (value.isEmpty) {
      setState(() => _message = 'Enter a key before saving.');
      return;
    }
    setState(() {
      _saving = true;
      _message = null;
    });
    try {
      await widget.keyStore.write(widget.provider.id, value);
      _controller.clear();
      if (mounted) {
        setState(() {
          _configured = true;
          _message = 'Key saved securely on this device.';
        });
      }
    } catch (error) {
      if (mounted) setState(() => _message = 'Could not save key: $error');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _delete() async {
    setState(() => _saving = true);
    try {
      await widget.keyStore.delete(widget.provider.id);
      if (mounted) {
        setState(() {
          _configured = false;
          _message = 'Key removed from this device.';
        });
      }
    } catch (error) {
      if (mounted) setState(() => _message = 'Could not remove key: $error');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Card(
      color: PlumeColors.of(context).panel,
      margin: const EdgeInsets.only(bottom: 8),
      child: ExpansionTile(
        leading: Icon(
          _configured ? Icons.key : Icons.key_off_outlined,
          color: _configured
              ? PlumeColors.of(context).green
              : PlumeColors.of(context).subtle,
        ),
        title: Text(widget.provider.name),
        subtitle: Text(
          _configured ? 'Key configured' : 'Not configured',
          style: TextStyle(
            color: _configured
                ? PlumeColors.of(context).green
                : PlumeColors.of(context).subtle,
            fontSize: 12,
          ),
        ),
        childrenPadding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
        children: [
          TextField(
            controller: _controller,
            obscureText: !_showKey,
            autocorrect: false,
            enableSuggestions: false,
            decoration: InputDecoration(
              labelText: '${widget.provider.environmentKey} (hidden)',
              suffixIcon: IconButton(
                tooltip: _showKey ? 'Hide key' : 'Show key',
                onPressed: () => setState(() => _showKey = !_showKey),
                icon: Icon(_showKey ? Icons.visibility_off : Icons.visibility),
              ),
            ),
          ),
          if (widget.provider.keyUrl != null)
            Align(
              alignment: Alignment.centerLeft,
              child: Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text(
                  'Create a key at ${widget.provider.keyUrl}',
                  style: TextStyle(
                    color: PlumeColors.of(context).subtle,
                    fontSize: 12,
                  ),
                ),
              ),
            ),
          if (_message != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Align(
                alignment: Alignment.centerLeft,
                child: Text(_message!, style: const TextStyle(fontSize: 12)),
              ),
            ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: FilledButton(
                  onPressed: _saving ? null : _save,
                  child: Text(_saving ? 'Saving…' : 'Save key'),
                ),
              ),
              if (_configured) ...[
                const SizedBox(width: 8),
                IconButton(
                  tooltip: 'Remove key',
                  onPressed: _saving ? null : _delete,
                  icon: const Icon(Icons.delete_outline),
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}
