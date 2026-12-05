import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../app/app_theme.dart';
import 'settings_sidebar.dart';

enum _PreferenceType { text, number, toggle, select, info }

class _PreferenceField {
  const _PreferenceField({
    required this.key,
    required this.title,
    required this.description,
    required this.type,
    this.defaultValue,
    this.options = const {},
    this.details,
  });

  final String key;
  final String title;
  final String description;
  final _PreferenceType type;
  final Object? defaultValue;
  final Map<String, String> options;
  final String? details;
}

class _PreferenceGroup {
  const _PreferenceGroup(this.title, this.fields);

  final String title;
  final List<_PreferenceField> fields;
}

const _unsupportedFeatureNotes = <String, String>{
  'agents': 'Agent queues and autonomous execution are not available in the mobile backend. These preferences are saved on this device for compatible Plume clients.',
  'cloud-agents': 'Cloud agent execution is not available in the mobile backend. These preferences are saved on this device for compatible Plume clients.',
  'git': 'The mobile Git API is read-only. Branch defaults are saved locally; staging, signing, and pull-request actions are not available here.',
  'worktrees': 'Worktree creation and cleanup are not available in the mobile backend. These preferences are saved locally.',
  'browser': 'The mobile browser uses the Android WebView. Desktop browser selection and custom proxy routing are not exposed by the mobile backend.',
  'intelligence': 'Repository indexing and language-server processes are not available in the mobile backend. These values are saved locally.',
};

