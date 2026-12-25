import { fireEvent, render, screen } from '@testing-library/react';
import { ActiveToolContextProviderIfRoot } from '@weasel-js/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Modal } from '../components/modal/Modal';
import { useUiStore } from '../store/uiStore';
import { NurseryCanvas } from './NurseryCanvas';

const armed = () => useUiStore.getState().armedCultivarId;
const pressEscape = () => fireEvent.keyDown(document, { key: 'Escape' });

function Nursery({ modal }: { modal: boolean }) {
  return (
    <ActiveToolContextProviderIfRoot>
      <NurseryCanvas />
      {modal && (
        <Modal title="Plants" onClose={closed}>
          list
        </Modal>
      )}
    </ActiveToolContextProviderIfRoot>
  );
}
const closed = vi.fn();

describe('an armed cultivar', () => {
  beforeEach(() => {
    closed.mockClear();
    useUiStore.getState().reset();
    useUiStore.getState().setArmedCultivarId('basil');
  });

  it('is put down by Escape', () => {
    render(<Nursery modal={false} />);
    pressEscape();
    expect(armed()).toBeNull();
  });

  it('leaves the first Escape to a modal opened over it', () => {
    const { rerender } = render(<Nursery modal={false} />);
    rerender(<Nursery modal />);
    expect(screen.getByRole('dialog')).toBeDefined();
    pressEscape();
    expect(closed).toHaveBeenCalledOnce();
    expect(armed()).toBe('basil');
    rerender(<Nursery modal={false} />);
    pressEscape();
    expect(armed()).toBeNull();
  });
});
