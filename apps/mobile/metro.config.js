const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);
// Expo inlines the web preview switch. Never reuse transformed modules across
// preview and ordinary builds, even when exporting them to different folders.
config.cacheVersion = `${config.cacheVersion}-word-preview-${process.env.EXPO_PUBLIC_BAYA_WORD_PREVIEW === '1' ? 'on' : 'off'}`;
config.transformer.assetPlugins = [
  ...(config.transformer.assetPlugins ?? []),
  require.resolve('./scripts/export-font-path.cjs'),
];

// Keep bundled media explicit so native builds and Expo Go resolve local files.
for (const extension of ['mp4', 'wasm']) {
  if (!config.resolver.assetExts.includes(extension)) {
    config.resolver.assetExts.push(extension);
  }
}

// Experiments must never enter an application bundle.
config.resolver.blockList = [/[/\\](sandbox|dev-assets)[/\\]/];

module.exports = config;