List<_PreferenceGroup> _groupsFor(String id) {
  switch (id) {
    case 'profile':
      return const [
        _PreferenceGroup('Account', [
          _PreferenceField(
            key: 'profile.display_name',
            title: 'Display name',
            description: 'Shown in chats and commit authorship',
            type: _PreferenceType.text,
            defaultValue: '',
          ),
          _PreferenceField(
            key: 'profile.email',
            title: 'Email',
            description: 'Used for Git commits and notifications',
            type: _PreferenceType.text,
            defaultValue: '',
          ),
        ]),
      ];
    case 'usage':
      return const [
        _PreferenceGroup('Subscription', [
          _PreferenceField(
            key: 'usage.plan',
            title: 'Current plan',
            description: 'This local mobile build has no billing connection.',
            type: _PreferenceType.info,
            details: 'Plume mobile does not currently have account or billing APIs. No payment information is collected or stored.',
          ),
          _PreferenceField(
            key: 'usage.messages',
            title: 'Messages this month',
            description:
                'Usage metering is not available for direct provider keys.',
            type: _PreferenceType.info,
          ),
          _PreferenceField(
            key: 'usage.tokens',
            title: 'Token usage',
            description:
                'Token totals are not available for direct provider keys.',
            type: _PreferenceType.info,
          ),
        ]),
      ];
    case 'agents':
      return const [
        _PreferenceGroup('Conversation', [
          _PreferenceField(
            key: 'agents.ctrl_enter',
            title: 'Submit with Ctrl + Enter',
            description: 'Keep Enter available for new lines',
            type: _PreferenceType.toggle,
            defaultValue: true,
          ),
          _PreferenceField(
            key: 'agents.default_environment',
            title: 'Default environment',
            description: 'Where new agents should start',
            type: _PreferenceType.select,
            defaultValue: 'last-used',
            options: {
              'last-used': 'Last used',
              'workspace': 'Workspace',
              'repo': 'Repository root',
            },
          ),
          _PreferenceField(
            key: 'agents.default_model',
            title: 'Default model',
            description: 'Model preference for new agents',
            type: _PreferenceType.select,
            defaultValue: 'auto',
            options: {'auto': 'Auto', 'selected': 'Selected model'},
          ),
        ]),
        _PreferenceGroup('Queue', [
          _PreferenceField(
            key: 'agents.queue_new',
            title: 'New messages',
            description: 'Default behavior while an agent is working',
            type: _PreferenceType.select,
            defaultValue: 'queue',
            options: {
              'queue': 'Queue',
              'interrupt': 'Interrupt',
              'ignore': 'Ignore',
            },
          ),
          _PreferenceField(
            key: 'agents.queue_manual',
            title: 'Manually sent queued messages',
            description: 'Default behavior for messages sent from the queue',
            type: _PreferenceType.select,
            defaultValue: 'interrupt',
            options: {'interrupt': 'Interrupt', 'queue': 'Queue'},
          ),
        ]),
        _PreferenceGroup('Agent behavior', [
          _PreferenceField(
            key: 'agents.autocomplete',
            title: 'Agent autocomplete',
            description: 'Contextual suggestions while prompting an agent',
            type: _PreferenceType.toggle,
            defaultValue: true,
          ),
          _PreferenceField(
            key: 'agents.auto_approve_modes',
            title: 'Auto-approve mode transitions',
            description: 'Allow automatic transitions between agent modes',
            type: _PreferenceType.toggle,
            defaultValue: false,
          ),
          _PreferenceField(
            key: 'agents.voice_keywords',
            title: 'Voice submit keywords',
            description: 'Words that submit a voice prompt',
            type: _PreferenceType.text,
            defaultValue: 'send, submit',
          ),
          _PreferenceField(
            key: 'agents.third_party_imports',
            title: 'Third-party imports',
            description: 'Include third-party plugins, skills, and configs',
            type: _PreferenceType.toggle,
            defaultValue: false,
          ),
        ]),
      ];
    case 'cloud-agents':
      return const [
        _PreferenceGroup('Cloud runners', [
          _PreferenceField(
            key: 'cloud.enabled',
            title: 'Enable cloud agents',
            description: 'Allow long tasks to use remote workers',
            type: _PreferenceType.toggle,
            defaultValue: false,
          ),
          _PreferenceField(
            key: 'cloud.region',
            title: 'Region',
            description: 'Preferred cloud execution region',
            type: _PreferenceType.select,
            defaultValue: 'auto',
            options: {
              'auto': 'Auto',
              'us-east': 'US East',
              'eu-west': 'EU West',
              'ap-south': 'AP South',
            },
          ),
          _PreferenceField(
            key: 'cloud.idle_timeout',
            title: 'Idle timeout',
            description: 'Stop cloud sessions after inactivity',
            type: _PreferenceType.select,
            defaultValue: '15',
            options: {'5': '5 minutes', '15': '15 minutes', '60': '1 hour'},
          ),
        ]),
      ];
    case 'git':
      return const [
        _PreferenceGroup('Git', [
          _PreferenceField(
            key: 'git.default_branch',
            title: 'Default branch',
            description: 'Branch for new repositories',
            type: _PreferenceType.text,
            defaultValue: 'main',
          ),
          _PreferenceField(
            key: 'git.auto_stage',
            title: 'Auto-stage on save',
            description: 'Stage modified files when saving in the editor',
            type: _PreferenceType.toggle,
            defaultValue: false,
          ),
          _PreferenceField(
            key: 'git.sign_commits',
            title: 'Sign commits',
            description: 'Sign commits when a GPG or SSH key is configured',
            type: _PreferenceType.toggle,
            defaultValue: false,
          ),
        ]),
        _PreferenceGroup('Pull requests', [
          _PreferenceField(
            key: 'git.auto_draft_pr',
            title: 'Auto-draft PR description',
            description: 'Generate a pull-request body from the branch diff',
            type: _PreferenceType.toggle,
            defaultValue: false,
          ),
          _PreferenceField(
            key: 'git.pr_target',
            title: 'Default PR target',
            description: 'Base branch for new pull requests',
            type: _PreferenceType.select,
            defaultValue: 'main',
            options: {'main': 'main', 'develop': 'develop'},
          ),
        ]),
      ];
    case 'worktrees':
      return const [
        _PreferenceGroup('Worktrees', [
          _PreferenceField(
            key: 'worktrees.root',
            title: 'Worktree root',
            description: 'Directory where linked worktrees are created',
            type: _PreferenceType.text,
            defaultValue: '',
          ),
          _PreferenceField(
            key: 'worktrees.auto_cleanup',
            title: 'Auto-cleanup merged',
            description: 'Remove worktrees after a branch is merged',
            type: _PreferenceType.toggle,
            defaultValue: false,
          ),
          _PreferenceField(
            key: 'worktrees.isolate_node_modules',
            title: 'Isolate node_modules',
            description: 'Install dependencies separately per worktree',
            type: _PreferenceType.toggle,
            defaultValue: false,
          ),
        ]),
      ];
    case 'browser':
      return const [
        _PreferenceGroup('Browser', [
          _PreferenceField(
            key: 'browser.engine',
            title: 'Browser engine',
            description: 'Engine used for previews and web automation',
            type: _PreferenceType.select,
            defaultValue: 'system',
            options: {
              'system': 'System default',
              'chrome': 'Chrome',
              'edge': 'Edge',
              'firefox': 'Firefox',
            },
          ),
          _PreferenceField(
            key: 'browser.external_links',
            title: 'Open external links in',
            description: 'Where links should open',
            type: _PreferenceType.select,
            defaultValue: 'system',
            options: {'system': 'System browser', 'app': 'In-app'},
          ),
        ]),
        _PreferenceGroup('Network', [
          _PreferenceField(
            key: 'browser.proxy_mode',
            title: 'Proxy',
            description: 'Proxy for API and package traffic',
            type: _PreferenceType.select,
            defaultValue: 'none',
            options: {
              'none': 'None',
              'system': 'System proxy',
              'custom': 'Custom',
            },
          ),
          _PreferenceField(
            key: 'browser.local_network',
            title: 'Allow local network',
            description: 'Permit connections to localhost and LAN',
            type: _PreferenceType.toggle,
            defaultValue: true,
          ),
        ]),
      ];
    case 'intelligence':
      return const [
        _PreferenceGroup('Codebase', [
          _PreferenceField(
            key: 'intelligence.index_repos',
            title: 'Index repositories for search',
            description: 'Keep a local index to speed up code searches',
            type: _PreferenceType.toggle,
            defaultValue: true,
          ),
        ]),
        _PreferenceGroup('Ignore files', [
          _PreferenceField(
            key: 'intelligence.hierarchical_ignore',
            title: 'Hierarchical Plume Ignore',
            description: 'Apply .plumeignore files to subdirectories',
            type: _PreferenceType.toggle,
            defaultValue: true,
          ),
          _PreferenceField(
            key: 'intelligence.ignore_symlinks',
            title: 'Ignore symlinks in ignore-file search',
            description: 'Skip symlinks while discovering .plumeignore files',
            type: _PreferenceType.toggle,
            defaultValue: false,
          ),
        ]),
        _PreferenceGroup('Language servers', [
          _PreferenceField(
            key: 'intelligence.enable_lsps',
            title: 'Enable language servers',
            description: 'Start language servers for workspaces',
            type: _PreferenceType.toggle,
            defaultValue: true,
          ),
          _PreferenceField(
            key: 'intelligence.lsp_worktrees',
            title: 'Enable language servers for worktrees',
            description: 'Start language servers in agent worktrees',
            type: _PreferenceType.toggle,
            defaultValue: true,
          ),
          _PreferenceField(
            key: 'intelligence.max_local_lsp',
            title: 'Maximum local LSP workspaces',
            description: 'Maximum local workspaces running language servers',
            type: _PreferenceType.number,
            defaultValue: 4,
          ),
          _PreferenceField(
            key: 'intelligence.max_remote_lsp',
            title: 'Maximum remote LSP workspaces',
            description: 'Maximum remote workspaces running language servers',
            type: _PreferenceType.number,
            defaultValue: 4,
          ),
        ]),
      ];
    case 'docs':
      return const [
        _PreferenceGroup('Documentation', [
          _PreferenceField(
            key: 'docs.start',
            title: 'Getting started',
            description: 'Setup, first chat, and keyboard basics',
            type: _PreferenceType.info,
            details: 'Connect a backend in Settings > Models, add a provider key, then start a chat. Workspace files and Git status are read from the configured backend workspace.',
          ),
          _PreferenceField(
            key: 'docs.agents',
            title: 'Agent modes',
            description: 'Chat, Code, Debug, Plan, and tool use',
            type: _PreferenceType.info,
            details: 'Autonomous agent modes and tool execution are not available in this mobile backend. The mobile app currently provides direct model chat, workspace browsing, and read-only Git inspection.',
          ),
          _PreferenceField(
            key: 'docs.models',
            title: 'Model providers',
            description: 'Provider keys and model selection',
            type: _PreferenceType.info,
            details: 'Provider API keys are encrypted in Android secure storage and sent directly from the app to the selected provider. They are never uploaded to the Plume backend.',
          ),
          _PreferenceField(
            key: 'docs.shortcuts',
            title: 'Shortcuts reference',
            description: 'Mobile navigation and keyboard basics',
            type: _PreferenceType.info,
            details: 'Use the bottom navigation to switch between Chat, Files, Git, Automations, and Settings. On devices with a hardware keyboard, Enter submits the current chat prompt.',
          ),
        ]),
      ];
    case 'shortcuts':
      return const [
        _PreferenceGroup('Mobile controls', [
          _PreferenceField(
            key: 'shortcuts.navigation',
            title: 'Bottom navigation',
            description: 'Chat, Files, Git, Automations, and Settings',
            type: _PreferenceType.info,
          ),
          _PreferenceField(
            key: 'shortcuts.chat',
            title: 'Send a message',
            description: 'Tap the send button in the chat composer',
            type: _PreferenceType.info,
          ),
          _PreferenceField(
            key: 'shortcuts.hardware_keyboard',
            title: 'Hardware keyboard',
            description: 'Press Enter to submit a chat prompt',
            type: _PreferenceType.info,
          ),
        ]),
      ];
    default:
      return const [];
  }
}

