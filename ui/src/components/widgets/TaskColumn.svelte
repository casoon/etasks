<!-- @core -->
<script lang="ts">
  import { $todayTasks as todayTasksStore, $completionRate as completionRateStore, addTask } from '../../stores/taskStore';
  import { $projects as projectsStore } from '../../stores/projectStore';
  import TaskCard from './TaskCard.svelte';
  import EmptyState from '../shared/EmptyState.svelte';
  import { pageReveal, staggerReveal } from '../../lib/motionActions';

  $: tasks = $todayTasksStore;
  $: completionRate = $completionRateStore;
  $: projects = $projectsStore;

  let inputValue = '';
  let duration = 30;
  let selectedProjectId = '';
  let showInput = false;
  let inputEl: HTMLInputElement;

  $: if (showInput) setTimeout(() => inputEl?.focus(), 0);

  function handleAdd(e: Event) {
    e.preventDefault();
    const title = inputValue.trim();
    if (!title) return;
    addTask(title, duration, [], selectedProjectId || undefined);
    inputValue = '';
    duration = 30;
    showInput = false;
  }

  $: activeProjects = projects.filter(p => p.status === 'active');
</script>

<section class="et-card flex flex-col overflow-hidden min-w-0" aria-label="Aufgaben" use:pageReveal={{ delay: 0.08 }}>
  <div class="flex items-center gap-2.5 px-4 pt-3.5 pb-2.5">
    <h2 class="et-h2 flex-1">Aufgaben</h2>
    <span class="text-[12px]" style="color:var(--et-text-3)">{completionRate} % erledigt</span>
  </div>
  <div class="h-[6px] mx-4 mb-3 rounded-[3px] overflow-hidden" style="background:var(--et-track)" aria-hidden="true">
    <div class="h-full rounded-[3px] transition-[width] duration-[400ms]" style="width:{completionRate}%;background:var(--et-success)" />
  </div>

  {#if tasks.length === 0}
    <EmptyState
      title="Noch nichts für heute"
      description="Füge eine Aufgabe hinzu oder wähle sie im Schritt Planen aus dem Pool."
    />
  {/if}
  <div class="flex flex-col stagger-children" use:staggerReveal>
    {#each tasks as task (task.id)}
      <div data-motion-item>
        <TaskCard {task} />
      </div>
    {/each}
  </div>

  {#if showInput}
    <form class="et-row px-4 py-3 flex flex-col gap-2" on:submit={handleAdd}>
      <input
        bind:this={inputEl}
        class="et-field"
        bind:value={inputValue}
        aria-label="Titel der neuen Aufgabe"
        placeholder="Was steht an?"
        on:keydown={(e) => { if (e.key === 'Escape') showInput = false; }}
      />
      <div class="flex items-center gap-2 flex-wrap">
        <select class="et-field w-auto" aria-label="Geschätzte Dauer" bind:value={duration}>
          <option value={15}>15 min</option>
          <option value={30}>30 min</option>
          <option value={45}>45 min</option>
          <option value={60}>1 h</option>
          <option value={90}>1,5 h</option>
          <option value={120}>2 h</option>
        </select>
        {#if activeProjects.length > 0}
          <select class="et-field w-auto max-w-[200px]" aria-label="Projekt" bind:value={selectedProjectId}>
            <option value="">Kein Projekt</option>
            {#each activeProjects as p (p.id)}
              <option value={p.id}>{p.name}</option>
            {/each}
          </select>
        {/if}
        <span class="flex-1"></span>
        <button type="button" class="et-btn" on:click={() => showInput = false}>Abbrechen</button>
        <button type="submit" class="et-btn et-btn-primary" disabled={!inputValue.trim()}>Hinzufügen</button>
      </div>
    </form>
  {:else}
    <button class="et-row flex items-center gap-2 min-h-[52px] px-4 text-left font-semibold" style="color:var(--et-accent)" on:click={() => showInput = true}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>
      Aufgabe hinzufügen
    </button>
  {/if}
</section>
