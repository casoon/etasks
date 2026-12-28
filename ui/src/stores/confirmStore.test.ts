import { describe, expect, it } from 'vitest';
import { $confirmRequest, answerConfirm, confirmAction } from './confirmStore';

describe('confirmAction', () => {
  it('resolves with the answer and closes the request', async () => {
    const yes = confirmAction({ title: 'Löschen?', confirmLabel: 'Löschen' });
    expect($confirmRequest.get()?.title).toBe('Löschen?');
    answerConfirm(true);
    expect(await yes).toBe(true);
    expect($confirmRequest.get()).toBeNull();

    const no = confirmAction({ title: 'Löschen?', confirmLabel: 'Löschen' });
    answerConfirm(false);
    expect(await no).toBe(false);
  });

  it('declines an open request when a new one replaces it', async () => {
    const first = confirmAction({ title: 'A', confirmLabel: 'Löschen' });
    const second = confirmAction({ title: 'B', confirmLabel: 'Löschen' });
    expect(await first).toBe(false);
    answerConfirm(true);
    expect(await second).toBe(true);
  });
});
