import type { FeatureView, PresetView } from "../lib/types";
import styles from "./preset-parameters.module.css";

/**
 * Render a preset as an explicit set of feature weights.
 *
 * This is the main idea the UI has to communicate: a preset is not a category,
 * it is a profile of weights applied to objective route features.
 */
export function PresetParameters({
  preset,
  features,
}: {
  preset: PresetView;
  features: ReadonlyMap<string, FeatureView>;
}) {
  const maxWeight = Math.max(
    ...preset.parameters.map((parameter) => Math.abs(parameter.weight)),
    0.001,
  );

  return (
    <div className={styles.parameters}>
      <div className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Пресет — это набор весов</p>
          <h2 className={styles.title}>{preset.name}</h2>
          <p className={styles.description}>{preset.description}</p>
        </div>
        <span className={styles.exploration}>
          эксперимент {Math.round(preset.exploration * 100)}%
        </span>
      </div>

      <ul className={styles.list}>
        {preset.parameters.map((parameter) => {
          const positive = parameter.weight >= 0;
          const width = (Math.abs(parameter.weight) / maxWeight) * 100;
          const meta = features.get(parameter.feature);

          return (
            <li
              key={parameter.feature}
              className={styles.parameter}
              title={meta?.hint ?? parameter.feature}
            >
              <span className={styles.label}>{meta?.label ?? parameter.feature}</span>
              <span className={styles.bar} aria-hidden="true">
                <span
                  className={positive ? styles.fill : styles.fillNegative}
                  style={{ width: `${width}%` }}
                />
              </span>
              <span className={positive ? styles.value : styles.valueNegative}>
                {parameter.weight > 0 ? "+" : ""}
                {parameter.weight.toFixed(1)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
