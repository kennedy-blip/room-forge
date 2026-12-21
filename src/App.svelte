<script>
  import { onMount } from 'svelte';
  import { areaSquareMeters, formatMeters, rectangle } from './engine/geometry.js';
  import { openDatabase } from './db/schema.js';

  let rooms = $state([]);
  let selected = $state(null);
  let width = $state('4000');
  let depth = $state('3000');
  let roomName = $state('Living room');
  let showDimensions = $state(false);
  let status = $state('Offline workspace ready');
  let zoom = $state(0.12);
  let showHelp = $state(false);
  const projectId = 'local-project';
  const projectRecord = { id: projectId, kind: 'project', title: 'Untitled project', measurementSystem: 'metric', floors: [{ id: 'ground', name: 'Ground floor', elevationMm: 0 }], activeFloor: 'ground', createdAt: Date.now(), updatedAt: Date.now() };

  onMount(async () => {
    try {
      const db = await openDatabase();
      const tx = db.transaction('geometry', 'readonly');
      const request = tx.objectStore('geometry').getAll();
      request.onsuccess = () => { rooms = request.result.filter(item => item.kind === 'room'); };
      tx.oncomplete = () => db.close();
      tx.onerror = () => { status = 'Could not read local plan'; db.close(); };
    } catch (error) { status = error.message; }
  });

  async function persistRoom(room) {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['projects', 'geometry'], 'readwrite');
      tx.objectStore('projects').put({ ...projectRecord, updatedAt: Date.now() });
      tx.objectStore('geometry').put(room);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('Save cancelled'));
    });
    db.close();
  }

  async function addRoom() {
    const w = Number(width), d = Number(depth);
    if (!Number.isSafeInteger(w) || !Number.isSafeInteger(d) || w < 500 || d < 500 || w > 100000 || d > 100000) {
      status = 'Enter whole-number dimensions from 500 to 100,000 mm.';
      return;
    }
    const room = {
      id: crypto.randomUUID(), kind: 'room', projectId, floorId: 'ground',
      name: roomName.trim() || 'Room', points: rectangle(w, d, rooms.length * 500, rooms.length * 500),
      widthMm: w, depthMm: d, createdAt: Date.now()
    };
    try {
      await persistRoom(room);
      rooms = [...rooms, room];
      selected = room.id;
      showDimensions = false;
      status = 'Room saved on this device';
    } catch (error) { status = error.message; }
  }

  async function removeSelected() {
    if (!selected) return;
    const room = rooms.find(item => item.id === selected);
    if (!room || !confirm(`Delete "${room.name}" from this plan?`)) return;
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('geometry', 'readwrite');
      tx.objectStore('geometry').delete(room.id);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    rooms = rooms.filter(item => item.id !== selected);
    selected = null;
    status = 'Room deleted';
  }

  function roomArea(room) { return areaSquareMeters(room.points); }
  function exportPlan() {
    const blob = new Blob([JSON.stringify({ format: 'room-forge', version: 1, units: 'mm', rooms }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = 'room-forge-plan.json'; anchor.click();
    URL.revokeObjectURL(url);
    status = 'Plan JSON exported';
  }
</script>

<svelte:head>
  <title>ROOM-FORGE · Space Planning Studio</title>
  <meta name="theme-color" content="#101318" />
</svelte:head>

<div class="shell">
  <header class="topbar">
    <a class="brand" href="/" aria-label="ROOM-FORGE home"><span class="brand-mark">R</span><span>ROOM<span class="brand-dash">—</span>FORGE</span></a>
    <div class="top-meta"><span class="live-dot"></span><span>LOCAL WORKSPACE</span><span class="divider"></span><span>METRIC · MM</span></div>
    <div class="top-actions"><button class="quiet" onclick={() => showHelp = !showHelp}>Help</button><button class="export" onclick={exportPlan}>Export plan <span>↗</span></button></div>
  </header>

  <main class="workspace">
    <aside class="rail">
      <div class="rail-label">STUDIO</div>
      <button class="rail-item active"><span class="rail-icon">⌗</span><span>Blueprint</span></button>
      <button class="rail-item" onclick={() => status = 'Furniture placement is coming in the next build phase.'}><span class="rail-icon">▦</span><span>Furniture</span></button>
      <button class="rail-item" onclick={() => status = 'Material ledger is scheduled for a later build phase.'}><span class="rail-icon">▤</span><span>Materials</span></button>
      <div class="rail-spacer"></div>
      <div class="rail-foot"><span class="status-led"></span><span>OFFLINE READY</span></div>
    </aside>

    <section class="studio">
      <div class="studio-heading">
        <div><div class="eyebrow">YOUR DESIGN SPACE</div><h1>Blueprint <span>studio</span></h1><p>Plan a room. Shape a space. Make every millimeter count.</p></div>
        <div class="project-chip"><span class="project-icon">⌂</span><div><small>ACTIVE PROJECT</small><strong>Untitled project</strong></div><span class="chip-dot"></span></div>
      </div>

      <div class="toolbar">
        <div class="tool-group"><span class="tool-caption">TOOLS</span><button class="tool-button selected-tool" title="Select">↖ <span>Select</span></button><button class="tool-button" onclick={() => showDimensions = true} title="Draw a room">▱ <span>Room</span></button><button class="tool-button" onclick={() => status = 'Wall editing is part of the next geometry phase.'}>╱ <span>Wall</span></button></div>
        <div class="tool-group view-tools"><button class="icon-button" onclick={() => zoom = Math.min(zoom + .02, .22)} aria-label="Zoom in">＋</button><span class="zoom-label">{Math.round(zoom / .12 * 100)}%</span><button class="icon-button" onclick={() => zoom = Math.max(zoom - .02, .06)} aria-label="Zoom out">−</button><button class="icon-button" onclick={() => zoom = .12} aria-label="Reset zoom">⌖</button></div>
      </div>

      <div class="canvas-wrap">
        <div class="canvas-label"><span>GROUND FLOOR</span><span>PLAN VIEW · 2D</span></div>
        <svg class="blueprint" viewBox="0 0 1000 650" role="img" aria-label="Floor plan canvas with a drafting grid">
          <defs><pattern id="smallGrid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M 20 0 L 0 0 0 20" fill="none" stroke="#242b35" stroke-width="1"/></pattern><pattern id="largeGrid" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="url(#smallGrid)"/><path d="M 100 0 L 0 0 0 100" fill="none" stroke="#303a46" stroke-width="1.2"/></pattern></defs>
          <rect width="1000" height="650" fill="url(#largeGrid)"/>
          {#each rooms as room}
            <g class:selected-room={selected === room.id} onclick={() => selected = room.id} role="button" tabindex="0" onkeydown={(event) => event.key === 'Enter' && (selected = room.id)}>
              <polygon points={room.points.map(([x,y]) => `${250 + x * zoom},${120 + y * zoom}`).join(' ')} fill="#263f4a" fill-opacity=".36" stroke={selected === room.id ? '#7fe0cb' : '#9bb6bd'} stroke-width={selected === room.id ? 5 : 3}/>
              <text x={250 + room.widthMm * zoom / 2} y={120 + room.depthMm * zoom / 2 - 8} text-anchor="middle" fill="#e4f2f1" font-size="18" font-weight="600">{room.name}</text>
              <text x={250 + room.widthMm * zoom / 2} y={120 + room.depthMm * zoom / 2 + 18} text-anchor="middle" fill="#8ca6ad" font-size="13">{formatMeters(room.widthMm)} × {formatMeters(room.depthMm)}</text>
            </g>
          {/each}
          {#if rooms.length === 0}
            <g class="empty-canvas"><rect x="290" y="220" width="420" height="190" rx="18" fill="#151b22" stroke="#35414b" stroke-dasharray="5 7"/><text x="500" y="280" text-anchor="middle" fill="#dce9e7" font-size="19" font-weight="600">Your blueprint starts here</text><text x="500" y="312" text-anchor="middle" fill="#8998a2" font-size="13">Create a room with exact dimensions to begin.</text><text x="500" y="354" text-anchor="middle" fill="#7fe0cb" font-size="13">＋  ADD YOUR FIRST ROOM</text></g>
          {/if}
        </svg>
        <div class="canvas-coordinates"><span>0, 0</span><span>GRID · 100 MM</span></div>
      </div>

      <div class="bottom-status"><span><i></i>{status}</span><span>{rooms.length} ROOMS · {rooms.reduce((sum, room) => sum + roomArea(room), 0).toFixed(2)} m² TOTAL</span></div>
    </section>

    <aside class="inspector">
      <div class="inspector-head"><div><div class="eyebrow">WORKSPACE</div><h2>Plan details</h2></div><span class="inspector-menu">···</span></div>
      {#if selected && rooms.find(room => room.id === selected)}
        {@const room = rooms.find(item => item.id === selected)}
        <section class="inspector-section"><div class="section-title">SELECTED ROOM <span class="tiny-tag">ROOM</span></div><h3>{room.name}</h3><div class="metric-grid"><div class="metric"><small>WIDTH</small><strong>{formatMeters(room.widthMm)}</strong></div><div class="metric"><small>DEPTH</small><strong>{formatMeters(room.depthMm)}</strong></div><div class="metric wide"><small>FLOOR AREA</small><strong>{roomArea(room).toFixed(2)} <em>m²</em></strong></div></div><button class="danger-button" onclick={removeSelected}>Delete room</button></section>
      {:else}
        <section class="empty-inspector"><div class="empty-symbol">⌗</div><strong>No selection</strong><p>Select a room on the canvas or create a new one to inspect its dimensions.</p></section>
      {/if}
      <section class="inspector-section room-list"><div class="section-title">ROOMS <span>{rooms.length.toString().padStart(2,'0')}</span></div>
        {#each rooms as room}<button class:room-active={selected === room.id} class="room-row" onclick={() => selected = room.id}><span class="room-swatch"></span><span>{room.name}</span><small>{roomArea(room).toFixed(1)} m²</small></button>{/each}
        {#if rooms.length === 0}<p class="muted-note">No rooms yet. Start with a measured rectangle.</p>{/if}
        <button class="add-room" onclick={() => showDimensions = true}>＋ <span>Add a room</span></button>
      </section>
      <section class="inspector-section intelligence"><div class="section-title">SPACE INTELLIGENCE <span>LIVE</span></div><div class="intelligence-row"><span>Floor area</span><strong>{rooms.reduce((sum, room) => sum + roomArea(room), 0).toFixed(2)} m²</strong></div><div class="intelligence-row"><span>Rooms defined</span><strong>{rooms.length}</strong></div><div class="intelligence-row"><span>Furniture footprint</span><strong>—</strong></div><p class="muted-note">Area is calculated from your entered room geometry. Wall thickness is not subtracted.</p></section>
    </aside>
  </main>
</div>

{#if showDimensions}
  <div class="modal-backdrop" role="presentation" onclick={(event) => event.target === event.currentTarget && (showDimensions = false)}>
    <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><div class="dialog-kicker">NEW SPACE</div><h2 id="dialog-title">Define your room</h2><p>Enter the interior dimensions. Nothing is saved until you confirm.</p><label>Room name<input bind:value={roomName} maxlength="48" /></label><div class="dimension-fields"><label>Width <span>MM</span><input type="number" min="500" max="100000" step="1" bind:value={width}/></label><label>Depth <span>MM</span><input type="number" min="500" max="100000" step="1" bind:value={depth}/></label></div><div class="dialog-preview"><span>PROPOSED FLOOR AREA</span><strong>{((Number(width) * Number(depth)) / 1000000 || 0).toFixed(2)} m²</strong></div><div class="dialog-actions"><button class="quiet" onclick={() => showDimensions = false}>Cancel</button><button class="export" onclick={addRoom}>Create room ↗</button></div></section>
  </div>
{/if}
{#if showHelp}
  <div class="modal-backdrop" role="presentation" onclick={(event) => event.target === event.currentTarget && (showHelp = false)}><section class="dialog help-dialog" role="dialog" aria-modal="true"><div class="dialog-kicker">QUICK GUIDE</div><h2>Start with a room</h2><p>Choose Room or Add a room, enter its interior width and depth in whole millimeters, then create it. Select a room on the blueprint to inspect its area. Export plan saves your current room geometry as portable JSON.</p><p>ROOM-FORGE is a conceptual space-planning tool, not a certified architectural or structural system.</p><div class="dialog-actions"><button class="export" onclick={() => showHelp = false}>Got it</button></div></section></div>
{/if}
