<!-- @core -->
<script lang="ts">
  import { $confirmRequest as requestStore, answerConfirm } from '../../stores/confirmStore';
  import type { ConfirmRequest } from '../../stores/confirmStore';

  let dialog: HTMLDialogElement;
  let cancelButton: HTMLButtonElement;
  let shown: ConfirmRequest | null = null;

  // The element stays mounted: close() gives the focus back to the button that asked.
  $: if (dialog) sync($requestStore);

  function sync(request: ConfirmRequest | null) {
    if (request) {
      shown = request;
      if (!dialog.open) dialog.showModal();
      cancelButton.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }
</script>

<!-- Escape stays in here, a dialog below must not close with it. -->
<!-- svelte-ignore a11y-no-noninteractive-element-interactions -->
<dialog
  bind:this={dialog}
  class="et-dialog"
  aria-labelledby="confirm-title"
  aria-describedby="confirm-message"
  on:keydown|stopPropagation
  on:cancel|preventDefault={() => answerConfirm(false)}
  on:close={() => { if ($requestStore) answerConfirm(false); }}
>
  <div class="p-5 flex flex-col gap-4">
    <h2 id="confirm-title" class="et-h2">{shown?.title ?? ''}</h2>
    <p id="confirm-message" class="text-[13px] leading-relaxed whitespace-pre-line" style="color:var(--et-text-2)">{shown?.message ?? ''}</p>
    <div class="flex items-center gap-2 justify-end">
      <button bind:this={cancelButton} class="et-btn" on:click={() => answerConfirm(false)}>Abbrechen</button>
      <button class="et-btn {shown?.danger ? 'et-btn-danger' : 'et-btn-primary'}" on:click={() => answerConfirm(true)}>{shown?.confirmLabel ?? ''}</button>
    </div>
  </div>
</dialog>
