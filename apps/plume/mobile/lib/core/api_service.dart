import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

class ApiException implements Exception {
  const ApiException(this.message);

  final String message;

  @override
  String toString() => message;
}

class AiProvider {
  const AiProvider({
    required this.id,
    required this.name,
    required this.environmentKey,
    required this.endpoint,
    required this.models,
    this.keyUrl,
    this.gemini = false,
  });

  final String id;
  final String name;
  final String environmentKey;
  final String endpoint;
  final List<String> models;
  final String? keyUrl;
  final bool gemini;
}

const aiProviders = <AiProvider>[
  AiProvider(
    id: 'groq',
    name: 'Groq',
    environmentKey: 'GROQ_API_KEY',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    models: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'],
    keyUrl: 'https://console.groq.com/keys',
  ),
  AiProvider(
    id: 'gemini',
    name: 'Google Gemini',
    environmentKey: 'GEMINI_API_KEY',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
    models: [
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-flash-latest',
      'gemini-pro-latest',
      'gemini-flash-lite-latest',
      'gemma-4-31b-it',
    ],
    keyUrl: 'https://aistudio.google.com/apikey',
    gemini: true,
  ),
  AiProvider(
    id: 'openrouter',
    name: 'OpenRouter',
    environmentKey: 'OPENROUTER_API_KEY',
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
    keyUrl: 'https://openrouter.ai/keys',
  ),
  AiProvider(
    id: 'ollama-cloud',
    name: 'Ollama Cloud',
    environmentKey: 'OLLAMA_API_KEY',
    endpoint: 'https://ollama.com/v1/chat/completions',
    models: [
      'gpt-oss:120b',
      'nemotron-3-nano:30b',
      'gpt-oss:20b',
      'gemma4:31b',
      'nemotron-3-super',
      'nemotron-3-ultra',
    ],
    keyUrl: 'https://ollama.com/settings/keys',
  ),
  AiProvider(
    id: 'opencode',
    name: 'OpenCode Zen',
    environmentKey: 'OPENCODE_API_KEY',
    endpoint: 'https://opencode.ai/zen/v1/chat/completions',
    models: [
      'big-pickle',
      'nemotron-3-ultra-free',
      'nemotron-3.5-lightning-free',
      'ling-3.0-flash-fin-free',
      'mimo-v2.5-free',
    ],
    keyUrl: 'https://opencode.ai/auth',
  ),
];

class ProviderKeyStore {
  static const _storage = FlutterSecureStorage();

  String _key(String providerId) => 'plume_ai_key_$providerId';

  Future<String?> read(String providerId) =>
      _storage.read(key: _key(providerId));

  Future<void> write(String providerId, String value) =>
      _storage.write(key: _key(providerId), value: value);

  Future<void> delete(String providerId) =>
      _storage.delete(key: _key(providerId));

  Future<String?> readBackendToken() =>
      _storage.read(key: 'plume_backend_token');

  Future<void> writeBackendToken(String value) =>
      _storage.write(key: 'plume_backend_token', value: value);

  Future<void> deleteBackendToken() =>
      _storage.delete(key: 'plume_backend_token');
}

class ApiService {
  ApiService({http.Client? client}) : _client = client ?? http.Client();

  static const defaultBaseUrl = String.fromEnvironment(
    'PLUME_API_BASE_URL',
    defaultValue: 'http://10.0.2.2:8080',
  );

  final http.Client _client;
  String baseUrl = defaultBaseUrl;
  String? backendToken;

  Uri _uri(String path, [Map<String, String>? query]) {
    return Uri.parse('$baseUrl$path').replace(queryParameters: query);
  }

  Map<String, String> get _headers => {
    if (backendToken?.isNotEmpty == true)
      'authorization': 'Bearer $backendToken',
  };

  Future<Map<String, dynamic>> _get(
    String path, {
    Map<String, String>? query,
  }) async {
    try {
      final response = await _client
          .get(_uri(path, query), headers: _headers)
          .timeout(const Duration(seconds: 20));
      return _decode(response);
    } on ApiException {
      rethrow;
    } catch (error) {
      throw ApiException('Cannot reach $baseUrl: $error');
    }
  }

  Future<Map<String, dynamic>> _post(
    String path,
    Map<String, Object?> body,
  ) async {
    try {
      final response = await _client
          .post(
            _uri(path),
            headers: {'content-type': 'application/json', ..._headers},
            body: jsonEncode(body),
          )
          .timeout(const Duration(seconds: 90));
      return _decode(response);
    } on ApiException {
      rethrow;
    } catch (error) {
      throw ApiException('Request to $baseUrl failed: $error');
    }
  }

  Future<Map<String, dynamic>> _put(
    String path,
    Map<String, Object?> body, {
    Map<String, String>? query,
  }) async {
    try {
      final response = await _client
          .put(
            _uri(path, query),
            headers: {'content-type': 'application/json', ..._headers},
            body: jsonEncode(body),
          )
          .timeout(const Duration(seconds: 20));
      return _decode(response);
    } on ApiException {
      rethrow;
    } catch (error) {
      throw ApiException('Request to $baseUrl failed: $error');
    }
  }

