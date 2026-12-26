import styles from './Segmented.module.css';

export interface Segment<T extends string> {
  value: T;
  label: string;
  /** Shown in place of the label, which then names the button and its tooltip. */
  icon?: string;
  disabled?: boolean;
  title?: string;
}

interface Props<T extends string> {
  /** What is being chosen, for a screen reader. */
  label: string;
  segments: readonly Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** Chooses one of a few ways to show the same things. For switching what is shown, see `Tabs`. */
export function Segmented<T extends string>({
  label,
  segments,
  value,
  onChange,
  className = '',
}: Props<T>) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset draws a border and takes a legend.
    <div role="group" aria-label={label} className={`${styles.segmented} ${className}`}>
      {segments.map((s) => (
        <button
          key={s.value}
          type="button"
          aria-pressed={s.value === value}
          aria-label={s.icon && s.label}
          title={s.title ?? (s.icon && s.label)}
          disabled={s.disabled}
          onClick={() => onChange(s.value)}
        >
          {s.icon ?? s.label}
        </button>
      ))}
    </div>
  );
}
