import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { meta, privacyPage } from "@/content/copy";
import { readPolicy } from "@/lib/policy";
import { pageMetadata } from "@/lib/seo";
import styles from "./page.module.css";

const nodes = readPolicy();
const heading = nodes.find((node) => node.type === "h1");

export const metadata: Metadata = pageMetadata({
  title: `${heading && heading.type === "h1" ? heading.text : "Privacy"} | Overreact`,
  description: meta.privacyDescription,
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <>
      <Header />
      <main id="main">
        <div className="wrap">
          <article className={styles.article}>
            <Link className={styles.back} href="/">
              {privacyPage.back}
            </Link>
            {nodes.map((node, i) => {
              switch (node.type) {
                case "h1":
                  return (
                    <h1 key={i} className={styles.h1}>
                      {node.text}
                    </h1>
                  );
                case "h2":
                  return (
                    <h2 key={i} className={styles.h2}>
                      {node.text}
                    </h2>
                  );
                case "p":
                  return (
                    <p key={i} className={styles.p}>
                      {node.text}
                    </p>
                  );
                case "ul":
                  return (
                    <ul key={i} className={styles.ul}>
                      {node.items.map((item, j) => (
                        <li key={j}>{item}</li>
                      ))}
                    </ul>
                  );
              }
            })}
            <p className={styles.source}>{privacyPage.source}</p>
          </article>
        </div>
      </main>
      <Footer />
    </>
  );
}
