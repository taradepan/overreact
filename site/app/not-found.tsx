import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { notFound } from "@/content/copy";
import styles from "./not-found.module.css";

export const metadata: Metadata = {
  title: "Page not found | Overreact",
  robots: { index: false },
  // Not the home page: do not inherit its canonical address.
  alternates: { canonical: null },
};

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="main">
        <div className={`wrap ${styles.content}`}>
          <p className={styles.eyebrow}>404</p>
          <h1 className={styles.title}>{notFound.title}</h1>
          <p className={styles.body}>{notFound.body}</p>
          <Link className={`button button-secondary ${styles.home}`} href="/">
            {notFound.home}
          </Link>
        </div>
      </main>
      <Footer />
    </>
  );
}
