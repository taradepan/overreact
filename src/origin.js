// Whether a message's origin is one of the sites in the manifest's match patterns
// (such as "https://meet.google.com/*"). Scheme and host must both match; the port is not compared.

export function fromSite(origin, patterns) {
  try {
    const from = new URL(origin);
    return patterns.some((pattern) => {
      const site = new URL(pattern.replace('*', ''));
      return site.protocol === from.protocol && site.hostname === from.hostname;
    });
  } catch {
    return false;   // an opaque origin ("null") is no site at all
  }
}
