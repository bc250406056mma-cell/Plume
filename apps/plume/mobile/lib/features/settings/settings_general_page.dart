import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../app/app_theme.dart';
import '../../core/api_service.dart';
import 'settings_sync_card.dart';

class SettingsGeneralPage extends StatefulWidget {
  const SettingsGeneralPage({
    this.api,
    this.onOpenProfile,
    this.onOpenUsage,
    this.onSettingsRestored,
    super.key,
  });

  final ApiService? api;
  final VoidCallback? onOpenProfile;
  final VoidCallback? onOpenUsage;
  final Future<void> Function()? onSettingsRestored;

  @override
  State<SettingsGeneralPage> createState() => _SettingsGeneralPageState();
}

class _SettingsGeneralPageState extends State<SettingsGeneralPage> {
  static const _defaults = <String, bool>{
    'tips': true,
    'resume_agents': true,
    'system_notifications': true,
    'approval_banners': true,
    'warning_notifications': false,
    'system_tray': true,
    'completion_sound': false,
    'data_sharing': false,
    'admin_confirmation': false,
  };

  Map<String, bool> _toggles = Map.of(_defaults);
  String _language = 'en';
  String _windowRestore = 'default';
  bool _loading = true;
  String? _loadError;

  @override
  void initState() {
    super.initState();
    _loadPreferences();
  }

