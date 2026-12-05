# Plume Code for Android

The Android client and its Dart backend are kept together in this folder:

- `lib/` and `android/` contain the Flutter app and Android project.
- `backend/` contains the separate Dart Shelf service used for workspace and
  project operations. It runs on the computer that owns the workspace.

## Run the Android app

```powershell
Set-Location apps/plume/mobile
flutter pub get
flutter run
```

The Android emulator uses `http://10.0.2.2:8080` by default. The backend
address is fixed per app build rather than entered in Settings. For a physical
device, set the development computer's LAN address at launch:

```powershell
flutter run --dart-define=PLUME_API_BASE_URL=http://192.168.1.20:8080
```

Replace the example address with the computer's reachable LAN address and
allow network access to port 8080.

## Run the Dart backend

```powershell
Set-Location apps/plume/mobile/backend
dart pub get
$env:PLUME_WORKSPACE_ROOT = 'C:\path\to\your\project'
$env:PLUME_BIND_HOST = '0.0.0.0'
$env:PLUME_API_TOKEN = 'use-a-random-token-at-least-24-characters-long'
$env:PORT = '8080'
dart run bin/server.dart
```

Binding beyond localhost requires a backend token; enter the same token in
Android Settings. Keep the service behind a trusted network or TLS-terminating
proxy when accessing it over a network.

## Configure AI providers

Add provider API keys in the app's Settings. They are stored in Android secure
storage and sent directly from the app to the provider over HTTPS. They are not
embedded in the APK or sent to the Dart workspace service.

Supported providers: Groq, Google Gemini, OpenRouter, Ollama Cloud, and
OpenCode Zen. The mobile app does not import provider keys from desktop `.env`
files; enter them into Settings on the device.

## Build

```powershell
Set-Location apps/plume/mobile
flutter analyze lib test
flutter test
flutter build apk --debug
```

The debug APK is written to `build/app/outputs/flutter-apk/app-debug.apk`.
Release builds need a production Android signing configuration before
distribution.