class SettingsPreferencesPage extends StatefulWidget {
  const SettingsPreferencesPage({required this.item, super.key});

  final SettingsNavItem item;

  @override
  State<SettingsPreferencesPage> createState() =>
      _SettingsPreferencesPageState();
}

class _SettingsPreferencesPageState extends State<SettingsPreferencesPage> {
  late final List<_PreferenceGroup> _groups;
  final Map<String, Object?> _values = {};
  bool _loading = true;
  String? _loadError;

  @override
  void initState() {
    super.initState();
    _groups = _groupsFor(widget.item.id);
    _load();
  }

  Future<void> _load() async {
    try {
      final preferences = await SharedPreferences.getInstance();
      for (final group in _groups) {
        for (final field in group.fields) {
          if (field.type == _PreferenceType.info) continue;
          final stored = preferences.get('settings.${field.key}');
          _values[field.key] = stored ?? field.defaultValue;
        }
      }
    } on Exception catch (error) {
      _loadError = 'Could not load preferences: $error';
    }
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _save(_PreferenceField field, Object? value) async {
    final oldValue = _values[field.key];
    setState(() => _values[field.key] = value);
    try {
      final preferences = await SharedPreferences.getInstance();
      final key = 'settings.${field.key}';
      final bool saved;
      if (value is bool) {
        saved = await preferences.setBool(key, value);
      } else if (value is int) {
        saved = await preferences.setInt(key, value);
      } else {
        saved = await preferences.setString(key, value?.toString() ?? '');
      }
      if (!saved) throw StateError('Preference could not be saved.');
    } on Exception catch (error) {
      if (!mounted) return;
      setState(() => _values[field.key] = oldValue);
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(content: Text('Could not save setting: $error')),
        );
    }
  }

