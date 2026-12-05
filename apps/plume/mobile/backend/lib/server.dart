import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:http/http.dart' as http;
import 'package:path/path.dart' as p;
import 'package:shelf/shelf.dart';
import 'package:shelf_router/shelf_router.dart';

typedef ChatCompleter = Future<String> Function(
  List<Map<String, String>> messages,
  String model,
  String providerId,
);

class _BackendAiProvider {
  const _BackendAiProvider({
    required this.id,
    required this.name,
    required this.apiKeyEnvironment,
    required this.endpoint,
    required this.models,
    this.gemini = false,
  });

  final String id;
  final String name;
  final String apiKeyEnvironment;
  final String endpoint;
  final List<String> models;
  final bool gemini;

  String? get apiKey => Platform.environment[apiKeyEnvironment];

  bool get configured => apiKey?.trim().isNotEmpty == true;
}

const _backendAiProviders = <_BackendAiProvider>[
  _BackendAiProvider(
    id: 'groq',
    name: 'Groq',
    apiKeyEnvironment: 'GROQ_API_KEY',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    models: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'],
  ),
  _BackendAiProvider(
    id: 'gemini',
    name: 'Google Gemini',
    apiKeyEnvironment: 'GEMINI_API_KEY',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
    models: [
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-flash-latest',
      'gemini-pro-latest',
      'gemini-flash-lite-latest',
      'gemma-4-31b-it',
    ],
    gemini: true,
  ),
  _BackendAiProvider(
    id: 'openrouter',
    name: 'OpenRouter',
    apiKeyEnvironment: 'OPENROUTER_API_KEY',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    models: [
      'openrouter/free',
      'nvidia/nemotron-3.5-lightning:free',
      'google/gemma-4-31b-it:free',
      'qwen/qwen3.8-27b:free',
      'cohere/north-mini-code:free',
      'poolside/laguna-s-2.1:free',
      'venice/olafangensan-glm-4.7-flash-heretic',
    ],
  ),
  _BackendAiProvider(
    id: 'ollama-cloud',
    name: 'Ollama Cloud',
    apiKeyEnvironment: 'OLLAMA_API_KEY',
    endpoint: 'https://ollama.com/v1/chat/completions',
    models: [
      'gpt-oss:120b',
      'nemotron-3-nano:30b',
      'gpt-oss:20b',
      'gemma4:31b',
      'nemotron-3-super',
      'nemotron-3-ultra',
    ],
  ),
  _BackendAiProvider(
    id: 'opencode',
    name: 'OpenCode Zen',
    apiKeyEnvironment: 'OPENCODE_API_KEY',
    endpoint: 'https://opencode.ai/zen/v1/chat/completions',
    models: [
      'big-pickle',
      'nemotron-3-ultra-free',
      'nemotron-3.5-lightning-free',
      'ling-3.0-flash-fin-free',
      'mimo-v2.5-free',
    ],
  ),
];

