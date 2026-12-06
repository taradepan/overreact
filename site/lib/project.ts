// The extension lives one folder up. The site reads its files at build time and never copies
// them by hand, so the page cannot drift from the product. Builds and tests run from site/.

import { readFileSync } from "node:fs";
import path from "node:path";

export const projectPath = (...parts: string[]) => path.resolve(process.cwd(), "..", ...parts);

export const readProjectFile = (...parts: string[]) => readFileSync(projectPath(...parts), "utf8");

export const readProjectJson = <T>(...parts: string[]) => JSON.parse(readProjectFile(...parts)) as T;