  Future<Map<String, dynamic>> _delete(String path) async {
    try {
      final response = await _client
          .delete(_uri(path), headers: _headers)
          .timeout(const Duration(seconds: 20));
      return _decode(response);
    } on ApiException {
      rethrow;
    } catch (error) {
      throw ApiException('Request to $baseUrl failed: $error');
    }
  }

  Map<String, dynamic> _decode(http.Response response) {
    dynamic value;
    try {
      value = jsonDecode(utf8.decode(response.bodyBytes));
    } on FormatException {
      throw ApiException(
        'Backend returned invalid JSON (${response.statusCode}).',
      );
    }
    if (value is! Map<String, dynamic>) {
      throw const ApiException('Backend returned an unexpected response.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        (value['error'] as String?) ??
            'Backend error (${response.statusCode}).',
      );
    }
    return value;
  }

  Future<String> sendMessage(
    List<Map<String, String>> messages, {
    required String providerId,
    required String model,
    required String apiKey,
  }) async {
    AiProvider? provider;
    for (final item in aiProviders) {
      if (item.id == providerId) {
        provider = item;
        break;
      }
    }
    if (provider == null) {
      throw const ApiException('Choose a supported AI provider.');
    }
    if (apiKey.trim().isEmpty) {
      throw ApiException(
        'Add your ${provider.name} API key in Settings first.',
      );
    }

    final Uri uri;
    final Map<String, String> headers;
    final Map<String, Object?> payload;
    if (provider.gemini) {
      uri = Uri.parse(
        '${provider.endpoint}/${Uri.encodeComponent(model)}:generateContent',
      );
      headers = {'content-type': 'application/json', 'x-goog-api-key': apiKey};
      final systemText = messages
          .where((message) => message['role'] == 'system')
          .map((message) => message['content']!)
          .join('\n');
      payload = {
        if (systemText.isNotEmpty)
          'systemInstruction': {
            'parts': [
              {'text': systemText},
            ],
          },
        'contents': [
          for (final message in messages.where(
            (item) => item['role'] != 'system',
          ))
            {
              'role': message['role'] == 'assistant' ? 'model' : 'user',
              'parts': [
                {'text': message['content']},
              ],
            },
        ],
        'generationConfig': {'maxOutputTokens': 4096},
      };
    } else {
      uri = Uri.parse(provider.endpoint);
      headers = {
        'content-type': 'application/json',
        'authorization': 'Bearer $apiKey',
      };
      payload = {
        'model': model,
        'messages': messages,
        'stream': false,
        'max_tokens': 4096,
      };
    }

    try {
      final response = await _client
          .post(uri, headers: headers, body: jsonEncode(payload))
          .timeout(const Duration(seconds: 90));
      dynamic decoded;
      try {
        decoded = jsonDecode(utf8.decode(response.bodyBytes));
      } on FormatException {
        throw ApiException(
          '${provider.name} returned invalid JSON (HTTP ${response.statusCode}).',
        );
      }
      if (response.statusCode < 200 || response.statusCode >= 300) {
        final detail = decoded is Map<String, dynamic>
            ? _providerError(decoded)
            : null;
        throw ApiException(
          '${provider.name} returned HTTP ${response.statusCode}'
          '${detail == null ? '.' : ': $detail'}',
        );
      }
      if (provider.gemini) return _geminiText(decoded, provider.name);
      return _openAiText(decoded, provider.name);
    } on ApiException {
      rethrow;
    } catch (error) {
      throw ApiException('Could not reach ${provider.name}: $error');
    }
  }

  String _providerError(Map<String, dynamic> response) {
    final error = response['error'];
    if (error is String) return error;
    if (error is Map<String, dynamic> && error['message'] is String) {
      return error['message'] as String;
    }
    return 'request failed';
  }

  String _openAiText(dynamic response, String providerName) {
    if (response is! Map<String, dynamic> ||
        response['choices'] is! List ||
        (response['choices'] as List).isEmpty) {
      throw ApiException('$providerName returned no response choices.');
    }
    final choice = (response['choices'] as List).first;
    final message = choice is Map<String, dynamic> ? choice['message'] : null;
    final content = message is Map<String, dynamic> ? message['content'] : null;
    if (content is String && content.trim().isNotEmpty) return content;
    if (content is List) {
      final text = content
          .whereType<Map<String, dynamic>>()
          .map((part) => part['text'])
          .whereType<String>()
          .join();
      if (text.trim().isNotEmpty) return text;
    }
    throw ApiException('$providerName returned an empty response.');
  }

  String _geminiText(dynamic response, String providerName) {
    if (response is! Map<String, dynamic> || response['candidates'] is! List) {
      throw ApiException('$providerName returned no response candidates.');
    }
    final candidates = response['candidates'] as List;
    if (candidates.isEmpty) {
      throw ApiException('$providerName returned no response.');
    }
    final content = candidates.first is Map<String, dynamic>
        ? (candidates.first as Map<String, dynamic>)['content']
        : null;
    final parts = content is Map<String, dynamic> ? content['parts'] : null;
    final text = parts is List
        ? parts
              .whereType<Map<String, dynamic>>()
              .map((part) => part['text'])
              .whereType<String>()
              .join()
        : '';
    if (text.trim().isEmpty) {
      throw ApiException('$providerName returned empty content.');
    }
    return text;
  }

