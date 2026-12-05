import 'package:flutter/material.dart';

import '../../app/app_theme.dart';
import '../../core/api_service.dart';
import '../customize/customize_page.dart' show accentChoices;
import 'settings_content_header.dart';
import 'settings_general_page.dart';
import 'settings_memory_page.dart';
import 'settings_preferences_page.dart';
import 'settings_sidebar.dart';
import 'settings_voice_page.dart';

class SettingsWorkspacePage extends StatefulWidget {
  const SettingsWorkspacePage({
    required this.modelsPage,
    required this.accent,
    required this.onAccentChanged,
    required this.themeMode,
    required this.onThemeModeChanged,
    this.api,
    this.onSettingsRestored,
    this.requestedSection,
    this.requestSerial = 0,
    super.key,
  });

  final Widget modelsPage;
  final Color accent;
  final ValueChanged<Color> onAccentChanged;
  final ThemeMode themeMode;
  final ValueChanged<ThemeMode> onThemeModeChanged;
  final ApiService? api;
  final Future<void> Function()? onSettingsRestored;

  /// Section requested by the side-nav profile menu. The caller bumps
  /// [requestSerial] to re-open the same section on every tap.
  final String? requestedSection;
  final int requestSerial;

  @override
  State<SettingsWorkspacePage> createState() => _SettingsWorkspacePageState();
}

class _SettingsWorkspacePageState extends State<SettingsWorkspacePage> {
  final _searchController = TextEditingController();

  /// `null` renders the nav menu. On phone layouts the settings menu is a
  /// screen of its own — never a drop-up sheet over the content.
  String? _selectedId;

  int _seenSerial = 0;

  @override
  void initState() {
    super.initState();
    _seenSerial = widget.requestSerial;
    if (widget.requestedSection != null) _selectedId = widget.requestedSection;
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  @override
  void didUpdateWidget(covariant SettingsWorkspacePage oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.requestSerial != _seenSerial) {
      _seenSerial = widget.requestSerial;
      _selectedId = widget.requestedSection;
    }
  }

  SettingsNavItem _itemFor(String id) {
    for (final item in settingsNavItems) {
      if (item.id == id) return item;
    }
    for (final item in profileNavItems) {
      if (item.id == id) return item;
    }
    return settingsNavItems.first;
  }

  void _select(SettingsNavItem item) {
    setState(() => _selectedId = item.id);
  }

  void _backToMenu() {
    setState(() => _selectedId = null);
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final wide = constraints.maxWidth >= 760;
        if (wide) {
          return Row(
            children: [
              SizedBox(
                width: 238,
                child: SettingsSidebar(
                  selectedId: _selectedId ?? 'general',
                  searchController: _searchController,
                  onSearchChanged: (_) => setState(() {}),
                  onSelect: _select,
                ),
              ),
              const VerticalDivider(width: 1),
              Expanded(
                child: _buildContent(_selectedId ?? 'general', wide: true),
              ),
            ],
          );
        }

        // Phone: the settings menu is its own screen. Picking an item pushes
        // the section content; the back arrow returns to the menu.
        final selectedId = _selectedId;
        if (selectedId == null) {
          return _SettingsHomePage(
            onSelect: (id) => _select(_itemFor(id)),
            themeMode: widget.themeMode,
            onThemeModeChanged: widget.onThemeModeChanged,
          );
        }

        final item = _itemFor(selectedId);
        return Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(4, 4, 16, 4),
              child: Row(
                children: [
                  IconButton(
                    tooltip: 'Back to settings menu',
                    onPressed: _backToMenu,
                    icon: const Icon(Icons.arrow_back, size: 18),
                  ),
                  Expanded(
                    child: Text(
                      'SETTINGS / ${item.label.toUpperCase()}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: PlumeColors.of(context).muted,
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.8,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Expanded(child: _buildContent(selectedId, wide: false)),
          ],
        );
      },
    );
  }

