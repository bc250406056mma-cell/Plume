import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:plume_mobile/core/api_service.dart';

void main() {
  test('memory methods use the mobile backend CRUD routes', () async {
    final requests = <http.Request>[];
    final api = ApiService(
      client: MockClient((request) async {
        requests.add(request);
        if (request.method == 'GET') {
          return http.Response(
            jsonEncode({
              'memories': [
                {
                  'id': 'memory-1',
                  'content': 'Use concise answers',
                  'type': 'preference',
                  'createdAt': '2026-01-02T03:04:05Z',
                },
              ],
            }),
            200,
          );
        }
        if (request.method == 'POST') {
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          return http.Response(
            jsonEncode({
              'id': 'memory-2',
              'content': body['content'],
              'type': body['type'],
              'createdAt': '2026-01-03T03:04:05Z',
            }),
            201,
          );
        }
        return http.Response('{"success":true}', 200);
      }),
    )..baseUrl = 'http://localhost:8080';
    addTearDown(api.close);

    final listed = await api.getMemories();
    expect(listed.single.content, 'Use concise answers');
    expect(listed.single.type, 'preference');

    final created = await api.addMemory('Use dark theme', type: 'fact');
    expect(created.id, 'memory-2');
    expect(created.type, 'fact');

    await api.deleteMemory('memory-2');
    expect(requests.map((request) => request.method), [
      'GET',
      'POST',
      'DELETE',
    ]);
    expect(requests.last.url.path, '/api/memory/memory-2');
  });

  test('settings sync scopes preferences to a device identifier', () async {
    final api = ApiService(
      client: MockClient((request) async {
        expect(request.url.queryParameters['deviceId'], 'phone_1');
        expect(request.method, 'PUT');
        expect(jsonDecode(request.body), {
          'settings': {'appearance.accent': 0xFFD97757},
        });
        return http.Response('{"success":true}', 200);
      }),
    )..baseUrl = 'http://localhost:8080';
    addTearDown(api.close);

    await api.saveSettings('phone_1', {'appearance.accent': 0xFFD97757});
  });
}
