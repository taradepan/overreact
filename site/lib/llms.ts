// The text of /llms.txt, in the layout llmstxt.org describes: a title, a summary in a
// blockquote, free text, then one "##" section that lists the site's pages.

import { faq, hero, llms, type Counts } from "../content/copy.ts";
import { siteConfig } from "../site.config.ts";
import type { Product } from "./product.ts";

export function llmsText(product: Product, counts: Counts): string {
  const { name, siteUrl } = siteConfig;
  const questions = faq.items({ minChrome: product.minChrome, counts });
  const lines = [
    `# ${name}`,
    "",
    `> ${hero.lead}`,
    "",
    ...[...llms.facts(product), hero.trust].map((fact) => `- ${fact}`),
    "",
    `### ${llms.questions}`,
    "",
    ...questions.flatMap((q) => [`**${q.question}**`, q.answer, ""]),
    `## ${llms.pages}`,
    "",
    `- [${name}](${siteUrl}/): ${llms.home}`,
    `- [${llms.privacy}](${siteUrl}/privacy): ${llms.privacyNote}`,
    "",
  ];
  // The page uses no-break spaces to keep "22.5 MB" on one line. Plain text does not need them.
  return lines.join("\n").replaceAll("\u00a0", " ");
}
