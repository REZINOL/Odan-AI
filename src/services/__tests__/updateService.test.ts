import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareSemver,
  extractLatestReleaseInfo,
  parseGithubRepo,
} from '../updateService.ts';

test('compareSemver compares semantic versions accurately', () => {
  assert.equal(compareSemver('1.0.1', '1.0.0'), 1);
  assert.equal(compareSemver('v1.2.0', '1.1.9'), 1);
  assert.equal(compareSemver('1.0.0', 'v1.0.0'), 0);
  assert.equal(compareSemver('1.0.0', '1.0.1'), -1);
});

test('parseGithubRepo accepts owner/repo and full GitHub URLs', () => {
  assert.equal(parseGithubRepo('myuser/odan-ai'), 'myuser/odan-ai');
  assert.equal(
    parseGithubRepo('https://github.com/myuser/odan-ai.git'),
    'myuser/odan-ai'
  );
  assert.equal(
    parseGithubRepo('https://github.com/myuser/odan-ai/'),
    'myuser/odan-ai'
  );
  assert.equal(parseGithubRepo('invalid'), null);
});

test('extractLatestReleaseInfo finds .apk asset and detects update', () => {
  const info = extractLatestReleaseInfo(
    {
      tag_name: 'v1.1.0',
      html_url: 'https://github.com/myuser/odan-ai/releases/tag/v1.1.0',
      body: '음성 인식 개선',
      assets: [
        {
          name: 'checksums.txt',
          browser_download_url: 'https://example.com/checksums.txt',
        },
        {
          name: 'OdanAI-v1.1.0.apk',
          browser_download_url: 'https://example.com/OdanAI-v1.1.0.apk',
        },
      ],
    },
    '1.0.0'
  );

  assert.equal(info.hasUpdate, true);
  assert.equal(info.latestVersion, '1.1.0');
  assert.equal(info.currentVersion, '1.0.0');
  assert.equal(info.apkUrl, 'https://example.com/OdanAI-v1.1.0.apk');
  assert.equal(info.releaseNotes, '음성 인식 개선');
});
