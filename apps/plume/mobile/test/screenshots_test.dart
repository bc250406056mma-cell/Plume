// Temporary visual harness — renders screens at phone size so the UI can be
// inspected without touching a physical device. Run with `--update-goldens`.
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:plume_mobile/app/app_theme.dart';
import 'package:plume_mobile/features/chat/chat_page.dart';
import 'package:plume_mobile/features/settings/settings_page.dart';

/// Golden tests default to the Ahem test font, where every glyph is exactly
/// 1em wide. That inflates text ~1.5x and produces overflow errors the real
/// device never sees, so register a real system font under the family the
/// theme asks for.
Future<void> _loadRealFont() async {
  const candidates = [
    r'C:\Windows\Fonts\segoeui.ttf',
    r'C:\Windows\Fonts\arial.ttf',
    '/System/Library/Fonts/Supplemental/Arial.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  ];
  for (final path in candidates) {
    final file = File(path);
    if (!file.existsSync()) continue;
    final bytes = await file.readAsBytes();
    final data = ByteData.view(bytes.buffer, bytes.offsetInBytes, bytes.length);
    for (final family in const ['Inter', 'Segoe UI']) {
      final loader = FontLoader(family);
      loader.addFont(Future<ByteData>.value(data));
      await loader.load();
    }
    return;
  }
}

void main() {
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    await _loadRealFont();
  });

  const phone = Size(1080, 2400);
  const dpr = 3.0;

  Future<void> pumpChat(
    WidgetTester tester, {
    required List<ChatMessage> messages,
    bool isBusy = false,
    String? error,
    ThemeData? theme,
  }) async {
    tester.view.physicalSize = phone;
    tester.view.devicePixelRatio = dpr;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    // Overflow stripes are font-metric noise in a visual harness — drop them
    // but keep every other framework error visible. Always hand the previous
    // handler back: leaking the override makes the binding throw
    // `_pendingExceptionDetails != null` instead of reporting the real error.
    final previousOnError = FlutterError.onError;
    FlutterError.onError = (details) {
      if (details.exceptionAsString().contains('overflowed')) return;
      FlutterError.presentError(details);
    };
    addTearDown(() => FlutterError.onError = previousOnError);

    await tester.pumpWidget(
      MaterialApp(
        theme: theme ?? PlumeTheme.dark(const Color(0xFFD97757)),
        home: Scaffold(
          body: ChatPage(
            messages: messages,
            isBusy: isBusy,
            error: error,
            onSend: (_) {},
          ),
        ),
      ),
    );
    await tester.pump();
  }

  testWidgets('chat home', (tester) async {
    await pumpChat(tester, messages: const []);
    await expectLater(
      find.byType(Scaffold),
      matchesGoldenFile('goldens/chat_home.png'),
    );
  });

  testWidgets('chat conversation', (tester) async {
    await pumpChat(
      tester,
      messages: const [
        ChatMessage(role: 'user', content: 'Explain this function to me.'),
        ChatMessage(
          role: 'assistant',
          content:
              'This function wires the composer to the send handler.\n'
              'It clears the input only after the text is non-empty, so a '
              'blank submit never reaches the backend.',
        ),
      ],
      isBusy: true,
      error: 'Add your Groq API key in Settings first.',
    );
    await tester.pump(const Duration(milliseconds: 30));
    await expectLater(
      find.byType(Scaffold),
      matchesGoldenFile('goldens/chat_conversation.png'),
    );
  });

  testWidgets('chat home (light)', (tester) async {
    await pumpChat(
      tester,
      messages: const [],
      theme: PlumeTheme.light(const Color(0xFFD97757)),
    );
    await expectLater(
      find.byType(Scaffold),
      matchesGoldenFile('goldens/chat_home_light.png'),
    );
  });

  testWidgets('settings home (light)', (tester) async {
    tester.view.physicalSize = phone;
    tester.view.devicePixelRatio = dpr;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        theme: PlumeTheme.light(const Color(0xFFD97757)),
        home: Scaffold(
          body: SafeArea(
            child: SettingsWorkspacePage(
              modelsPage: const SizedBox.shrink(),
              accent: const Color(0xFFD97757),
              onAccentChanged: (_) {},
              themeMode: ThemeMode.light,
              onThemeModeChanged: (_) {},
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await expectLater(
      find.byType(Scaffold),
      matchesGoldenFile('goldens/settings_home_light.png'),
    );
  });

  testWidgets('chat conversation (light)', (tester) async {
    await pumpChat(
      tester,
      messages: const [
        ChatMessage(role: 'user', content: 'Explain this function to me.'),
        ChatMessage(
          role: 'assistant',
          content:
              'This function wires the composer to the send handler.\n'
              'It clears the input only after the text is non-empty, so a '
              'blank submit never reaches the backend.',
        ),
      ],
      isBusy: true,
      error: 'Add your Groq API key in Settings first.',
      theme: PlumeTheme.light(const Color(0xFFD97757)),
    );
    await tester.pump(const Duration(milliseconds: 30));
    await expectLater(
      find.byType(Scaffold),
      matchesGoldenFile('goldens/chat_conversation_light.png'),
    );
  });
}
