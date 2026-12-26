module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ['expo-location', { locationWhenInUsePermission: 'YOBBUKO utilise votre position uniquement lorsque vous êtes en ligne ou effectuez une livraison, afin de vous attribuer des courses et d’informer le client.' }],
    ...(config.plugins ?? []),
    ...(process.env.GOOGLE_MAPS_API_KEY
      ? [['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY }]]
      : []),
  ],
});
