import 'package:flutter/material.dart';

import '../../app/app_theme.dart';
import '../../app/plume_logo.dart';
import '../chat/chat_page.dart';
import '../settings/settings_sidebar.dart';

/// One archived conversation rendered in the sidebar history list — the
/// mobile stand-in for the frontend's `sb-chat` rows.
class SideNavHistory {
  const SideNavHistory({required this.title, required this.messages});

  final String title;
  final List<ChatMessage> messages;
}

/// The drawer holds chat actions and secondary tools; primary destinations
/// live in the app's bottom navigation bar.
class SideNav extends StatefulWidget {
  const SideNav({
    required this.accent,
    required this.currentTab,
    required this.history,
    required this.onSelectTab,
    required this.onNewChat,
    required this.onOpenSection,
    required this.onSelectHistory,
    super.key,
  });

  final Color accent;
  final int currentTab;
  final List<SideNavHistory> history;
  final ValueChanged<int> onSelectTab;
  final VoidCallback onNewChat;
  final ValueChanged<String> onOpenSection;
  final ValueChanged<int> onSelectHistory;

  @override
  State<SideNav> createState() => _SideNavState();
}

/// Secondary tools retained in the drawer rather than the bottom bar.
const _toolDestinations = <(int, String, IconData)>[
  (5, 'Terminal', Icons.terminal),
  (6, 'Browser', Icons.public),
];

const _searchDestinations = <(int, String, IconData)>[
  (0, 'Chat', Icons.chat_bubble_outline),
  (1, 'Files', Icons.folder_outlined),
  (2, 'Source Control', Icons.account_tree_outlined),
  (5, 'Terminal', Icons.terminal),
  (6, 'Browser', Icons.public),
  (7, 'Settings', Icons.tune),
];

class _SideNavState extends State<SideNav> {
  bool _projectsOpen = true;
  bool _reposOpen = true;

  void _snack(String message) {
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }

  /// Runs [action] after dismissing the drawer — every nav callback leaves
  /// the sidebar, matching the frontend where picking an item closes it.
  void _closeThen(VoidCallback action) {
    Scaffold.of(context).closeDrawer();
    action();
  }

