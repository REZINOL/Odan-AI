import { APP_VERSION } from '../version.ts';

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseUrl: string;
  apkUrl: string | null;
  releaseNotes: string;
}

export function getCurrentAppVersion(): string {
  return APP_VERSION;
}

export function normalizeVersion(version: string): string {
  return version.trim().replace(/^v/i, '');
}

export function compareSemver(a: string, b: string): number {
  const partsA = normalizeVersion(a)
    .split(/[.+-]/)
    .slice(0, 3)
    .map((n) => parseInt(n, 10) || 0);
  const partsB = normalizeVersion(b)
    .split(/[.+-]/)
    .slice(0, 3)
    .map((n) => parseInt(n, 10) || 0);

  for (let i = 0; i < 3; i += 1) {
    const numA = partsA[i] ?? 0;
    const numB = partsB[i] ?? 0;
    if (numA > numB) return 1;
    if (numA < numB) return -1;
  }
  return 0;
}

export function parseGithubRepo(input: string): string | null {
  const trimmed = input.trim().replace(/\/+$/, '');
  if (!trimmed) return null;

  const urlMatch = trimmed.match(
    /github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?$/i
  );
  if (urlMatch) {
    return urlMatch[1];
  }

  const slugMatch = trimmed.match(/^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)$/);
  return slugMatch ? slugMatch[1] : null;
}

export function extractLatestReleaseInfo(
  releaseJson: {
    tag_name?: string;
    name?: string;
    html_url?: string;
    body?: string;
    assets?: Array<{ name?: string; browser_download_url?: string }>;
  },
  currentVersion = getCurrentAppVersion()
): UpdateCheckResult {
  const latestRaw = releaseJson.tag_name || releaseJson.name || currentVersion;
  const latestVersion = normalizeVersion(latestRaw);
  const currentNorm = normalizeVersion(currentVersion);
  const hasUpdate = compareSemver(latestVersion, currentNorm) > 0;

  const apkAsset = releaseJson.assets?.find(
    (a) =>
      typeof a.name === 'string' &&
      a.name.toLowerCase().endsWith('.apk') &&
      typeof a.browser_download_url === 'string'
  );

  return {
    hasUpdate,
    currentVersion: currentNorm,
    latestVersion,
    releaseUrl: releaseJson.html_url || '',
    apkUrl: apkAsset?.browser_download_url ?? null,
    releaseNotes: releaseJson.body?.trim() ?? '',
  };
}

export async function checkLatestGithubRelease(
  repoInput: string,
  currentVersion = getCurrentAppVersion()
): Promise<UpdateCheckResult> {
  const repo = parseGithubRepo(repoInput);
  if (!repo) {
    throw new Error(
      'GitHub 저장소 형식이 올바르지 않습니다. (예: username/odan-ai)'
    );
  }

  const res = await fetch(
    `https://api.github.com/repos/${repo}/releases/latest`,
    {
      headers: {
        Accept: 'application/vnd.github+json',
      },
    }
  );

  if (res.status === 404) {
    throw new Error(
      '저장소 또는 등록된 Release를 찾을 수 없습니다. (먼저 GitHub Releases에 버전을 올려 주세요)'
    );
  }
  if (!res.ok) {
    throw new Error(`GitHub 업데이트 확인 실패 (HTTP ${res.status})`);
  }

  const json = (await res.json()) as {
    tag_name?: string;
    name?: string;
    html_url?: string;
    body?: string;
    assets?: Array<{ name?: string; browser_download_url?: string }>;
  };

  return extractLatestReleaseInfo(json, currentVersion);
}
