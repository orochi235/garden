import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it } from 'vitest';
import { ConfirmDialog, Modal } from './Modal';

/** A page with a button that opens a dialog, which has a field, and a button that asks a question and goes. */
function Page({ autoFocus = false }) {
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [hasAsked, setHasAsked] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <button type="button">Elsewhere</button>
      {open && (
        <Modal title="Trays" onClose={() => setOpen(false)}>
          {/* biome-ignore lint/a11y/noAutofocus: what the test is about. */}
          <input aria-label="Name" autoFocus={autoFocus} />
          {!hasAsked && (
            <button
              type="button"
              onClick={() => {
                setAsking(true);
                setHasAsked(true);
              }}
            >
              Delete
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              screen.getByRole('button', { name: 'Elsewhere' }).focus();
            }}
          >
            Go elsewhere
          </button>
        </Modal>
      )}
      {asking && (
        <ConfirmDialog title="Sure?" onClose={() => setAsking(false)}>
          Gone for good.
        </ConfirmDialog>
      )}
    </>
  );
}

const button = (name: string) => screen.getByRole('button', { name });
const focused = () => document.activeElement;

async function openByKeyboard(props = {}) {
  render(<Page {...props} />);
  const user = userEvent.setup();
  await user.tab();
  await user.keyboard('{Enter}');
  return user;
}

it('takes the focus, so that Tab goes on inside it, and gives it back on closing', async () => {
  const user = await openByKeyboard();
  expect(focused()).toBe(screen.getByRole('dialog', { name: 'Trays' }));
  await user.tab();
  expect(focused()).toBe(button('Close'));
  await user.keyboard('{Escape}');
  expect(focused()).toBe(button('Open'));
});

it('leaves the focus on a field that asks for it, and still gives it back', async () => {
  const user = await openByKeyboard({ autoFocus: true });
  expect(focused()).toBe(screen.getByLabelText('Name'));
  await user.keyboard('{Escape}');
  expect(focused()).toBe(button('Open'));
});

it('leaves the focus where closing it put it', async () => {
  const user = await openByKeyboard();
  await user.click(button('Go elsewhere'));
  expect(focused()).toBe(button('Elsewhere'));
});

it('gives the focus to the dialog below when what opened it has gone', async () => {
  const user = await openByKeyboard();
  await user.click(button('Delete'));
  expect(focused()).toBe(screen.getByRole('dialog', { name: 'Sure?' }));
  await user.keyboard('{Escape}');
  expect(focused()).toBe(screen.getByRole('dialog', { name: 'Trays' }));
});
