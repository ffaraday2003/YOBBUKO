import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'YOBBUKO',
  slug: 'yobbuko',
  scheme: 'yobbuko',
  version: '0.2.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  newArchEnabled: true,
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'sn.yobbuko.app',
    infoPlist: {
      NSLocationWhenInUseUsageDescription:
        'YOBBUKO utilise votre position pour renseigner le point de retrait ou partager la position du livreur pendant une course active.'
    }
  },
  android: {
    package: 'sn.yobbuko.app',
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'],
    adaptiveIcon: { backgroundColor: '#142B3B' },
    ...(process.env.GOOGLE_MAPS_API_KEY
      ? { config: { googleMaps: { apiKey: process.env.GOOGLE_MAPS_API_KEY } } }
      : {})
  },
  plugins: [
    ['expo-location', {
      locationWhenInUsePermission:
        'Autoriser YOBBUKO à utiliser votre position pour organiser les livraisons.'
    }]
  ]
};

export default config;
