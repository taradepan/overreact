// Facts about the extension, read from its manifest.

import { readProjectJson } from "./project.ts";

export type Product = {
  version: string;
  minChrome: string;
  storeTitle: string;
  description: string;
  permissions: string[];
  /** Host names the extension runs on. */
  sites: string[];
};

type Manifest = {
  version: string;
  minimum_chrome_version: string;
  name: string;
  description: string;
  permissions: string[];
  content_scripts: { matches: string[] }[];
};

export function readProduct(): Product {
  const manifest = readProjectJson<Manifest>("manifest.json");
  const hosts = manifest.content_scripts.flatMap((script) => script.matches).map((match) => new URL(match.replace("/*", "/")).hostname);
  return {
    version: manifest.version,
    minChrome: manifest.minimum_chrome_version,
    storeTitle: manifest.name,
    description: manifest.description,
    permissions: manifest.permissions,
    sites: [...new Set(hosts)],
  };
}
