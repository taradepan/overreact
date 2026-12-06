import { ticker } from "@/content/copy";
import type { Gesture } from "@/lib/packs";
import styles from "./Ticker.module.css";

// A band of gesture names under the hero. It slides sideways as the page scrolls.
export function Ticker({ gestures }: { gestures: Gesture[] }) {
  const items = ticker.items.filter((item) => gestures.some((g) => g.id === item.id));
  return (
    <div className={styles.band}>
      <ul aria-label={ticker.label} className={styles.track}>
        {items.map((item) => (
          <li key={item.id}>{item.label}</li>
        ))}
      </ul>
    </div>
  );
}