  void _openSearch() {
    showDialog<void>(
      context: context,
      builder: (dialogContext) => _SearchDialog(
        onPickScreen: (index) {
          Navigator.of(dialogContext).pop();
          _closeThen(() => widget.onSelectTab(index));
        },
        onPickSection: (id) {
          Navigator.of(dialogContext).pop();
          _closeThen(() => widget.onOpenSection(id));
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        // Branded drawer header.
        Padding(
          padding: const EdgeInsets.fromLTRB(22, 18, 18, 20),
          child: Row(
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: widget.accent.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Center(
                  child: PlumeFeatherLogo(size: 21, color: widget.accent),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  'Plume Code',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: PlumeColors.of(context).text,
                    fontSize: 22,
                    fontWeight: FontWeight.w600,
                    letterSpacing: -0.7,
                  ),
                ),
              ),
              _SbIconButton(
                icon: Icons.close,
                tooltip: 'Close navigation',
                onTap: () => Scaffold.of(context).closeDrawer(),
              ),
            ],
          ),
        ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(0, 0, 0, 12),
            children: [
              _buildHistory(),
              _buildGroupLabel('More'),
              _buildNav(),
              _buildSection(
                label: 'Projects',
                open: _projectsOpen,
                onToggle: () => setState(() => _projectsOpen = !_projectsOpen),
                actions: [
                  _SectionButton(
                    icon: Icons.add,
                    tooltip: 'Open folder as project',
                    onTap: () => _snack(
                      'Opening folders is not available on mobile yet.',
                    ),
                  ),
                ],
              ),
              if (_projectsOpen)
                const _EmptyLine(text: 'No Projects', big: true),
              _buildSection(
                label: 'Repositories',
                open: _reposOpen,
                onToggle: () => setState(() => _reposOpen = !_reposOpen),
                actions: [
                  _SectionButton(
                    icon: Icons.more_horiz,
                    tooltip: 'Filter repos',
                    onTap: () => _snack('No repositories to filter.'),
                  ),
                  _SectionButton(
                    icon: Icons.refresh,
                    tooltip: 'Refresh repos',
                    onTap: () => _snack('No repositories to refresh.'),
                  ),
                ],
              ),
              if (_reposOpen)
                const _EmptyLine(text: 'No cloned repos in workspace'),
              _buildGroupLabel('Tools'),
              for (final (index, label, icon) in _toolDestinations)
                _DestinationTile(
                  icon: icon,
                  label: label,
                  selected: widget.currentTab == index,
                  onTap: () => _closeThen(() => widget.onSelectTab(index)),
                ),
            ],
          ),
        ),
        // Settings and new-chat actions stay pinned below the scroll area.
        const _BottomBorder(),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 18),
          child: Row(
            children: [
              IconButton(
                tooltip: 'Settings',
                onPressed: () => _closeThen(() => widget.onSelectTab(7)),
                icon: const Icon(Icons.settings_outlined),
                style: IconButton.styleFrom(
                  backgroundColor: PlumeColors.of(context).composer,
                  foregroundColor: PlumeColors.of(context).text,
                  fixedSize: const Size(52, 52),
                  shape: const CircleBorder(),
                  side: BorderSide(color: PlumeColors.of(context).outline),
                ),
              ),
              const Spacer(),
              IconButton.filled(
                tooltip: 'New chat',
                onPressed: () => _closeThen(widget.onNewChat),
                icon: const Icon(Icons.edit_outlined),
                style: IconButton.styleFrom(
                  backgroundColor: PlumeColors.of(context).text,
                  foregroundColor: PlumeColors.of(context).canvas,
                  fixedSize: const Size(52, 52),
                  shape: const CircleBorder(),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  /// Secondary drawer actions; primary destinations live in the bottom bar.
  Widget _buildNav() {
    return Padding(
      padding: const EdgeInsets.fromLTRB(10, 0, 10, 6),
      child: Column(
        children: [
          _NavItem(icon: Icons.search, label: 'Search', onTap: _openSearch),
          _NavItem(
            icon: Icons.terminal,
            label: 'Automations',
            active: widget.currentTab == 3,
            onTap: () => _closeThen(() => widget.onSelectTab(3)),
          ),
          _NavItem(
            icon: Icons.dashboard_outlined,
            label: 'Customize',
            active: widget.currentTab == 4,
            onTap: () => _closeThen(() => widget.onSelectTab(4)),
          ),
        ],
      ),
    );
  }

  /// `.sb-section` header row: label + chevron on the left, actions right.
  Widget _buildSection({
    required String label,
    required bool open,
    required VoidCallback onToggle,
    List<Widget> actions = const [],
  }) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(14, 10, 12, 4),
      child: Row(
        children: [
          InkWell(
            onTap: onToggle,
            borderRadius: BorderRadius.circular(4),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 2),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    label,
                    style: TextStyle(
                      color: PlumeColors.of(context).subtle,
                      fontSize: 12.5,
                      letterSpacing: -0.125,
                    ),
                  ),
                  const SizedBox(width: 2),
                  AnimatedRotation(
                    turns: open ? 0.25 : 0,
                    duration: const Duration(milliseconds: 120),
                    child: Icon(
                      Icons.chevron_right,
                      size: 11,
                      color: PlumeColors.of(context).subtle,
                    ),
                  ),
                ],
              ),
            ),
          ),
          const Spacer(),
          for (final action in actions) action,
        ],
      ),
    );
  }

  /// `.sb-chat-list` — archived chats with their dot, title and time.
  Widget _buildHistory() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _buildGroupLabel('Recents'),
        if (widget.history.isEmpty) const _EmptyLine(text: 'No chats yet'),
        for (var index = 0; index < widget.history.length; index++)
          _HistoryTile(
            entry: widget.history[index],
            onTap: () => _closeThen(() => widget.onSelectHistory(index)),
          ),
      ],
    );
  }

  Widget _buildGroupLabel(String label) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
      child: Align(
        alignment: Alignment.centerLeft,
        child: Text(
          label,
          style: TextStyle(
            color: PlumeColors.of(context).subtle,
            fontSize: 13,
            fontWeight: FontWeight.w500,
            letterSpacing: -0.13,
          ),
        ),
      ),
    );
  }
}

/// Separates the drawer list from pinned footer actions.
class _BottomBorder extends StatelessWidget {
  const _BottomBorder();

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(left: 12, right: 12),
      child: Divider(height: 1, color: PlumeColors.of(context).outline),
    );
  }
}

/// Rounded drawer action with a clear selected state.
class _NavItem extends StatelessWidget {
  const _NavItem({
    required this.icon,
    required this.label,
    required this.onTap,
    this.active = false,
  });

