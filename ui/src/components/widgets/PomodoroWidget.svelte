<!-- @module:planning -->
<script lang="ts">
  import { onMount } from 'svelte';
  import {
    $pomodoroRunning as runningStore,
    $pomodoroSeconds as secondsStore,
    $pomodoroSessionMinutes as sessionMinutesStore,
    $pomodoroMode as modeStore,
    $pomodoroSessionCount as sessionCountStore,
    $focusTaskId as focusIdStore,
  } from '../../stores/uiStore';
  import { $tasks as tasksStore } from '../../stores/taskStore';
  import { today } from '../../domain/dateUtils';
  import { requestPermission } from '../../lib/notifications';
  import { togglePomodoro, startPomodoroBreak, cancelPomodoro, adjustPomodoroDuration } from '../../lib/pomodoroTimer';
  import { pageReveal } from '../../lib/motionActions';

  $: running = $runningStore;
  $: seconds = $secondsStore;
  $: sessionMinutes = $sessionMinutesStore;
  $: mode = $modeStore;
  $: sessionCount = $sessionCountStore;
  $: focusId = $focusIdStore;
  $: tasks = $tasksStore;
  $: focusTask = focusId ? tasks.find(t => t.id === focusId) : null;

  // Today's planned open tasks (plus the currently focused one) for the selector
  $: todayTasks = tasks.filter(t => t.id === focusId || (t.status !== 'done' && t.plannedDate === today()));

  $: displayMinutes = Math.floor(seconds / 60);
  $: displaySecs = seconds % 60;

  $: sessionDisplayMinutes = mode === 'break' ? 5 : sessionMinutes;

  onMount(() => requestPermission());

  function selectTask(id: string) {
    focusIdStore.set(id || null);
  }
</script>

<section class="et-card flex flex-col gap-4 p-5" aria-label="Fokus-Timer" use:pageReveal={{ delay: 0.04 }}>
  <div class="flex items-center gap-2.5">
    <h2 class="et-h2 flex-1">{mode === 'break' ? 'Pause' : 'Fokus'}</h2>
    <span class="text-[12px]" style="color:var(--et-text-3)">{sessionCount} {sessionCount === 1 ? 'Runde' : 'Runden'} heute</span>
  </div>

  <div class="flex flex-col gap-1.5">
    <label class="et-label" for="pomodoro-task">Aufgabe</label>
    <select id="pomodoro-task" class="et-field" value={focusId ?? ''} on:change={(e) => selectTask(e.currentTarget.value)}>
      <option value="">Keine Aufgabe</option>
      {#each todayTasks as task (task.id)}
        <option value={task.id}>{task.title}</option>
      {/each}
    </select>
  </div>

  <div class="flex items-center justify-center gap-3">
    {#if mode === 'work'}
      <button class="et-btn et-btn-sm" disabled={running} aria-label="5 Minuten weniger" on:click={() => adjustPomodoroDuration(-5)}>−5</button>
    {/if}
    <span class="text-[40px] font-bold tabular-nums leading-none min-w-[120px] text-center" role="timer" aria-label="Verbleibende Zeit">
      {displayMinutes}:{String(displaySecs).padStart(2, '0')}
    </span>
    {#if mode === 'work'}
      <button class="et-btn et-btn-sm" disabled={running} aria-label="5 Minuten mehr" on:click={() => adjustPomodoroDuration(5)}>+5</button>
    {/if}
  </div>
  <p class="text-[12px] text-center" style="color:var(--et-text-3)">von {sessionDisplayMinutes} min</p>

  <div class="flex flex-col gap-2">
    <button class="et-btn et-btn-primary" on:click={togglePomodoro}>
      {#if running}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"></rect><rect x="14" y="5" width="4" height="14" rx="1"></rect></svg>
        Anhalten
      {:else}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"></path></svg>
        Start
      {/if}
    </button>
    {#if mode === 'work'}
      <button class="et-btn" on:click={startPomodoroBreak}>Pause machen</button>
    {/if}
    <button class="et-btn et-btn-ghost" on:click={cancelPomodoro}>Zurücksetzen</button>
  </div>
</section>
