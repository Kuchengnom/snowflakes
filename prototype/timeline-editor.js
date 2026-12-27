(() => {
  const $ = (id) => document.getElementById(id);
  const tracks = {
    gamma: [
      { time: 0, value: 0.4, interpolation: 'linear' },
      { time: 100, value: 0.4, interpolation: 'linear' },
    ],
    u: [
      { time: 0, value: 0.30, interpolation: 'linear' },
      { time: 8, value: 0.30, interpolation: 'linear' },
      { time: 14, value: 0.70, interpolation: 'linear' },
      { time: 22, value: 0.70, interpolation: 'linear' },
      { time: 28, value: 0.32, interpolation: 'linear' },
      { time: 34, value: 0.32, interpolation: 'linear' },
      { time: 40, value: 0.76, interpolation: 'linear' },
      { time: 48, value: 0.76, interpolation: 'linear' },
      { time: 55, value: 0.32, interpolation: 'linear' },
      { time: 63, value: 0.32, interpolation: 'linear' },
      { time: 72, value: 0.78, interpolation: 'linear' },
      { time: 84, value: 0.78, interpolation: 'linear' },
      { time: 100, value: 0.30, interpolation: 'linear' },
    ],
  };
  const classicTracks = JSON.stringify(tracks);
  const selected = { track: 'u', index: 2 };
  const duration = 100;
  let playhead = 100;
  let playing = false;
  let previousFrame = 0;
  let drag = null;
  const presetSelect = $('form-preset');
  const formTitle = $('form-title');
  const formDetail = $('form-detail');
  let presetId = presetSelect?.value || '14';
  const modeSelect = $('growth-mode');
  if (new URLSearchParams(location.search).get('view') === 'weather') {
    modeSelect.value = 'weather';
    presetSelect.value = presetId = 'classic';
  }
  let mode = modeSelect.value;
  let revision = 0;

  const trackElements = { gamma: $('gamma-track'), u: $('u-track') };
  const canvas = $('crystal');
  const timeOutput = $('time');
  const scrub = $('scrub');
  const playButton = $('play');
  const phaseOutput = $('phase');
  const keyTrack = $('key-track');
  const keyTime = $('key-time');
  const keyValue = $('key-value');
  const interpolation = $('interpolation');
  const addButton = $('add-key');
  const deleteButton = $('delete-key');
  const resetButton = $('reset');
  const svgNS = 'http://www.w3.org/2000/svg';

  const dimensions = {
    gamma: { min: 0.2, max: 5, step: 0.05, label: 'Γ' },
    u: { min: 0.1, max: 1, step: 0.01, label: 'Übersättigung' },
  };

  function svgElement(name, attrs = {}) {
    const element = document.createElementNS(svgNS, name);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    return element;
  }

  function ordered(track) {
    return tracks[track].slice().sort((a, b) => a.time - b.time);
  }

  function valueAt(track, time) {
    const keys = ordered(track);
    if (time <= keys[0].time) return keys[0].value;
    for (let index = 0; index < keys.length - 1; index++) {
      const left = keys[index];
      const right = keys[index + 1];
      if (time === right.time) return right.value;
      if (time < right.time) {
        if (left.interpolation === 'hold') return left.value;
        const fraction = (time - left.time) / (right.time - left.time);
        return left.value + (right.value - left.value) * fraction;
      }
    }
    return keys[keys.length - 1].value;
  }

  function sample(time) {
    return { gamma: valueAt('gamma', time), u: valueAt('u', time) };
  }

  function keyPoint(track, key) {
    const range = dimensions[track];
    const x = key.time / duration * 1000;
    const y = 88 - ((key.value - range.min) / (range.max - range.min)) * 76;
    return { x, y };
  }

  function renderTrack(track) {
    const container = trackElements[track];
    if (!container) return;
    const range = dimensions[track];
    const keys = ordered(track);
    let svg = container.querySelector('svg');
    let markers = svg ? Array.from(svg.querySelectorAll('.timeline-marker')) : [];

    if (!svg || markers.length !== keys.length) {
      svg = svgElement('svg', {
        viewBox: '0 0 1000 100',
        preserveAspectRatio: 'none',
        role: 'group',
        'aria-label': track === 'gamma' ? 'Zeitverlauf der Wachstumsform Γ' : 'Zeitverlauf der Übersättigung',
      });
      svg.appendChild(svgElement('path', { class: 'timeline-curve' }));
      svg.appendChild(svgElement('line', { y1: 5, y2: 96, class: 'timeline-cursor' }));
      keys.forEach(() => {
        const marker = svgElement('g', {
          class: 'timeline-marker',
          tabindex: '0',
          role: 'slider',
        });
        const hit = svgElement('ellipse', { class: 'timeline-hit' });
        hit.style.pointerEvents = 'all';
        hit.style.fill = 'transparent';
        marker.appendChild(hit);
        marker.appendChild(svgElement('circle', { class: 'timeline-key', r: 4 }));
        marker.style.touchAction = 'none';
        marker.addEventListener('pointerdown', (event) => {
          event.preventDefault();
          selected.track = track;
          selected.index = Number(marker.dataset.keyIndex);
          const key = tracks[track][selected.index];
          const point = keyPoint(track, key);
          const bounds = trackElements[track].getBoundingClientRect();
          drag = {
            track,
            index: selected.index,
            pointerId: event.pointerId,
            offsetX: event.clientX - (bounds.left + point.x / 1000 * bounds.width),
            offsetY: event.clientY - (bounds.top + point.y / 100 * bounds.height),
          };
          marker.focus({ preventScroll: true });
          marker.setPointerCapture(event.pointerId);
          updateReadout();
          render();
        });
        marker.addEventListener('pointermove', (event) => {
          if (!drag || drag.pointerId !== event.pointerId) return;
          moveKeyFromPointer(event, track, Number(marker.dataset.keyIndex), drag);
        });
        marker.addEventListener('pointerup', (event) => {
          if (drag?.pointerId === event.pointerId) drag = null;
        });
        marker.addEventListener('pointercancel', () => { drag = null; });
        marker.addEventListener('keydown', (event) => {
          const index = Number(marker.dataset.keyIndex);
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            selected.track = track;
            selected.index = index;
            render();
            return;
          }
          if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
          event.preventDefault();
          selected.track = track;
          selected.index = index;
          const direction = event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 1;
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            nudgeTime(track, index, direction);
          } else {
            nudgeValue(track, index, direction);
          }
        });
        svg.appendChild(marker);
      });
      container.replaceChildren(svg);
      markers = Array.from(svg.querySelectorAll('.timeline-marker'));
      container.onpointerdown = (event) => {
        if (event.target.closest('.timeline-marker')) return;
        movePlayheadFromPointer(event, container);
      };
      container.onpointermove = (event) => {
        if (drag) moveKeyFromPointer(event, drag.track, drag.index, drag);
      };
    }

    const path = keys.map((key, index) => {
      const point = keyPoint(track, key);
      if (index === 0) return `M ${point.x} ${point.y}`;
      const previous = keys[index - 1];
      if (previous.interpolation === 'hold') return `H ${point.x} V ${point.y}`;
      return `L ${point.x} ${point.y}`;
    }).join(' ');
    svg.querySelector('.timeline-curve').setAttribute('d', path);
    const cursor = svg.querySelector('.timeline-cursor');
    const cursorX = playhead / duration * 1000;
    cursor.setAttribute('x1', cursorX);
    cursor.setAttribute('x2', cursorX);

    keys.forEach((key, position) => {
      const index = tracks[track].indexOf(key);
      const point = keyPoint(track, key);
      const marker = markers[position];
      const isSelected = selected.track === track && selected.index === index;
      const hitTarget = marker.querySelector('.timeline-hit');
      hitTarget.setAttribute('cx', point.x);
      hitTarget.setAttribute('cy', point.y);
      hitTarget.setAttribute('rx', 22 * 1000 / Math.max(1, container.clientWidth));
      hitTarget.setAttribute('ry', 22 * 100 / Math.max(1, container.clientHeight));
      const dot = marker.querySelector('.timeline-key');
      dot.setAttribute('cx', point.x);
      dot.setAttribute('cy', point.y);
      dot.setAttribute('r', isSelected ? 6 : 4);
      marker.setAttribute('class', `timeline-marker${isSelected ? ' is-selected' : ''}`);
      dot.setAttribute('class', `timeline-key${isSelected ? ' is-selected' : ''}`);
      marker.setAttribute('aria-label', `${range.label}, Zeitpunkt ${Math.round(key.time)}, Wert ${key.value}`);
      marker.setAttribute('aria-valuemin', range.min);
      marker.setAttribute('aria-valuemax', range.max);
      marker.setAttribute('aria-valuenow', key.value);
      marker.dataset.keyIndex = index;
      marker.dataset.track = track;
    });
  }

  function moveKeyFromPointer(event, track, index, offset = { offsetX: 0, offsetY: 0 }) {
    const container = trackElements[track];
    const bounds = container.getBoundingClientRect();
    const key = tracks[track][index];
    if (!key || bounds.width <= 0 || bounds.height <= 0) return;
    const fractionX = Math.max(0, Math.min(1, (event.clientX - offset.offsetX - bounds.left) / bounds.width));
    const y = Math.max(12, Math.min(88, ((event.clientY - offset.offsetY - bounds.top) / bounds.height) * 100));
    const range = dimensions[track];
    const normalizedValue = (88 - y) / 76;
    setKeyPosition(track, index, fractionX * duration, range.min + normalizedValue * (range.max - range.min));
  }

  function movePlayheadFromPointer(event, container) {
    const bounds = container.getBoundingClientRect();
    playhead = Math.max(0, Math.min(duration, ((event.clientX - bounds.left) / bounds.width) * duration));
    requestGrowth('seek');
    updateReadout();
    render();
  }

  function setKeyPosition(track, index, time, value) {
    const key = tracks[track][index];
    if (!key || !Number.isFinite(value)) return;
    if (key.time !== 0 && key.time !== duration) {
      const neighbors = ordered(track);
      const position = neighbors.indexOf(key);
      const minimum = neighbors[position - 1].time + 0.5;
      const maximum = neighbors[position + 1].time - 0.5;
      key.time = Math.max(minimum, Math.min(maximum, time));
    }
    const range = dimensions[track];
    key.value = Math.max(range.min, Math.min(range.max, value));
    requestGrowth('schedule-edit');
    updateReadout();
    render();
  }

  function setKeyTime(track, index, time) {
    const key = tracks[track][index];
    if (!key) return;
    if (key.time === 0 || key.time === duration) return;
    const neighbors = ordered(track);
    const position = neighbors.indexOf(key);
    const minimum = neighbors[position - 1].time + 0.5;
    const maximum = neighbors[position + 1].time - 0.5;
    key.time = Math.max(minimum, Math.min(maximum, time));
    requestGrowth('schedule-edit');
    updateReadout();
    render();
  }

  function setKeyValue(track, index, value) {
    const range = dimensions[track];
    const key = tracks[track][index];
    if (!key || !Number.isFinite(value)) return;
    key.value = Math.max(range.min, Math.min(range.max, value));
    requestGrowth('schedule-edit');
    updateReadout();
    render();
  }

  function nudgeTime(track, index, direction) {
    const key = tracks[track][index];
    if (!key || key.time === 0 || key.time === duration) return;
    setKeyTime(track, index, key.time + direction * 0.5);
  }

  function nudgeValue(track, index, direction) {
    setKeyValue(track, index, tracks[track][index].value + direction * dimensions[track].step);
  }

  function updateReadout() {
    const current = sample(playhead);
    if (timeOutput) timeOutput.value = `${playhead.toFixed(1)}%`;
    if (timeOutput) timeOutput.textContent = `${playhead.toFixed(1)}%`;
    if (scrub) scrub.value = playhead.toFixed(1);
    if (phaseOutput) phaseOutput.textContent = 'Γ ' + current.gamma.toFixed(2) + '   ·   u ' + current.u.toFixed(2);
    const key = tracks[selected.track]?.[selected.index];
    if (key) {
      keyTrack.value = selected.track;
      keyTime.value = key.time.toFixed(1);
      keyValue.value = key.value.toFixed(selected.track === 'u' ? 2 : 2);
      interpolation.value = key.interpolation;
      keyTime.min = 0;
      keyTime.max = duration;
      keyValue.min = dimensions[selected.track].min;
      keyValue.max = dimensions[selected.track].max;
      keyTime.disabled = key.time === 0 || key.time === duration;
      deleteButton.disabled = key.time === 0 || key.time === duration;
    }
    if (playButton) {
      playButton.textContent = playing ? 'Pause' : '▶ Abspielen';
      playButton.setAttribute('aria-pressed', String(playing));
    }
    if (mode === 'weather') {
      window.dispatchEvent(new CustomEvent('weather-frame', {detail: {time: playhead, u: current.u}}));
      phaseOutput.textContent = 'u ' + current.u.toFixed(2);
    }
    if (canvas && mode === 'schematic' && presetId !== 'classic' && typeof window.drawForm === 'function') {
      window.drawForm(canvas, playhead, sample, Number(presetId));
    } else if (canvas && mode === 'schematic' && typeof window.drawCrystal === 'function') {
      window.drawCrystal(canvas, playhead, sample);
    }
    return current;
  }

  function requestGrowth(reason) {
    if (reason === 'preset' || reason === 'schedule-edit') revision += 1;
    window.dispatchEvent(new CustomEvent('growth-request', {
      detail: { revision, time: playhead, playing, presetId, mode, reason },
    }));
  }

  function render() {
    renderTrack('gamma');
    renderTrack('u');
    updateReadout();
  }

  function addKey() {
    const track = keyTrack.value;
    const existing = ordered(track);
    const exact = existing.find((key) => Math.abs(key.time - playhead) < 0.0001);
    if (exact) {
      selected.track = track;
      selected.index = tracks[track].indexOf(exact);
      render();
      return;
    }
    const left = existing.filter((key) => key.time < playhead).at(-1);
    const right = existing.find((key) => key.time > playhead);
    if (!left || !right || playhead - left.time < 0.5 || right.time - playhead < 0.5) return;
    const key = { time: playhead, value: valueAt(track, playhead), interpolation: interpolation.value };
    tracks[track].push(key);
    requestGrowth('schedule-edit');
    selected.track = track;
    selected.index = tracks[track].indexOf(key);
    render();
  }

  function deleteKey() {
    const key = tracks[selected.track][selected.index];
    if (!key || key.time === 0 || key.time === duration) return;
    tracks[selected.track].splice(selected.index, 1);
    requestGrowth('schedule-edit');
    selected.index = Math.min(selected.index, tracks[selected.track].length - 1);
    render();
  }

  function recipeKeys(points, hold) {
    const sorted = points
      .filter((point) => Array.isArray(point) && Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1])))
      .map(([time, value]) => ({
        time: Math.max(0, Math.min(duration, Number(time))),
        value: Number(value),
        interpolation: hold ? 'hold' : 'linear',
      }))
      .sort((a, b) => a.time - b.time);
    const unique = sorted.filter((key, index) => index === 0 || key.time > sorted[index - 1].time);
    if (unique.length === 0) return [{ time: 0, value: 0.4, interpolation: 'linear' }, { time: 100, value: 0.4, interpolation: 'linear' }];
    if (unique[0].time > 0) unique.unshift({ ...unique[0], time: 0 });
    if (unique[unique.length - 1].time < duration) unique.push({ ...unique[unique.length - 1], time: duration });
    unique[0].time = 0;
    unique[unique.length - 1].time = duration;
    return unique;
  }

  function loadPreset(id, saved) {
    presetId = id || 'classic';
    const recipe = presetId === 'classic' ? null : window.formRecipes?.[presetId];
    const source = saved?.tracks ?? (recipe ? {
      gamma: recipeKeys(recipe.gamma || [], recipe.hold),
      u: recipeKeys(recipe.u || [], recipe.hold),
    } : JSON.parse(classicTracks));
    tracks.gamma.splice(0, tracks.gamma.length, ...source.gamma);
    tracks.u.splice(0, tracks.u.length, ...source.u);
    dimensions.gamma.max = Math.max(5, ...tracks.gamma.map((key) => key.value));
    selected.track = mode !== 'weather' && ['14','15'].includes(presetId) ? 'gamma' : 'u';
    selected.index = Math.min(1, tracks[selected.track].length - 1);
    if (formTitle && presetSelect?.selectedOptions[0]) formTitle.textContent = presetSelect.selectedOptions[0].textContent;
    if (formDetail) formDetail.textContent = recipe?.detail || '';
    playhead = saved?.time ?? (mode === 'schematic' ? 100 : 0);
    playing = !saved && (mode === 'gpu' || (mode === 'weather' && !matchMedia('(prefers-reduced-motion: reduce)').matches));
    if (mode === 'weather' && playing) startAnimation();
    requestGrowth('preset');
    render();
  }

  function reset() {
    loadPreset(presetId);
  }

  let animationId;
  function startAnimation() {
    cancelAnimationFrame(animationId);
    previousFrame = 0;
    animationId = requestAnimationFrame(animate);
  }
  function animate(now) {
    if (playing && mode !== 'gpu') {
      if (previousFrame) playhead += Math.min(100, now - previousFrame) * (mode === 'weather' ? .0125 : .004);
      if (playhead >= duration) {
        playhead = duration;
        playing = false;
      }
    }
    previousFrame = now;
    render();
    if (playing && mode !== 'gpu') animationId = requestAnimationFrame(animate);
  }

  $('vapour-boundary').addEventListener('change', () => requestGrowth('schedule-edit'));
  if (modeSelect) modeSelect.addEventListener('change', () => {
    cancelAnimationFrame(animationId);
    mode = modeSelect.value;
    if (mode === 'weather') {
      playhead = 0;
      selected.track = 'u';
      selected.index = 0;
    }
    playing = mode === 'gpu' && playhead < duration;
    if (mode === 'weather' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      playing = true;
      startAnimation();
    }
    requestGrowth('mode');
    render();
  });
  if (presetSelect) {
    presetSelect.addEventListener('change', () => loadPreset(presetSelect.value));
  }
  if (scrub) scrub.addEventListener('input', () => {
    playing = false;
    playhead = Number(scrub.value);
    requestGrowth('seek');
    render();
  });
  if (playButton) playButton.addEventListener('click', () => {
    if (playhead >= duration) playhead = 0;
    playing = !playing;
    previousFrame = 0;
    if (mode === 'gpu') requestGrowth('playback');
    render();
    if (playing && mode !== 'gpu') startAnimation();
  });
  if (keyTrack) keyTrack.addEventListener('change', () => {
    selected.track = keyTrack.value;
    selected.index = 0;
    render();
  });
  if (keyTime) keyTime.addEventListener('change', () => {
    const value = Number(keyTime.value);
    if (Number.isFinite(value)) setKeyTime(selected.track, selected.index, value);
  });
  if (keyValue) keyValue.addEventListener('change', () => {
    const value = Number(keyValue.value);
    if (Number.isFinite(value)) setKeyValue(selected.track, selected.index, value);
  });
  if (interpolation) interpolation.addEventListener('change', () => {
    const key = tracks[selected.track][selected.index];
    if (key) key.interpolation = interpolation.value;
    requestGrowth('schedule-edit');
    render();
  });
  if (addButton) addButton.addEventListener('click', addKey);
  if (deleteButton) deleteButton.addEventListener('click', deleteKey);
  if (resetButton) resetButton.addEventListener('click', reset);

  window.snowflakeTimeline = {
    tracks,
    sample,
    recipe() {
      return {presetId, mode, time: playhead, boundary: $('vapour-boundary').value,
        tracks: {gamma: ordered('gamma'), u: ordered('u')}};
    },
    validRecipe(data) {
      return data && Array.from(presetSelect.options).some(option => option.value === data.presetId)
        && ['gpu', 'schematic'].includes(data.mode)
        && ['closed', 'reservoir'].includes(data.boundary)
        && Number.isFinite(data.time) && data.time >= 0 && data.time <= duration
        && Object.entries(dimensions).every(([name, {min, max}]) => {
          const keys = data.tracks?.[name];
          return Array.isArray(keys) && keys.length <= 201 && keys[0]?.time === 0
            && keys.at(-1)?.time === duration && keys.every((key, i) =>
              Number.isFinite(key?.time) && (!i || key.time > keys[i-1].time)
              && Number.isFinite(key.value) && key.value >= min && key.value <= max
              && ['linear', 'hold'].includes(key.interpolation));
        });
    },
    restore(data) {
      if (!this.validRecipe(data)) throw new Error('Ungültige Timeline');
      modeSelect.value = mode = data.mode;
      presetSelect.value = data.presetId;
      $('vapour-boundary').value = data.boundary;
      loadPreset(data.presetId, data);
    },
    get time() { return playhead; },
    get presetId() { return presetId; },
    get mode() { return mode; },
    get state() { return { revision, time: playhead, playing, presetId, mode }; },
    stop() { playing = false; render(); },
    frameDone(actualTime) {
      if (mode !== 'gpu' || !Number.isFinite(actualTime)) return;
      playhead = Math.max(0, Math.min(duration, actualTime));
      if (playing && playhead >= duration) playing = false;
      render();
    },
    set time(value) {
      playhead = Math.max(0, Math.min(duration, Number(value) || 0));
      requestGrowth('seek');
      render();
    },
    reset,
  };
  if (typeof ResizeObserver === 'function') {
    // The fallback canvas is initially hidden until the GPU stage is removed.
    if (canvas) new ResizeObserver(() => {
      if (mode === 'schematic') updateReadout();
    }).observe(canvas);
    Object.values(trackElements).forEach((element) => {
      if (element) new ResizeObserver(render).observe(element);
    });
  }
  // Ohne WebGPU (z. B. iOS vor 26) direkt mit der schematischen Ansicht starten
  if (modeSelect && !navigator.gpu && modeSelect.value === 'gpu') modeSelect.value = 'schematic';
  if (modeSelect) mode = modeSelect.value || 'gpu';
  loadPreset(presetId);
})();
