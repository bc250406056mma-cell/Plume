import 'dart:io';

import 'package:plume_mobile_backend/server.dart';
import 'package:shelf/shelf.dart';
import 'package:shelf/shelf_io.dart';

Future<void> main() async {
  final bindHost = Platform.environment['PLUME_BIND_HOST'] ?? '127.0.0.1';
  final token = Platform.environment['PLUME_API_TOKEN'];
  final address = InternetAddress.tryParse(bindHost);
  if (address == null) {
    stderr.writeln('PLUME_BIND_HOST must be an IP address.');
    exitCode = 64;
    return;
  }
  if (!address.isLoopback && (token == null || token.trim().length < 24)) {
    stderr.writeln(
      'Binding to a non-loopback address requires PLUME_API_TOKEN '
      'with at least 24 characters.',
    );
    exitCode = 64;
    return;
  }

  final port = int.tryParse(Platform.environment['PORT'] ?? '8080');
  if (port == null || port < 1 || port > 65535) {
    stderr.writeln('PORT must be between 1 and 65535.');
    exitCode = 64;
    return;
  }

  final handler = Pipeline()
      .addMiddleware(logRequests())
      .addMiddleware(_authMiddleware(token))
      .addHandler(buildHandler(apiToken: token));
  final server = await serve(handler, address, port);
  stdout.writeln(
    'Plume Dart API listening on ${server.address.address}:${server.port}',
  );
}

Middleware _authMiddleware(String? token) {
  return (innerHandler) {
    return (request) {
      if (request.method == 'OPTIONS') return innerHandler(request);
      if (token == null || token.isEmpty) return innerHandler(request);
      final supplied = request.headers['authorization'];
      if (supplied != 'Bearer $token') {
        return Response(
          HttpStatus.unauthorized,
          body: '{"error":"Unauthorized"}',
          headers: const {'content-type': 'application/json; charset=utf-8'},
        );
      }
      return innerHandler(request);
    };
  };
}
