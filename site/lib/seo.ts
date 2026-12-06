import type { Metadata, Viewport } from "next";
import { siteConfig } from "@/site.config";
import { meta, type FaqItem } from "@/content/copy";
import type { Product } from "@/lib/product";

export const viewport: Viewport = { themeColor: "#0c0c0b", colorScheme: "dark" };

/** The title, description, address and share tags of one page. A page that sets only some of these would inherit the home page's for the rest. */
export function pageMetadata(page: { title: string; description: string; path: string }): Metadata {
  const { title, description, path } = page;
  // app/opengraph-image.jpg, named here because a page that sets its own share tags does not
  // inherit the image from the file.
  const images = [{ url: "/opengraph-image.jpg", width: 1200, height: 630, alt: meta.shareAlt }];
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: siteConfig.name, title, description, url: path, locale: "en_US", images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export function siteMetadata(): Metadata {
  return {
    metadataBase: new URL(siteConfig.siteUrl),
    ...pageMetadata({ title: meta.title, description: meta.description, path: "/" }),
    robots: { index: true, follow: true },
    applicationName: siteConfig.name,
    authors: [{ name: siteConfig.maker }],
    creator: siteConfig.maker,
  };
}

export function jsonLdGraph(product: Product, questions: FaqItem[]): object {
  const { siteUrl } = siteConfig;
  const person = { "@id": `${siteUrl}/#maker` };
  const graph = [
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      url: siteUrl,
      name: siteConfig.name,
      description: meta.description,
      inLanguage: "en",
      publisher: person,
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${siteUrl}/#app`,
      name: siteConfig.name,
      alternateName: product.storeTitle,
      description: product.description,
      applicationCategory: "BrowserApplication",
      softwareRequirements: `Chrome ${product.minChrome} or newer`,
      softwareVersion: product.version,
      isAccessibleForFree: true,
      license: "https://opensource.org/license/mit",
      offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
      author: person,
      url: siteUrl,
      installUrl: siteConfig.storeUrl,
      sameAs: siteConfig.repoUrl ? [siteConfig.repoUrl] : null,
    },
    {
      "@type": "Person",
      "@id": `${siteUrl}/#maker`,
      name: siteConfig.maker,
      email: siteConfig.contact,
    },
    {
      "@type": "FAQPage",
      "@id": `${siteUrl}/#faq`,
      mainEntity: questions.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    },
  ];
  return { "@context": "https://schema.org", "@graph": graph.map(withoutNulls) };
}

function withoutNulls(node: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(node).filter(([, value]) => value !== null));
}
