import { REPO } from "./repo";

export type Build = { name: string; url: string; size: number };

export type Release = {
  version: string;
  url: string;
  date: string;
  mac: Build[];
  windows: Build[];
  linux: Build[];
};

type GitHubRelease = {
  tag_name: string;
  html_url: string;
  published_at: string;
  draft: boolean;
  prerelease: boolean;
  assets: { name: string; browser_download_url: string; size: number }[];
};

// What electron-builder.yml makes for each platform
const PLATFORM: [keyof Pick<Release, "mac" | "windows" | "linux">, RegExp][] =
  [
    ["mac", /\.(dmg|zip)$/i],
    ["windows", /\.exe$/i],
    ["linux", /\.(AppImage|deb|snap)$/i],
  ];

/** The newest published release on GitHub, or null while there are none */
export async function latestRelease(): Promise<Release | null> {
  try {
    const response = await fetch(
      `https://api.github.com/repos/${REPO}/releases?per_page=10`,
      {
        headers: { Accept: "application/vnd.github+json" },
        // Look again at most once an hour
        next: { revalidate: 3600 },
      },
    );
    if (!response.ok) return null;

    const releases = (await response.json()) as GitHubRelease[];
    const release = releases.find((r) => !r.draft && !r.prerelease);
    if (!release) return null;

    const result: Release = {
      version: release.tag_name.replace(/^v/, ""),
      url: release.html_url,
      date: release.published_at,
      mac: [],
      windows: [],
      linux: [],
    };
    for (const asset of release.assets) {
      // Update metadata and block maps aren't for people
      if (/\.(yml|blockmap)$/i.test(asset.name)) continue;
      const platform = PLATFORM.find(([, pattern]) => pattern.test(asset.name));
      if (platform)
        result[platform[0]].push({
          name: asset.name,
          url: asset.browser_download_url,
          size: asset.size,
        });
    }
    return result;
  } catch {
    return null;
  }
}
