# Android build

The Android app packages the existing React frontend with Capacitor. It does
not use Flutter and does not bundle the Node backend.

## Requirements

- Node.js and npm
- Java 21
- Android SDK and platform tools

## Build a debug APK (Windows)

From `apps/plume/frontend`:

```powershell
npm install
$env:NODE_OPTIONS = '--max-old-space-size=3072'
npm run android:apk
```

The APK is written to
`android/app/build/outputs/apk/debug/app-debug.apk`.

To install it on a connected device with Android platform tools:

```powershell
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

## Backend connection

The frontend reads `VITE_API_BASE` at build time. If it is not set, it uses
`http://localhost:3001`, which refers to the Android device itself in the
installed app. Set `VITE_API_BASE` to the URL of a backend reachable from the
device before building:

```powershell
$env:VITE_API_BASE = 'https://your-backend.example'
npm run android:apk
```

The Node backend is a separate service and currently binds to loopback by
default. Exposing it to a phone or the public internet requires a properly
secured deployment; do not expose the development server directly.
