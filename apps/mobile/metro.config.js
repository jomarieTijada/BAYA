const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');
const { createReadStream } = require('node:fs');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);
// Only public validation settings live here. Keep the rest of Supabase outside Metro.
config.watchFolders.push(path.resolve(__dirname, '../../supabase/functions/_shared'));
// Metro handles /assets before Expo's public directory. Serve the active
// recognition bundle at the same URLs (and with the same bytes) as the PWA.
const model = require('./ml/bayaActiveModel.json');
const privateModel = ['v7a-standard','v8'].includes(model.id);
if (privateModel) {
  require('node:child_process').execFileSync(process.execPath, [path.join(__dirname,'scripts/select-model.mjs'),'--check']);
}
const modelRoot = path.posix.dirname(model.labelsUrl);
const recognitionAssets = new Set([
  ...Object.keys(model.sha256).map(file => modelRoot + '/' + file),
  ...model.runtimeFiles.map(file => model.runtimeBaseUrl + file),
]);
const enhance = config.server.enhanceMiddleware;
const types = { '.png': 'image/png', '.wasm': 'application/wasm', '.js': 'text/javascript', '.json': 'application/json' };
config.server.enhanceMiddleware = (middleware, server) => {
  const metro = enhance ? enhance(middleware, server) : middleware;
  return (req, res, next) => {
    // The JavaScript bundle also contains private reference data.
    if (privateModel && !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) {
      res.writeHead(403).end();
      return;
    }
    const url = req.url.split('?')[0];
    if (!recognitionAssets.has(url) || !['GET', 'HEAD'].includes(req.method)) {
      return metro(req, res, next);
    }
    res.setHeader('Content-Type', types[path.extname(url)] || 'application/octet-stream');
    // Larger reads avoid hundreds of round trips through Metro's busy event loop.
    const local = privateModel && url.startsWith(modelRoot+'/');
    const source = local ? path.join(__dirname,'model-bundles',model.id,url.slice(modelRoot.length+1)) : path.join(__dirname,'public',url);
    const stream = createReadStream(source, { highWaterMark: 2 * 1024 * 1024 });
    res.on('close', () => stream.destroy());
    stream.on('error', next).pipe(res);
  };
};
// The lifecycle adapter needs the same patched worker singleton as Expo SQLite.
// SDK 57 exposes package.json but has no public worker-disposal entry point.
const sqliteWorkerModule = path.join(path.dirname(require.resolve('expo-sqlite/package.json')), 'web/SQLiteModule.ts');
const defaultResolver = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  if (platform === 'web' && name === 'expo-sqlite/web/SQLiteModule') {
    return { type: 'sourceFile', filePath: sqliteWorkerModule };
  }
  return (defaultResolver ?? context.resolveRequest)(context, name, platform);
};
// Expo inlines these switches, so transformed modules must match both flags.
config.cacheVersion = `${config.cacheVersion}-${model.cacheKey}-word-preview-${process.env.EXPO_PUBLIC_BAYA_WORD_PREVIEW === '1' ? 'on' : 'off'}`;
config.cacheVersion += `-inference-worker-${process.env.EXPO_PUBLIC_BAYA_INFERENCE_WORKER === '1' ? 'on' : 'off'}`;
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
