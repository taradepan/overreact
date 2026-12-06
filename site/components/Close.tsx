import { InstallButton } from "@/components/InstallButton";
import { close } from "@/content/copy";
import type { Product } from "@/lib/product";
import styles from "./Close.module.css";

export function Close({ product }: { product: Product }) {
  return (
    <section id="get" aria-labelledby="get-title" className={styles.section}>
      <div className="wrap">
        <h2 id="get-title" className={styles.title}>
          <span>{close.title[0]}</span>{" "}
          <span className={styles.loud}>{close.title[1]}</span>
        </h2>
        <p className={styles.body}>{close.body}</p>
        <div className={styles.actions}>
          <InstallButton size="large" />
        </div>
        <ul className={styles.meta}>
          {close.meta({ version: product.version, minChrome: product.minChrome }).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
