import 'package:flutter/material.dart';

import '../../app/app_theme.dart';

class AutomationsPage extends StatelessWidget {
  const AutomationsPage({required this.onRun, super.key});

  final ValueChanged<String> onRun;

  static const _presets = [
    _AutomationPreset(
      title: 'Explain this project',
      description: 'Get an overview of the current codebase.',
      prompt: 'Explain the structure and purpose of this project.',
      icon: Icons.schema_outlined,
    ),
    _AutomationPreset(
      title: 'Review recent changes',
      description: 'Look for risks and issues in the current changes.',
      prompt: 'Review the current project changes and identify potential bugs.',
      icon: Icons.rate_review_outlined,
    ),
    _AutomationPreset(
      title: 'Write a test plan',
      description: 'Create a focused testing checklist for this project.',
      prompt: 'Create a concise test plan for the current project.',
      icon: Icons.checklist_outlined,
    ),
  ];

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text('Automations', style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 6),
        Text(
          'Run a saved workflow in chat.',
          style: TextStyle(
            color: PlumeColors.of(context).muted,
            fontSize: 12.5,
            height: 1.6,
            letterSpacing: -0.125,
          ),
        ),
        const SizedBox(height: 14),
        for (final preset in _presets) ...[
          Card(
            child: ListTile(
              leading: Icon(preset.icon),
              title: Text(preset.title),
              subtitle: Text(preset.description),
              trailing: const Icon(Icons.arrow_forward),
              onTap: () => onRun(preset.prompt),
            ),
          ),
          const SizedBox(height: 8),
        ],
      ],
    );
  }
}

class _AutomationPreset {
  const _AutomationPreset({
    required this.title,
    required this.description,
    required this.prompt,
    required this.icon,
  });

  final String title;
  final String description;
  final String prompt;
  final IconData icon;
}
