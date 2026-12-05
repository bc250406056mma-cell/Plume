import 'package:flutter/material.dart';

import '../../app/app_theme.dart';

class FeatureError extends StatelessWidget {
  const FeatureError({required this.message, required this.onRetry, super.key});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        leading: Icon(
          Icons.error_outline,
          color: PlumeColors.of(context).danger,
        ),
        title: Text(message),
        trailing: IconButton(
          tooltip: 'Retry',
          onPressed: onRetry,
          icon: const Icon(Icons.refresh),
        ),
      ),
    );
  }
}
