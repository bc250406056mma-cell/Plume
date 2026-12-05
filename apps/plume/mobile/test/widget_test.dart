import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:plume_mobile/app/app_theme.dart';
import 'package:plume_mobile/features/chat/chat_page.dart';
import 'package:plume_mobile/features/settings/settings_page.dart';
import 'package:plume_mobile/features/shell/side_nav.dart';

void main() {
  test('Plume theme matches frontend typography tokens', () {
    final theme = PlumeTheme.dark(const Color(0xFFD97757));

    expect(theme.textTheme.bodyMedium?.fontFamily, 'Inter');
    expect(theme.textTheme.bodyMedium?.fontFamilyFallback, [
      'Segoe UI',
      'Roboto',
      'Helvetica',
      'Arial',
    ]);
    expect(theme.textTheme.bodyMedium?.fontSize, 12.5);
    expect(theme.textTheme.bodyMedium?.height, 1.55);
    expect(theme.textTheme.bodyMedium?.letterSpacing, -0.125);
  });

  testWidgets('chat landing page shows Plume greeting and composer', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData.dark(),
        home: Scaffold(
          body: ChatPage(
            messages: const [],
            isBusy: false,
            error: null,
            onSend: (_) {},
          ),
        ),
      ),
    );

    expect(find.text('Ask Plume Code...'), findsOneWidget);
    expect(find.text('What are we building?'), findsOneWidget);
    expect(find.textContaining('Using '), findsOneWidget);
    expect(find.text('Explain some code'), findsNothing);
  });

  testWidgets('chat composer submits typed prompt', (tester) async {
    String? sent;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData.dark(),
        home: Scaffold(
          body: ChatPage(
            messages: const [],
            isBusy: false,
            error: null,
            onSend: (value) => sent = value,
          ),
        ),
      ),
    );

    await tester.enterText(find.byType(TextField), 'Explain this code');
    await tester.pump();
    await tester.tap(find.byIcon(Icons.arrow_upward));
    await tester.pump();

    expect(sent, 'Explain this code');
  });

  testWidgets('settings displays General sections on a phone layout', (
    tester,
  ) async {
    var selectedThemeMode = ThemeMode.light;
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData.dark(),
        home: Scaffold(
          body: SettingsWorkspacePage(
            modelsPage: const SizedBox.shrink(),
            accent: const Color(0xFFD97757),
            onAccentChanged: _ignoreColor,
            themeMode: ThemeMode.light,
            onThemeModeChanged: (mode) => selectedThemeMode = mode,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Phone settings open on the menu screen (no drop-up sheet).
    expect(find.text('General'), findsOneWidget);
    expect(find.text('Models'), findsOneWidget);
    expect(find.text('ACCOUNT'), findsNothing);
    await tester.tap(find.text('System'));
    expect(selectedThemeMode, ThemeMode.system);
    await tester.tap(find.text('General'));
    await tester.pumpAndSettle();

    expect(find.text('ACCOUNT'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Tips'),
      120,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.byType(Switch).first);
    await tester.pumpAndSettle();
    expect(
      (await SharedPreferences.getInstance()).getBool('settings.tips'),
      isFalse,
    );

    await tester.scrollUntilVisible(
      find.text('System Notifications'),
      240,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('System Notifications'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Reset local settings'),
      240,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Reset local settings'), findsOneWidget);
  });

  testWidgets('phone settings navigation opens the selected category', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData.dark(),
        home: Scaffold(
          body: SettingsWorkspacePage(
            modelsPage: const SizedBox.shrink(),
            accent: const Color(0xFFD97757),
            onAccentChanged: _ignoreColor,
            themeMode: ThemeMode.light,
            onThemeModeChanged: _ignoreThemeMode,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Menu screen → pick a category → content with a back arrow.
    await tester.tap(find.text('Profile'));
    await tester.pumpAndSettle();
    expect(find.text('Display name'), findsOneWidget);

    await tester.tap(find.byTooltip('Back to settings menu'));
    await tester.pumpAndSettle();
    expect(find.text('Display name'), findsNothing);

    await tester.drag(find.byType(Scrollable).first, const Offset(0, -700));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Worktrees'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Worktrees'));
    await tester.pumpAndSettle();
    final visibleTexts = tester
        .widgetList<Text>(find.byType(Text))
        .map((text) => text.data)
        .whereType<String>()
        .toList();
    expect(
      find.text('Worktree root'),
      findsOneWidget,
      reason: visibleTexts.join(' | '),
    );
    expect(find.textContaining('Worktree creation'), findsOneWidget);
  });

  testWidgets('side nav shows Recents and pinned actions', (tester) async {
    var selectedTab = -1;
    var createdChat = false;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData.dark(),
        home: Scaffold(
          drawer: Drawer(
            child: SafeArea(
              child: SideNav(
                accent: const Color(0xFFD97757),
                currentTab: 0,
                history: const [],
                onSelectTab: (index) => selectedTab = index,
                onNewChat: () => createdChat = true,
                onOpenSection: (_) {},
                onSelectHistory: (_) {},
              ),
            ),
          ),
          body: Builder(
            builder: (context) => TextButton(
              onPressed: () => Scaffold.of(context).openDrawer(),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();

    expect(find.text('Plume Code'), findsOneWidget);
    expect(find.text('Recents'), findsOneWidget);
    expect(find.text('More'), findsOneWidget);
    expect(find.text('Guest'), findsNothing);
    expect(find.byTooltip('Settings'), findsOneWidget);
    expect(find.byTooltip('New chat'), findsOneWidget);

    await tester.tap(find.byTooltip('Settings'));
    await tester.pumpAndSettle();
    expect(selectedTab, 7);

    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('New chat'));
    await tester.pumpAndSettle();
    expect(createdChat, isTrue);
  });
}

void _ignoreColor(Color _) {}

void _ignoreThemeMode(ThemeMode _) {}
