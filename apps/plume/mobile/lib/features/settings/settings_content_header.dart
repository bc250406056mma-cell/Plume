import 'package:flutter/material.dart';

import '../../app/app_theme.dart';

class SettingsContentHeader extends StatelessWidget {
  const SettingsContentHeader({
    required this.title,
    required this.description,
    super.key,
  });

  final String title;
  final String description;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(22, 18, 22, 16),
      decoration: BoxDecoration(
        border: Border(
          bottom: BorderSide(color: PlumeColors.of(context).outline),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.w500,
              height: 1.3,
              letterSpacing: -0.4,
              color: PlumeColors.of(context).text,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            description,
            style: TextStyle(
              color: PlumeColors.of(context).muted,
              fontSize: 12.5,
              height: 1.5,
              letterSpacing: -0.125,
            ),
          ),
        ],
      ),
    );
  }
}
