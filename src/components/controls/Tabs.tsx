import styles from './Tabs.module.css';

interface Props<T extends string> {
  tabs: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** Switches what a page or panel shows. For another way to show the same things, see `Segmented`. */
export function Tabs<T extends string>({ tabs, value, onChange, className = '' }: Props<T>) {
  return (
    <div role="tablist" className={`${styles.tabs} ${className}`}>
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={tab.value === value}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
