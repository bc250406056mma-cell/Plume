import type { CapacitorConfig } from '@capacitor/cli';

// The app is a native shell around the deployed site: same-origin /api calls,
// keys stay server-side, and every push updates the live build automatically.
const config: CapacitorConfig = {
  appId: 'com.plume.chat',
  appName: 'Plume',
  webDir: 'dist',
  server: {
    url: 'https://plume-xi-sable.vercel.app',
    cleartext: false,
    allowNavigation: ['plume-xi-sable.vercel.app'],
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
