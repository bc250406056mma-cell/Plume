// Temporary harness — renders the launcher icon PNGs straight into
// `android/app/src/main/res` using the exact PlumeFeatherLogo painter.
// Run with `--update-goldens`.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:plume_mobile/app/app_theme.dart';
import 'package:plume_mobile/app/plume_logo.dart';

void main() {
  // Density buckets: mdpi 48, hdpi 72, xhdpi 96, xxhdpi 144, xxxhdpi 192.
  const buckets = <String, double>{
    'mdpi': 48,
    'hdpi': 72,
    'xhdpi': 96,
    'xxhdpi': 144,
    'xxxhdpi': 192,
  };

  for (final entry in buckets.entries) {
    testWidgets('ic_launcher ${entry.key}', (tester) async {
      final px = entry.value;
      tester.view.physicalSize = Size(px, px);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        MaterialApp(
          theme: PlumeTheme.dark(const Color(0xFFD97757)),
          home: ColoredBox(
            color: const Color(0xFF151618),
            child: Center(
              child: SizedBox(
                width: px * 0.56,
                height: px * 0.56,
                child: const PlumeFeatherLogo(
                  size: 999, // painter scales to the SizedBox
                  color: Color(0xFFD97757),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pump();

      await expectLater(
        find.byType(ColoredBox).last,
        matchesGoldenFile(
          '../android/app/src/main/res/mipmap-${entry.key}/ic_launcher.png',
        ),
      );
    });
  }
}
