import Link from "next/link";
import { header } from "@/content/copy";
import { siteConfig } from "@/site.config";
import { InstallButton } from "@/components/InstallButton";
import styles from "./Header.module.css";

export function Header() {
  return (
    <header className={styles.header}>
      <div className={`wrap ${styles.bar}`}>
        <Link href="/" className={styles.wordmark} translate="no">
          {siteConfig.name}
        </Link>
        <nav aria-label="Main" className={styles.nav}>
          {header.nav.map((item) => (
            <a key={item.href} href={item.href} className={`${styles.link} ${styles.section}`}>
              {item.label}
            </a>
          ))}
          {siteConfig.repoUrl ? (
            <a href={siteConfig.repoUrl} rel="noopener" className={`${styles.link} ${styles.section}`}>
              {header.source}
            </a>
          ) : null}
          <InstallButton size="small" />
        </nav>
      </div>
    </header>
  );
}
