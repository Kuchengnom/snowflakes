(() => {
  const stage = document.getElementById('gpu-stage');
  const status = document.getElementById('growth-status');
  const editor = window.snowflakeTimeline;
  const weatherStage = document.getElementById('weather-stage');
  const weatherCaption = document.querySelector('.weather-caption');
  let weather;
  let loading;
  function showWeatherFrame() {
    if (editor.mode !== 'weather' || !weather) return;
    const time = editor.time;
    weather.draw(time, editor.sample(time).u);
    status.textContent = time < 78 ? 'Im Fall' : time < 96 ? 'Aufprall im Schnee' : 'Auf der Schneedecke';
  }
  function updateView() {
    const visible = editor.mode === 'weather';
    weatherStage.hidden = weatherCaption.hidden = !visible;
    document.body.classList.toggle('weather', visible);
    document.querySelector('.dock-head h2').textContent = visible ? 'Tropfenfall' : 'Wachstumstimeline';
    document.querySelector('#reset').textContent = visible ? 'Zurücksetzen' : 'Form zurücksetzen';
    if (!visible || location.protocol === 'file:') return;
    if (weather) {
      weather.resize();
      showWeatherFrame();
      return;
    }
    status.textContent = 'Wetterdemo wird geladen …';
    loading ??= import('./src/render/weather.js').then(({createWeather}) => {
      weather = createWeather(weatherStage);
      new ResizeObserver(() => {
        weather.resize();
        showWeatherFrame();
      }).observe(weatherStage);
      showWeatherFrame();
    }).catch(error => {
      editor.stop();
      status.textContent = error.message;
    });
  }
  window.addEventListener('weather-frame', showWeatherFrame);
  window.addEventListener('growth-request', updateView);
  updateView();
  function unavailable(message, localFile) {
    const update = () => {
      stage.hidden = editor.mode === 'schematic';
      if (stage.hidden) {
        status.textContent = 'Schematische Wachstumsvorschau';
        return;
      }
      editor.stop();
      status.textContent = message;
      if (localFile) {
        const link = document.createElement('a');
        link.href = 'http://127.0.0.1:8734/prototype/timeline.html' + (editor.mode === 'weather' ? '?view=weather' : '');
        link.textContent = 'Lokale Simulation öffnen';
        status.append(' ', link);
      }
    };
    window.addEventListener('growth-request', update);
    update();
  }
  if (location.protocol === 'file:') {
    unavailable('WebGPU-Module benötigen einen Webserver.', true);
  } else {
    import('./src/timeline-view.js').catch(error => unavailable(error.message, false));
  }
})();
