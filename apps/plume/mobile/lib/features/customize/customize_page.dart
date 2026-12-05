import 'package:flutter/material.dart';

import '../../app/app_theme.dart';

class CustomizePage extends StatelessWidget {
  const CustomizePage({
    required this.accent,
    required this.onAccentChanged,
    super.key,
  });

  final Color accent;
  final ValueChanged<Color> onAccentChanged;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(18),
      children: [
        Text('Customize', style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 6),
        Text(
          'Choose an accent color for the workspace.',
          style: TextStyle(
            color: PlumeColors.of(context).muted,
            fontSize: 12.5,
            height: 1.6,
            letterSpacing: -0.125,
          ),
        ),
        const SizedBox(height: 18),
        // `.color-presets` — same list as `ACCENT_PRESETS` in Settings.tsx.
        Wrap(
          spacing: 10,
          runSpacing: 10,
          children: [
            for (final color in accentChoices)
              _AccentSwatch(
                color: color,
                selected: accent.toARGB32() == color.toARGB32(),
                onTap: () => onAccentChanged(color),
              ),
          ],
        ),
      ],
    );
  }
}

/// `.color-swatch` — 32px circle, active ring in `--text`.
class _AccentSwatch extends StatelessWidget {
  const _AccentSwatch({
    required this.color,
    required this.selected,
    required this.onTap,
  });

  final Color color;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message:
          '#${color.toARGB32().toRadixString(16).padLeft(8, '0').substring(2).toUpperCase()}',
      child: InkWell(
        onTap: onTap,
        customBorder: const CircleBorder(),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 120),
          width: 34,
          height: 34,
          decoration: BoxDecoration(
            color: color,
            shape: BoxShape.circle,
            border: Border.all(
              color: selected
                  ? PlumeColors.of(context).text
                  : Colors.transparent,
              width: 2,
            ),
            boxShadow: selected
                ? [
                    BoxShadow(
                      color: PlumeColors.of(context).canvas,
                      blurRadius: 0,
                      spreadRadius: 2,
                    ),
                  ]
                : null,
          ),
          child: selected
              ? Icon(
                  Icons.check,
                  size: 16,
                  color: PlumeTheme.accentForeground(color),
                )
              : null,
        ),
      ),
    );
  }
}

/// `ACCENT_PRESETS` from `frontend/src/Settings.tsx`.
const accentChoices = <Color>[
  Color(0xFFD97757), // #d97757
  Color(0xFFC56345), // #c56345
  Color(0xFF7C8CFF), // #7c8cff
  Color(0xFF0078D4), // #0078d4
  Color(0xFF0EA5E9), // #0ea5e9
  Color(0xFF10B981), // #10b981
  Color(0xFF22C55E), // #22c55e
  Color(0xFFEAB308), // #eab308
  Color(0xFFF59E0B), // #f59e0b
  Color(0xFFEF4444), // #ef4444
  Color(0xFFEC4899), // #ec4899
  Color(0xFF8B5CF6), // #8b5cf6
];
