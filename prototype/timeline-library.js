(() => {
  const $ = id => document.getElementById(id);
  const editor = window.snowflakeTimeline;
  const dialog = $('library');
  const list = $('saved-recipes');
  const status = $('save-status');
  const prefix = 'snowflakes.timeline.v1.';
  const date = new Intl.DateTimeFormat('de-DE', {dateStyle:'short', timeStyle:'short'});

  function refresh() {
    list.replaceChildren();
    try {
      const keys = Object.keys(localStorage).filter(key => key.startsWith(prefix)).sort().reverse();
      for (const key of keys) {
        let data;
        try { data = JSON.parse(localStorage.getItem(key)); } catch { /* Allow removal below. */ }
        const timestamp = Number(key.slice(prefix.length));
        const valid = Number.isFinite(new Date(timestamp).getTime())
          && typeof data?.name === 'string' && editor.validRecipe(data);
        const row = document.createElement('li');
        const label = document.createElement('span');
        label.textContent = valid ? data.name : 'Unlesbarer Eintrag';
        const load = document.createElement('button');
        load.textContent = 'Laden';
        load.disabled = !valid;
        if (valid) {
          const detail = document.createElement('small');
          detail.textContent = date.format(timestamp) + ' · ' + data.time.toFixed(1) + ' %';
          label.append(detail);
          load.onclick = () => {
            editor.restore(data);
            dialog.close();
          };
        }
        const remove = document.createElement('button');
        remove.textContent = 'Löschen';
        remove.onclick = () => {
          if (!confirm('Diesen Eintrag löschen?')) return;
          try {
            localStorage.removeItem(key);
            status.textContent = 'Eintrag gelöscht.';
            refresh();
          } catch { status.textContent = 'Löschen nicht möglich.'; }
        };
        row.append(label, load, remove);
        list.append(row);
      }
    } catch { status.textContent = 'Browserspeicher nicht verfügbar.'; }
  }

  // Only accept the bundled score. A slow response must not replace a user's edits.
  if (new URLSearchParams(location.search).get('study') === '01' && location.protocol !== 'file:') {
    const initial = editor.state;
    const controller = new AbortController();
    window.addEventListener('growth-request', () => controller.abort(), {once:true});
    fetch('./edition/score.json', {signal:controller.signal})
      .then(response => response.json())
      .then(({recipe}) => {
        if (controller.signal.aborted || initial.revision !== editor.state.revision) return;
        editor.restore({...recipe,time:0});
        $('play').click();
      })
      .catch(error => {
        if (error.name !== 'AbortError') {
          status.textContent = 'Studie konnte nicht geladen werden.';
          dialog.showModal();
        }
      });
  }

  $('open-library').onclick = () => {
    if (editor.state.playing) $('play').click();
    const title = $('form-preset').selectedOptions[0].text + ' · ' + editor.time.toFixed(1) + ' %';
    $('snapshot').textContent = title;
    $('recipe-name').value = title;
    status.textContent = '';
    if (editor.mode === 'schematic') $('model-info').textContent = 'Für den 3D-Export zur WebGPU-Simulation wechseln.';
    else if (location.protocol === 'file:' || !navigator.gpu) $('model-info').textContent = 'Der Export benötigt WebGPU über einen Webserver.';
    refresh();
    dialog.showModal();
  };

  $('save-recipe').onsubmit = event => {
    event.preventDefault();
    const name = $('recipe-name').value.trim();
    if (!name) {
      status.textContent = 'Bitte einen Namen eingeben.';
      return;
    }
    try {
      const data = {...editor.recipe(), name};
      localStorage.setItem(prefix + Date.now(), JSON.stringify(data));
      status.textContent = 'Timeline gespeichert.';
      refresh();
    } catch { status.textContent = 'Speichern fehlgeschlagen. Browserspeicher voll oder gesperrt.'; }
  };
})();