  Widget _buildContent(String selectedId, {required bool wide}) {
    final item = _itemFor(selectedId);
    final title = item.label;
    final description = switch (selectedId) {
      'general' => 'Account, language, startup, notifications, and privacy.',
      'appearance' =>
        'Switch between Plume light and warm dark, and pick the accent color.',
      'models' => 'Configure your backend, AI provider, model, and API keys.',
      'memory' => 'Save and manage memories through the configured backend.',
      'voice' => 'Configure Android text-to-speech for this device.',
      'about' => 'Version and information about this Flutter client.',
      _ => 'Preferences for ${item.label.toLowerCase()}.',
    };

    return Column(
      children: [
        SettingsContentHeader(title: title, description: description),
        Expanded(
          child: switch (selectedId) {
            'general' => SettingsGeneralPage(
              api: widget.api,
              onSettingsRestored: widget.onSettingsRestored,
              onOpenProfile: () => _select(
                settingsNavItems.firstWhere((item) => item.id == 'profile'),
              ),
              onOpenUsage: () => _select(
                settingsNavItems.firstWhere((item) => item.id == 'usage'),
              ),
            ),
            'appearance' => _AppearanceSettingsPage(
              accent: widget.accent,
              onAccentChanged: widget.onAccentChanged,
              themeMode: widget.themeMode,
              onThemeModeChanged: widget.onThemeModeChanged,
              showThemeModes: wide,
            ),
            'models' => widget.modelsPage,
            'memory' =>
              widget.api == null
                  ? _UnavailableSettingsPage(item: item)
                  : SettingsMemoryPage(api: widget.api!),
            'voice' => const SettingsVoicePage(),
            'profile' ||
            'usage' ||
            'agents' ||
            'cloud-agents' ||
            'git' ||
            'worktrees' ||
            'browser' ||
            'intelligence' ||
            'docs' ||
            'shortcuts' => SettingsPreferencesPage(
              key: ValueKey(selectedId),
              item: item,
            ),
            'about' => const _AboutSettingsPage(),
            _ => _UnavailableSettingsPage(item: item),
          },
        ),
      ],
    );
  }
}

class _SettingsHomePage extends StatelessWidget {
  const _SettingsHomePage({
    required this.onSelect,
    required this.themeMode,
    required this.onThemeModeChanged,
  });

  final ValueChanged<String> onSelect;
  final ThemeMode themeMode;
  final ValueChanged<ThemeMode> onThemeModeChanged;

  static const _groups = <(String, List<String>)>[
    ('App', ['general', 'models', 'voice', 'about']),
    ('Account', ['profile', 'usage']),
    ('Workspace', ['git', 'worktrees', 'browser', 'intelligence']),
    (
      'Tools',
      ['agents', 'cloud-agents', 'docs', 'memory', 'shortcuts', 'history'],
    ),
  ];

  SettingsNavItem _itemFor(String id) {
    for (final item in [...settingsNavItems, ...profileNavItems]) {
      if (item.id == id) return item;
    }
    throw StateError('Unknown settings section: $id');
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(12, 8, 12, 28),
      children: [
        for (final (label, ids) in _groups) ...[
          _SettingsHomeGroup(
            title: label,
            ids: ids,
            itemFor: _itemFor,
            onSelect: onSelect,
          ),
          if (label == 'App') ...[
            _SettingsHomeGroup(
              title: 'Appearance',
              ids: const [],
              itemFor: _itemFor,
              onSelect: onSelect,
            ),
            _ColorModeCard(
              themeMode: themeMode,
              onThemeModeChanged: onThemeModeChanged,
            ),
            const SizedBox(height: 8),
            _SettingsHomeGroup(
              title: null,
              ids: const ['appearance'],
              itemFor: _itemFor,
              onSelect: onSelect,
              titleOverrides: const {'appearance': 'Accent color'},
            ),
          ],
        ],
      ],
    );
  }
}

class _SettingsHomeGroup extends StatelessWidget {
  const _SettingsHomeGroup({
    required this.title,
    required this.ids,
    required this.itemFor,
    required this.onSelect,
    this.titleOverrides = const {},
  });

  final String? title;
  final List<String> ids;
  final SettingsNavItem Function(String) itemFor;
  final ValueChanged<String> onSelect;
  final Map<String, String> titleOverrides;

  @override
  Widget build(BuildContext context) {
    final palette = PlumeColors.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (title != null)
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 22, 12, 10),
            child: Text(
              title!,
              style: TextStyle(
                color: palette.muted,
                fontSize: 15,
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
        if (ids.isNotEmpty)
          Container(
            decoration: BoxDecoration(
              color: palette.composer,
              borderRadius: BorderRadius.circular(18),
            ),
            child: Column(
              children: [
                for (var index = 0; index < ids.length; index++)
                  _SettingsHomeTile(
                    item: itemFor(ids[index]),
                    title: titleOverrides[ids[index]],
                    showDivider: index < ids.length - 1,
                    onTap: () => onSelect(ids[index]),
                  ),
              ],
            ),
          ),
      ],
    );
  }
}

