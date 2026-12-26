import { type InputHTMLAttributes, useEffect, useRef, useState } from 'react';
import { useGardenStore } from '../../store/gardenStore';

type Attributes = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'>;

/**
 * Makes one undo step of the changes to a field from when it is entered until it is left, Enter is
 * pressed, or something else changes the garden.
 */
function useEditStep() {
  const step = useRef<object | null>(null);
  return {
    change: (change: () => void) => {
      step.current = useGardenStore.getState().continueStep(step.current, change);
    },
    end: () => {
      step.current = null;
    },
  };
}

/** A text field that saves as it is typed in, as one undo step. */
export function TextField({
  value,
  onEdit,
  ...input
}: Attributes & { value: string; onEdit: (value: string) => void }) {
  const { change, end } = useEditStep();
  return (
    <input
      {...input}
      type="text"
      value={value}
      onChange={(e) => {
        const text = e.target.value;
        change(() => onEdit(text));
      }}
      onBlur={end}
      onKeyDown={(e) => {
        if (e.key === 'Enter') end();
      }}
    />
  );
}

/**
 * A number field that saves as it is typed in, as one undo step. Text that isn't a number, or is one
 * below `min`, saves nothing, and gives way to the saved number when the field is left.
 */
export function NumberField({
  value,
  min = Number.NEGATIVE_INFINITY,
  onEdit,
  ...input
}: Omit<Attributes, 'min'> & { value: number; min?: number; onEdit: (value: number) => void }) {
  const { change, end } = useEditStep();
  const saved = parseFloat(value.toFixed(2));
  /** What is typed, and the number that was saved when it was. */
  const [draft, setDraft] = useState<{ text: string; saved: number } | null>(null);
  // Undo and dragging change the number under a draft, which is then out of date.
  const text = draft && Math.abs(draft.saved - value) < 0.005 ? draft.text : String(saved);

  function finish() {
    end();
    setDraft(null);
  }

  return (
    <input
      {...input}
      type="number"
      min={Number.isFinite(min) ? min : undefined}
      value={text}
      onChange={(e) => {
        const typed = e.target.value;
        const number = parseFloat(typed);
        const isUsable = Number.isFinite(number) && number >= min;
        setDraft({ text: typed, saved: isUsable ? number : value });
        if (isUsable) change(() => onEdit(number));
      }}
      onBlur={finish}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish();
      }}
    />
  );
}

/** A color field that saves as a color is picked. Each opening of the picker is one undo step. */
export function ColorField({
  value,
  onEdit,
  ...input
}: Attributes & { value: string; onEdit: (value: string) => void }) {
  const { change, end } = useEditStep();
  const ref = useRef<HTMLInputElement>(null);
  const endStep = useRef(end);
  useEffect(() => {
    // Unlike React's onChange, the browser's own change event waits for the picker to close.
    const element = ref.current;
    const { current: onPicked } = endStep;
    element?.addEventListener('change', onPicked);
    return () => element?.removeEventListener('change', onPicked);
  }, []);
  return (
    <input
      {...input}
      ref={ref}
      type="color"
      value={value}
      onChange={(e) => {
        const color = e.target.value;
        change(() => onEdit(color));
      }}
      onBlur={end}
    />
  );
}
