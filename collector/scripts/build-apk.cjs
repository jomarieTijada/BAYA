const { spawnSync } = require('node:child_process');
const { copyFileSync, existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const mobile = path.join(root, 'apps/mobile');
const android = path.join(mobile, 'android');
const { expo } = require('../apps/mobile/app.json');

function run(cwd, command, args) {
  const result = spawnSync(command, args, {
    cwd, stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'production', EXPO_NO_TELEMETRY: '1', CI: '1' },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}

// Only generate a missing native project. Rebuilds should preserve native edits and compiled objects.
if (!existsSync(android)) {
  run(mobile, process.execPath, [require.resolve('expo/bin/cli'), 'prebuild', '--platform', 'android', '--no-install']);
}
const windows = process.platform === 'win32';
run(android, windows ? 'cmd.exe' : './gradlew', [
  ...(windows ? ['/d', '/c', 'gradlew.bat', '--init-script', '../../../scripts/windows.gradle'] : []),
  ':app:assembleRelease', '-PreactNativeArchitectures=arm64-v8a', '--max-workers=3',
  ...(process.argv.includes('--offline') ? ['--offline'] : []),
]);

const folder = path.join(android, 'app/build/outputs/apk/release');
const metadata = JSON.parse(readFileSync(path.join(folder, 'output-metadata.json'), 'utf8'));
const apk = metadata.elements.find(entry =>
  entry.versionName === expo.version && entry.versionCode === expo.android.versionCode);
if (!apk || metadata.applicationId !== expo.android.package) throw Error('Unexpected APK version or package');
const output = path.join(root, 'BAYA_DATA_GATHERING_v' + expo.version + '.apk');
copyFileSync(path.join(folder, apk.outputFile), output);
console.log('Built ' + output);
