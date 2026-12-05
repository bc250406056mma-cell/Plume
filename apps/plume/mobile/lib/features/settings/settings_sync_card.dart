import 'dart:math';

import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../app/app_theme.dart';
import '../../core/api_service.dart';

class SettingsSyncCard extends StatefulWidget {
  const SettingsSyncCard({required this.api, this.onRestored, super.key});

  final ApiService? api;
  final Future<void> Function()? onRestored;

  @override
  State<SettingsSyncCard> createState() => _SettingsSyncCardState();
}

class _SettingsSyncCardState extends State<SettingsSyncCard> {
  bool _busy = false;
  String? _message;
  bool _hasError = false;

  Future<String> _deviceId(SharedPreferences preferences) async {
    final existing = preferences.getString('settings.device_id');
    if (existing != null && existing.isNotEmpty) return existing;
    final random = Random.secure();
    final id = List.generate(
      24,
      (_) => random.nextInt(16).toRadixString(16),
    ).join();
    final saved = await preferences.setString('settings.device_id', id);
    if (!saved) throw StateError('Could not create a device settings ID.');
    return id;
  }

  Future<Map<String, Object?>> _readLocal(SharedPreferences preferences) async {
    final settings = <String, Object?>{};
    for (final key in preferences.getKeys()) {
      if (key.startsWith('settings.') && key != 'settings.device_id') {
        final value = preferences.get(key);
        if (_isSyncable(value)) {
          settings[key.substring('settings.'.length)] = value;
        }
      }
    }
    for (final entry in const {
      'aiProvider': 'app.ai_provider',
      'aiModel': 'app.ai_model',
      'accentColor': 'app.accent_color',
    }.entries) {
      final value = preferences.get(entry.key);
      if (_isSyncable(value)) settings[entry.value] = value;
    }
    return settings;
  }

  bool _isSyncable(Object? value) =>
      value == null ||
      value is String ||
      value is bool ||
      value is int ||
      value is double ||
      value is List<String>;

  bool _isSecretSettingName(String key) {
    final normalized = key.toLowerCase().replaceAll(RegExp(r'[^a-z]'), '');
    return normalized.contains('apikey') ||
        normalized.contains('token') ||
        normalized.contains('password') ||
        normalized.contains('secret') ||
        normalized.contains('credential');
  }

  Future<void> _upload() async {
    final api = widget.api;
    if (api == null) {
      _showResult('Backend settings sync is unavailable.', error: true);
      return;
    }
    await _run(() async {
      final preferences = await SharedPreferences.getInstance();
      final id = await _deviceId(preferences);
      final settings = await _readLocal(preferences);
      await api.saveSettings(id, settings);
      return 'Settings uploaded. API keys remain on this device.';
    });
  }

  Future<void> _restore() async {
    final api = widget.api;
    if (api == null) {
      _showResult('Backend settings sync is unavailable.', error: true);
      return;
    }
    final confirm = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Restore backend settings?'),
        content: const Text(
          'This replaces matching local preferences with the settings stored for this device.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Restore'),
          ),
        ],
      ),
    );
    if (confirm != true) return;
    await _run(() async {
      final preferences = await SharedPreferences.getInstance();
      final id = await _deviceId(preferences);
      final settings = await api.getSettings(id);
      for (final entry in settings.entries) {
        if (_isSecretSettingName(entry.key)) {
          throw const ApiException(
            'Backend settings contained a secret-like field and were not restored.',
          );
        }
        if (entry.key.startsWith('app.')) {
          final localKey = switch (entry.key) {
            'app.ai_provider' => 'aiProvider',
            'app.ai_model' => 'aiModel',
            'app.accent_color' => 'accentColor',
            _ => null,
          };
          if (localKey != null) {
            await _saveValue(preferences, localKey, entry.value);
          }
          continue;
        }
        await _saveValue(preferences, 'settings.${entry.key}', entry.value);
      }
      await widget.onRestored?.call();
      return 'Backend settings restored.';
    });
  }

  Future<void> _saveValue(
    SharedPreferences preferences,
    String key,
    Object? value,
  ) async {
    final bool saved;
    if (value is bool) {
      saved = await preferences.setBool(key, value);
    } else if (value is int) {
      saved = await preferences.setInt(key, value);
    } else if (value is double) {
      saved = await preferences.setDouble(key, value);
    } else if (value is String) {
      saved = await preferences.setString(key, value);
    } else if (value is List<String>) {
      saved = await preferences.setStringList(key, value);
    } else {
      throw const ApiException('Backend returned an unsupported setting type.');
    }
    if (!saved) throw StateError('A setting could not be restored.');
  }

  Future<void> _run(Future<String> Function() action) async {
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final message = await action();
      _showResult(message);
    } on ApiException catch (error) {
      _showResult(error.message, error: true);
    } on Exception catch (error) {
      _showResult('Settings sync failed: $error', error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _showResult(String message, {bool error = false}) {
    if (mounted) {
      setState(() {
        _message = message;
        _hasError = error;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: PlumeColors.of(context).panel,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: PlumeColors.of(context).outline),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Backend sync',
            style: TextStyle(fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 4),
          Text(
            'Sync non-secret settings for this device. Provider API keys and backend tokens stay in secure device storage.',
            style: TextStyle(
              color: PlumeColors.of(context).muted,
              fontSize: 12,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: _busy ? null : _upload,
                  child: Text(_busy ? 'Syncing…' : 'Upload'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: FilledButton(
                  onPressed: _busy ? null : _restore,
                  child: const Text('Restore'),
                ),
              ),
            ],
          ),
          if (_message != null) ...[
            const SizedBox(height: 8),
            Text(
              _message!,
              style: TextStyle(
                color: _hasError
                    ? PlumeColors.of(context).danger
                    : PlumeColors.of(context).green,
                fontSize: 12.5,
                height: 1.5,
              ),
            ),
          ],
        ],
      ),
    );
  }
}
