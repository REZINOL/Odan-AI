import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const arg = process.argv[2] || 'patch';

const pkgPath = path.join(root, 'package.json');
const appJsonPath = path.join(root, 'app.json');
const versionTsPath = path.join(root, 'src', 'version.ts');

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));

function computeNextVersion(current, mode) {
  if (/^\d+\.\d+\.\d+$/.test(mode)) {
    return mode;
  }
  const [maj, min, pat] = current.split('.').map((n) => parseInt(n, 10) || 0);
  if (mode === 'major') return `${maj + 1}.0.0`;
  if (mode === 'minor') return `${maj}.${min + 1}.0`;
  if (mode === 'patch') return `${maj}.${min}.${pat + 1}`;
  throw new Error(
    `Invalid version argument "${mode}". Use patch, minor, major, or X.Y.Z.`
  );
}

const currentVersion = appJson.expo.version || pkg.version || '1.0.0';
const nextVersion = computeNextVersion(currentVersion, arg);
const nextVersionCode = (appJson.expo.android?.versionCode ?? 1) + 1;

pkg.version = nextVersion;
appJson.expo.version = nextVersion;
appJson.expo.android = appJson.expo.android || {};
appJson.expo.android.versionCode = nextVersionCode;
appJson.expo.ios = appJson.expo.ios || {};
appJson.expo.ios.buildNumber = String(nextVersionCode);

fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
fs.writeFileSync(appJsonPath, `${JSON.stringify(appJson, null, 2)}\n`, 'utf8');
fs.writeFileSync(
  versionTsPath,
  `export const APP_VERSION = '${nextVersion}';\n`,
  'utf8'
);

console.log(
  `Updated version: ${currentVersion} -> ${nextVersion} (versionCode: ${nextVersionCode})`
);
console.log(`Next step: git add -A && git commit -m "release: v${nextVersion}" && git tag v${nextVersion} && git push origin main --tags`);
