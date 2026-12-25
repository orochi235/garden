import type { EntryFlag } from '@eric/planner';
import styles from './FlagLine.module.css';

function flagText(flag: EntryFlag, zone: string | null): string {
  return {
    'needs-date': "Set a planting date to see this crop's schedule.",
    'outside-window': 'Outside the usual window for your frost dates.',
    'after-window': 'Later than the dates our sources give.',
    'not-hardy': `Won't survive a zone ${zone} winter outdoors.`,
    'frost-any-month': 'It can freeze in any month here. Be ready to cover this.',
    'no-timing': 'No timing data for this crop.',
  }[flag];
}

/** One of the plan's warnings, about a crop's own card, or about the plants it names. */
export function FlagLine({
  flag,
  zone,
  names,
}: {
  flag: EntryFlag;
  zone: string | null;
  names?: string[];
}) {
  const text = flagText(flag, zone);
  return (
    <p className={flag === 'after-window' ? styles.note : styles.warning}>
      {names ? `${text.replace(/\.$/, '')}: ${names.join('; ')}` : text}
    </p>
  );
}
