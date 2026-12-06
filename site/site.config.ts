// Every address the site links to. Fill in the three nulls when they exist; the install
// button and the source links switch state on their own (see lib/install.ts).

export type SiteConfig = {
  name: string;
  siteUrl: string;
  /** Chrome Web Store listing. */
  storeUrl: string | null;
  /** Public source repository. */
  repoUrl: string | null;
  /** A packaged build to download while the store listing is in review. */
  buildZipUrl: string | null;
  contact: string;
  maker: string;
  /** Added to the store link. The Chrome Web Store forwards these to Google Analytics, but only if the listing has opted in to it (Store listing > Additional metrics). */
  utm: { source: string; medium: string; campaign: string };
  /** Set to true only after a real two-person Meet call, with Meet's blur on, has been seen to work. Until then the page leaves out the two claims that depend on it. */
  realCallVerified: boolean;
};

export const siteConfig: SiteConfig = {
  name: "Overreact",
  siteUrl: "https://overreact.meme",
  storeUrl: null,
  repoUrl: "https://github.com/taradepan/overreact",
  buildZipUrl: null,
  contact: "hi@taradepan.dev",
  maker: "Taradepan R",
  utm: { source: "overreact.meme", medium: "website", campaign: "launch" },
  realCallVerified: false,
};
