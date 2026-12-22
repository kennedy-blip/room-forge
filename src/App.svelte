<script>
  import { onMount } from 'svelte';
  import { areaSquareMeters, formatMeters, rectangle, bounds, wallAreaSquareMeters, materialQuantity, furnitureFitsRoom } from './engine/geometry.js';
  import { openDatabase } from './db/schema.js';

  const projectId = 'local-project';
  const projectRecord = { id: projectId, kind: 'project', title: 'Untitled project', measurementSystem: 'metric', floors: [{ id: 'ground', name: 'Ground floor', elevationMm: 0 }], activeFloor: 'ground', createdAt: Date.now(), updatedAt: Date.now() };
  const furnitureCatalog = [
    { type: 'sofa', name: '3-seat sofa', widthMm: 2100, depthMm: 900, color: '#b4a18a' },
    { type: 'armchair', name: 'Armchair', widthMm: 900, depthMm: 900, color: '#9caa9c' },
    { type: 'bed-double', name: 'Double bed', widthMm: 1500, depthMm: 2000, color: '#879bb3' },
    { type: 'bed-single', name: 'Single bed', widthMm: 1000, depthMm: 2000, color: '#879bb3' },
    { type: 'dining-table', name: 'Dining table', widthMm: 1600, depthMm: 900, color: '#bd9a70' },
    { type: 'desk', name: 'Work desk', widthMm: 1200, depthMm: 600, color: '#bd9a70' },
    { type: 'wardrobe', name: 'Wardrobe', widthMm: 1200, depthMm: 600, color: '#a78e79' },
    { type: 'bookshelf', name: 'Bookshelf', widthMm: 900, depthMm: 350, color: '#a78e79' }
  ];
  const floorFinishes = [
    { id: 'polished-concrete', name: 'Polished concrete', coverage: 2.2, unit: 'boxes', waste: 0.10 },
    { id: 'ceramic-tile', name: 'Ceramic tile', coverage: 1.44, unit: 'boxes', waste: 0.10 },
    { id: 'timber-floor', name: 'Engineered timber', coverage: 2.0, unit: 'packs', waste: 0.10 },
    { id: 'vinyl-floor', name: 'Luxury vinyl plank', coverage: 2.5, unit: 'boxes', waste: 0.08 }
  ];
  const wallFinishes = [
    { id: 'interior-paint', name: 'Interior paint', coverage: 10, unit: 'litres', waste: 0.10 },
    { id: 'wall-tile', name: 'Ceramic wall tile', coverage: 1.44, unit: 'boxes', waste: 0.10 },
    { id: 'wallpaper', name: 'Wallpaper', coverage: 5, unit: 'rolls', waste: 0.12 },
    { id: 'limewash', name: 'Limewash finish', coverage: 8, unit: 'litres', waste: 0.12 }
  ];

  let rooms = $state([]);
  let furniture = $state([]);
  let selected = $state(null);
  let selectedFurniture = $state(null);
  let selectedWallIndex = $state(0);
  let activePanel = $state('blueprint');
  let width = $state('4000');
  let depth = $state('3000');
  let roomName = $state('Living room');
  let wallHeight = $state('2700');
  let showDimensions = $state(false);
  let status = $state('Offline workspace ready');
  let zoom = $state(0.12);
  let showHelp = $state(false);
  let floorFinishChoice = $state('polished-concrete');
  let wallFinishChoice = $state('interior-paint');

  let selectedRoom = $derived(rooms.find(item => item.id === selected) ?? null);
  let roomFurniture = $derived(furniture.filter(item => item.roomId === selected));
  let totalFloorArea = $derived(rooms.reduce((sum, room) => sum + roomArea(room), 0));
  let totalWallArea = $derived(rooms.reduce((sum, room) => sum + wallAreaSquareMeters(room.points, room.wallHeightMm ?? 2700), 0));
  let currentFloorFinish = $derived(floorFinishes.find(item => item.id === (selectedRoom?.floorFinish ?? floorFinishChoice)) ?? floorFinishes[0]);
  let currentWallFinish = $derived(wallFinishes.find(item => item.id === wallFinishChoice) ?? wallFinishes[0]);
  let floorQuantity = $derived(materialQuantity(totalFloorArea, currentFloorFinish.coverage, currentFloorFinish.waste));
  let wallQuantity = $derived(materialQuantity(totalWallArea, currentWallFinish.coverage, currentWallFinish.waste));

  onMount(async () => {
    try {
      const db = await openDatabase();
      const tx = db.transaction(['geometry', 'objects'], 'readonly');
      const geometryRequest = tx.objectStore('geometry').getAll();
      const objectsRequest = tx.objectStore('objects').getAll();
      geometryRequest.onsuccess = () => {
        const loadedRooms = geometryRequest.result.filter(item => item.kind === 'room');
        rooms = loadedRooms;
        // Restore a useful active selection after a reload so the inspector and
        // room-specific furniture/material controls are immediately available.
        if (!selected && loadedRooms.length) selected = loadedRooms[0].id;
      };
      objectsRequest.onsuccess = () => { furniture = objectsRequest.result.filter(item => item.kind === 'furniture'); };
      tx.oncomplete = () => db.close();
      tx.onerror = () => { status = 'Could not read the local plan'; db.close(); };
    } catch (error) { status = error.message; }
  });

  async function persistRecord(storeName, record) {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction([storeName], 'readwrite');
      const plainRecord = structuredClone($state.snapshot(record));
      tx.objectStore(storeName).put(plainRecord);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('Save cancelled'));
    });
    db.close();
  }

  async function deleteRecord(storeName, id) {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction([storeName], 'readwrite');
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('Delete cancelled'));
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
      widthMm: w, depthMm: d, wallHeightMm: Number(wallHeight) || 2700,
      wallFinishes: {}, floorFinish: floorFinishChoice, createdAt: Date.now()
    };
    try {
      await persistRecord('projects', { ...projectRecord, updatedAt: Date.now() });
      await persistRecord('geometry', room);
      rooms = [...rooms, room];
      selected = room.id;
      showDimensions = false;
      activePanel = 'blueprint';
      status = 'Room saved on this device';
    } catch (error) { status = error.message; }
  }

  async function removeSelected() {
    if (!selectedRoom || !confirm('Delete this room and its placed furniture?')) return;
    try {
      await deleteRecord('geometry', selectedRoom.id);
      const attached = furniture.filter(item => item.roomId === selectedRoom.id);
      for (const item of attached) await deleteRecord('objects', item.id);
      furniture = furniture.filter(item => item.roomId !== selectedRoom.id);
      rooms = rooms.filter(item => item.id !== selectedRoom.id);
      selected = null;
      selectedFurniture = null;
      status = 'Room and its furniture deleted';
    } catch (error) { status = error.message; }
  }

  async function addFurniture(item) {
    if (!selectedRoom) { status = 'Create or select a room before placing furniture.'; return; }
    const roomBounds = bounds(selectedRoom.points);
    const xMm = roomBounds.x + Math.round((roomBounds.width - item.widthMm) / 2);
    const yMm = roomBounds.y + Math.round((roomBounds.depth - item.depthMm) / 2);
    const candidate = {
      id: crypto.randomUUID(), kind: 'furniture', projectId, floorId: selectedRoom.floorId,
      roomId: selectedRoom.id, type: item.type, name: item.name,
      widthMm: item.widthMm, depthMm: item.depthMm, xMm, yMm, color: item.color, createdAt: Date.now()
    };
    if (!furnitureFitsRoom(candidate, selectedRoom.points)) {
      status = 'This item is larger than the room. Choose a smaller item or create a larger room.';
      return;
    }
    try {
      await persistRecord('objects', candidate);
      furniture = [...furniture, candidate];
      selectedFurniture = candidate.id;
      status = item.name + ' placed and saved';
    } catch (error) { status = error.message; }
  }

  async function nudgeFurniture(dx, dy) {
    const item = furniture.find(entry => entry.id === selectedFurniture);
    if (!item) return;
    const room = rooms.find(entry => entry.id === item.roomId);
    const updated = { ...item, xMm: item.xMm + dx, yMm: item.yMm + dy, updatedAt: Date.now() };
    if (!furnitureFitsRoom(updated, room.points)) { status = 'Move blocked: furniture must remain inside the room boundary.'; return; }
    try {
      await persistRecord('objects', updated);
      furniture = furniture.map(entry => entry.id === item.id ? updated : entry);
      status = 'Furniture position updated';
    } catch (error) { status = error.message; }
  }

  async function removeFurniture() {
    const item = furniture.find(entry => entry.id === selectedFurniture);
    if (!item) return;
    try {
      await deleteRecord('objects', item.id);
      furniture = furniture.filter(entry => entry.id !== item.id);
      selectedFurniture = null;
      status = 'Furniture removed';
    } catch (error) { status = error.message; }
  }

  async function applyFloorFinish() {
    if (!selectedRoom) { status = 'Select a room to assign its floor finish.'; return; }
    const updated = { ...selectedRoom, floorFinish: floorFinishChoice, updatedAt: Date.now() };
    try {
      await persistRecord('geometry', updated);
      rooms = rooms.map(room => room.id === updated.id ? updated : room);
      status = 'Floor finish assigned to ' + updated.name;
    } catch (error) { status = error.message; }
  }

  async function applyWallFinish() {
    if (!selectedRoom) { status = 'Select a room before assigning wall finishes.'; return; }
    const height = Number(wallHeight);
    if (!Number.isSafeInteger(height) || height < 1800 || height > 6000) { status = 'Wall height must be between 1,800 and 6,000 mm.'; return; }
    const updated = {
      ...selectedRoom, wallHeightMm: height,
      wallFinishes: { ...(selectedRoom.wallFinishes ?? {}), [selectedWallIndex]: wallFinishChoice },
      updatedAt: Date.now()
    };
    try {
      await persistRecord('geometry', updated);
      rooms = rooms.map(room => room.id === updated.id ? updated : room);
      status = 'Wall ' + (selectedWallIndex + 1) + ' finish and height saved';
    } catch (error) { status = error.message; }
  }

  function roomArea(room) { return areaSquareMeters(room.points); }
  function wallLengthMm(room, index) {
    const a = room.points[index], b = room.points[(index + 1) % room.points.length];
    return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
  }
  function wallLabel(room, index) {
    const a = room.points[index], b = room.points[(index + 1) % room.points.length];
    return Math.abs(a[0] - b[0]) > Math.abs(a[1] - b[1]) ? 'Wall ' + (index + 1) + ' · ' + formatMeters(wallLengthMm(room, index)) + ' long' : 'Wall ' + (index + 1) + ' · ' + formatMeters(wallLengthMm(room, index)) + ' deep';
  }
  function exportPlan() {
    const payload = {
      format: 'room-forge', version: 2, units: 'mm', exportedAt: new Date().toISOString(),
      rooms, furniture,
      materialSchedule: {
        wallHeightMm: Number(wallHeight),
        floorAreaM2: Number(totalFloorArea.toFixed(3)),
        wallAreaM2: Number(totalWallArea.toFixed(3)),
        floorFinish: currentFloorFinish.name, estimatedFloorUnits: floorQuantity,
        wallFinish: currentWallFinish.name, estimatedWallUnits: wallQuantity
      }
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = 'room-forge-project.json'; anchor.click();
    URL.revokeObjectURL(url);
    status = 'Project and material schedule exported';
  }
</script>

<svelte:head>
  <title>ROOM-FORGE · Space Planning Studio</title>
  <meta name="theme-color" content="#101318" />
  <meta name="description" content="Offline-first room planning, furniture layout and finish quantity estimation." />
</svelte:head>

<div class="shell">
  <header class="topbar">
    <a class="brand" href="/" aria-label="ROOM-FORGE home"><span class="brand-mark">R</span><span>ROOM<span class="brand-dash">—</span>FORGE</span></a>
    <div class="top-meta"><span class="live-dot"></span><span>LOCAL WORKSPACE</span><span class="divider"></span><span>METRIC · MM</span></div>
    <div class="top-actions"><button class="quiet" onclick={() => showHelp = !showHelp}>Guide</button><button class="export" onclick={exportPlan}>Export project <span>↗</span></button></div>
  </header>

  <main class="workspace">
    <aside class="rail">
      <div class="rail-label">STUDIO</div>
      <button class:active={activePanel === 'blueprint'} class="rail-item" onclick={() => activePanel = 'blueprint'}><span class="rail-icon">⌗</span><span>Blueprint</span></button>
      <button class:active={activePanel === 'furniture'} class="rail-item" onclick={() => activePanel = 'furniture'}><span class="rail-icon">▦</span><span>Furniture</span></button>
      <button class:active={activePanel === 'materials'} class="rail-item" onclick={() => activePanel = 'materials'}><span class="rail-icon">▤</span><span>Materials</span></button>
      <div class="rail-spacer"></div>
      <div class="rail-foot"><span class="status-led"></span><span>OFFLINE READY</span></div>
    </aside>

    <section class="studio">
      <div class="studio-heading">
        <div><div class="eyebrow">YOUR DESIGN SPACE</div><h1>{activePanel === 'blueprint' ? 'Blueprint' : activePanel === 'furniture' ? 'Furniture' : 'Materials'} <span>studio</span></h1><p>Measured room planning, interior layout and finish schedules.</p></div>
        <div class="project-chip"><span class="project-icon">⌂</span><div><small>ACTIVE PROJECT</small><strong>Untitled project</strong></div><span class="chip-dot"></span></div>
      </div>

      <div class="toolbar">
        <div class="tool-group"><span class="tool-caption">TOOLS</span><button class:tool-active={activePanel === 'blueprint'} class="tool-button" onclick={() => activePanel = 'blueprint'}>↖ <span>Select</span></button><button class="tool-button" onclick={() => showDimensions = true}>▱ <span>Room</span></button><button class:tool-active={activePanel === 'furniture'} class="tool-button" onclick={() => activePanel = 'furniture'}>▦ <span>Furniture</span></button><button class:tool-active={activePanel === 'materials'} class="tool-button" onclick={() => activePanel = 'materials'}>▤ <span>Finishes</span></button></div>
        <div class="tool-group view-tools"><button class="icon-button" onclick={() => zoom = Math.min(zoom + .02, .22)} aria-label="Zoom in">＋</button><span class="zoom-label">{Math.round(zoom / .12 * 100)}%</span><button class="icon-button" onclick={() => zoom = Math.max(zoom - .02, .06)} aria-label="Zoom out">−</button><button class="icon-button" onclick={() => zoom = .12} aria-label="Reset zoom">⌖</button></div>
      </div>

      <div class="canvas-wrap">
        <div class="canvas-label"><span>GROUND FLOOR</span><span>PLAN VIEW · 2D · DIMENSIONS IN MM</span></div>
        <svg class="blueprint" viewBox="0 0 1000 650" role="img" aria-label="Interactive floor plan canvas">
          <defs><pattern id="smallGrid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M 20 0 L 0 0 0 20" fill="none" stroke="#242b35" stroke-width="1"/></pattern><pattern id="largeGrid" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="url(#smallGrid)"/><path d="M 100 0 L 0 0 0 100" fill="none" stroke="#303a46" stroke-width="1.2"/></pattern></defs>
          <rect width="1000" height="650" fill="url(#largeGrid)"/>
          {#each rooms as room}
            <g class:selected-room={selected === room.id}>
              <polygon points={room.points.map(([x,y]) => `${250 + x * zoom},${120 + y * zoom}`).join(' ')} fill="#263f4a" fill-opacity=".28" stroke={selected === room.id ? '#7fe0cb' : '#718d98'} stroke-width="2"/>
              {#each room.points as point, i}
                <line x1={250 + point[0] * zoom} y1={120 + point[1] * zoom} x2={250 + room.points[(i + 1) % room.points.length][0] * zoom} y2={120 + room.points[(i + 1) % room.points.length][1] * zoom} stroke={room.wallFinishes?.[i] ? '#e2bd83' : selected === room.id ? '#7fe0cb' : '#9bb6bd'} stroke-width={selected === room.id && selectedWallIndex === i ? 8 : 4} stroke-linecap="round" opacity=".95" class="wall-hit" onclick={() => { selected = room.id; selectedWallIndex = i; activePanel = 'materials'; wallFinishChoice = room.wallFinishes?.[i] ?? 'interior-paint'; }}/>
              {/each}
              <text x={250 + (room.points[0][0] + room.points[2][0]) / 2 * zoom} y={120 + (room.points[0][1] + room.points[2][1]) / 2 * zoom - 10} text-anchor="middle" fill="#e4f2f1" font-size="18" font-weight="600">{room.name}</text>
              <text x={250 + (room.points[0][0] + room.points[2][0]) / 2 * zoom} y={120 + (room.points[0][1] + room.points[2][1]) / 2 * zoom + 14} text-anchor="middle" fill="#8ca6ad" font-size="12">{room.widthMm} × {room.depthMm} mm</text>
              <rect x={250 + room.points[0][0] * zoom} y={120 + room.points[0][1] * zoom} width={room.widthMm * zoom} height={room.depthMm * zoom} fill="transparent" stroke="transparent" pointer-events="none"/>
            </g>
          {/each}
          {#each furniture as item}
            <g class:furniture-selected={selectedFurniture === item.id} onclick={() => { selected = item.roomId; selectedFurniture = item.id; activePanel = 'furniture'; }}>
              <rect x={250 + item.xMm * zoom} y={120 + item.yMm * zoom} width={item.widthMm * zoom} height={item.depthMm * zoom} rx="5" fill={item.color ?? '#b4a18a'} fill-opacity=".78" stroke={selectedFurniture === item.id ? '#fff' : '#192126'} stroke-width={selectedFurniture === item.id ? 3 : 1.5}/>
              <text x={250 + (item.xMm + item.widthMm / 2) * zoom} y={120 + (item.yMm + item.depthMm / 2) * zoom + 4} text-anchor="middle" fill="#182027" font-size="11" font-weight="700">{item.name}</text>
            </g>
          {/each}
          {#if rooms.length === 0}
            <g class="empty-canvas"><rect x="290" y="220" width="420" height="190" rx="18" fill="#151b22" stroke="#35414b" stroke-dasharray="5 7"/><text x="500" y="280" text-anchor="middle" fill="#dce9e7" font-size="19" font-weight="600">Your blueprint starts here</text><text x="500" y="312" text-anchor="middle" fill="#8998a2" font-size="13">Create a room with exact dimensions to begin.</text><text x="500" y="354" text-anchor="middle" fill="#7fe0cb" font-size="13">＋  ADD YOUR FIRST ROOM</text></g>
          {/if}
        </svg>
        <div class="canvas-coordinates"><span>ORIGIN · MM</span><span>{furniture.length} FURNITURE OBJECTS · {rooms.length} ROOMS</span></div>
      </div>

      {#if activePanel === 'furniture'}
        <section class="work-panel">
          <div class="panel-title"><div><div class="eyebrow">LAYOUT LIBRARY</div><h2>Place furniture</h2></div><span class="tiny-tag">{roomFurniture.length} IN SELECTED ROOM</span></div>
          {#if !selectedRoom}<p class="muted-note">Create or select a room first. Furniture is placed at the room centre and can then be nudged in 100 mm increments.</p>{/if}
          <div class="catalog-grid">
            {#each furnitureCatalog as item}
              <button class="catalog-card" onclick={() => addFurniture(item)} disabled={!selectedRoom}><span class="catalog-shape" style={'--item-color:' + item.color}></span><strong>{item.name}</strong><small>{item.widthMm} × {item.depthMm} mm</small><em>＋ Place</em></button>
            {/each}
          </div>
          {#if selectedFurniture}
            <div class="placement-tools"><strong>Selected item</strong><span>{furniture.find(item => item.id === selectedFurniture)?.name}</span><button class="icon-button" onclick={() => nudgeFurniture(-100,0)} aria-label="Move left">←</button><button class="icon-button" onclick={() => nudgeFurniture(100,0)} aria-label="Move right">→</button><button class="icon-button" onclick={() => nudgeFurniture(0,-100)} aria-label="Move up">↑</button><button class="icon-button" onclick={() => nudgeFurniture(0,100)} aria-label="Move down">↓</button><button class="danger-button" onclick={removeFurniture}>Remove</button></div>
          {/if}
        </section>
      {:else if activePanel === 'materials'}
        <section class="work-panel">
          <div class="panel-title"><div><div class="eyebrow">FINISH SPECIFICATION</div><h2>Walls & materials</h2></div><span class="tiny-tag">MEASURED TAKEOFF</span></div>
          {#if !selectedRoom}<p class="muted-note">Select a room to assign finishes. Choose a wall segment on the plan or use the wall selector below.</p>{:else}
            <div class="finish-grid">
              <div class="finish-card"><div class="section-title">FLOOR FINISH</div><label>Surface material<select bind:value={floorFinishChoice}>{#each floorFinishes as finish}<option value={finish.id}>{finish.name}</option>{/each}</select></label><div class="finish-metric">{roomArea(selectedRoom).toFixed(2)} m² <small>net floor area</small></div><button class="export" onclick={applyFloorFinish}>Apply floor finish</button></div>
              <div class="finish-card"><div class="section-title">WALL FINISH</div><label>Wall segment<select bind:value={selectedWallIndex}>{#each selectedRoom.points as point, i}<option value={i}>{wallLabel(selectedRoom,i)}</option>{/each}</select></label><label>Finish<select bind:value={wallFinishChoice}>{#each wallFinishes as finish}<option value={finish.id}>{finish.name}</option>{/each}</select></label><label>Wall height · mm<input type="number" min="1800" max="6000" step="50" bind:value={wallHeight}/></label><button class="export" onclick={applyWallFinish}>Apply to selected wall</button></div>
            </div>
            <p class="muted-note">Wall finishes are stored per wall segment. Wall area is gross area (perimeter × height); openings are not deducted until doors and windows are modelled.</p>
          {/if}
        </section>
      {/if}

      <div class="bottom-status"><span><i></i>{status}</span><span>{rooms.length} ROOMS · {totalFloorArea.toFixed(2)} m² FLOOR AREA</span></div>
    </section>

    <aside class="inspector">
      <div class="inspector-head"><div><div class="eyebrow">WORKSPACE</div><h2>Plan details</h2></div><span class="inspector-menu">···</span></div>
      {#if selectedRoom}
        <section class="inspector-section"><div class="section-title">SELECTED ROOM <span class="tiny-tag">ROOM</span></div><h3>{selectedRoom.name}</h3><div class="metric-grid"><div class="metric"><small>WIDTH</small><strong>{formatMeters(selectedRoom.widthMm)}</strong></div><div class="metric"><small>DEPTH</small><strong>{formatMeters(selectedRoom.depthMm)}</strong></div><div class="metric wide"><small>FLOOR AREA</small><strong>{roomArea(selectedRoom).toFixed(2)} <em>m²</em></strong></div></div><button class="danger-button" onclick={removeSelected}>Delete room</button></section>
      {:else}
        <section class="empty-inspector"><div class="empty-symbol">⌗</div><strong>No selection</strong><p>Select a room on the canvas or create a new one to inspect its dimensions.</p></section>
      {/if}
      <section class="inspector-section room-list"><div class="section-title">ROOMS <span>{rooms.length.toString().padStart(2,'0')}</span></div>
        {#each rooms as room}<button class:room-active={selected === room.id} class="room-row" onclick={() => { selected = room.id; activePanel = 'blueprint'; }}><span class="room-swatch"></span><span>{room.name}</span><small>{roomArea(room).toFixed(1)} m²</small></button>{/each}
        {#if rooms.length === 0}<p class="muted-note">No rooms yet. Start with a measured rectangle.</p>{/if}
        <button class="add-room" onclick={() => showDimensions = true}>＋ <span>Add a room</span></button>
      </section>
      <section class="inspector-section"><div class="section-title">FURNITURE INVENTORY <span>{furniture.length}</span></div>{#each furniture.filter(item => item.roomId === selected) as item}<button class:room-active={selectedFurniture === item.id} class="room-row" onclick={() => { selectedFurniture = item.id; activePanel = 'furniture'; }}><span class="room-swatch furniture-swatch"></span><span>{item.name}</span><small>{item.widthMm}×{item.depthMm}</small></button>{/each}{#if roomFurniture.length === 0}<p class="muted-note">No furniture placed in this room.</p>{/if}</section>
      <section class="inspector-section intelligence"><div class="section-title">QUANTITY SUMMARY <span>ESTIMATE</span></div><div class="intelligence-row"><span>Floor area</span><strong>{totalFloorArea.toFixed(2)} m²</strong></div><div class="intelligence-row"><span>Gross wall area</span><strong>{totalWallArea.toFixed(2)} m²</strong></div><div class="intelligence-row"><span>Furniture items</span><strong>{furniture.length}</strong></div><p class="muted-note">Preliminary quantities only. Verify site dimensions, product coverage, waste factors and openings before procurement.</p></section>
    </aside>
  </main>
</div>

{#if showDimensions}
  <div class="modal-backdrop" role="presentation" onclick={(event) => event.target === event.currentTarget && (showDimensions = false)}>
    <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><div class="dialog-kicker">NEW SPACE</div><h2 id="dialog-title">Define your room</h2><p>Enter measured interior dimensions in whole millimeters.</p><label>Room name<input bind:value={roomName} maxlength="48" /></label><div class="dimension-fields"><label>Width <span>MM</span><input type="number" min="500" max="100000" step="1" bind:value={width}/></label><label>Depth <span>MM</span><input type="number" min="500" max="100000" step="1" bind:value={depth}/></label></div><div class="dialog-preview"><span>PROPOSED FLOOR AREA</span><strong>{((Number(width) * Number(depth)) / 1000000 || 0).toFixed(2)} m²</strong></div><div class="dialog-actions"><button class="quiet" onclick={() => showDimensions = false}>Cancel</button><button class="export" onclick={addRoom}>Create room ↗</button></div></section>
  </div>
{/if}
{#if showHelp}
  <div class="modal-backdrop" role="presentation" onclick={(event) => event.target === event.currentTarget && (showHelp = false)}><section class="dialog help-dialog" role="dialog" aria-modal="true"><div class="dialog-kicker">WORKFLOW GUIDE</div><h2>Plan with measured data</h2><p>Create rooms with interior dimensions, select a room, then add catalogue furniture. Furniture can be nudged by 100 mm and is constrained to the room boundary. Choose individual wall segments and assign wall finishes, then set floor finishes. Export includes the plan, furniture placements and a preliminary material schedule.</p><p>ROOM-FORGE is a conceptual planning and quantity-estimation aid. It is not a certified architectural, structural, surveying or building-code system. Verify all measurements and specifications with qualified professionals before construction or procurement.</p><div class="dialog-actions"><button class="export" onclick={() => showHelp = false}>Close guide</button></div></section></div>
{/if}
