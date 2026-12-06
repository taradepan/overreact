import { hero } from "@/content/copy";
import type { Gesture } from "@/lib/packs";
import { InstallButton } from "@/components/InstallButton";
import { Ticker } from "@/components/Ticker";
import styles from "./Hero.module.css";

export function Hero({ gestures }: { gestures: Gesture[] }) {
  return (
    <section id="top" className={styles.hero}>
      <div className="wrap">
        <p className="eyebrow">{hero.eyebrow}</p>
        <h1 className={styles.title}>
          <span className={styles.calm}>{hero.title[0]}</span>{" "}
          <span className={styles.loud}>{hero.title[1]}</span>
        </h1>
        <div className={styles.grid}>
          <p className={styles.lead}>{hero.lead}</p>
          <div className={styles.get}>
            <InstallButton size="large" />
            <p className={styles.ask}>{hero.ask}</p>
            <p className={styles.trust}>
              <span className={styles.dot} aria-hidden="true" />
              {hero.trust}
            </p>
          </div>
        </div>
      </div>
      <Ticker gestures={gestures} />
    </section>
  );
}
