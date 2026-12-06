import { faq, type FaqItem } from "@/content/copy";
import styles from "./Faq.module.css";

export function Faq({ items }: { items: FaqItem[] }) {
  return (
    <section id="faq" aria-labelledby="faq-title" className={styles.section}>
      <div className={`wrap ${styles.layout}`}>
        <header className={styles.head}>
          <p className="eyebrow">{faq.eyebrow}</p>
          <h2 id="faq-title" className="section-title">{faq.title}</h2>
        </header>

        <div className={styles.list}>
          {items.map((item) => (
            <details key={item.id} name="faq" id={`faq-${item.id}`} className={styles.item}>
              <summary className={styles.summary}>
                <h3 className={styles.question}>{item.question}</h3>
                <svg className={styles.icon} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M8 2v12M2 8h12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </summary>
              <p className={styles.answer}>{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