  final IconData icon;
  final String label;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final palette = PlumeColors.of(context);
    final accent = Theme.of(context).colorScheme.primary;
    return Material(
      color: active ? accent.withValues(alpha: 0.12) : Colors.transparent,
      borderRadius: BorderRadius.circular(10),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(10),
        hoverColor: palette.elevated,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
          child: Row(
            children: [
              Icon(icon, size: 18, color: active ? accent : palette.muted),
              const SizedBox(width: 11),
              Expanded(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: active ? palette.text : palette.muted,
                    fontSize: 12.5,
                    letterSpacing: -0.125,
                    fontWeight: active ? FontWeight.w500 : FontWeight.w400,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// `.sb-icon` — 30px transparent icon button with a 7px radius.
class _SbIconButton extends StatelessWidget {
  const _SbIconButton({
    required this.icon,
    required this.tooltip,
    required this.onTap,
  });

  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return IconButton(
      tooltip: tooltip,
      onPressed: onTap,
      icon: Icon(icon, size: 17, color: PlumeColors.of(context).subtle),
      style: IconButton.styleFrom(
        minimumSize: const Size(30, 30),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
        ),
      ),
    );
  }
}

/// `.sb-section-btn` — 22px action button in a section header.
class _SectionButton extends StatelessWidget {
  const _SectionButton({
    required this.icon,
    required this.tooltip,
    required this.onTap,
  });

  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return IconButton(
      tooltip: tooltip,
      onPressed: onTap,
      icon: Icon(icon, size: 14, color: PlumeColors.of(context).subtle),
      visualDensity: VisualDensity.compact,
      style: IconButton.styleFrom(
        minimumSize: const Size(22, 22),
        padding: EdgeInsets.zero,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(5)),
      ),
    );
  }
}

/// `.sb-empty` / `.sb-repo-empty` — the "nothing here yet" lines.
class _EmptyLine extends StatelessWidget {
  const _EmptyLine({required this.text, this.big = false});

  final String text;
  final bool big;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: big
          ? const EdgeInsets.fromLTRB(17, 5, 17, 5)
          : const EdgeInsets.fromLTRB(10, 8, 10, 4),
      child: Align(
        alignment: Alignment.centerLeft,
        child: Text(
          text,
          style: TextStyle(
            color: PlumeColors.of(context).subtle,
            fontSize: big ? 11.5 : 10.5,
            letterSpacing: -0.115,
          ),
        ),
      ),
    );
  }
}

/// Recent conversation row.
class _HistoryTile extends StatelessWidget {
  const _HistoryTile({required this.entry, required this.onTap});

  final SideNavHistory entry;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        hoverColor: PlumeColors.of(context).elevated,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 9),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  entry.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: PlumeColors.of(context).text,
                    fontSize: 14.5,
                    letterSpacing: -0.145,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Secondary tool destination row.
class _DestinationTile extends StatelessWidget {
  const _DestinationTile({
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
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 10),
      child: _NavItem(icon: icon, label: label, active: selected, onTap: onTap),
    );
  }
}

/// Command-palette stand-in: filters screens and settings sections.
class _SearchDialog extends StatefulWidget {
  const _SearchDialog({
    required this.onPickScreen,
    required this.onPickSection,
  });

  final ValueChanged<int> onPickScreen;
  final ValueChanged<String> onPickSection;

  @override
  State<_SearchDialog> createState() => _SearchDialogState();
}

class _SearchDialogState extends State<_SearchDialog> {
  final _controller = TextEditingController();
  String _query = '';

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final query = _query.trim().toLowerCase();
    final screens = [
      for (final (index, label, icon) in _searchDestinations)
        (label, icon, () => widget.onPickScreen(index)),
      ('Automations', Icons.terminal, () => widget.onPickScreen(3)),
      ('Customize', Icons.dashboard_outlined, () => widget.onPickScreen(4)),
    ].where((entry) => entry.$1.toLowerCase().contains(query)).toList();
    final sections = [
      for (final item in settingsNavItems)
        (item.label, item.icon, () => widget.onPickSection(item.id)),
    ].where((entry) => entry.$1.toLowerCase().contains(query)).toList();

    return AlertDialog(
      backgroundColor: PlumeColors.of(context).panel,
      title: const Text('Search', style: TextStyle(fontSize: 14)),
      content: SizedBox(
        width: 320,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: _controller,
              autofocus: true,
              onChanged: (value) => setState(() => _query = value),
              decoration: const InputDecoration(hintText: 'Search settings'),
            ),
            const SizedBox(height: 8),
            if (screens.isEmpty && sections.isEmpty)
              Padding(
                padding: EdgeInsets.symmetric(vertical: 12),
                child: Text(
                  'No matches',
                  style: TextStyle(
                    color: PlumeColors.of(context).subtle,
                    fontSize: 11.5,
                  ),
                ),
              )
            else
              ConstrainedBox(
                constraints: const BoxConstraints(maxHeight: 300),
                child: ListView(
                  shrinkWrap: true,
                  children: [
                    for (final (label, icon, pick) in screens)
                      ListTile(
                        dense: true,
                        leading: Icon(icon, size: 16),
                        title: Text(
                          label,
                          style: const TextStyle(fontSize: 12.5),
                        ),
                        onTap: pick,
                      ),
                    for (final (label, icon, pick) in sections)
                      ListTile(
                        dense: true,
                        leading: Icon(icon, size: 16),
                        title: Text(
                          label,
                          style: const TextStyle(fontSize: 12.5),
                        ),
                        onTap: pick,
                      ),
                  ],
                ),
              ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Close'),
        ),
      ],
    );
  }
}
