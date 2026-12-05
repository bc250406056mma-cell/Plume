import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:plume_mobile/app/app_theme.dart';
import 'package:plume_mobile/core/api_service.dart';
import 'package:plume_mobile/features/settings/model_settings_page.dart';

const _secureStorageChannel = MethodChannel(
  'plugins.it_nomads.com/flutter_secure_storage',
);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  final messenger =
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;

  setUp(() {
    messenger.setMockMethodCallHandler(
      _secureStorageChannel,
      (_) async => null,
    );
  });

  tearDown(() {
    messenger.setMockMethodCallHandler(_secureStorageChannel, null);
  });

  testWidgets(
    'uses built-in providers and masked key fields without URL input',
    (tester) async {
      tester.view.physicalSize = const Size(390, 1600);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final api = ApiService(
        client: MockClient(
          (_) async => http.Response(jsonEncode({'service': 'Plume'}), 200),
        ),
      )..baseUrl = 'http://localhost:8080';
      addTearDown(api.close);

      await tester.pumpWidget(
        MaterialApp(
          theme: PlumeTheme.light(const Color(0xFFD97757)),
          home: Scaffold(
            body: ModelConnectionSettingsPage(
              api: api,
              keyStore: ProviderKeyStore(),
              providerId: aiProviders.first.id,
              model: aiProviders.first.models.first,
              accent: const Color(0xFFD97757),
              onAiChoiceChanged: (_, _) {},
              onAccentChanged: (_) {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Backend endpoint'), findsOneWidget);
      expect(find.text('Backend URL'), findsNothing);
      expect(find.text('Save and connect'), findsNothing);
      expect(find.byType(ExpansionTile), findsNWidgets(aiProviders.length));
      expect(find.byType(TextField), findsOneWidget);
      expect(
        tester.widget<TextField>(find.byType(TextField)).obscureText,
        isTrue,
      );

      await tester.tap(find.byType(ExpansionTile).first);
      await tester.pumpAndSettle();
      expect(find.byType(TextField), findsNWidgets(2));
      expect(
        tester
            .widgetList<TextField>(find.byType(TextField))
            .every((field) => field.obscureText),
        isTrue,
      );
    },
  );
}
