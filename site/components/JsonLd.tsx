import { jsonLdGraph } from "@/lib/seo";
import type { FaqItem } from "@/content/copy";
import type { Product } from "@/lib/product";

export function JsonLd({ product, questions }: { product: Product; questions: FaqItem[] }) {
  const graph = jsonLdGraph(product, questions);
  return (
    <script
      type="application/ld+json"
      // Our own data; "<" is escaped so nothing can close the script tag early.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, "\\u003c") }}
    />
  );
}
