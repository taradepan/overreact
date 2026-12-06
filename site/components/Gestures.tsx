import { gestures as copy, type Counts } from "@/content/copy";
import type { Gesture } from "@/lib/packs";
import styles from "./Gestures.module.css";

// A few gestures and the effect each one plays. The popup has the whole list.
export function Gestures({ gestures, counts }: { gestures: Gesture[]; counts: Counts }) {
  const featured = copy.featured.flatMap(({ id, what }) => {
    const gesture = gestures.find((g) => g.id === id);
    return gesture ? [{ ...gesture, what }] : [];
  });

  return (
    <section id="gestures" aria-labelledby="gestures-title" className={styles.section}>
      <div className="wrap">
        <div className={styles.head}>
          <p className="eyebrow">{copy.eyebrow}</p>
          <h2 id="gestures-title" className="section-title">
            {copy.title(counts)}
          </h2>
          <p className="section-intro">{copy.intro(counts)}</p>
        </div>
        <ol className={styles.list} aria-label={copy.listLabel}>
          {featured.map((g, i) => (
            <li key={g.id} className={styles.row}>
              <span className={`${styles.index} mono`} aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className={styles.hint}>{g.hint}</span>
              <span className={styles.effect}>
                <span className={styles.name}>{g.name}</span>
                <span className={styles.what}>{g.what}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className={styles.more}>
          {copy.more(counts.total - featured.length)} {copy.rules}
        </p>
      </div>
    </section>
  );
}