class _SettingsHomeTile extends StatelessWidget {
  const _SettingsHomeTile({
    required this.item,
    required this.showDivider,
    required this.onTap,
    this.title,
  });

  final SettingsNavItem item;
  final bool showDivider;
  final VoidCallback onTap;
  final String? title;

  @override
  Widget build(BuildContext context) {
    final palette = PlumeColors.of(context);
    return Column(
      children: [
        InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(14),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 15),
            child: Row(
              children: [
                Icon(item.icon, size: 22, color: palette.text),
                const SizedBox(width: 16),
                Expanded(
                  child: Text(
                    title ?? item.label,
                    style: TextStyle(color: palette.text, fontSize: 15.5),
                  ),
                ),
              ],
            ),
          ),
        ),
        if (showDivider)
          Divider(height: 1, indent: 56, endIndent: 16, color: palette.canvas),
      ],
    );
  }
}

class _ColorModeCard extends StatelessWidget {
  const _ColorModeCard({
    required this.themeMode,
    required this.onThemeModeChanged,
  });

  final ThemeMode themeMode;
  final ValueChanged<ThemeMode> onThemeModeChanged;

  static const _options = [
    (ThemeMode.light, 'Light'),
    (ThemeMode.dark, 'Dark'),
    (ThemeMode.system, 'System'),
  ];