  Future<WorkspaceListing> listWorkspace(String path) async {
    final result = await _get('/api/workspace/tree', query: {'path': path});
    final rawEntries = result['entries'];
    if (rawEntries is! List) {
      throw const ApiException('Workspace response is missing its entries.');
    }
    return WorkspaceListing(
      rootName: (result['rootName'] as String?) ?? 'Workspace',
      entries: [
        for (final value in rawEntries)
          if (value is Map<String, dynamic>) WorkspaceEntry.fromJson(value),
      ],
    );
  }

  Future<String> readFile(String path) async {
    final result = await _post('/api/workspace/read', {'path': path});
    final content = result['content'];
    if (content is! String) {
      throw const ApiException('The backend returned no file content.');
    }
    return content;
  }

  Future<void> writeFile(String path, String content) async {
    await _post('/api/workspace/write', {'path': path, 'content': content});
  }

  Future<ServerInfo> getServerInfo() async {
    final health = await _get('/api/health');
    return ServerInfo(service: (health['service'] as String?) ?? 'Plume');
  }

  Future<GitStatus> getGitStatus() async {
    final result = await _get('/api/git/status');
    return GitStatus(
      available: result['available'] as bool? ?? false,
      isRepository: result['isRepository'] as bool? ?? false,
      output: result['output'] as String? ?? '',
    );
  }

  Future<String> getGitDiff({String? path, bool staged = false}) async {
    final result = await _get(
      '/api/git/diff',
      query: {
        if (path != null && path.isNotEmpty) 'path': path,
        if (staged) 'staged': 'true',
      },
    );
    return result['diff'] as String? ?? '';
  }

  Future<ShellStatus> getShellStatus() async {
    final result = await _get('/api/shell/status');
    return ShellStatus(
      supported: result['supported'] as bool? ?? false,
      reason: result['reason'] as String? ?? 'Terminal is unavailable.',
    );
  }

  Future<List<MemoryRecord>> getMemories() async {
    final result = await _get('/api/memory');
    final rawMemories = result['memories'];
    if (rawMemories is! List) {
      throw const ApiException('Memory response is missing its entries.');
    }
    return [
      for (final item in rawMemories)
        if (item is Map<String, dynamic>) MemoryRecord.fromJson(item),
    ];
  }

  Future<MemoryRecord> addMemory(String content, {String type = 'fact'}) async {
    final result = await _post('/api/memory', {
      'content': content,
      'type': type,
    });
    return MemoryRecord.fromJson(result);
  }

  Future<void> deleteMemory(String id) async {
    await _delete('/api/memory/${Uri.encodeComponent(id)}');
  }

  Future<Map<String, Object?>> getSettings(String deviceId) async {
    final result = await _get('/api/settings', query: {'deviceId': deviceId});
    final settings = result['settings'];
    if (settings is! Map<String, dynamic>) {
      throw const ApiException('Settings response is missing its settings.');
    }
    return Map<String, Object?>.from(settings);
  }

  Future<void> saveSettings(
    String deviceId,
    Map<String, Object?> settings,
  ) async {
    await _put(
      '/api/settings',
      {'settings': settings},
      query: {'deviceId': deviceId},
    );
  }

  void close() => _client.close();
}

class MemoryRecord {
  const MemoryRecord({
    required this.id,
    required this.content,
    required this.type,
    required this.createdAt,
  });

  factory MemoryRecord.fromJson(Map<String, dynamic> json) {
    return MemoryRecord(
      id: json['id'] as String? ?? '',
      content: json['content'] as String? ?? '',
      type: json['type'] as String? ?? 'fact',
      createdAt: DateTime.tryParse(json['createdAt'] as String? ?? ''),
    );
  }

  final String id;
  final String content;
  final String type;
  final DateTime? createdAt;
}

class GitStatus {
  const GitStatus({
    required this.available,
    required this.isRepository,
    required this.output,
  });

  final bool available;
  final bool isRepository;
  final String output;
}

class ShellStatus {
  const ShellStatus({required this.supported, required this.reason});

  final bool supported;
  final String reason;
}

class WorkspaceListing {
  const WorkspaceListing({required this.rootName, required this.entries});

  final String rootName;
  final List<WorkspaceEntry> entries;
}

class WorkspaceEntry {
  const WorkspaceEntry({
    required this.name,
    required this.path,
    required this.isDirectory,
    required this.size,
  });

  factory WorkspaceEntry.fromJson(Map<String, dynamic> json) {
    return WorkspaceEntry(
      name: json['name'] as String? ?? '',
      path: json['path'] as String? ?? '',
      isDirectory: json['isDirectory'] as bool? ?? false,
      size: (json['size'] as num?)?.toInt() ?? 0,
    );
  }

  final String name;
  final String path;
  final bool isDirectory;
  final int size;
}

class ServerInfo {
  const ServerInfo({required this.service});

  final String service;
}