  Future<void> _showDetails(_PreferenceField field) async {
    await showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(field.title),
        content: Text(field.details ?? field.description),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Close'),
          ),
        ],
      ),
    );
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
        if (_loadError != null) ...[
          _NoticeCard(message: _loadError!, isError: true),
          const SizedBox(height: 12),
        ],
        if (_unsupportedFeatureNotes.containsKey(widget.item.id)) ...[
          _NoticeCard(message: _unsupportedFeatureNotes[widget.item.id]!),
          const SizedBox(height: 18),
        ],
        for (final group in _groups) ...[
          Padding(
            padding: const EdgeInsets.fromLTRB(2, 6, 2, 8),
            child: Text(
              group.title.toUpperCase(),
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
            child: Material(
              color: Colors.transparent,
              borderRadius: BorderRadius.circular(14),
              child: Column(
                children: [
                  for (var index = 0; index < group.fields.length; index++) ...[
                    _buildField(group.fields[index]),
                    if (index < group.fields.length - 1)
                      const Divider(height: 1, indent: 14, endIndent: 14),
                  ],
                ],
              ),
            ),
          ),
          const SizedBox(height: 18),
        ],
      ],
    );
  }

  Widget _buildField(_PreferenceField field) {
    final value = _values[field.key] ?? field.defaultValue;
    if (field.type == _PreferenceType.info) {
      return ListTile(
        title: Text(field.title),
        subtitle: Text(field.description),
        trailing: const Icon(Icons.info_outline, size: 18),
        onTap: field.details == null ? null : () => _showDetails(field),
      );
    }
    if (field.type == _PreferenceType.toggle) {
      return SwitchListTile(
        title: Text(field.title),
        subtitle: Text(field.description),
        value: value as bool? ?? false,
        onChanged: (next) => _save(field, next),
      );
    }
    if (field.type == _PreferenceType.select) {
      final selected = value?.toString() ?? '';
      return ListTile(
        title: Text(field.title),
        subtitle: Text(field.description),
        trailing: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 150),
          child: DropdownButtonFormField<String>(
            initialValue: field.options.containsKey(selected)
                ? selected
                : field.options.keys.first,
            isExpanded: true,
            decoration: const InputDecoration(
              contentPadding: EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            ),
            items: [
              for (final option in field.options.entries)
                DropdownMenuItem(value: option.key, child: Text(option.value)),
            ],
            onChanged: (next) {
              if (next != null) _save(field, next);
            },
          ),
        ),
      );
    }
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            field.title,
            style: const TextStyle(fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 3),
          Text(
            field.description,
            style: TextStyle(
              color: PlumeColors.of(context).muted,
              fontSize: 12,
            ),
          ),
          const SizedBox(height: 9),
          TextFormField(
            key: ValueKey(field.key),
            initialValue: value?.toString() ?? '',
            keyboardType: field.type == _PreferenceType.number
                ? const TextInputType.numberWithOptions()
                : TextInputType.text,
            onChanged: (text) {
              final parsed = field.type == _PreferenceType.number
                  ? int.tryParse(text)
                  : text;
              if (parsed != null) _save(field, parsed);
            },
          ),
        ],
      ),
    );
  }
}

class _NoticeCard extends StatelessWidget {
  const _NoticeCard({required this.message, this.isError = false});

  final String message;
  final bool isError;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: isError
            ? PlumeColors.of(context).errorBg
            : PlumeColors.of(context).accent.withValues(alpha: 0.1),
        border: Border.all(
          color: isError
              ? PlumeColors.of(context).errorBorder
              : PlumeColors.of(context).accent.withValues(alpha: 0.32),
        ),
        borderRadius: BorderRadius.circular(PlumeMetrics.radius),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            isError ? Icons.error_outline : Icons.info_outline,
            size: 18,
            color: isError
                ? PlumeColors.of(context).danger
                : PlumeColors.of(context).accent,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              message,
              style: const TextStyle(fontSize: 12.5, height: 1.5),
            ),
          ),
        ],
      ),
    );
  }
}
