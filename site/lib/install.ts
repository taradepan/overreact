// Decides what the install button shows, from the site config and the visitor's browser.
// Pure: no DOM, so it can be tested on its own.

import type { SiteConfig } from "../site.config.ts";
import { install } from "../content/copy.ts";

export type InstallState = {
  primary: { kind: "store" | "zip" | "send" | "none"; label: string; href: string | null };
  note: string | null;
  secondary: { label: string; href: string } | null;
};

/** The store link with the utm values the store's dashboard reports. */
export function storeHref(config: SiteConfig): string | null {
  if (!config.storeUrl) return null;
  const url = new URL(config.storeUrl);
  url.searchParams.set("utm_source", config.utm.source);
  url.searchParams.set("utm_medium", config.utm.medium);
  url.searchParams.set("utm_campaign", config.utm.campaign);
  return url.toString();
}

export function installState(config: SiteConfig, env: { mobile: boolean; chromium: boolean }): InstallState {
  const store = storeHref(config);

  // Not released anywhere yet: say so on every device, before offering to send a link.
  if (!store && !config.buildZipUrl) {
    return { primary: { kind: "none", label: install.none, href: null }, note: null, secondary: null };
  }
  if (env.mobile) {
    return {
      primary: { kind: "send", label: install.send, href: null },
      note: install.sendNote,
      secondary: store ? { label: install.storeLink, href: store } : null,
    };
  }
  if (store) {
    return {
      primary: { kind: "store", label: install.store, href: store },
      note: env.chromium ? null : install.notChrome,
      secondary: null,
    };
  }
  return {
    primary: { kind: "zip", label: install.zip, href: config.buildZipUrl },
    note: install.zipNote,
    secondary: null,
  };
}
