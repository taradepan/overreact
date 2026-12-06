import Link from "next/link";
import { privacy } from "@/content/copy";
import type { Product } from "@/lib/product";
import { siteConfig } from "@/site.config";
import styles from "./Privacy.module.css";

export function Privacy({ product }: { product: Product }) {
  // The permission and the site are read from the extension's manifest, not typed.
  const values = [product.permissions.join(", "), product.sites.join(", ")];
  return (
    <section id="privacy" aria-labelledby="privacy-title" className={styles.section}>
      <div className={`wrap ${styles.grid}`}>
        <header>
          <p className="eyebrow">{privacy.eyebrow}</p>
          <h2 id="privacy-title" className="section-title">{privacy.title}</h2>
          <p className="section-intro">{privacy.intro}</p>
          <div className={styles.links}>
            <Link href="/privacy">{privacy.policyLink}</Link>
            {siteConfig.repoUrl ? (
              <a href={siteConfig.repoUrl} rel="noopener">{privacy.sourceLink}</a>
            ) : null}
          </div>
        </header>
        <div>
          <dl className={styles.facts}>
            {privacy.facts.map((fact, i) => (
              <div key={fact.label} className={styles.fact}>
                <dt className="eyebrow">{fact.label}</dt>
                <dd>
                  <span className={styles.value} translate={values[i] ? "no" : undefined}>
                    {values[i] ?? fact.value}
                  </span>
                  <span className={styles.body}>{fact.body}</span>
                </dd>
              </div>
            ))}
          </dl>
          <p className={styles.none}>{privacy.none}</p>
        </div>
      </div>
    </section>
  );
}
