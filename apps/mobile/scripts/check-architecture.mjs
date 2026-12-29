import { readdirSync, readFileSync } from 'node:fs';
import { posix as path } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const roots = ['app', 'presentation', 'application', 'data', 'content', 'ml', 'constants', 'types'];
const files = new Set(roots.flatMap(root => readdirSync(root, { recursive: true })
  .map(name => path.join(root, name.replaceAll('\\', '/')))
  .filter(name => /\.tsx?$/.test(name) && !/\/__tests__\/|\.(test|spec|d)\.tsx?$/.test(name))));
const errors = new Set();
// Expo Router discovers app/ at the mobile root. All other views live under presentation/.
const isUI = file => /^(app|presentation)\//.test(file);
const isStorage = file => /^(data\/|ml\/modelAssets)/.test(file);
const allowsSql = file => file.startsWith('data/database/');
const isCloudData = file => file.startsWith('data/cloud/');
const localLearning = file => /^(content|application\/(services|achievements|rewards|characterActivities|wordRecognition))\//.test(file);
const imports = new Map();

for (const file of files) {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
  const edges = [];
  imports.set(file, edges);
  function visit(node) {
    let spec, typeOnly = false;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      spec = node.moduleSpecifier;
      const bindings = ts.isImportDeclaration(node) ? node.importClause?.namedBindings : node.exportClause;
      const namedTypes = bindings && 'elements' in bindings && bindings.elements.length > 0 &&
        bindings.elements.every(element => element.isTypeOnly);
      typeOnly = node.isTypeOnly || node.importClause?.isTypeOnly || (!node.importClause?.name && namedTypes);
    } else if (ts.isImportTypeNode(node)) {
      spec = node.argument.literal;
      typeOnly = true;
    } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      spec = node.arguments[0];
    }
    if (spec && ts.isStringLiteralLike(spec)) edges.push({ ref: spec.text, typeOnly });
    if (!isCloudData(file) && ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
      && (node.expression.name.text === 'rpc' || node.expression.getText(source).endsWith('.functions.invoke')))
      errors.add(file + ' calls the remote API outside data/cloud');
    if (ts.isIdentifier(node)) {
      if (localLearning(file) && node.text === 'fetch') errors.add(file + ' requires network access for local learning');
      if (isUI(file) && /^(getReadyDatabase|getDatabaseConnection|openDatabaseAsync|localStorage|sessionStorage|indexedDB|fetch)$/.test(node.text))
        errors.add(file + ' accesses ' + node.text);
      if (!allowsSql(file) && /^(getAllAsync|getFirstAsync|runAsync|execAsync|prepareAsync)$/.test(node.text))
        errors.add(file + ' performs SQL');
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}

// Match Metro's web overrides separately so mutually exclusive modules cannot form a false cycle.
for (const web of [false, true]) {
  const graph = new Map();
  for (const [file, edges] of imports) {
    const targets = [];
    graph.set(file, targets);
    for (const { ref, typeOnly } of edges) {
      if (!isCloudData(file) && ref.startsWith('@supabase/')) errors.add(file + ' imports the cloud SDK outside data/cloud');
      if (isUI(file) && /^(expo-sqlite|expo-secure-store|@supabase\/|@litertjs\/)/.test(ref))
        errors.add(file + ' imports ' + ref);
      if (!isUI(file) && /^(react|expo-router)$/.test(ref)) errors.add(file + ' imports ' + ref);
      if (!ref.startsWith('.') && !ref.startsWith('@/')) continue;
      const name = ref.startsWith('@/') ? ref.slice(2) : path.join(path.dirname(file), ref);
      const extensions = web ? ['.web.ts', '.web.tsx', '.ts', '.tsx'] : ['.ts', '.tsx'];
      const target = [name, ...[name, name + '/index'].flatMap(base => extensions.map(ext => base + ext))]
        .find(candidate => files.has(candidate));
      if (!target) continue;
      if (!isUI(file) && isUI(target)) errors.add(file + ' depends on presentation ' + target);
      if (isUI(file) && isStorage(target))
        errors.add(file + ' bypasses services via ' + target);
      if (/^(data|content)\//.test(file) && target.startsWith('application/'))
        errors.add(file + ' imports application code ' + target);
      if (localLearning(file) && !typeOnly && /^(data\/cloud|application\/cloud)\//.test(target))
        errors.add(file + ' depends on cloud services for local learning');
      if (!typeOnly) targets.push(target);
    }
  }
  const visited = new Set(), stack = [];
  function walk(file) {
    if (stack.includes(file)) errors.add('Cycle ' + [...stack.slice(stack.indexOf(file)), file].join(' -> '));
    if (visited.has(file)) return;
    visited.add(file);
    stack.push(file);
    for (const next of graph.get(file)) walk(next);
    stack.pop();
  }
  for (const file of files) walk(file);
}

for (const error of errors) console.error(error);
console.log('Checked %d mobile sources, %d architecture violations', files.size, errors.size);
if (errors.size) process.exitCode = 1;
