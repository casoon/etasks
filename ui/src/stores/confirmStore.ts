// @core
import { atom } from 'nanostores';

export interface ConfirmOptions {
  title: string;
  message?: string;
  /** Text of the confirming button, e.g. "Löschen". */
  confirmLabel: string;
  danger?: boolean;
}

export interface ConfirmRequest extends ConfirmOptions {
  resolve: (confirmed: boolean) => void;
}

export const $confirmRequest = atom<ConfirmRequest | null>(null);

/**
 * Asks in the app's own dialog. Do not use `window.confirm`: in the desktop app the Tauri dialog plugin
 * replaces it with an async function, so `if (confirm(…))` is always true there.
 */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  answerConfirm(false);
  return new Promise((resolve) => $confirmRequest.set({ ...options, resolve }));
}

export function answerConfirm(confirmed: boolean): void {
  const request = $confirmRequest.get();
  $confirmRequest.set(null);
  request?.resolve(confirmed);
}
