import 'package:flutter/material.dart';

import '../../app/app_theme.dart';

class SettingsNavItem {
  const SettingsNavItem({
    required this.id,
    required this.label,
    required this.icon,
    this.badge,
  });

  final String id;
  final String label;
  final IconData icon;
  final String? badge;
}

const settingsNavItems = <SettingsNavItem>[
  SettingsNavItem(
    id: 'general',
    label: 'General',
    icon: Icons.desktop_windows_outlined,
  ),
  SettingsNavItem(id: 'profile', label: 'Profile', icon: Icons.person_outline),
  SettingsNavItem(
    id: 'appearance',
    label: 'Appearance',
    icon: Icons.palette_outlined,
  ),
  SettingsNavItem(
    id: 'usage',
    label: 'Plan & Usage',
    icon: Icons.credit_card_outlined,
  ),
  SettingsNavItem(
    id: 'agents',
    label: 'Agents',
    icon: Icons.smart_toy_outlined,
  ),
  SettingsNavItem(
    id: 'cloud-agents',
    label: 'Cloud Agents',
    icon: Icons.cloud_outlined,
  ),
  SettingsNavItem(
    id: 'models',
    label: 'Models',
    icon: Icons.memory_outlined,
    badge: '5',
  ),
  SettingsNavItem(
    id: 'git',
    label: 'Git & PRs',
    icon: Icons.account_tree_outlined,
  ),
  SettingsNavItem(
    id: 'worktrees',
    label: 'Worktrees',
    icon: Icons.folder_copy_outlined,
  ),
  SettingsNavItem(
    id: 'browser',
    label: 'Browser & Network',
    icon: Icons.public_outlined,
  ),
  SettingsNavItem(
    id: 'intelligence',
    label: 'Code Intelligence',
    icon: Icons.auto_awesome_outlined,
    badge: 'Beta',
  ),
  SettingsNavItem(id: 'docs', label: 'Docs', icon: Icons.menu_book_outlined),
  SettingsNavItem(id: 'memory', label: 'Memory', icon: Icons.memory),
  SettingsNavItem(id: 'voice', label: 'Voice', icon: Icons.volume_up_outlined),
  SettingsNavItem(
    id: 'shortcuts',
    label: 'Shortcuts',
    icon: Icons.keyboard_outlined,
  ),
  SettingsNavItem(id: 'about', label: 'About', icon: Icons.info_outline),
];

/// Sections reachable from the side-nav profile menu but not part of the
/// main settings sidebar. They render through the same content pipeline.
const profileNavItems = <SettingsNavItem>[
  SettingsNavItem(
    id: 'notifications',
    label: 'Notifications',
    icon: Icons.notifications_outlined,
  ),
  SettingsNavItem(
    id: 'security',
    label: 'Security and login',
    icon: Icons.lock_outline,
  ),
  SettingsNavItem(
    id: 'privacy',
    label: 'Privacy center',
    icon: Icons.shield_outlined,
  ),
  SettingsNavItem(
    id: 'history',
    label: 'History and data',
    icon: Icons.history,
  ),
];

class SettingsSidebar extends StatelessWidget {
  const SettingsSidebar({
    required this.selectedId,
    required this.searchController,
    required this.onSearchChanged,
    required this.onSelect,
    super.key,
  });

  final String selectedId;
  final TextEditingController searchController;
  final ValueChanged<String> onSearchChanged;
  final ValueChanged<SettingsNavItem> onSelect;

  @override
  Widget build(BuildContext context) {
    final query = searchController.text.trim().toLowerCase();
    final items = settingsNavItems
        .where((item) => item.label.toLowerCase().contains(query))
        .toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: EdgeInsets.fromLTRB(16, 16, 16, 12),
          child: Text(
            'Settings',
            style: TextStyle(
              color: PlumeColors.of(context).text,
              fontSize: 12.5,
              fontWeight: FontWeight.w500,
              letterSpacing: -0.125,
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: TextField(
            controller: searchController,
            onChanged: onSearchChanged,
            decoration: const InputDecoration(
              hintText: 'Search settings',
              prefixIcon: Icon(Icons.search, size: 18),
              contentPadding: EdgeInsets.symmetric(vertical: 10),
            ),
          ),
        ),
        const SizedBox(height: 8),
        Expanded(
          child: items.isEmpty
              ? Center(
                  child: Text(
                    'No settings found',
                    style: TextStyle(
                      color: PlumeColors.of(context).subtle,
                      fontSize: 11.5,
                    ),
                  ),
                )
              : ListView(
                  padding: const EdgeInsets.fromLTRB(8, 2, 8, 12),
                  children: [
                    for (final item in items)
                      Builder(
                        builder: (context) {
                          final selected = selectedId == item.id;
                          return ListTile(
                            dense: true,
                            leading: Icon(item.icon, size: 18),
                            title: Text(
                              item.label,
                              style: TextStyle(
                                fontSize: 12.5,
                                fontWeight: selected
                                    ? FontWeight.w500
                                    : FontWeight.w400,
                                letterSpacing: -0.125,
                                color: selected
                                    ? PlumeColors.of(context).text
                                    : PlumeColors.of(context).muted,
                              ),
                            ),
                            selected: selected,
                            trailing: item.badge == null
                                ? null
                                : _SettingsBadge(label: item.badge!),
                            onTap: () => onSelect(item),
                          );
                        },
                      ),
                  ],
                ),
        ),
        const Divider(height: 1),
        Padding(
          padding: EdgeInsets.fromLTRB(16, 12, 16, 16),
          child: Text(
            'Plume Code · Flutter',
            style: TextStyle(
              color: PlumeColors.of(context).subtle,
              fontSize: 11,
            ),
          ),
        ),
      ],
    );
  }
}

class _SettingsBadge extends StatelessWidget {
  const _SettingsBadge({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    // `.set-beta-tag` vs `.settings-nav-badge`
    final isBeta = label == 'Beta';
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(
        color: isBeta
            ? PlumeColors.of(context).betaBg
            : PlumeColors.of(context).canvas,
        border: Border.all(
          color: isBeta
              ? PlumeColors.of(context).betaBorder
              : PlumeColors.of(context).outline,
        ),
        borderRadius: BorderRadius.circular(PlumeMetrics.radiusPill),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: isBeta
              ? PlumeColors.of(context).betaText
              : PlumeColors.of(context).subtle,
          fontSize: isBeta ? 9 : 10.5,
          fontWeight: isBeta ? FontWeight.w500 : FontWeight.w400,
          letterSpacing: isBeta ? 0.36 : 0,
          height: 1.4,
        ),
      ),
    );
  }
}