  Future<void> _loadPreferences() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      if (!mounted) return;
      setState(() {
        _toggles = {
          for (final entry in _defaults.entries)
            entry.key: prefs.getBool('settings.${entry.key}') ?? entry.value,
        };
        _language = prefs.getString('settings.language') ?? 'en';
        _windowRestore =
            prefs.getString('settings.window_restore') ?? 'default';
        _loading = false;
      });
    } on Exception catch (error) {
      if (mounted) {
        setState(() {
          _loadError = 'Could not load preferences: $error';
          _loading = false;
        });
      }
    }
  }

  Future<void> _reloadAfterRestore() async {
    await widget.onSettingsRestored?.call();
    await _loadPreferences();
  }

  Future<void> _setToggle(String key, bool value) async {
    final previous = _toggles[key] ?? false;
    setState(() => _toggles = {..._toggles, key: value});
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = await prefs.setBool('settings.$key', value);
      if (!saved) throw StateError('Preference could not be saved.');
    } on Exception catch (error) {
      if (!mounted) return;
      setState(() => _toggles = {..._toggles, key: previous});
      _showMessage('Could not save setting: $error');
    }
  }

  Future<void> _setString(String key, String value) async {
    final oldLanguage = _language;
    final oldRestore = _windowRestore;
    setState(() {
      if (key == 'language') _language = value;
      if (key == 'window_restore') _windowRestore = value;
    });
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = await prefs.setString('settings.$key', value);
      if (!saved) throw StateError('Preference could not be saved.');
    } on Exception catch (error) {
      if (!mounted) return;
      setState(() {
        _language = oldLanguage;
        _windowRestore = oldRestore;
      });
      _showMessage('Could not save setting: $error');
    }
  }

  Future<void> _resetPreferences() async {
    final shouldReset = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Reset local settings?'),
        content: const Text(
          'This resets General settings on this device. API keys stored in secure storage are not affected.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Reset'),
          ),
        ],
      ),
    );
    if (shouldReset != true) return;

    try {
      final prefs = await SharedPreferences.getInstance();
      for (final key in [..._defaults.keys, 'language', 'window_restore']) {
        await prefs.remove('settings.$key');
      }
      if (!mounted) return;
      setState(() {
        _toggles = Map.of(_defaults);
        _language = 'en';
        _windowRestore = 'default';
      });
      _showMessage('General settings reset.');
    } on Exception catch (error) {
      if (mounted) _showMessage('Could not reset settings: $error');
    }
  }

  void _showMessage(String message) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return Center(
        child: CircularProgressIndicator(color: PlumeColors.of(context).accent),
      );
    }

    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
      children: [
        if (_loadError != null) ...[
          _SettingsWarning(message: _loadError!),
          const SizedBox(height: 12),
        ],
        _SettingsSection(
          title: 'Account',
          children: [
            _SettingsActionRow(
              title: 'Profile',
              description: 'Update your local display name and email',
              buttonLabel: 'Open',
              onPressed: widget.onOpenProfile,
            ),
            _SettingsActionRow(
              title: 'Upgrade to Pro',
              description:
                  'Review plan and usage availability for this mobile build.',
              buttonLabel: 'Upgrade',
              accent: true,
              onPressed: widget.onOpenUsage,
            ),
          ],
        ),
        _SettingsSection(
          title: 'Language',
          children: [
            _SettingsSelectRow(
              title: 'Interface Language',
              description: 'Language for menus and labels',
              value: _language,
              values: const {
                'en': 'English',
                'hi': 'हिन्दी',
                'es': 'Español',
                'fr': 'Français',
                'de': 'Deutsch',
                'ja': '日本語',
              },
              onChanged: (value) => _setString('language', value),
            ),
          ],
        ),
        _SettingsSection(
          title: 'Startup',
          children: [
            _SettingsToggleRow(
              title: 'Tips',
              description: 'Show rotating tips on the empty screen',
              value: _toggles['tips']!,
              onChanged: (value) => _setToggle('tips', value),
            ),
            _SettingsSelectRow(
              title: 'Window Restoration',
              description:
                  'Controls which workspaces Plume restores at startup',
              value: _windowRestore,
              values: const {
                'default': 'Default',
                'all': 'All windows',
                'none': 'None',
              },
              onChanged: (value) => _setString('window_restore', value),
            ),
            _SettingsToggleRow(
              title: 'Continue Interrupted Agents',
              description:
                  'Automatically resume agents after a reload or restart',
              value: _toggles['resume_agents']!,
              onChanged: (value) => _setToggle('resume_agents', value),
            ),
          ],
        ),
        _SettingsSection(
          title: 'Notifications',
          children: [
            _SettingsToggleRow(
              title: 'System Notifications',
              description: 'Notify when an agent completes or needs attention',
              value: _toggles['system_notifications']!,
              onChanged: (value) => _setToggle('system_notifications', value),
            ),
            _SettingsToggleRow(
              title: 'Approval Banners While Focused',
              description:
                  'Show cloud-agent approval banners while Plume is focused',
              value: _toggles['approval_banners']!,
              onChanged: (value) => _setToggle('approval_banners', value),
            ),
            _SettingsToggleRow(
              title: 'Warning Notifications',
              description: 'Show notifications for less urgent issues',
              value: _toggles['warning_notifications']!,
              onChanged: (value) => _setToggle('warning_notifications', value),
            ),
            _SettingsToggleRow(
              title: 'System Tray Icon',
              description: 'Show Plume in the system tray',
              value: _toggles['system_tray']!,
              onChanged: (value) => _setToggle('system_tray', value),
            ),
            _SettingsToggleRow(
              title: 'Completion Sound',
              description: 'Play a sound when agents finish or need attention',
              value: _toggles['completion_sound']!,
              onChanged: (value) => _setToggle('completion_sound', value),
            ),
          ],
        ),
        _SettingsSection(
          title: 'Privacy',
          children: [
            _SettingsToggleRow(
              title: 'Data Sharing',
              description: 'Off by default. AI prompts are sent only to the provider you select.',
              value: _toggles['data_sharing']!,
              onChanged: (value) => _setToggle('data_sharing', value),
            ),
            _SettingsToggleRow(
              title: 'Admin Confirmation',
              description: 'Require confirmation for actions that change or publish project files.',
              value: _toggles['admin_confirmation']!,
              onChanged: (value) => _setToggle('admin_confirmation', value),
            ),
            _SettingsActionRow(
              title: 'Privacy controls',
              description: 'These preferences are saved locally; agent approval controls are not yet connected in this Flutter client.',
              buttonLabel: 'Details',
              onPressed: () => showDialog<void>(
                context: context,
                builder: (context) => AlertDialog(
                  title: const Text('Privacy controls'),
                  content: const Text(
                    'This Flutter client sends chat prompts directly to the selected AI provider. The privacy switches are stored locally and do not change provider or agent behavior yet.',
                  ),
                  actions: [
                    TextButton(
                      onPressed: () => Navigator.pop(context),
                      child: const Text('Close'),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
        _SettingsSection(
          title: 'Session',
          children: [
            _SettingsActionRow(
              title: 'Reset local settings',
              description: 'Clear General settings saved on this device. Secure API keys are kept.',
              buttonLabel: 'Reset',
              danger: true,
              onPressed: _resetPreferences,
            ),
          ],
        ),
        const SizedBox(height: 4),
        SettingsSyncCard(api: widget.api, onRestored: _reloadAfterRestore),
      ],
    );
  }
}

class _SettingsSection extends StatelessWidget {
  const _SettingsSection({required this.title, required this.children});

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(2, 6, 2, 8),
            child: Text(
              title.toUpperCase(),
              style: TextStyle(
                color: PlumeColors.of(context).muted,
                fontSize: 10,
                fontWeight: FontWeight.w700,
                letterSpacing: 1.1,
              ),
            ),
          ),
          Container(
            decoration: BoxDecoration(
              color: PlumeColors.of(context).panel,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: PlumeColors.of(context).outline),
            ),
            child: Column(
              children: [
                for (var index = 0; index < children.length; index++) ...[
                  children[index],
                  if (index < children.length - 1)
                    const Divider(height: 1, indent: 14, endIndent: 14),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SettingsToggleRow extends StatelessWidget {
  const _SettingsToggleRow({
    required this.title,
    required this.description,
    required this.value,
    required this.onChanged,
  });

  final String title;
  final String description;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(14, 11, 12, 11),
      child: Row(
        children: [
          Expanded(
            child: _SettingCopy(title: title, description: description),
          ),
          const SizedBox(width: 8),
          Switch(value: value, onChanged: onChanged),
        ],
      ),
    );
  }
}

class _SettingsSelectRow extends StatelessWidget {
  const _SettingsSelectRow({
    required this.title,
    required this.description,
    required this.value,
    required this.values,
    required this.onChanged,
  });

  final String title;
  final String description;
  final String value;
  final Map<String, String> values;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(14, 11, 12, 11),
      child: Row(
        children: [
          Expanded(
            child: _SettingCopy(title: title, description: description),
          ),
          const SizedBox(width: 8),
          ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 140),
            child: DropdownButtonFormField<String>(
              initialValue: value,
              isExpanded: true,
              decoration: const InputDecoration(
                contentPadding: EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 8,
                ),
              ),
              items: [
                for (final entry in values.entries)
                  DropdownMenuItem(
                    value: entry.key,
                    child: Text(
                      entry.value,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
              ],
              onChanged: (next) {
                if (next != null) onChanged(next);
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _SettingsActionRow extends StatelessWidget {
  const _SettingsActionRow({
    required this.title,
    required this.description,
    required this.buttonLabel,
    required this.onPressed,
    this.accent = false,
    this.danger = false,
  });

  final String title;
  final String description;
  final String buttonLabel;
  final VoidCallback? onPressed;
  final bool accent;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(14, 12, 12, 12),
      child: Row(
        children: [
          Expanded(
            child: _SettingCopy(title: title, description: description),
          ),
          const SizedBox(width: 8),
          OutlinedButton(
            onPressed: onPressed,
            style: OutlinedButton.styleFrom(
              foregroundColor: danger
                  ? PlumeColors.of(context).danger
                  : accent
                  ? PlumeColors.of(context).accent
                  : null,
              side: BorderSide(
                color: danger
                    ? PlumeColors.of(context).danger.withValues(alpha: 0.45)
                    : accent
                    ? PlumeColors.of(context).accent.withValues(alpha: 0.55)
                    : PlumeColors.of(context).outline,
              ),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            ),
            child: Text(buttonLabel),
          ),
        ],
      ),
    );
  }
}

class _SettingCopy extends StatelessWidget {
  const _SettingCopy({required this.title, required this.description});

  final String title;
  final String description;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
        const SizedBox(height: 3),
        Text(
          description,
          style: TextStyle(
            color: PlumeColors.of(context).muted,
            fontSize: 11,
            height: 1.4,
          ),
        ),
      ],
    );
  }
}

class _SettingsWarning extends StatelessWidget {
  const _SettingsWarning({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: PlumeColors.of(context).errorBg,
        border: Border.all(color: PlumeColors.of(context).errorBorder),
        borderRadius: BorderRadius.circular(PlumeMetrics.radius),
      ),
      child: Text(
        message,
        style: TextStyle(
          color: PlumeColors.of(context).danger,
          fontSize: 12.5,
          height: 1.5,
          letterSpacing: -0.125,
        ),
      ),
    );
  }
}
