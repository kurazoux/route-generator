import { Generator } from "../components/generator";
import { PresetCard } from "../components/preset-card";
import { PRESET_SUMMARIES, type PresetSummary } from "../lib/presets";
import styles from "./page.module.css";

/**
 * Landing page.
 *
 * A thin server component: presentation copy plus the interactive generator.
 * The generator talks to the backend over HTTP; no scoring logic lives here.
 */
export default function HomePage() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <span className={styles.brand}>route-generator</span>
        <div className={styles.headerRight}>
          <a className={styles.devLink} href="/dev">
            dev-панель
          </a>
          <span className={styles.mode}>v0.1 · OSM</span>
        </div>
      </header>

      <section className={styles.hero}>
        <p className={styles.eyebrow}>Плейлист для прогулок</p>
        <h1 className={styles.title}>Куда поехать?</h1>
        <p className={styles.subtitle}>
          Скажи, чего хочется. Мы соберём маршрут под тебя и объясним, почему он подходит
          — а не просто нарисуем линию.
        </p>

        <Generator />
      </section>

      <section className={styles.banner} aria-label="Статус проекта">
        <strong>BRouter + OSM.</strong> Маршруты строятся по реальным дорогам, тропам и
        лестницам. Признаки покрытия, уклона и оживлённости считаются из тегов BRouter;
        POI, вода и зелень подключаются следующим слоем.
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Пресеты</h2>
        <div className={styles.grid}>
          {PRESET_SUMMARIES.map((preset: PresetSummary) => (
            <PresetCard
              key={preset.id}
              name={preset.name}
              description={preset.description}
            />
          ))}
        </div>
      </section>

      <footer className={styles.footer}>
        <span>Документы: VISION · FEATURES · PREFERENCES · METRICS</span>
        <span>Крым · v0.1</span>
      </footer>
    </main>
  );
}
