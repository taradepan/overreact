import { tryIt } from "@/content/copy";
import styles from "./TryIt.module.css";

const KEYS = "Alt+Shift+X";

function Body({ text }: { text: string }) {
  const parts = text.split(KEYS);
  return (
    <>
      {parts.flatMap((part, i) =>
        i === 0
          ? [part]
          : [
              <span key={i} translate="no">
                <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>X</kbd>
              </span>,
              part,
            ],
      )}
    </>
  );
}

export function TryIt() {
  return (
    <section id="try" aria-labelledby="try-title" className={styles.section}>
      <div className={`wrap ${styles.layout}`}>
        <div className={styles.head}>
          <p className="eyebrow">{tryIt.eyebrow}</p>
          <h2 id="try-title" className="section-title">
            {tryIt.title}
          </h2>
          <p className="section-intro">{tryIt.intro}</p>
        </div>
        <div>
          <ol className={styles.steps}>
            {tryIt.steps.map((step, i) => (
              <li key={step.title} className={styles.step}>
                <span className={`mono ${styles.num}`} aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                <div className={styles.copy}>
                  <h3>{step.title}</h3>
                  <p>
                    <Body text={step.body} />
                  </p>
                  {"link" in step && step.link ? (
                    <a href={step.link.href} rel="noopener" className={`mono ${styles.link}`} translate="no">
                      {step.link.label}
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
          <p className={styles.after}>{tryIt.after}</p>
        </div>
      </div>
    </section>
  );
}
