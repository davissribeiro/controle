import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.davissribeiro.controle',
  appName: 'Controle',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    LocalNotifications: {
      iconColor: '#0F766E',
      presentationOptions: ['badge', 'sound', 'banner', 'list'],
    },
  },
};

export default config;