Handler buildHandler({
  String? workspaceRoot,
  String? dataDirectory,
  String? apiToken,
  ChatCompleter? chatCompleter,
}) {
  final root = _canonicalDirectory(
    workspaceRoot ??
        Platform.environment['PLUME_WORKSPACE_ROOT'] ??
        Directory.current.path,
  );
  final dataPath = p.normalize(
    p.absolute(
      dataDirectory ??
          Platform.environment['PLUME_DATA_DIR'] ??
          p.join(Directory.current.path, '.plume-dart'),
    ),
  );
  final completer = chatCompleter ?? _completeChat;
  final router = Router()
    ..get(
      '/',
      (_) => _json({
        'name': 'Plume Dart Backend',
        'version': '0.1.0',
        'endpoints': [
          '/api/health',
          '/api/providers',
          '/api/providers/available',
          '/api/models',
          '/api/chat',
          '/api/conversations',
          '/api/memory',
          '/api/settings',
          '/api/workspace/tree',
          '/api/workspace/search',
          '/api/workspace/metadata',
          '/api/workspace/folders',
          '/api/projects',
          '/api/git/status',
          '/api/git/repository',
          '/api/git/branches',
          '/api/git/diff',
          '/api/shell/default-cwd',
          '/api/shell/status',
          '/api/tts/status',
        ],
      }),
    )
    ..get(
      '/api/health',
      (_) => _json({'status': 'ok', 'service': 'Plume Dart'}),
    )
    ..get('/api/providers', (_) => _json(_providerSummaries()))
    ..get('/api/providers/available', (_) {
      return _json(_providerSummaries(availableOnly: true));
    })
    ..get('/api/models', (request) {
      final selectedProvider =
          request.url.queryParameters['provider'] ?? _defaultProvider().id;
      final provider = _providerCatalog(selectedProvider);
      if (provider == null) {
        return _json(
          {'error': 'Provider was not found.'},
          status: HttpStatus.notFound,
        );
      }
      final providerId = provider['id'] as String;
      final models = provider['models'] as List<String>;
      return _json({
        'provider': providerId,
        'models': models
            .map(
              (model) => {'id': model, 'name': model, 'provider': providerId},
            )
            .toList(),
      });
    })
    ..get('/api/providers/<provider>', (_, provider) {
      final catalog = _providerCatalog(provider);
      if (catalog == null) {
        return _json({
          'error': 'Provider was not found.',
        }, status: HttpStatus.notFound);
      }
      return _json(catalog);
    })
    ..get('/api/providers/<provider>/config', (_, provider) {
      final catalog = _providerCatalog(provider);
      if (catalog == null) {
        return _json({
          'error': 'Provider was not found.',
        }, status: HttpStatus.notFound);
      }
      return _json(catalog);
    })
    ..get('/api/providers/<provider>/models', (_, provider) {
      final catalog = _providerCatalog(provider);
      if (catalog == null) {
        return _json({'models': []}, status: HttpStatus.notFound);
      }
      final models = catalog['models'] as List<String>;
      return _json(
        models
            .map(
              (model) => {
                'id': model,
                'name': model,
                'provider': catalog['id'],
              },
            )
            .toList(),
      );
    })
    ..post('/api/chat', (request) async {
      final body = await _readJson(request);
      if (body is! Map<String, dynamic>) {
        return _json({
          'error': 'Expected a JSON object.',
        }, status: HttpStatus.badRequest);
      }
      final rawMessages = body['messages'];
      if (rawMessages is! List ||
          rawMessages.isEmpty ||
          rawMessages.length > 50) {
        return _json({
          'error': 'messages must contain between 1 and 50 entries.',
        }, status: HttpStatus.badRequest);
      }
      final messages = <Map<String, String>>[];
      var totalCharacters = 0;
      for (final item in rawMessages) {
        if (item is! Map<String, dynamic>) {
          return _json({
            'error': 'Each message must be an object.',
          }, status: HttpStatus.badRequest);
        }
        final role = item['role'];
        final content = item['content'];
        if (role is! String ||
            !const {'system', 'user', 'assistant'}.contains(role) ||
            content is! String) {
          return _json({
            'error': 'Each message needs a supported role and string content.',
          }, status: HttpStatus.badRequest);
        }
        totalCharacters += content.length;
        if (totalCharacters > 200000) {
          return _json({
            'error': 'Conversation is too large.',
          }, status: HttpStatus.badRequest);
        }
        messages.add({'role': role, 'content': content});
      }
      final requestedProvider = body['providerId'];
      final providerId =
          requestedProvider is String && requestedProvider.trim().isNotEmpty
          ? requestedProvider.trim()
          : _defaultProvider().id;
      final provider = _findProvider(providerId);
      if (provider == null) {
        return _json(
          {'error': 'Choose a supported AI provider.'},
          status: HttpStatus.badRequest,
        );
      }
      if (chatCompleter == null && !provider.configured) {
        return _json(
          {
            'error':
                '${provider.name} is not configured on the backend. '
                'Set ${provider.apiKeyEnvironment} and restart the backend.',
          },
          status: HttpStatus.serviceUnavailable,
        );
      }
      final configuredModel = provider.models.first;
      final requestedModel = body['model'];
      final model = requestedModel is String && requestedModel.trim().isNotEmpty
          ? requestedModel.trim()
          : configuredModel;
      if (!provider.models.contains(model)) {
        return _json(
          {'error': 'The selected model is not supported by ${provider.name}.'},
          status: HttpStatus.badRequest,
        );
      }
      try {
        final content = await completer(messages, model, provider.id);
        return _json({
          'content': content,
          'model': model,
          'providerId': provider.id,
        });
      } on ChatConfigurationException catch (error) {
        return _json({
          'error': error.message,
        }, status: HttpStatus.serviceUnavailable);
      } on ChatProviderException catch (error) {
        return _json({'error': error.message}, status: HttpStatus.badGateway);
      } on SocketException {
        return _json({
          'error': 'The model provider could not be reached.',
        }, status: HttpStatus.badGateway);
      } on http.ClientException {
        return _json({
          'error': 'The model provider could not be reached.',
        }, status: HttpStatus.badGateway);
      } on TimeoutException {
        return _json({
          'error': 'The model provider request timed out.',
        }, status: HttpStatus.gatewayTimeout);
      } on FormatException {
        return _json({
          'error': 'The model provider returned invalid JSON.',
        }, status: HttpStatus.badGateway);
      }
    })
    ..get('/api/workspace', (_) {
      return _json({'rootName': p.basename(root), 'configured': true});
    })
    ..get('/api/workspace/tree', (request) {
      return _workspaceTree(root, request.url.queryParameters['path'] ?? '');
    })
    ..post('/api/workspace/tree', (request) {
      return _workspaceTreeCompat(root, request);
    })
    ..get('/api/workspace/metadata', (request) {
      return _workspaceMetadata(
        root,
        request.url.queryParameters['path'] ?? '',
      );
    })
    ..get('/api/workspace/search', (request) {
      return _workspaceSearch(root, request.url.queryParameters);
    })
    ..post('/api/workspace/folders', (request) {
      return _createWorkspaceFolder(root, request);
    })
    ..patch('/api/workspace/folders', (request) {
      return _renameWorkspaceFolder(root, request);
    })
    ..delete('/api/workspace/folders', (request) {
      return _deleteWorkspaceFolder(root, request);
    })
    ..get('/api/fs/list', (request) {
      return _listWorkspaceFolders(root, request.url.queryParameters['path']);
    })
    ..post('/api/folders', (request) {
      return _createWorkspaceFolderCompat(root, request);
    })
    ..post('/api/workspace/read', (request) async {
      final body = await _readJson(request);
      if (body is! Map<String, dynamic> || body['path'] is! String) {
        return _json({
          'error': 'path is required.',
        }, status: HttpStatus.badRequest);
      }
      try {
        final filePath = await _safeWorkspacePath(root, body['path'] as String);
        final type = await FileSystemEntity.type(filePath, followLinks: true);
        if (type != FileSystemEntityType.file) {
          return _json({
            'error': 'File was not found.',
          }, status: HttpStatus.notFound);
        }
        final file = File(filePath);
        if (await file.length() > 2 * 1024 * 1024) {
          return _json({
            'error': 'File is larger than the 2 MB text preview limit.',
          }, status: HttpStatus.requestEntityTooLarge);
        }
        return _json({
          'path': p.relative(filePath, from: root).replaceAll('\\', '/'),
          'content': await file.readAsString(),
        });
      } on WorkspacePathException catch (error) {
        return _json({'error': error.message}, status: HttpStatus.badRequest);
      } on FileSystemException catch (error) {
        return _json({
          'error': 'Could not read file: ${error.message}',
        }, status: HttpStatus.notFound);
      }
    })
    ..post('/api/workspace/write', (request) async {
      final body = await _readJson(request);
      if (body is! Map<String, dynamic> ||
          body['path'] is! String ||
          body['content'] is! String) {
        return _json({
          'error': 'path and string content are required.',
        }, status: HttpStatus.badRequest);
      }
      try {
        final filePath = await _safeWorkspacePath(root, body['path'] as String);
        final file = File(filePath);
        if (!await file.parent.exists()) {
          return _json({
            'error': 'Parent directory does not exist.',
          }, status: HttpStatus.badRequest);
        }
        await file.writeAsString(body['content'] as String, flush: true);
        return _json({
          'success': true,
          'path': p.relative(filePath, from: root).replaceAll('\\', '/'),
        });
      } on WorkspacePathException catch (error) {
        return _json({'error': error.message}, status: HttpStatus.badRequest);
      } on FileSystemException catch (error) {
        return _json({
          'error': 'Could not write file: ${error.message}',
        }, status: HttpStatus.badRequest);
      }
    })
    ..get('/api/conversations', (_) async {
      final directory = Directory(p.join(dataPath, 'conversations'));
      if (!await directory.exists()) return _json({'conversations': []});
      final conversations = <Map<String, dynamic>>[];
      await for (final entity in directory.list(followLinks: false)) {
        if (entity is! File || !entity.path.endsWith('.json')) continue;
        try {
          final value = jsonDecode(await entity.readAsString());
          if (value is Map<String, dynamic>) conversations.add(value);
        } on FormatException {
          // Ignore invalid conversation files; they can be repaired or removed separately.
        }
      }
      conversations.sort(
        (a, b) => '${b['updatedAt']}'.compareTo('${a['updatedAt']}'),
      );
      return _json({'conversations': conversations});
    })
    ..post('/api/conversations', (request) async {
      final body = await _readJson(request);
      if (body is! Map<String, dynamic> ||
          body['title'] is! String ||
          body['messages'] is! List ||
          (body['messages'] as List).length > 500) {
        return _json({
          'error': 'title and up to 500 messages are required.',
        }, status: HttpStatus.badRequest);
      }
      final now = DateTime.now().toUtc().toIso8601String();
      final id = _newId();
      final conversation = {
        'id': id,
        'title': (body['title'] as String).trim().isEmpty
            ? 'New conversation'
            : body['title'],
        'messages': body['messages'],
        'createdAt': now,
        'updatedAt': now,
      };
      final directory = Directory(p.join(dataPath, 'conversations'));
      await directory.create(recursive: true);
      await File(p.join(directory.path, '$id.json'))
          .writeAsString(jsonEncode(conversation), flush: true);
      return _json(conversation, status: HttpStatus.created);
    })
    ..get('/api/conversations/<id>', (request, id) async {
      if (!_isSafeId(id)) {
        return _json({
          'error': 'Invalid conversation id.',
        }, status: HttpStatus.badRequest);
      }
      final file = File(p.join(dataPath, 'conversations', '$id.json'));
      if (!await file.exists()) {
        return _json({
          'error': 'Conversation was not found.',
        }, status: HttpStatus.notFound);
      }
      try {
        final value = jsonDecode(await file.readAsString());
        if (value is! Map<String, dynamic>) {
          return _json({
            'error': 'Conversation data is invalid.',
          }, status: HttpStatus.internalServerError);
        }
        return _json(value);
      } on FormatException {
        return _json({
          'error': 'Conversation data is invalid.',
        }, status: HttpStatus.internalServerError);
      } on FileSystemException {
        return _json({
          'error': 'Could not read conversation.',
        }, status: HttpStatus.internalServerError);
      }
    })
    ..put('/api/conversations/<id>', (request, id) async {
      return _updateConversation(request, dataPath, id);
    })
    ..patch('/api/conversations/<id>', (request, id) async {
      return _updateConversation(request, dataPath, id);
    })
    ..delete('/api/conversations/<id>', (request, id) async {
      if (!_isSafeId(id)) {
        return _json({
          'error': 'Invalid conversation id.',
        }, status: HttpStatus.badRequest);
      }
      final file = File(p.join(dataPath, 'conversations', '$id.json'));
      if (await file.exists()) await file.delete();
      return _json({'success': true});
    })
    ..get('/api/memory', (request) async {
      return _json({'memories': await _readMemories(dataPath)});
    })
    ..post('/api/memory', (request) async {
      final body = await _readJson(request);
      final content = body is Map<String, dynamic>
          ? body['content'] ?? body['text']
          : null;
      if (content is! String || content.trim().isEmpty) {
        return _json({
          'error': 'A non-empty string content is required.',
        }, status: HttpStatus.badRequest);
      }
      if (content.length > 20000) {
        return _json({
          'error': 'Memory content is too large.',
        }, status: HttpStatus.requestEntityTooLarge);
      }
      final type = body is Map<String, dynamic> ? body['type'] : null;
      if (type != null &&
          (type is! String ||
              !const {'fact', 'preference', 'summary'}.contains(type))) {
        return _json({
          'error': 'Memory type must be fact, preference, or summary.',
        }, status: HttpStatus.badRequest);
      }
      final now = DateTime.now().toUtc().toIso8601String();
      final item = {
        'id': _newId(),
        'content': content,
        'type': type ?? 'fact',
        'createdAt': now,
        'updatedAt': now,
      };
      final memories = await _readMemories(dataPath);
      memories.add(item);
      await _writeMemories(dataPath, memories);
      return _json(item, status: HttpStatus.created);
    })
    ..delete('/api/memory/<id>', (request, id) async {
      if (!_isSafeId(id)) {
        return _json({
          'error': 'Invalid memory id.',
        }, status: HttpStatus.badRequest);
      }
      final memories = await _readMemories(dataPath);
      final originalLength = memories.length;
      memories.removeWhere((item) => item['id'] == id);
      if (memories.length != originalLength) {
        await _writeMemories(dataPath, memories);
      }
      return _json({'success': true});
    })
    ..get('/api/settings', (request) async {
      final deviceId = request.url.queryParameters['deviceId'];
      if (deviceId == null || !_isSafeId(deviceId)) {
        return _json({
          'error': 'A valid deviceId query parameter is required.',
        }, status: HttpStatus.badRequest);
      }
      final file = File(p.join(dataPath, 'settings', '$deviceId.json'));
      if (!await file.exists()) return _json({'settings': <String, Object?>{}});
      try {
        final value = jsonDecode(await file.readAsString());
        if (value is! Map<String, dynamic>) {
          return _json({
            'error': 'Stored settings are invalid.',
          }, status: HttpStatus.internalServerError);
        }
        return _json({'settings': value});
      } on FormatException {
        return _json({
          'error': 'Stored settings are invalid.',
        }, status: HttpStatus.internalServerError);
      } on FileSystemException {
        return _json({
          'error': 'Could not read settings.',
        }, status: HttpStatus.internalServerError);
      }
    })
    ..put('/api/settings', (request) async {
      final deviceId = request.url.queryParameters['deviceId'];
      if (deviceId == null || !_isSafeId(deviceId)) {
        return _json({
          'error': 'A valid deviceId query parameter is required.',
        }, status: HttpStatus.badRequest);
      }
      final Object? body;
      try {
        body = await _readJson(request);
      } on FormatException {
        return _json({
          'error': 'Settings request must be valid JSON.',
        }, status: HttpStatus.badRequest);
      }
      final settings = body is Map<String, dynamic> ? body['settings'] : null;
      if (settings is! Map<String, dynamic>) {
        return _json({
          'error': 'A settings object is required.',
        }, status: HttpStatus.badRequest);
      }
      if (_containsSecretSetting(settings)) {
        return _json({
          'error': 'Secrets must be stored on the device, not synced.',
        }, status: HttpStatus.badRequest);
      }
      if (settings.length > 256 || !_isSafeSettingsValue(settings)) {
        return _json({
          'error': 'Settings contain unsupported or oversized values.',
        }, status: HttpStatus.badRequest);
      }
      final encodedSettings = jsonEncode(settings);
      if (encodedSettings.length > 128 * 1024) {
        return _json({
          'error': 'Settings payload is too large.',
        }, status: HttpStatus.requestEntityTooLarge);
      }
      final file = File(p.join(dataPath, 'settings', '$deviceId.json'));
      try {
        await file.parent.create(recursive: true);
        await file.writeAsString(encodedSettings, flush: true);
        return _json({'success': true});
      } on FileSystemException {
        return _json({
          'error': 'Could not save settings.',
        }, status: HttpStatus.internalServerError);
      }
    })
    ..get('/api/projects', (_) => _listProjects(root))
    ..get(
      '/api/project',
      (_) => _json({'name': p.basename(root), 'configured': true}),
    )
    ..get('/api/git/status', (_) => _gitStatus(root))
    ..get('/api/git/repository', (_) => _gitRepository(root))
    ..get('/api/git/branches', (_) => _gitBranches(root))
    ..get('/api/git/diff', (request) {
      return _gitDiff(root, request.url.queryParameters);
    })
    ..post('/api/git/status', (request) {
      return _gitStatusCompat(root, request);
    })
    ..post('/api/git/diff', (request) {
      return _gitDiffCompat(root, request);
    })
    ..get(
      '/api/shell/status',
      (_) => _json({
        'supported': false,
        'reason':
            'Arbitrary shell execution is disabled in the mobile backend.',
      }),
    )
    ..get('/api/shell/default-cwd', (_) => _json({'cwd': root}))
    ..post('/api/shell/cancel', (_) => _json({'ok': false}))
    ..post(
      '/api/shell',
      (_) => _json({
        'error': 'Shell execution is not supported by the mobile backend.',
      }, status: HttpStatus.notImplemented),
    )
    ..post(
      '/api/shell/execute',
      (_) => _json({
        'error': 'Shell execution is not supported by the mobile backend.',
      }, status: HttpStatus.notImplemented),
    )
    ..get(
      '/api/tts/status',
      (_) => _json({
        'supported': false,
        'reason':
            'No text-to-speech provider is configured for the mobile backend.',
      }),
    )
    ..post(
      '/api/tts',
      (_) => _json({
        'error': 'Text-to-speech is not configured for the mobile backend.',
      }, status: HttpStatus.notImplemented),
    )
    ..post(
      '/api/tts/synthesize',
      (_) => _json({
        'error': 'Text-to-speech is not configured for the mobile backend.',
      }, status: HttpStatus.notImplemented),
    )
    ..get('/api/workspace/files', (request) async {
      return _workspaceTree(root, request.url.queryParameters['path'] ?? '');
    });

  return (request) async {
    final origin = request.headers['origin'];
    if (origin != null &&
        !const {
          'http://localhost',
          'http://127.0.0.1',
          'http://localhost:3000',
          'http://localhost:5173',
          'tauri://localhost',
        }.contains(origin)) {
      return _json({
        'error': 'Origin not allowed.',
      }, status: HttpStatus.forbidden);
    }
    if (request.method == 'OPTIONS') {
      final headers = <String, String>{
        'access-control-allow-headers': 'authorization, content-type',
        'access-control-allow-methods':
            'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      };
      if (origin != null) {
        headers['access-control-allow-origin'] = origin;
        headers['vary'] = 'origin';
      }
      return Response(HttpStatus.noContent, headers: headers);
    }
    if (apiToken != null &&
        apiToken.isNotEmpty &&
        request.headers['authorization'] != 'Bearer $apiToken') {
      return _json({'error': 'Unauthorized.'}, status: HttpStatus.unauthorized);
    }
    final Response response;
    try {
      response = await router.call(request);
    } on FormatException catch (error) {
      return _json({'error': error.message}, status: HttpStatus.badRequest);
    }
    if (origin != null) {
      return response.change(
        headers: {
          'access-control-allow-origin': origin,
          'access-control-allow-headers': 'authorization, content-type',
          'access-control-allow-methods':
              'GET, POST, PUT, PATCH, DELETE, OPTIONS',
          'vary': 'origin',
        },
      );
    }
    return response;
  };
}

_BackendAiProvider? _findProvider(String id) {
  for (final provider in _backendAiProviders) {
    if (provider.id == id) return provider;
  }
  return null;
}

_BackendAiProvider _defaultProvider() {
  final preferredId = Platform.environment['PLUME_LLM_PROVIDER']?.trim();
  if (preferredId != null && preferredId.isNotEmpty) {
    final preferred = _findProvider(preferredId);
    if (preferred != null && preferred.configured) return preferred;
  }
  for (final provider in _backendAiProviders) {
    if (provider.configured) return provider;
  }
  return _backendAiProviders.first;
}

Map<String, Object?>? _providerCatalog(String id) {
  final provider = _findProvider(id);
  if (provider == null) return null;
  return {
    'id': provider.id,
    'name': provider.name,
    'type': provider.gemini ? 'gemini' : 'openai-compatible',
    'configured': provider.configured,
    'apiKeyConfigured': provider.configured,
    'apiKeyEnvironment': provider.apiKeyEnvironment,
    'endpointManaged': true,
    'chatUrlConfigured': false,
    'supportsChatCompletions': true,
    'defaultModel': provider.models.first,
    'models': provider.models,
  };
}

List<Map<String, Object?>> _providerSummaries({bool availableOnly = false}) {
  return [
    for (final provider in _backendAiProviders)
      if (!availableOnly || provider.configured)
        {
          'id': provider.id,
          'name': provider.name,
          'modelCount': provider.models.length,
          'configured': provider.configured,
          'models': provider.models,
          'apiKeyEnvironment': provider.apiKeyEnvironment,
        },
  ];
}

Future<Response> _updateConversation(
  Request request,
  String dataPath,
  String id,
) async {
  if (!_isSafeId(id)) {
    return _json({
      'error': 'Invalid conversation id.',
    }, status: HttpStatus.badRequest);
  }
  final body = await _readJson(request);
  if (body is! Map<String, dynamic>) {
    return _json({
      'error': 'Expected a JSON object.',
    }, status: HttpStatus.badRequest);
  }
  if (body.containsKey('title') && body['title'] is! String) {
    return _json({
      'error': 'title must be a string.',
    }, status: HttpStatus.badRequest);
  }
  if (body.containsKey('messages') &&
      (body['messages'] is! List || (body['messages'] as List).length > 500)) {
    return _json({
      'error': 'messages must be a list containing at most 500 entries.',
    }, status: HttpStatus.badRequest);
  }
  final file = File(p.join(dataPath, 'conversations', '$id.json'));
  if (!await file.exists()) {
    return _json({
      'error': 'Conversation was not found.',
    }, status: HttpStatus.notFound);
  }
  try {
    final value = jsonDecode(await file.readAsString());
    if (value is! Map<String, dynamic>) {
      return _json({
        'error': 'Conversation data is invalid.',
      }, status: HttpStatus.internalServerError);
    }
    if (body.containsKey('title')) {
      final title = (body['title'] as String).trim();
      value['title'] = title.isEmpty ? 'New conversation' : title;
    }
    if (body.containsKey('messages')) value['messages'] = body['messages'];
    value['updatedAt'] = DateTime.now().toUtc().toIso8601String();
    await file.writeAsString(jsonEncode(value), flush: true);
    return _json(value);
  } on FormatException {
    return _json({
      'error': 'Conversation data is invalid.',
    }, status: HttpStatus.internalServerError);
  } on FileSystemException {
    return _json({
      'error': 'Could not update conversation.',
    }, status: HttpStatus.internalServerError);
  }
}

bool _isSafeId(String value) =>
    RegExp(r'^[a-zA-Z0-9_-]{1,80}$').hasMatch(value);

bool _containsSecretSetting(Object? value) {
  if (value is Map) {
    for (final entry in value.entries) {
      if (entry.key is String) {
        final key = (entry.key as String).toLowerCase().replaceAll(
          RegExp(r'[^a-z]'),
          '',
        );
        if (key.contains('apikey') ||
            key.contains('token') ||
            key.contains('password') ||
            key.contains('secret') ||
            key.contains('credential')) {
          return true;
        }
      }
      if (_containsSecretSetting(entry.value)) return true;
    }
  } else if (value is List) {
    return value.any(_containsSecretSetting);
  }
  return false;
}

bool _isSafeSettingsValue(Object? value, [int depth = 0]) {
  if (depth > 8) return false;
  if (value == null || value is bool || value is int) return true;
  if (value is double) return value.isFinite;
  if (value is String) return value.length <= 20000;
  if (value is List) {
    return value.length <= 256 &&
        value.every((item) => _isSafeSettingsValue(item, depth + 1));
  }
  if (value is Map) {
    if (value.length > 256) return false;
    return value.entries.every(
      (entry) =>
          entry.key is String &&
          (entry.key as String).length <= 100 &&
          _isSafeSettingsValue(entry.value, depth + 1),
    );
  }
  return false;
}

Future<List<Map<String, dynamic>>> _readMemories(String dataPath) async {
  final file = File(p.join(dataPath, 'memory.json'));
  if (!await file.exists()) return [];
  try {
    final value = jsonDecode(await file.readAsString());
    if (value is! List) return [];
    return value.whereType<Map<String, dynamic>>().toList();
  } on FormatException {
    return [];
  } on FileSystemException {
    return [];
  }
}

Future<void> _writeMemories(
  String dataPath,
  List<Map<String, dynamic>> memories,
) async {
  await Directory(dataPath).create(recursive: true);
  await File(p.join(dataPath, 'memory.json'))
      .writeAsString(jsonEncode(memories), flush: true);
}

Future<Response> _listProjects(String root) async {
  const projectMarkers = {
    'pubspec.yaml',
    'package.json',
    'pyproject.toml',
    'Cargo.toml',
    'go.mod',
    '.git',
  };
  final projects = <Map<String, Object?>>[];
  try {
    await for (final entity in Directory(root).list(followLinks: false)) {
      if (entity is! Directory) continue;
      final children = await entity.list(followLinks: false).toList();
      final names = children.map((child) => p.basename(child.path)).toSet();
      if (!projectMarkers.any(names.contains)) continue;
      projects.add({
        'name': p.basename(entity.path),
        'path': p.relative(entity.path, from: root).replaceAll('\\', '/'),
      });
    }
    projects.sort(
      (a, b) => (a['name'] as String).toLowerCase().compareTo(
        (b['name'] as String).toLowerCase(),
      ),
    );
    return _json({'rootName': p.basename(root), 'projects': projects});
  } on FileSystemException {
    return _json({
      'error': 'Could not list workspace projects.',
    }, status: HttpStatus.internalServerError);
  }
}

Future<Response> _gitStatus(String root) async {
  try {
    final result = await _runGit(root, ['status', '--short', '--branch']);
    if (result.outputTooLarge) {
      return _json({
        'error': 'Git status output exceeds the response limit.',
      }, status: HttpStatus.requestEntityTooLarge);
    }
    if (result.exitCode != 0) {
      return _json({'available': true, 'isRepository': false, 'output': ''});
    }
    return _json({
      'available': true,
      'isRepository': true,
      'output': result.stdout.trimRight(),
    });
  } on ProcessException {
    return _json({'available': false, 'isRepository': false, 'output': ''});
  } on TimeoutException {
    return _json({
      'available': true,
      'isRepository': false,
      'error': 'Git status timed out.',
    }, status: HttpStatus.gatewayTimeout);
  }
}

Future<Response> _gitRepository(String root) async {
  try {
    final result = await _runGit(root, ['rev-parse', '--is-inside-work-tree']);
    final isRepository = result.exitCode == 0 && result.stdout.trim() == 'true';
    String? branch;
    if (isRepository) {
      final current = await _runGit(root, ['branch', '--show-current']);
      if (current.exitCode == 0 && current.stdout.trim().isNotEmpty) {
        branch = current.stdout.trim();
      }
    }
    return _json({
      'available': true,
      'isRepository': isRepository,
      'rootName': p.basename(root),
      'branch': branch,
    });
  } on ProcessException {
    return _json({
      'available': false,
      'isRepository': false,
      'rootName': p.basename(root),
      'branch': null,
    });
  } on TimeoutException {
    return _json({
      'available': true,
      'isRepository': false,
      'error': 'Git repository check timed out.',
    }, status: HttpStatus.gatewayTimeout);
  }
}

Future<Response> _gitBranches(String root) async {
  try {
    final result = await _runGit(root, [
      'branch',
      '--list',
      '--format=%(HEAD)|%(refname:short)',
    ]);
    if (result.outputTooLarge) {
      return _json({
        'error': 'Git branch output exceeds the response limit.',
      }, status: HttpStatus.requestEntityTooLarge);
    }
    if (result.exitCode != 0) {
      return _json({
        'available': true,
        'isRepository': false,
        'currentBranch': null,
        'branches': <String>[],
      });
    }
    String? currentBranch;
    final branches = <String>[];
    for (final line in result.stdout.split('\n')) {
      if (line.trim().isEmpty) continue;
      final delimiter = line.indexOf('|');
      if (delimiter < 0 || delimiter == line.length - 1) continue;
      final current = line.substring(0, delimiter) == '*';
      final name = line.substring(delimiter + 1).trim();
      if (name.isEmpty) continue;
      branches.add(name);
      if (current) currentBranch = name;
    }
    return _json({
      'available': true,
      'isRepository': true,
      'currentBranch': currentBranch,
      'branches': branches,
    });
  } on ProcessException {
    return _json({
      'available': false,
      'isRepository': false,
      'currentBranch': null,
      'branches': <String>[],
    });
  } on TimeoutException {
    return _json({
      'available': true,
      'isRepository': false,
      'error': 'Git branch listing timed out.',
    }, status: HttpStatus.gatewayTimeout);
  }
}

Future<Response> _gitDiff(
  String root,
  Map<String, String> queryParameters,
) async {
  final stagedValue = queryParameters['staged'];
  if (stagedValue != null &&
      !const {'true', '1', 'false', '0'}.contains(stagedValue)) {
    return _json({
      'error': 'staged must be true or false.',
    }, status: HttpStatus.badRequest);
  }
  final arguments = <String>[
    'diff',
    '--no-ext-diff',
    '--no-textconv',
    '--unified=3',
  ];
  if (stagedValue == 'true' || stagedValue == '1') {
    arguments.add('--cached');
  }
  final requestedPath = queryParameters['path'];
  if (requestedPath != null && requestedPath.trim().isNotEmpty) {
    try {
      final safePath = await _safeWorkspacePath(root, requestedPath);
      arguments.addAll([
        '--',
        p.relative(safePath, from: root).replaceAll('\\', '/'),
      ]);
    } on WorkspacePathException catch (error) {
      return _json({'error': error.message}, status: HttpStatus.badRequest);
    }
  } else {
    arguments.add('--');
  }
  try {
    final result = await _runGit(root, arguments);
    if (result.outputTooLarge) {
      return _json({
        'error': 'Git diff exceeds the 1 MiB response limit.',
      }, status: HttpStatus.requestEntityTooLarge);
    }
    if (result.exitCode != 0) {
      return _json({
        'available': true,
        'isRepository': false,
        'diff': '',
        'staged': stagedValue == 'true' || stagedValue == '1',
      });
    }
    return _json({
      'available': true,
      'isRepository': true,
      'diff': result.stdout,
      'staged': stagedValue == 'true' || stagedValue == '1',
    });
  } on ProcessException {
    return _json({
      'available': false,
      'isRepository': false,
      'diff': '',
      'staged': stagedValue == 'true' || stagedValue == '1',
    });
  } on TimeoutException {
    return _json({
      'available': true,
      'isRepository': false,
      'error': 'Git diff timed out.',
    }, status: HttpStatus.gatewayTimeout);
  }
}

Future<Response> _gitStatusCompat(String root, Request request) async {
  final body = await _readJson(request);
  if (body != null && body is! Map<String, dynamic>) {
    return _json({
      'error': 'Expected a JSON object.',
    }, status: HttpStatus.badRequest);
  }
  try {
    final requestBody = body as Map<String, dynamic>?;
    final repoRoot = await _resolveGitRoot(root, requestBody?['repoPath']);
    final status = await _runGit(repoRoot, [
      'status',
      '--porcelain=v1',
      '-z',
      '--untracked-files=all',
    ]);
    if (status.outputTooLarge) {
      return _json({
        'error': 'Git status output exceeds the response limit.',
      }, status: HttpStatus.requestEntityTooLarge);
    }
    if (status.exitCode != 0) {
      return _json({
        'error': 'Could not read Git status.',
      }, status: HttpStatus.badRequest);
    }
    final entries = status.stdout.split('\u0000').where((e) => e.isNotEmpty);
    final files = <Map<String, Object?>>[];
    final statusEntries = entries.toList();
    for (var index = 0; index < statusEntries.length; index++) {
      final entry = statusEntries[index];
      final fileStatus = entry.length >= 2 ? entry.substring(0, 2) : '';
      final file = entry.length > 3 ? entry.substring(3) : '';
      if (file.isEmpty) continue;
      files.add({
        'path': file,
        'status': fileStatus,
        'staged': fileStatus[0] != ' ' && fileStatus[0] != '?',
        'unstaged': fileStatus[1] != ' ' || fileStatus == '??',
      });
      if (fileStatus.contains('R') || fileStatus.contains('C')) index++;
    }
    final branchResult = await _runGit(repoRoot, ['branch', '--show-current']);
    final branch =
        branchResult.exitCode == 0 && branchResult.stdout.trim().isNotEmpty
        ? branchResult.stdout.trim()
        : 'HEAD (detached)';
    return _json({'branch': branch, 'files': files});
  } on WorkspacePathException catch (error) {
    return _json({'error': error.message}, status: HttpStatus.badRequest);
  } on ProcessException {
    return _json({
      'error': 'Git is unavailable.',
    }, status: HttpStatus.badRequest);
  } on TimeoutException {
    return _json({
      'error': 'Git status timed out.',
    }, status: HttpStatus.gatewayTimeout);
  }
}

Future<Response> _gitDiffCompat(String root, Request request) async {
  final body = await _readJson(request);
  if (body is! Map<String, dynamic>) {
    return _json({
      'error': 'Expected a JSON object.',
    }, status: HttpStatus.badRequest);
  }
  final staged = body['staged'] == true;
  final ignoreWhitespace = body['ignoreWhitespace'] == true;
  try {
    final repoRoot = await _resolveGitRoot(root, body['repoPath']);
    final file = await _resolveGitFile(repoRoot, body['file']);
    final fileStatus = await _runGit(repoRoot, [
      'status',
      '--porcelain=v1',
      '--untracked-files=all',
      '--',
      file,
    ]);
    if (fileStatus.outputTooLarge) {
      return _json({
        'error': 'Git status output exceeds the response limit.',
      }, status: HttpStatus.requestEntityTooLarge);
    }
    if (fileStatus.exitCode != 0) {
      return _json({
        'error': 'Could not read Git file status.',
      }, status: HttpStatus.badRequest);
    }
    final untracked = fileStatus.stdout.trimLeft().startsWith('??') && !staged;
    final arguments = <String>[
      'diff',
      if (untracked) '--no-index',
      if (staged && !untracked) '--cached',
      '--no-ext-diff',
      '--no-textconv',
      '--no-color',
      if (ignoreWhitespace) '-w',
      '--',
      if (untracked) '/dev/null',
      file,
    ];
    final result = await _runGit(repoRoot, arguments);
    if (result.outputTooLarge) {
      return _json({
        'error': 'Git diff exceeds the 1 MiB response limit.',
      }, status: HttpStatus.requestEntityTooLarge);
    }
    if (result.exitCode != 0 && !(untracked && result.exitCode == 1)) {
      return _json({
        'error': 'Could not read Git diff.',
      }, status: HttpStatus.badRequest);
    }
    return _json({'diff': result.stdout});
  } on WorkspacePathException catch (error) {
    return _json({'error': error.message}, status: HttpStatus.badRequest);
  } on ProcessException {
    return _json({
      'error': 'Git is unavailable.',
    }, status: HttpStatus.badRequest);
  } on TimeoutException {
    return _json({
      'error': 'Git diff timed out.',
    }, status: HttpStatus.gatewayTimeout);
  }
}

Future<String> _resolveWorkspaceDirectory(
  String workspaceRoot,
  Object? requestedPath,
) async {
  if (requestedPath == null) return workspaceRoot;
  if (requestedPath is! String) {
    throw const WorkspacePathException('Directory path must be a string.');
  }
  final input = requestedPath.trim();
  if (input.isEmpty || input == '.') return workspaceRoot;
  final normalizedInput = input.replaceAll('\\', '/');
  late final String directory;
  if (p.isAbsolute(normalizedInput) ||
      RegExp(r'^[a-zA-Z]:').hasMatch(normalizedInput) ||
      normalizedInput.startsWith('//')) {
    final candidate = p.normalize(p.absolute(input));
    if (!_isWithinOrEqual(workspaceRoot, candidate)) {
      throw const WorkspacePathException(
        'Directory must stay inside the configured workspace.',
      );
    }
    directory = candidate;
  } else {
    directory = await _safeWorkspacePath(workspaceRoot, input, allowRoot: true);
  }
  if (await FileSystemEntity.type(directory, followLinks: true) !=
      FileSystemEntityType.directory) {
    throw const WorkspacePathException('Workspace directory was not found.');
  }
  final resolvedDirectory = await Directory(directory).resolveSymbolicLinks();
  if (!_isWithinOrEqual(workspaceRoot, resolvedDirectory)) {
    throw const WorkspacePathException(
      'Directory must stay inside the configured workspace.',
    );
  }
  return resolvedDirectory;
}

Future<String> _resolveGitRoot(
  String workspaceRoot,
  Object? requestedPath,
) async {
  final resolvedDirectory = await _resolveWorkspaceDirectory(
    workspaceRoot,
    requestedPath,
  );
  final result = await _runGit(resolvedDirectory, [
    'rev-parse',
    '--show-toplevel',
  ]);
  if (result.exitCode != 0 || result.outputTooLarge) {
    throw const WorkspacePathException('Path is not a Git repository.');
  }
  final gitRoot = await Directory(result.stdout.trim()).resolveSymbolicLinks();
  if (!_isWithinOrEqual(workspaceRoot, gitRoot)) {
    throw const WorkspacePathException(
      'Git repository must stay inside the configured workspace.',
    );
  }
  return gitRoot;
}

Future<String> _resolveGitFile(String repoRoot, Object? requestedFile) async {
  if (requestedFile is! String || requestedFile.trim().isEmpty) {
    throw const WorkspacePathException('file is required.');
  }
  final input = requestedFile.trim();
  final normalizedInput = input.replaceAll('\\', '/');
  String relative;
  if (p.isAbsolute(normalizedInput) ||
      RegExp(r'^[a-zA-Z]:').hasMatch(normalizedInput) ||
      normalizedInput.startsWith('//')) {
    final candidate = p.normalize(p.absolute(input));
    if (!_isWithinOrEqual(repoRoot, candidate)) {
      throw const WorkspacePathException(
        'Git file path must stay inside the repository.',
      );
    }
    relative = p.relative(candidate, from: repoRoot);
  } else {
    relative = input;
  }
  final safeFile = await _safeWorkspacePath(repoRoot, relative);
  if (safeFile == repoRoot) {
    throw const WorkspacePathException('A file path is required.');
  }
  return p.relative(safeFile, from: repoRoot).replaceAll('\\', '/');
}

Future<_GitResult> _runGit(String root, List<String> arguments) async {
  final process = await Process.start('git', [
    '-C',
    root,
    ...arguments,
  ], runInShell: false);
  const maximumOutputBytes = 1024 * 1024;
  final stdout = BytesBuilder(copy: false);
  final stderr = BytesBuilder(copy: false);
  var outputTooLarge = false;
  void collect(List<int> chunk, BytesBuilder destination) {
    if (outputTooLarge) return;
    if (stdout.length + stderr.length + chunk.length > maximumOutputBytes) {
      outputTooLarge = true;
      process.kill();
      return;
    }
    destination.add(chunk);
  }

  final stdoutSubscription = process.stdout.listen(
    (chunk) => collect(chunk, stdout),
  );
  final stderrSubscription = process.stderr.listen(
    (chunk) => collect(chunk, stderr),
  );
  final stdoutDone = stdoutSubscription.asFuture<void>();
  final stderrDone = stderrSubscription.asFuture<void>();
  late final int exitCode;
  try {
    exitCode = await process.exitCode.timeout(const Duration(seconds: 5));
  } on TimeoutException {
    process.kill();
    await process.exitCode;
    await Future.wait([stdoutDone, stderrDone]);
    rethrow;
  }
  await Future.wait([stdoutDone, stderrDone]);
  stderr.takeBytes();
  return _GitResult(
    exitCode: exitCode,
    stdout: utf8.decode(stdout.takeBytes(), allowMalformed: true),
    outputTooLarge: outputTooLarge,
  );
}

Future<Response> _workspaceTree(String root, String relative) async {
  try {
    final directory = await _safeWorkspacePath(root, relative, allowRoot: true);
    final type = await FileSystemEntity.type(directory, followLinks: true);
    if (type != FileSystemEntityType.directory) {
      return _json({
        'error': 'Workspace path is not a directory.',
      }, status: HttpStatus.badRequest);
    }
    final entities = await Directory(directory)
        .list(followLinks: false)
        .toList();
    final entries = <Map<String, Object?>>[];
    for (final entity in entities) {
      final resolved = await entity.resolveSymbolicLinks();
      if (!p.isWithin(root, resolved)) continue;
      final stat = await entity.stat();
      final isDirectory = stat.type == FileSystemEntityType.directory;
      entries.add({
        'name': p.basename(entity.path),
        'path': p.relative(entity.path, from: root).replaceAll('\\', '/'),
        'isDirectory': isDirectory,
        'size': isDirectory ? 0 : stat.size,
        'modifiedAt': stat.modified.toUtc().toIso8601String(),
      });
    }
    entries.sort((a, b) {
      final isDirectoryA = a['isDirectory'] as bool;
      final isDirectoryB = b['isDirectory'] as bool;
      final directoryOrder = isDirectoryA == isDirectoryB
          ? 0
          : isDirectoryB
          ? 1
          : -1;
      if (directoryOrder != 0) return directoryOrder;
      return (a['name'] as String).toLowerCase().compareTo(
        (b['name'] as String).toLowerCase(),
      );
    });
    return _json({
      'rootName': p.basename(root),
      'path': relative,
      'entries': entries,
    });
  } on WorkspacePathException catch (error) {
    return _json({'error': error.message}, status: HttpStatus.badRequest);
  } on FileSystemException catch (error) {
    return _json({
      'error': 'Could not list workspace: ${error.message}',
    }, status: HttpStatus.notFound);
  }
}

Future<Response> _workspaceTreeCompat(String root, Request request) async {
  final body = await _readJson(request);
  if (body is! Map<String, dynamic>) {
    return _json({
      'error': 'Expected a JSON object.',
    }, status: HttpStatus.badRequest);
  }
  final requestedDepth = body['depth'] is int
      ? body['depth'] as int
      : int.tryParse('${body['depth']}') ?? 8;
  final maximumDepth = requestedDepth.clamp(0, 12);
  try {
    final directory = await _resolveWorkspaceDirectory(root, body['root']);
    const ignoredDirectories = {
      '.git',
      '.dart_tool',
      'node_modules',
      'build',
      'dist',
      'target',
      'vendor',
    };
    const maximumEntries = 3000;
    final entries = <Map<String, Object?>>[];

    Future<void> walk(String current, int depth) async {
      if (entries.length >= maximumEntries || depth > maximumDepth) return;
      final children = await Directory(current)
          .list(followLinks: false)
          .toList();
      children.sort((a, b) {
        final typeA = FileSystemEntity.typeSync(a.path, followLinks: false);
        final typeB = FileSystemEntity.typeSync(b.path, followLinks: false);
        final directoryOrder = typeA == typeB
            ? 0
            : typeA == FileSystemEntityType.directory
            ? -1
            : 1;
        if (directoryOrder != 0) return directoryOrder;
        return p.basename(a.path).compareTo(p.basename(b.path));
      });
      for (final entity in children) {
        if (entries.length >= maximumEntries) break;
        final name = p.basename(entity.path);
        if (name.startsWith('.')) continue;
        final type = await FileSystemEntity.type(
          entity.path,
          followLinks: false,
        );
        if (type == FileSystemEntityType.link ||
            (type != FileSystemEntityType.directory &&
                type != FileSystemEntityType.file)) {
          continue;
        }
        final resolved = await entity.resolveSymbolicLinks();
        if (!_isWithinOrEqual(root, resolved)) continue;
        final isDirectory = type == FileSystemEntityType.directory;
        if (isDirectory && ignoredDirectories.contains(name)) continue;
        final stat = await entity.stat();
        entries.add({
          'path': entity.path,
          'name': name,
          'type': isDirectory ? 'dir' : 'file',
          'size': isDirectory ? 0 : stat.size,
        });
        if (isDirectory) await walk(entity.path, depth + 1);
      }
    }

    await walk(directory, 0);
    return _json({'root': directory, 'entries': entries});
  } on WorkspacePathException catch (error) {
    return _json({'error': error.message}, status: HttpStatus.badRequest);
  } on FileSystemException {
    return _json({
      'error': 'Could not list workspace tree.',
    }, status: HttpStatus.notFound);
  }
}

Future<Response> _listWorkspaceFolders(
  String root,
  String? requestedPath,
) async {
  try {
    final directory = await _resolveWorkspaceDirectory(root, requestedPath);
    final dirs = <Map<String, String>>[];
    await for (final entity in Directory(directory).list(followLinks: false)) {
      if (await FileSystemEntity.type(entity.path, followLinks: false) !=
          FileSystemEntityType.directory) {
        continue;
      }
      final resolved = await entity.resolveSymbolicLinks();
      if (!_isWithinOrEqual(root, resolved)) continue;
      dirs.add({'name': p.basename(entity.path), 'path': entity.path});
    }
    dirs.sort((a, b) => a['name']!.compareTo(b['name']!));
    final isRoot =
        _isWithinOrEqual(directory, root) && _isWithinOrEqual(root, directory);
    return _json({
      'path': directory,
      'parent': isRoot ? null : p.dirname(directory),
      'dirs': dirs,
      'drives': <String>[],
    });
  } on WorkspacePathException catch (error) {
    return _json({'error': error.message}, status: HttpStatus.badRequest);
  } on FileSystemException {
    return _json({
      'error': 'Could not list workspace folders.',
    }, status: HttpStatus.notFound);
  }
}

Future<Response> _createWorkspaceFolderCompat(
  String root,
  Request request,
) async {
  final body = await _readJson(request);
  if (body is! Map<String, dynamic>) {
    return _json({
      'error': 'Expected a JSON object.',
    }, status: HttpStatus.badRequest);
  }
  final name = body['name'];
  if (name is! String ||
      !RegExp(r'^[\w][\w \-.]{0,60}$').hasMatch(name.trim())) {
    return _json({
      'error': 'Invalid folder name.',
    }, status: HttpStatus.badRequest);
  }
  try {
    final requestedParent = body['parent'];
    if (requestedParent is String && requestedParent.trim().isNotEmpty) {
      final normalizedParent = requestedParent.replaceAll('\\', '/');
      final relativeParent =
          p.isAbsolute(normalizedParent) ||
              RegExp(r'^[a-zA-Z]:').hasMatch(normalizedParent) ||
              normalizedParent.startsWith('//')
          ? p.relative(p.normalize(p.absolute(requestedParent)), from: root)
          : requestedParent;
      if (await _workspacePathContainsLink(root, relativeParent)) {
        return _json({
          'error': 'Folder operations do not follow workspace symlinks.',
        }, status: HttpStatus.badRequest);
      }
    }
    final parent = await _resolveWorkspaceDirectory(root, body['parent']);
    final relativeParent = p.relative(parent, from: root);
    if (relativeParent != '.' &&
        await _workspacePathContainsLink(root, relativeParent)) {
      return _json({
        'error': 'Folder operations do not follow workspace symlinks.',
      }, status: HttpStatus.badRequest);
    }
    final safeName = name.trim();
    final target = p.join(parent, safeName);
    if (!_isWithinOrEqual(root, target)) {
      return _json({
        'error': 'Invalid folder path.',
      }, status: HttpStatus.badRequest);
    }
    if (await FileSystemEntity.type(target, followLinks: false) !=
        FileSystemEntityType.notFound) {
      return _json({
        'error': 'Folder already exists.',
      }, status: HttpStatus.conflict);
    }
    await Directory(target).create();
    return _json({'ok': true, 'path': target, 'name': safeName});
  } on WorkspacePathException catch (error) {
    return _json({'error': error.message}, status: HttpStatus.badRequest);
  } on FileSystemException {
    return _json({
      'error': 'Could not create workspace folder.',
    }, status: HttpStatus.badRequest);
  }
}

Future<Response> _workspaceMetadata(String root, String relative) async {
  try {
    final path = await _safeWorkspacePath(root, relative, allowRoot: true);
    final type = await FileSystemEntity.type(path, followLinks: true);
    if (type == FileSystemEntityType.notFound) {
      return _json({
        'error': 'Workspace entry was not found.',
      }, status: HttpStatus.notFound);
    }
    final stat = await FileStat.stat(path);
    final isDirectory = type == FileSystemEntityType.directory;
    return _json({
      'name': p.basename(path),
      'path': p.relative(path, from: root).replaceAll('\\', '/'),
      'type': isDirectory ? 'directory' : 'file',
      'isDirectory': isDirectory,
      'size': isDirectory ? 0 : stat.size,
      'modifiedAt': stat.modified.toUtc().toIso8601String(),
      'changedAt': stat.changed.toUtc().toIso8601String(),
    });
  } on WorkspacePathException catch (error) {
    return _json({'error': error.message}, status: HttpStatus.badRequest);
  } on FileSystemException {
    return _json({
      'error': 'Could not read workspace metadata.',
    }, status: HttpStatus.notFound);
  }
}

Future<Response> _workspaceSearch(
  String root,
  Map<String, String> queryParameters,
) async {
  final query = (queryParameters['query'] ?? queryParameters['q'] ?? '').trim();
  if (query.isEmpty || query.length > 200) {
    return _json({
      'error': 'query must contain between 1 and 200 characters.',
    }, status: HttpStatus.badRequest);
  }
  final requestedLimit = int.tryParse(queryParameters['limit'] ?? '100');
  if (requestedLimit == null || requestedLimit < 1) {
    return _json({
      'error': 'limit must be a positive integer.',
    }, status: HttpStatus.badRequest);
  }
  final limit = min(requestedLimit, 100);
  final relative = queryParameters['path'] ?? '';
  try {
    final start = await _safeWorkspacePath(root, relative, allowRoot: true);
    final startType = await FileSystemEntity.type(start, followLinks: true);
    if (startType != FileSystemEntityType.directory &&
        startType != FileSystemEntityType.file) {
      return _json({
        'error': 'Search path was not found.',
      }, status: HttpStatus.notFound);
    }

    const maximumEntries = 5000;
    const maximumFileBytes = 1024 * 1024;
    const maximumScannedBytes = 8 * 1024 * 1024;
    final results = <Map<String, Object?>>[];
    var scannedEntries = 0;
    var scannedBytes = 0;
    var truncated = false;
    final needle = query.toLowerCase();

    Future<void> searchFile(String filePath) async {
      if (results.length >= limit) {
        truncated = true;
        return;
      }
      if (await FileSystemEntity.type(filePath, followLinks: false) !=
          FileSystemEntityType.file) {
        return;
      }
      final resolved = await File(filePath).resolveSymbolicLinks();
      if (!p.isWithin(root, resolved)) return;
      final stat = await File(filePath).stat();
      if (stat.size > maximumFileBytes ||
          scannedBytes + stat.size > maximumScannedBytes) {
        truncated = true;
        return;
      }
      scannedBytes += stat.size;
      final fileName = p.basename(filePath);
      final resultPath = p.relative(filePath, from: root).replaceAll('\\', '/');
      if (fileName.toLowerCase().contains(needle)) {
        results.add({
          'path': resultPath,
          'name': fileName,
          'matchType': 'name',
          'line': null,
          'snippet': fileName,
        });
      }
      if (results.length >= limit) {
        truncated = true;
        return;
      }
      try {
        final content = await File(filePath).readAsString();
        final lines = const LineSplitter().convert(content);
        for (var index = 0; index < lines.length; index++) {
          final line = lines[index];
          if (!line.toLowerCase().contains(needle)) continue;
          results.add({
            'path': resultPath,
            'name': fileName,
            'matchType': 'content',
            'line': index + 1,
            'snippet': line.length <= 240 ? line : line.substring(0, 240),
          });
          if (results.length >= limit) {
            truncated = true;
            return;
          }
        }
      } on FormatException {
        // Binary or invalid UTF-8 files are omitted from text search.
      } on FileSystemException {
        // Entries may disappear while a workspace is being edited.
      }
    }

    if (startType == FileSystemEntityType.file) {
      scannedEntries = 1;
      await searchFile(start);
    } else {
      await for (final entity in Directory(
        start,
      ).list(recursive: true, followLinks: false)) {
        scannedEntries++;
        if (scannedEntries > maximumEntries) {
          truncated = true;
          break;
        }
        if (entity is! File) continue;
        await searchFile(entity.path);
        if (results.length >= limit) {
          truncated = true;
          break;
        }
      }
    }
    results.sort((a, b) {
      final pathOrder = (a['path'] as String).compareTo(b['path'] as String);
      if (pathOrder != 0) return pathOrder;
      return (a['line'] as int? ?? 0).compareTo(b['line'] as int? ?? 0);
    });
    return _json({
      'query': query,
      'path': relative,
      'results': results,
      'truncated': truncated,
      'scannedEntries': scannedEntries,
    });
  } on WorkspacePathException catch (error) {
    return _json({'error': error.message}, status: HttpStatus.badRequest);
  } on FileSystemException {
    return _json({
      'error': 'Could not search workspace.',
    }, status: HttpStatus.notFound);
  }
}

Future<Response> _createWorkspaceFolder(String root, Request request) async {
  final body = await _readJson(request);
  if (body is! Map<String, dynamic> || body['path'] is! String) {
    return _json({'error': 'path is required.'}, status: HttpStatus.badRequest);
  }
  final relative = body['path'] as String;
  try {
    final target = await _safeWorkspacePath(root, relative);
    if (await _workspacePathContainsLink(root, relative)) {
      return _json({
        'error': 'Folder operations do not follow workspace symlinks.',
      }, status: HttpStatus.badRequest);
    }
    if (await FileSystemEntity.type(target, followLinks: false) !=
        FileSystemEntityType.notFound) {
      return _json({
        'error': 'Workspace entry already exists.',
      }, status: HttpStatus.conflict);
    }
    final parent = Directory(p.dirname(target));
    if (!await parent.exists()) {
      return _json({
        'error': 'Parent directory does not exist.',
      }, status: HttpStatus.badRequest);
    }
    await Directory(target).create();
    return _json({
      'success': true,
      'path': p.relative(target, from: root).replaceAll('\\', '/'),
    }, status: HttpStatus.created);
  } on WorkspacePathException catch (error) {
    return _json({'error': error.message}, status: HttpStatus.badRequest);
  } on FileSystemException {
    return _json({
      'error': 'Could not create workspace folder.',
    }, status: HttpStatus.badRequest);
  }
}

Future<Response> _renameWorkspaceFolder(String root, Request request) async {
  final body = await _readJson(request);
  if (body is! Map<String, dynamic> ||
      body['path'] is! String ||
      body['name'] is! String) {
    return _json({
      'error': 'path and name are required.',
    }, status: HttpStatus.badRequest);
  }
  final relative = body['path'] as String;
  final name = body['name'] as String;
  if (name.isEmpty ||
      name.length > 255 ||
      name.trim() != name ||
      name == '.' ||
      name == '..' ||
      name.endsWith('.') ||
      name.endsWith(' ') ||
      RegExp(r'[<>:"/\\|?*\x00-\x1f]').hasMatch(name)) {
    return _json({
      'error': 'name must be a valid folder name.',
    }, status: HttpStatus.badRequest);
  }
  try {
    final source = await _safeWorkspacePath(root, relative);
    if (await _workspacePathContainsLink(root, relative)) {
      return _json({
        'error': 'Folder operations do not follow workspace symlinks.',
      }, status: HttpStatus.badRequest);
    }
    if (await FileSystemEntity.type(source, followLinks: true) !=
        FileSystemEntityType.directory) {
      return _json({
        'error': 'Workspace folder was not found.',
      }, status: HttpStatus.notFound);
    }
    final destination = p.join(p.dirname(source), name);
    if (!p.isWithin(root, destination) || p.isWithin(source, destination)) {
      return _json({
        'error': 'Folder destination must stay inside the workspace.',
      }, status: HttpStatus.badRequest);
    }
    if (await FileSystemEntity.type(destination, followLinks: false) !=
        FileSystemEntityType.notFound) {
      return _json({
        'error': 'Workspace entry already exists.',
      }, status: HttpStatus.conflict);
    }
    final renamed = await Directory(source).rename(destination);
    return _json({
      'success': true,
      'path': p.relative(renamed.path, from: root).replaceAll('\\', '/'),
    });
  } on WorkspacePathException catch (error) {
    return _json({'error': error.message}, status: HttpStatus.badRequest);
  } on FileSystemException {
    return _json({
      'error': 'Could not rename workspace folder.',
    }, status: HttpStatus.badRequest);
  }
}

Future<Response> _deleteWorkspaceFolder(String root, Request request) async {
  final body = await _readJson(request);
  if (body is! Map<String, dynamic> || body['path'] is! String) {
    return _json({'error': 'path is required.'}, status: HttpStatus.badRequest);
  }
  final relative = body['path'] as String;
  try {
    final target = await _safeWorkspacePath(root, relative);
    if (await _workspacePathContainsLink(root, relative)) {
      return _json({
        'error': 'Folder operations do not follow workspace symlinks.',
      }, status: HttpStatus.badRequest);
    }
    if (target == root) {
      return _json({
        'error': 'The workspace root cannot be deleted.',
      }, status: HttpStatus.badRequest);
    }
    if (await FileSystemEntity.type(target, followLinks: true) !=
        FileSystemEntityType.directory) {
      return _json({
        'error': 'Workspace folder was not found.',
      }, status: HttpStatus.notFound);
    }
    if (!await Directory(target).list(followLinks: false).isEmpty) {
      return _json({
        'error': 'Only empty workspace folders can be deleted.',
      }, status: HttpStatus.conflict);
    }
    await Directory(target).delete();
    return _json({'success': true});
  } on WorkspacePathException catch (error) {
    return _json({'error': error.message}, status: HttpStatus.badRequest);
  } on FileSystemException {
    return _json({
      'error': 'Could not delete workspace folder.',
    }, status: HttpStatus.badRequest);
  }
}

Future<String> _completeChat(
  List<Map<String, String>> messages,
  String model,
) async {
  final apiKey = Platform.environment['PLUME_LLM_API_KEY'];
  if (apiKey == null || apiKey.isEmpty) {
    throw const ChatConfigurationException(
      'Set PLUME_LLM_API_KEY in the Dart backend environment before sending messages.',
    );
  }
  final endpoint =
      Platform.environment['PLUME_LLM_CHAT_URL'] ??
      'https://api.openai.com/v1/chat/completions';
  final uri = Uri.tryParse(endpoint);
  if (uri == null ||
      !uri.hasScheme ||
      !uri.hasAuthority ||
      uri.scheme != 'https') {
    throw const ChatConfigurationException(
      'PLUME_LLM_CHAT_URL must be an HTTPS URL.',
    );
  }
  final response = await http
      .post(
        uri,
        headers: {
          'authorization': 'Bearer $apiKey',
          'content-type': 'application/json',
        },
        body: jsonEncode({'model': model, 'messages': messages}),
      )
      .timeout(const Duration(seconds: 90));
  if (response.statusCode < 200 || response.statusCode >= 300) {
    throw ChatProviderException(
      'Model provider returned HTTP ${response.statusCode}.',
    );
  }
  final payload = jsonDecode(utf8.decode(response.bodyBytes));
  if (payload is! Map<String, dynamic>) {
    throw const FormatException('Expected an object response.');
  }
  final choices = payload['choices'];
  if (choices is! List ||
      choices.isEmpty ||
      choices.first is! Map<String, dynamic>) {
    throw const ChatProviderException(
      'Model provider returned no response choices.',
    );
  }
  final message = (choices.first as Map<String, dynamic>)['message'];
  if (message is! Map<String, dynamic> || message['content'] is! String) {
    throw const ChatProviderException(
      'Model provider returned no text content.',
    );
  }
  return message['content'] as String;
}

String _canonicalDirectory(String path) {
  final directory = Directory(p.normalize(p.absolute(path)));
  if (!directory.existsSync()) {
    throw ArgumentError.value(
      path,
      'workspaceRoot',
      'Directory does not exist.',
    );
  }
  return directory.resolveSymbolicLinksSync();
}

bool _isWithinOrEqual(String root, String path) {
  final normalizedRoot = p.normalize(p.absolute(root));
  final normalizedPath = p.normalize(p.absolute(path));
  final samePath = Platform.isWindows
      ? normalizedRoot.toLowerCase() == normalizedPath.toLowerCase()
      : normalizedRoot == normalizedPath;
  return samePath || p.isWithin(root, path);
}

Future<bool> _workspacePathContainsLink(String root, String input) async {
  final normalized = input.replaceAll('\\', '/');
  final absolute = p.normalize(p.absolute(p.join(root, normalized)));
  if (!_isWithinOrEqual(root, absolute)) return true;
  final relative = p.relative(absolute, from: root);
  if (relative == '.') return false;
  var current = root;
  for (final component in p.split(relative)) {
    current = p.join(current, component);
    if (await FileSystemEntity.type(current, followLinks: false) ==
        FileSystemEntityType.link) {
      return true;
    }
  }
  return false;
}

Future<String> _safeWorkspacePath(
  String root,
  String input, {
  bool allowRoot = false,
}) async {
  if (input.trim().isEmpty) {
    if (allowRoot) return root;
    throw const WorkspacePathException('A relative file path is required.');
  }
  final normalizedInput = input.replaceAll('\\', '/');
  if (p.isAbsolute(normalizedInput) ||
      RegExp(r'^[a-zA-Z]:').hasMatch(normalizedInput) ||
      normalizedInput.startsWith('//')) {
    throw const WorkspacePathException('Absolute paths are not allowed.');
  }
  final target = p.normalize(p.absolute(p.join(root, normalizedInput)));
  if (!p.isWithin(root, target)) {
    throw const WorkspacePathException(
      'Path must stay inside the configured workspace.',
    );
  }
  final entityType = await FileSystemEntity.type(target, followLinks: true);
  if (entityType != FileSystemEntityType.notFound) {
    final resolved = entityType == FileSystemEntityType.directory
        ? await Directory(target).resolveSymbolicLinks()
        : await File(target).resolveSymbolicLinks();
    if (!p.isWithin(root, resolved)) {
      throw const WorkspacePathException(
        'Symlinks outside the workspace are not allowed.',
      );
    }
    return resolved;
  }
  final parent = Directory(p.dirname(target));
  if (await parent.exists()) {
    final resolvedParent = await parent.resolveSymbolicLinks();
    if (!_isWithinOrEqual(root, resolvedParent)) {
      throw const WorkspacePathException(
        'Parent directory is outside the workspace.',
      );
    }
  }
  return target;
}

Future<Object?> _readJson(Request request) async {
  try {
    final content = await request.readAsString();
    if (content.length > 4 * 1024 * 1024) {
      throw const FormatException('Request body is too large.');
    }
    return jsonDecode(content);
  } on FormatException {
    rethrow;
  }
}

Response _json(Object? value, {int status = HttpStatus.ok}) {
  return Response(
    status,
    body: jsonEncode(value),
    headers: const {'content-type': 'application/json; charset=utf-8'},
  );
}

String _newId() {
  final random = Random.secure();
  final suffix = List.generate(
    16,
    (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0'),
  ).join();
  return '${DateTime.now().microsecondsSinceEpoch}_$suffix';
}

class WorkspacePathException implements Exception {
  const WorkspacePathException(this.message);

  final String message;
}

class ChatConfigurationException implements Exception {
  const ChatConfigurationException(this.message);

  final String message;
}

class ChatProviderException implements Exception {
  const ChatProviderException(this.message);

  final String message;
}

class _GitResult {
  const _GitResult({
    required this.exitCode,
    required this.stdout,
    required this.outputTooLarge,
  });

  final int exitCode;
  final String stdout;
  final bool outputTooLarge;
}
