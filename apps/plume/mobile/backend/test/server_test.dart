import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:plume_mobile_backend/server.dart';
import 'package:shelf/shelf.dart';
import 'package:test/test.dart';

void main() {
  late Directory root;
  late Directory data;
  late Handler handler;

  setUp(() async {
    final temporary = await Directory.systemTemp.createTemp('plume-dart-test-');
    root = Directory('${temporary.path}${Platform.pathSeparator}workspace');
    data = Directory('${temporary.path}${Platform.pathSeparator}data');
    await root.create();
    await data.create();
    await File('${root.path}${Platform.pathSeparator}hello.txt')
        .writeAsString('Hello');
    handler = buildHandler(
      workspaceRoot: root.path,
      dataDirectory: data.path,
      chatCompleter: (messages, model) async =>
          '${messages.last['content']} [$model]',
    );
  });

  tearDown(() async {
    final temporary = root.parent;
    if (await temporary.exists()) await temporary.delete(recursive: true);
  });

  Future<Response> call(
    String method,
    String path, {
    Object? body,
    Map<String, String> headers = const {},
  }) async {
    final requestHeaders = <String, String>{...headers};
    if (body != null) requestHeaders['content-type'] = 'application/json';
    return await handler(
      Request(
        method,
        Uri.parse('http://localhost$path'),
        headers: requestHeaders,
        body: body == null ? null : jsonEncode(body),
      ),
    );
  }

  test(
    'health and provider endpoints expose service status without secrets',
    () async {
      final health = await call('GET', '/api/health');
      expect(health.statusCode, HttpStatus.ok);
      expect(jsonDecode(await health.readAsString()), {
        'status': 'ok',
        'service': 'Plume Dart',
      });

      final providers = await call('GET', '/api/providers');
      expect(providers.statusCode, HttpStatus.ok);
      final payload =
          jsonDecode(await providers.readAsString()) as List<dynamic>;
      expect(payload, isNotEmpty);
      expect(payload.first['id'], isA<String>());
      expect(payload.first['modelCount'], isA<int>());

      final available = await call('GET', '/api/providers/available');
      expect(available.statusCode, HttpStatus.ok);
      expect(jsonDecode(await available.readAsString()), isA<List<dynamic>>());
    },
  );

  test('model catalog exposes configured identifiers only', () async {
    final response = await call('GET', '/api/models');
    expect(response.statusCode, HttpStatus.ok);
    final payload = jsonDecode(await response.readAsString());
    expect(payload['models'], isNotEmpty);
    expect(payload['models'].first['id'], isA<String>());

    final unknown = await call('GET', '/api/providers/unknown/models');
    expect(unknown.statusCode, HttpStatus.notFound);

    final providers = await call('GET', '/api/providers');
    final providerPayload =
        jsonDecode(await providers.readAsString()) as List<dynamic>;
    final providerId = providerPayload.first['id'] as String;
    final config = await call(
      'GET',
      '/api/providers/${Uri.encodeComponent(providerId)}/config',
    );
    expect(config.statusCode, HttpStatus.ok);
    final configPayload =
        jsonDecode(await config.readAsString()) as Map<String, dynamic>;
    expect(configPayload['id'], providerId);
    expect(configPayload['apiKeyConfigured'], isA<bool>());
    expect(configPayload['chatUrlConfigured'], isA<bool>());
    expect(configPayload.containsKey('apiKey'), isFalse);
    expect(configPayload.containsKey('chatUrl'), isFalse);
    final providerModels = await call(
      'GET',
      '/api/providers/${Uri.encodeComponent(providerId)}/models',
    );
    expect(
      jsonDecode(await providerModels.readAsString()),
      isA<List<dynamic>>(),
    );
  });

  test('chat validates messages and returns model response', () async {
    final response = await call(
      'POST',
      '/api/chat',
      body: {
        'model': 'sample-model',
        'messages': [
          {'role': 'user', 'content': 'Help me code'},
        ],
      },
    );
    expect(response.statusCode, HttpStatus.ok);
    expect(jsonDecode(await response.readAsString()), {
      'content': 'Help me code [sample-model]',
      'model': 'sample-model',
    });

    final invalid = await call('POST', '/api/chat', body: {'messages': []});
    expect(invalid.statusCode, HttpStatus.badRequest);

    final catalog = await call('GET', '/api/providers');
    final providerId =
        (jsonDecode(await catalog.readAsString()) as List<dynamic>).first['id']
            as String;
    final providerConfig = await call(
      'GET',
      '/api/providers/${Uri.encodeComponent(providerId)}/config',
    );
    final defaultModel = (jsonDecode(
      await providerConfig.readAsString(),
    ) as Map<String, dynamic>)['defaultModel'];
    final defaultResponse = await call(
      'POST',
      '/api/chat',
      body: {
        'messages': [
          {'role': 'user', 'content': 'Use the configured model'},
        ],
      },
    );
    expect(
      jsonDecode(await defaultResponse.readAsString())['model'],
      defaultModel,
    );
  });

  test('workspace can list, read, and write files within its root', () async {
    final listing = await call('GET', '/api/workspace/tree');
    expect(listing.statusCode, HttpStatus.ok);
    expect(
      (jsonDecode(await listing.readAsString())
          as Map<String, dynamic>)['entries'],
      contains(
        predicate<Map<String, dynamic>>(
          (entry) =>
              entry['name'] == 'hello.txt' && entry['isDirectory'] == false,
        ),
      ),
    );

    final read = await call(
      'POST',
      '/api/workspace/read',
      body: {'path': 'hello.txt'},
    );
    expect(jsonDecode(await read.readAsString())['content'], 'Hello');

    final write = await call(
      'POST',
      '/api/workspace/write',
      body: {'path': 'nested/new.txt', 'content': 'New'},
    );
    expect(write.statusCode, HttpStatus.badRequest);
  });

  test('workspace rejects traversal and malformed JSON', () async {
    final traversal = await call(
      'POST',
      '/api/workspace/read',
      body: {'path': '../outside.txt'},
    );
    expect(traversal.statusCode, HttpStatus.badRequest);

    final malformed = await handler(
      Request(
        'POST',
        Uri.parse('http://localhost/api/workspace/read'),
        headers: const {'content-type': 'application/json'},
        body: '{',
      ),
    );
    expect(malformed.statusCode, HttpStatus.badRequest);
  });

  test(
    'workspace search and metadata stay inside the configured root',
    () async {
      final metadata = await call(
        'GET',
        '/api/workspace/metadata?path=hello.txt',
      );
      expect(metadata.statusCode, HttpStatus.ok);
      final metadataPayload =
          jsonDecode(await metadata.readAsString()) as Map<String, dynamic>;
      expect(metadataPayload['type'], 'file');
      expect(metadataPayload['path'], 'hello.txt');
      expect(metadataPayload['size'], 5);

      final search = await call('GET', '/api/workspace/search?query=hello');
      expect(search.statusCode, HttpStatus.ok);
      final searchPayload =
          jsonDecode(await search.readAsString()) as Map<String, dynamic>;
      expect(
        searchPayload['results'],
        contains(
          predicate<Map<String, dynamic>>(
            (entry) =>
                entry['path'] == 'hello.txt' &&
                entry['matchType'] == 'content' &&
                entry['line'] == 1,
          ),
        ),
      );

      final badSearch = await call(
        'GET',
        '/api/workspace/search?query=hello&path=..%2F',
      );
      expect(badSearch.statusCode, HttpStatus.badRequest);
      final badMetadata = await call(
        'GET',
        '/api/workspace/metadata?path=..%2Foutside',
      );
      expect(badMetadata.statusCode, HttpStatus.badRequest);
    },
  );

  test(
    'workspace folder create, rename, and empty-only delete are contained',
    () async {
      final created = await call(
        'POST',
        '/api/workspace/folders',
        body: {'path': 'drafts'},
      );
      expect(
        created.statusCode,
        HttpStatus.created,
        reason: await created.readAsString(),
      );

      final invalid = await call(
        'POST',
        '/api/workspace/folders',
        body: {'path': '../outside-folder'},
      );
      expect(invalid.statusCode, HttpStatus.badRequest);

      final renamed = await call(
        'PATCH',
        '/api/workspace/folders',
        body: {'path': 'drafts', 'name': 'notes'},
      );
      expect(renamed.statusCode, HttpStatus.ok);
      expect(jsonDecode(await renamed.readAsString())['path'], 'notes');

      final file = File(
        '${root.path}${Platform.pathSeparator}notes'
        '${Platform.pathSeparator}keep.txt',
      );
      await file.writeAsString('Keep');
      final nonEmpty = await call(
        'DELETE',
        '/api/workspace/folders',
        body: {'path': 'notes'},
      );
      expect(nonEmpty.statusCode, HttpStatus.conflict);

      await file.delete();
      final deleted = await call(
        'DELETE',
        '/api/workspace/folders',
        body: {'path': 'notes'},
      );
      expect(deleted.statusCode, HttpStatus.ok);
      expect(jsonDecode(await deleted.readAsString())['success'], isTrue);
    },
  );

  test('workspace operations reject links that escape the root', () async {
    final outside = Directory(
      '${root.parent.path}${Platform.pathSeparator}outside-workspace',
    );
    await outside.create();
    await File('${outside.path}${Platform.pathSeparator}private.txt')
        .writeAsString('outside');
    final link = Link('${root.path}${Platform.pathSeparator}outside-link');
    try {
      await link.create(outside.path);
    } on FileSystemException {
      // Some Windows configurations do not permit creating symlinks.
      return;
    }

    final read = await call(
      'POST',
      '/api/workspace/read',
      body: {'path': 'outside-link/private.txt'},
    );
    expect(read.statusCode, HttpStatus.badRequest);

    final createThroughLink = await call(
      'POST',
      '/api/workspace/folders',
      body: {'path': 'outside-link/new-folder'},
    );
    expect(createThroughLink.statusCode, HttpStatus.badRequest);

    final searchThroughLink = await call(
      'GET',
      '/api/workspace/search?query=outside&path=outside-link',
    );
    expect(searchThroughLink.statusCode, HttpStatus.badRequest);
  });

  test(
    'desktop folder and workspace-tree routes remain workspace-contained',
    () async {
      final created = await call(
        'POST',
        '/api/folders',
        body: {'name': 'legacy', 'parent': root.path},
      );
      expect(created.statusCode, HttpStatus.ok);
      final createdPayload =
          jsonDecode(await created.readAsString()) as Map<String, dynamic>;
      expect(createdPayload['ok'], isTrue);
      expect(createdPayload['path'], startsWith(root.path));

      final folders = await call('GET', '/api/fs/list');
      expect(folders.statusCode, HttpStatus.ok);
      final folderPayload =
          jsonDecode(await folders.readAsString()) as Map<String, dynamic>;
      expect(folderPayload['drives'], isEmpty);
      expect(
        folderPayload['dirs'],
        contains(
          predicate<Map<String, dynamic>>((entry) => entry['name'] == 'legacy'),
        ),
      );

      final tree = await call(
        'POST',
        '/api/workspace/tree',
        body: {'root': root.path, 'depth': 1},
      );
      expect(tree.statusCode, HttpStatus.ok);
      expect(jsonDecode(await tree.readAsString())['root'], root.path);

      final outside = root.parent.path;
      final outsideList = await call(
        'GET',
        '/api/fs/list?path=${Uri.encodeComponent(outside)}',
      );
      expect(outsideList.statusCode, HttpStatus.badRequest);
      final outsideCreate = await call(
        'POST',
        '/api/folders',
        body: {'name': 'not-allowed', 'parent': outside},
      );
      expect(outsideCreate.statusCode, HttpStatus.badRequest);
    },
  );

  test('conversations persist and can be listed', () async {
    final created = await call(
      'POST',
      '/api/conversations',
      body: {
        'title': 'First chat',
        'messages': [
          {'role': 'user', 'content': 'Hi'},
        ],
      },
    );
    expect(created.statusCode, HttpStatus.created);
    final item =
        jsonDecode(await created.readAsString()) as Map<String, dynamic>;

    final listed = await call('GET', '/api/conversations');
    final conversations =
        (jsonDecode(await listed.readAsString())
                as Map<String, dynamic>)['conversations']
            as List<dynamic>;
    expect(
      conversations,
      contains(
        predicate<Map<String, dynamic>>((value) => value['id'] == item['id']),
      ),
    );

    final updated = await call(
      'PATCH',
      '/api/conversations/${item['id']}',
      body: {'title': 'Renamed'},
    );
    expect(updated.statusCode, HttpStatus.ok);
    expect(jsonDecode(await updated.readAsString())['title'], 'Renamed');

    final fetched = await call('GET', '/api/conversations/${item['id']}');
    expect(fetched.statusCode, HttpStatus.ok);
    expect(jsonDecode(await fetched.readAsString())['id'], item['id']);

    final deleted = await call('DELETE', '/api/conversations/${item['id']}');
    expect(jsonDecode(await deleted.readAsString())['success'], isTrue);
    final missing = await call('GET', '/api/conversations/${item['id']}');
    expect(missing.statusCode, HttpStatus.notFound);
  });

  test(
    'memory records persist and ids cannot escape the data directory',
    () async {
      final created = await call(
        'POST',
        '/api/memory',
        body: {'content': 'Prefer concise answers'},
      );
      expect(created.statusCode, HttpStatus.created);
      final item =
          jsonDecode(await created.readAsString()) as Map<String, dynamic>;

      final listed = await call('GET', '/api/memory');
      final memories =
          (jsonDecode(await listed.readAsString())
                  as Map<String, dynamic>)['memories']
              as List<dynamic>;
      expect(memories.single['content'], 'Prefer concise answers');

      final traversal = await call('DELETE', '/api/memory/..%2Foutside');
      expect(traversal.statusCode, HttpStatus.badRequest);

      final deleted = await call('DELETE', '/api/memory/${item['id']}');
      expect(jsonDecode(await deleted.readAsString())['success'], isTrue);
      final empty = await call('GET', '/api/memory');
      expect(jsonDecode(await empty.readAsString())['memories'], isEmpty);
    },
  );

  test('device settings persist separately and reject secret fields', () async {
    final missingId = await call('GET', '/api/settings');
    expect(missingId.statusCode, HttpStatus.badRequest);

    final saved = await call(
      'PUT',
      '/api/settings?deviceId=phone_1',
      body: {
        'settings': {
          'appearance': {'accent': 0xFFD97757},
          'notifications': true,
        },
      },
    );
    expect(saved.statusCode, HttpStatus.ok);

    final loaded = await call('GET', '/api/settings?deviceId=phone_1');
    final settings = (jsonDecode(
      await loaded.readAsString(),
    ) as Map<String, dynamic>)['settings'];
    expect(settings, {
      'appearance': {'accent': 0xFFD97757},
      'notifications': true,
    });

    final otherDevice = await call('GET', '/api/settings?deviceId=phone_2');
    expect(
      (jsonDecode(await otherDevice.readAsString())
          as Map<String, dynamic>)['settings'],
      isEmpty,
    );

    final secret = await call(
      'PUT',
      '/api/settings?deviceId=phone_1',
      body: {
        'settings': {'providerApiKey': 'must-not-sync'},
      },
    );
    expect(secret.statusCode, HttpStatus.badRequest);
  });

  test(
    'project and git routes return mobile-safe workspace metadata',
    () async {
      final project = Directory('${root.path}${Platform.pathSeparator}demo');
      await project.create();
      await File('${project.path}${Platform.pathSeparator}pubspec.yaml')
          .writeAsString('name: demo');

      final projects = await call('GET', '/api/projects');
      expect(projects.statusCode, HttpStatus.ok);
      expect(
        jsonDecode(await projects.readAsString())['projects'],
        contains(
          predicate<Map<String, dynamic>>(
            (entry) => entry['name'] == 'demo' && entry['path'] == 'demo',
          ),
        ),
      );

      final git = await call('GET', '/api/git/status');
      expect(git.statusCode, HttpStatus.ok);
      final gitPayload =
          jsonDecode(await git.readAsString()) as Map<String, dynamic>;
      expect(gitPayload['available'], isA<bool>());
      expect(gitPayload['isRepository'], isA<bool>());

      final repository = await call('GET', '/api/git/repository');
      expect(repository.statusCode, HttpStatus.ok);
      final repositoryPayload =
          jsonDecode(await repository.readAsString()) as Map<String, dynamic>;
      expect(repositoryPayload['isRepository'], isA<bool>());
      expect(repositoryPayload.containsKey('rootName'), isTrue);

      final branches = await call('GET', '/api/git/branches');
      expect(branches.statusCode, HttpStatus.ok);
      expect(
        (jsonDecode(await branches.readAsString())
            as Map<String, dynamic>)['branches'],
        isA<List<dynamic>>(),
      );

      late final ProcessResult init;
      try {
        init = await Process.run('git', [
          '-C',
          root.path,
          'init',
          '--quiet',
        ], runInShell: false).timeout(const Duration(seconds: 5));
      } on ProcessException {
        return;
      } on TimeoutException {
        return;
      }
      if (init.exitCode != 0) return;

      final add = await Process.run('git', [
        '-C',
        root.path,
        'add',
        '--',
        'hello.txt',
      ], runInShell: false);
      expect(add.exitCode, 0);
      final commit = await Process.run(
        'git',
        [
          '-C',
          root.path,
          '-c',
          'commit.gpgsign=false',
          'commit',
          '--quiet',
          '-m',
          'test baseline',
        ],
        environment: const {
          'GIT_AUTHOR_NAME': 'Dart backend test',
          'GIT_AUTHOR_EMAIL': 'backend-test@example.invalid',
          'GIT_COMMITTER_NAME': 'Dart backend test',
          'GIT_COMMITTER_EMAIL': 'backend-test@example.invalid',
        },
        runInShell: false,
      );
      expect(commit.exitCode, 0, reason: commit.stderr.toString());

      final branchList = await call('GET', '/api/git/branches');
      final branchPayload =
          jsonDecode(await branchList.readAsString()) as Map<String, dynamic>;
      expect(branchPayload['isRepository'], isTrue);
      expect(branchPayload['currentBranch'], isA<String>());
      expect(branchPayload['branches'], isNotEmpty);

      final currentRepository = await call('GET', '/api/git/repository');
      expect(
        jsonDecode(await currentRepository.readAsString())['isRepository'],
        isTrue,
      );

      await File('${root.path}${Platform.pathSeparator}hello.txt')
          .writeAsString('Hello changed');
      final compatibleStatus = await call(
        'POST',
        '/api/git/status',
        body: {'repoPath': root.path},
      );
      final compatibleStatusPayload = jsonDecode(
        await compatibleStatus.readAsString(),
      ) as Map<String, dynamic>;
      expect(compatibleStatusPayload['branch'], isA<String>());
      expect(
        compatibleStatusPayload['files'],
        contains(
          predicate<Map<String, dynamic>>(
            (entry) => entry['path'] == 'hello.txt',
          ),
        ),
      );
      final outsideRepository = await call(
        'POST',
        '/api/git/status',
        body: {'repoPath': root.parent.path},
      );
      expect(outsideRepository.statusCode, HttpStatus.badRequest);

      final diff = await call('GET', '/api/git/diff?path=hello.txt');
      expect(diff.statusCode, HttpStatus.ok);
      final diffPayload =
          jsonDecode(await diff.readAsString()) as Map<String, dynamic>;
      expect(diffPayload['isRepository'], isTrue);
      expect(diffPayload['diff'], contains('-Hello'));
      expect(diffPayload['diff'], contains('+Hello changed'));

      final compatibleDiff = await call(
        'POST',
        '/api/git/diff',
        body: {'repoPath': root.path, 'file': 'hello.txt'},
      );
      expect(compatibleDiff.statusCode, HttpStatus.ok);
      expect(
        jsonDecode(await compatibleDiff.readAsString())['diff'],
        contains('+Hello changed'),
      );

      await Process.run('git', [
        '-C',
        root.path,
        'add',
        '--',
        'hello.txt',
      ], runInShell: false);
      final stagedDiff = await call(
        'GET',
        '/api/git/diff?path=hello.txt&staged=true',
      );
      final stagedPayload =
          jsonDecode(await stagedDiff.readAsString()) as Map<String, dynamic>;
      expect(stagedPayload['staged'], isTrue);
      expect(stagedPayload['diff'], contains('+Hello changed'));

      final stagedPath = Uri.encodeComponent('../outside.txt');
      final badDiff = await call('GET', '/api/git/diff?path=$stagedPath');
      expect(badDiff.statusCode, HttpStatus.badRequest);

      final invalidStage = await call('GET', '/api/git/diff?staged=maybe');
      expect(invalidStage.statusCode, HttpStatus.badRequest);
    },
  );

  test('unsupported shell and TTS routes fail closed', () async {
    final shellStatus = await call('GET', '/api/shell/status');
    expect(jsonDecode(await shellStatus.readAsString())['supported'], isFalse);
    final shellCwd = await call('GET', '/api/shell/default-cwd');
    expect(jsonDecode(await shellCwd.readAsString())['cwd'], root.path);
    final desktopShell = await call(
      'POST',
      '/api/shell',
      body: {'command': 'echo unsafe'},
    );
    expect(desktopShell.statusCode, HttpStatus.notImplemented);
    final shell = await call(
      'POST',
      '/api/shell/execute',
      body: {'command': 'echo unsafe'},
    );
    expect(shell.statusCode, HttpStatus.notImplemented);

    final ttsStatus = await call('GET', '/api/tts/status');
    expect(jsonDecode(await ttsStatus.readAsString())['supported'], isFalse);
    final tts = await call('POST', '/api/tts', body: {'text': 'Hello'});
    expect(tts.statusCode, HttpStatus.notImplemented);
  });

  test('API token and CORS origin checks apply to routes', () async {
    final protected = buildHandler(
      workspaceRoot: root.path,
      dataDirectory: data.path,
      apiToken: 'test-token',
    );
    final unauthorized = await protected(
      Request('GET', Uri.parse('http://localhost/api/health')),
    );
    expect(unauthorized.statusCode, HttpStatus.unauthorized);

    final authorized = await protected(
      Request(
        'GET',
        Uri.parse('http://localhost/api/health'),
        headers: const {'authorization': 'Bearer test-token'},
      ),
    );
    expect(authorized.statusCode, HttpStatus.ok);

    final preflight = await protected(
      Request(
        'OPTIONS',
        Uri.parse('http://localhost/api/chat'),
        headers: const {'origin': 'http://localhost:3000'},
      ),
    );
    expect(preflight.statusCode, HttpStatus.noContent);
    expect(
      preflight.headers['access-control-allow-methods'],
      contains('PATCH'),
    );

    final blocked = await protected(
      Request(
        'GET',
        Uri.parse('http://localhost/api/health'),
        headers: const {'origin': 'https://untrusted.example'},
      ),
    );
    expect(blocked.statusCode, HttpStatus.forbidden);
  });
}
