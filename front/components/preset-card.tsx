import styles from "./preset-card.module.css";

/** Props for a single preset card. */
export interface PresetCardProps {
  readonly name: string;
  readonly description: string;
}

/** Presentational card for a built-in weight profile. */
export function PresetCard({ name, description }: PresetCardProps) {
  return (
    <article className={styles.card}>
      <h3 className={styles.name}>{name}</h3>
      <p className={styles.description}>{description}</p>
      <span className={styles.tag}>профиль весов</span>
    </article>
  );
}
