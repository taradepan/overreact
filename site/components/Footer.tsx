import Link from "next/link";
import { footer } from "@/content/copy";
import { siteConfig } from "@/site.config";
import styles from "./Footer.module.css";

export function Footer() {
  const { repoUrl, contact, name } = siteConfig;
  return (
    <footer className={styles.footer}>
      <div className="wrap">
        <div className={styles.row}>
          <p>
            <span className={styles.name} translate="no">
              {name}
            </span> {footer.maker}
          </p>
          <nav aria-label="Footer" className={styles.nav}>
            <Link href="/privacy">{footer.links.privacy}</Link>
            {repoUrl && <a href={repoUrl}>{footer.links.source}</a>}
            {repoUrl && <a href={`${repoUrl}/blob/main/CONTRIBUTING.md`}>{footer.links.contribute}</a>}
            <a href={`mailto:${contact}`}>{footer.links.contact}</a>
          </nav>
        </div>
        <p className={styles.trademark}>{footer.site}</p>
        <p className={styles.trademark}>{footer.trademark}</p>
      </div>
    </footer>
  );
}
