import { type ComponentProps, useEffect, useRef } from 'react';
import { DateField } from '../plan/EntryDateFields';
import styles from './PlantPlan.module.css';

/** Whether a key can open the calendar, which takes the keys after it, rather than change the date. */
const opensCalendar = ({ key, altKey }: KeyboardEvent) =>
  key === ' ' || key === 'Enter' || key === 'F4' || (altKey && key === 'ArrowDown');

/**
 * A `DateField` that reports each edit once, when it is finished, so that each is one undo step. A
 * date picked from the calendar is reported at once. A typed one waits for Enter, Escape, a
 * shortcut, or the field being left or removed, since typing 12 passes through 1.
 */
export function FinishedDateField({
  onChange,
  ...field
}: Omit<ComponentProps<typeof DateField>, 'onChange'> & { onChange: (date: string) => void }) {
  const wrapper = useRef<HTMLSpanElement>(null);
  const held = useRef<string>(undefined);
  const report = useRef(onChange);
  useEffect(() => {
    report.current = onChange;
  });

  useEffect(() => {
    const span = wrapper.current;
    if (!span) return;
    let typing = false;
    const finish = () => {
      const date = held.current;
      held.current = undefined;
      if (date) report.current(date);
    };
    // This comes before `DateField` reports a whole date, and it reports nothing for part of one.
    const onInput = (e: Event) => {
      if ((e.target as HTMLInputElement).value !== held.current) held.current = undefined;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      typing = !opensCalendar(e);
      // A shortcut may be undo, which is to take back this edit and not the one before.
      if (e.key === 'Enter' || e.key === 'Escape' || e.metaKey || e.ctrlKey) finish();
    };
    const onPointerDown = () => {
      typing = false;
    };
    // Unlike React's onChange, the browser's own change event waits for the calendar to close.
    const onPicked = () => {
      if (!typing) finish();
    };
    span.addEventListener('input', onInput);
    span.addEventListener('keydown', onKeyDown);
    span.addEventListener('pointerdown', onPointerDown);
    span.addEventListener('change', onPicked);
    span.addEventListener('focusout', finish);
    return () => {
      span.removeEventListener('input', onInput);
      span.removeEventListener('keydown', onKeyDown);
      span.removeEventListener('pointerdown', onPointerDown);
      span.removeEventListener('change', onPicked);
      span.removeEventListener('focusout', finish);
      finish();
    };
  }, []);

  return (
    <span ref={wrapper} className={styles.date}>
      <DateField
        {...field}
        onChange={(date) => {
          held.current = date;
        }}
      />
    </span>
  );
}