  @override
  Widget build(BuildContext context) {
    final palette = PlumeColors.of(context);
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
      decoration: BoxDecoration(
        color: palette.composer,
        borderRadius: BorderRadius.circular(18),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.dark_mode_outlined, size: 22, color: palette.text),
              const SizedBox(width: 14),
              Text(
                'Color mode',
                style: TextStyle(color: palette.text, fontSize: 16),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              for (var index = 0; index < _options.length; index++) ...[
                if (index > 0) const SizedBox(width: 8),
                Expanded(
                  child: _ColorModeOption(
                    mode: _options[index].$1,
                    label: _options[index].$2,
                    selected: themeMode == _options[index].$1,
                    onTap: () => onThemeModeChanged(_options[index].$1),
                  ),
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

class _ColorModeOption extends StatelessWidget {
  const _ColorModeOption({
    required this.mode,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final ThemeMode mode;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final palette = PlumeColors.of(context);
    final dark = mode == ThemeMode.dark;
    final background = dark ? PlumeColors.canvas : PlumeColors.lightCanvas;
    final lineColor = dark ? PlumeColors.subtle : PlumeColors.lightSubtle;

    return Semantics(
      button: true,
      selected: selected,
      label: label,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Column(
          children: [
            Container(
              height: 68,
              padding: const EdgeInsets.all(9),
              decoration: BoxDecoration(
                color: mode == ThemeMode.system ? null : background,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(
                  color: selected ? palette.accent : palette.outline,
                  width: selected ? 2 : 1,
                ),
                gradient: mode == ThemeMode.system
                    ? const LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [
                          PlumeColors.lightCanvas,
                          PlumeColors.lightCanvas,
                          PlumeColors.canvas,
                          PlumeColors.canvas,
                        ],
                        stops: [0, 0.48, 0.52, 1],
                      )
                    : null,
              ),
              child: Stack(
                children: [
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: 34,
                        height: 4,
                        decoration: BoxDecoration(
                          color: lineColor,
                          borderRadius: BorderRadius.circular(4),
                        ),
                      ),
                      const SizedBox(height: 5),
                      Container(
                        width: 24,
                        height: 3,
                        decoration: BoxDecoration(
                          color: lineColor,
                          borderRadius: BorderRadius.circular(4),
                        ),
                      ),
                    ],
                  ),
                  Positioned(
                    right: 2,
                    bottom: 2,
                    child: Container(
                      width: 8,
                      height: 8,
                      decoration: const BoxDecoration(
                        color: PlumeColors.accent,
                        shape: BoxShape.circle,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 6),
            Text(
              label,
              style: TextStyle(
                color: selected ? palette.accent : palette.muted,
                fontSize: 12,
                fontWeight: selected ? FontWeight.w600 : FontWeight.w400,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _AppearanceSettingsPage extends StatelessWidget {
  const _AppearanceSettingsPage({
    required this.accent,
    required this.onAccentChanged,
    required this.themeMode,
    required this.onThemeModeChanged,
    required this.showThemeModes,
  });

  final Color accent;
  final ValueChanged<Color> onAccentChanged;
  final ThemeMode themeMode;
  final ValueChanged<ThemeMode> onThemeModeChanged;
  final bool showThemeModes;

  @override
  Widget build(BuildContext context) {
    final palette = PlumeColors.of(context);
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        if (showThemeModes) ...[
          const Text(
            'Color mode',
            style: TextStyle(fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 5),
          Text(
            'Choose light, dark, or follow your device setting.',
            style: TextStyle(color: palette.muted, fontSize: 12),
          ),
          const SizedBox(height: 12),
          for (final option in const [
            (ThemeMode.light, Icons.light_mode_outlined, 'Light'),
            (ThemeMode.dark, Icons.dark_mode_outlined, 'Dark'),
            (ThemeMode.system, Icons.brightness_auto_outlined, 'System'),
          ])
            _ThemeOptionTile(
              icon: option.$2,
              label: option.$3,
              selected: themeMode == option.$1,
              onTap: () => onThemeModeChanged(option.$1),
            ),
          const SizedBox(height: 24),
        ],
        const Text(
          'Accent color',
          style: TextStyle(fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 5),
        Text(
          'Choose a color for highlights and primary actions.',
          style: TextStyle(color: PlumeColors.of(context).muted, fontSize: 12),
        ),
        const SizedBox(height: 16),
        Wrap(
          spacing: 12,
          runSpacing: 12,
          children: [
            for (final color in accentChoices)
              InkWell(
                onTap: () => onAccentChanged(color),
                borderRadius: BorderRadius.circular(14),
                child: Container(
                  width: 54,
                  height: 54,
                  decoration: BoxDecoration(
                    color: color.withValues(alpha: 0.16),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color: accent.toARGB32() == color.toARGB32()
                          ? color
                          : PlumeColors.of(context).outline,
                    ),
                  ),
                  child: Icon(
                    accent.toARGB32() == color.toARGB32()
                        ? Icons.check
                        : Icons.circle,
                    color: color,
                  ),
                ),
              ),
          ],
        ),
      ],
    );
  }
}

/// One row in the Appearance theme picker — icon + label + check.
class _ThemeOptionTile extends StatelessWidget {
  const _ThemeOptionTile({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final palette = PlumeColors.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: selected ? palette.elevated : palette.panel,
        borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
              border: Border.all(
                color: selected ? palette.accent : palette.outline,
              ),
            ),
            child: Row(
              children: [
                Icon(
                  icon,
                  size: 17,
                  color: selected ? palette.accent : palette.muted,
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    label,
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: selected ? FontWeight.w600 : FontWeight.w400,
                      color: palette.text,
                    ),
                  ),
                ),
                if (selected)
                  Icon(Icons.check, size: 16, color: palette.accent),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _UnavailableSettingsPage extends StatelessWidget {
  const _UnavailableSettingsPage({required this.item});

  final SettingsNavItem item;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(28),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 360),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(item.icon, size: 34, color: PlumeColors.of(context).muted),
              const SizedBox(height: 14),
              Text(
                item.label,
                style: Theme.of(context).textTheme.titleMedium
                    ?.copyWith(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 8),
              Text(
                'This settings section is not connected in the Flutter client yet.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: PlumeColors.of(context).muted,
                  fontSize: 12,
                  height: 1.5,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _AboutSettingsPage extends StatelessWidget {
  const _AboutSettingsPage();

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        ListTile(
          leading: Icon(
            Icons.auto_awesome,
            color: PlumeColors.of(context).accent,
          ),
          title: Text('Plume Code'),
          subtitle: Text('Flutter client · Dart API service'),
        ),
        Divider(),
        ListTile(
          leading: Icon(Icons.code),
          title: Text('Built for developers'),
          subtitle: Text(
            'Chat, browse workspace files, and inspect Git status.',
          ),
        ),
      ],
    );
  }
}
