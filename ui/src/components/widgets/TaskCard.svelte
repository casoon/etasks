<!-- @core -->
<script lang="ts">
  import type { Task } from '../../domain/types';
  import { formatHm, formatTime } from '../../domain/dateUtils';
  import { toggleTask, updateTask } from '../../stores/taskStore';
  import { deleteTaskCascade } from '../../lib/taskActions';
  import { openFocus } from '../../stores/uiStore';
  import { $projects as projectsStore } from '../../stores/projectStore';
  import TimerButton from './TimerButton.svelte';
  import RecurringBadge from './RecurringBadge.svelte';

  export let task: Task;

  $: isDone = task.status === 'done';
  $: project = task.projectId ? $projectsStore.find(p => p.id === task.projectId) : null;
  $: details = [
    project?.name ?? 'Ohne Projekt',
    task.estimatedMinutes ? formatHm(task.estimatedMinutes) : '',
    !isDone && task.scheduledStart ? `ab ${formatTime(task.scheduledStart)}` : '',
    ...task.tags,
  ].filter(Boolean).join(' · ');

  // Edit state
  let editing = false;
  let editTitle = '';
  let editDuration = 30;
  let editTags = '';

  function startEdit() {
    editTitle = task.title;
    editDuration = task.estimatedMinutes ?? 30;
    editTags = task.tags.join(', ');
    editing = true;
  }

  function saveEdit() {
    const t = editTitle.trim();
    const tags = editTags.split(',').map(x => x.trim()).filter(Boolean);
    if (t && (t !== task.title || editDuration !== (task.estimatedMinutes ?? 30) || tags.join(',') !== task.tags.join(','))) {
      updateTask(task.id, { title: t, estimatedMinutes: editDuration, tags });
    }
    editing = false;
  }

  function onEditFocusOut(e: FocusEvent) {
    if ((e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) return;
    saveEdit();
  }

  function handleEditKey(e: KeyboardEvent) {
    if (e.key === 'Enter') { saveEdit(); }
    if (e.key === 'Escape') { editing = false; }
  }
</script>

<div class="et-row flex items-center gap-2 min-h-[60px] pl-2 pr-3 py-1.5" data-task-id={task.id}>
  {#if editing}
    <!-- svelte-ignore a11y-no-static-element-interactions -->
    <div class="flex-1 min-w-0 flex flex-wrap gap-2 pl-2 py-1" on:focusout={onEditFocusOut}>
      <!-- svelte-ignore a11y-autofocus -->
      <input class="et-field flex-[2_1_200px]" bind:value={editTitle} on:keydown={handleEditKey} autofocus aria-label="Titel" />
      <select class="et-field w-auto" bind:value={editDuration} aria-label="Geschätzte Dauer">
        {#if ![15, 30, 45, 60, 90, 120].includes(editDuration)}<option value={editDuration}>{formatHm(editDuration)}</option>{/if}
        <option value={15}>15 min</option>
        <option value={30}>30 min</option>
        <option value={45}>45 min</option>
        <option value={60}>1 h</option>
        <option value={90}>1,5 h</option>
        <option value={120}>2 h</option>
      </select>
      <input class="et-field flex-[1_1_160px]" bind:value={editTags} on:keydown={handleEditKey} aria-label="Tags, durch Komma getrennt" placeholder="Tags, durch Komma getrennt" />
    </div>
  {:else}
    <button
      class="w-11 h-11 flex-shrink-0 flex items-center justify-center rounded-lg"
      aria-label="{task.title} {isDone ? 'wieder öffnen' : 'erledigen'}"
      on:click={() => toggleTask(task.id)}
    >
      <span class="w-[22px] h-[22px] rounded-full flex items-center justify-center box-border" style={isDone ? 'background:var(--et-success);color:#fff' : 'border:1.5px solid var(--et-border-control)'}>
        {#if isDone}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"></path></svg>{/if}
      </span>
    </button>
    <span class="flex-1 min-w-0 flex flex-col">
      <span class="font-semibold truncate {isDone ? 'line-through' : ''}" style={isDone ? 'color:var(--et-text-3)' : ''}>{task.title}</span>
      <span class="flex items-center gap-1.5 text-[12px] min-w-0" style="color:var(--et-text-3)">
        {#if project}<span class="w-[7px] h-[7px] rounded-full flex-shrink-0" style="background:{project.color}" aria-hidden="true"></span>{/if}
        <span class="truncate">{details}</span>
        {#if task.recurrence}<RecurringBadge recurrence={task.recurrence} />{/if}
      </span>
    </span>
    {#if !isDone}
      <TimerButton taskId={task.id} variant="round" />
      <button class="et-btn et-btn-ghost et-btn-sm" aria-label="{task.title} im Fokus bearbeiten" on:click={() => openFocus(task.id)}>Fokus</button>
    {/if}
    <button class="et-btn et-btn-ghost et-btn-sm et-btn-icon" aria-label="{task.title} bearbeiten" on:click={startEdit}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"></path></svg>
    </button>
    <button class="et-btn et-btn-ghost et-btn-sm et-btn-icon" aria-label="{task.title} löschen" on:click={() => deleteTaskCascade(task.id)}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg>
    </button>
  {/if}
</div>
