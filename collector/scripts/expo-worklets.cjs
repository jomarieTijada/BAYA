// Expo 57.0.14's Android bridge calls executeSync from its nested Worklets 0.10.
// Android autolinks the 0.12.1 runtime used by Reanimated 4.6, where this is runSync.
const fs = require('node:fs');
const path = require('node:path');
const modules = path.join(__dirname, '..', 'node_modules');
const core = path.join(modules, 'expo/node_modules/expo-modules-core');
const runtime = path.join(modules, 'react-native-worklets');
if (require(path.join(core, 'package.json')).version === '57.0.14' &&
    require(path.join(runtime, 'package.json')).version === '0.12.1') {
  const file = path.join(core, 'android/src/main/cpp/worklets/WorkletJSCallInvoker.cpp');
  const code = fs.readFileSync(file, 'utf8');
  if (code.includes('workletRuntime->executeSync(')) {
    fs.writeFileSync(file, code.replace('workletRuntime->executeSync(', 'workletRuntime->runSync('));
  }
}
