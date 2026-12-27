// Γ and u are adapted from Demange et al., Table I. Switching at t=50
// is an editorial choice for the normalized timeline. The shape renderer
// supplies the remaining morphology and seed characteristics schematically.
// For scrolls, Fig. 3 describes the plate-to-column habit switch (0.4 → 3);
// the table disagrees. For capped columns the starting Γ=5 follows Table I.
(() => {
  const cases = [
    ['Sterndendrit', .5, .7, 'Sechs Hauptarme mit verzweigten Rändern.'],
    ['Farndendrit', .5, .8, 'Dicht gestaffelte Seitenäste geben den Armen ihre Farnform.'],
    ['Dendritische Platte', .4, .6, 'Breite Mittelplatte mit verzweigten Ausläufern.'],
    ['Sternplatte', .5, .5, 'Sechs breite, facettierte Arme.'],
    ['Einfacher Stern', .5, .5, 'Sechs einzelne, zugespitzte Arme.'],
    ['Zwölfarmiger Stern', .5, .5, 'Zwei sechsarmige Sterne sind um 30° gegeneinander gedreht.'],
    ['Doppelplatte', .4, .5, 'Zwei parallele Platten, in Schrägansicht.'],
    ['Sektorplatte', .4, [.5, .8], 'Sechs breite Sektoren mit abgestuften Rändern.'],
    ['Massive Platte', .25, .4, 'Eine kompakte sechseckige Platte.'],
    ['Platte mit Rollen', [.4, 3], [.5, .8], 'An den Plattenrändern wachsen eingerollte Strukturen.'],
    ['Nadel', 3, .8, 'Das Wachstum entlang der Längsachse überwiegt.'],
    ['Nadelbündel', 3, .8, 'Mehrere benachbarte Nadeln wachsen längs.'],
    ['Hohlprisma', 3, .3, 'Eine facettierte Säule mit hohlen Enden.'],
    ['Deckelsäule A', [5, .2], .8, 'Zuerst wächst die Säule, dann wachsen breite Deckplatten.'],
    ['Deckelsäule B', [5, .2], .8, 'Eine Säule mit kompakteren Deckplatten.'],
  ];
  function track(values) {
    if (Array.isArray(values)) return [[0, values[0]], [50, values[1]], [100, values[1]]];
    return [[0, values], [100, values]];
  }
  const select = document.getElementById('form-preset');
  // Printed page numbers in Libbrecht, Snow Crystals. PDF page = printed page + 1.
  const guidePages = [407, 413, 395, 395, 395, 441, 427, 403, 391, 433, 421, 421, 419, 423, 423];
  window.addEventListener('growth-request', () => {
    const page = guidePages[Number(select.value) - 1] || 407;
    const guide = document.getElementById('field-guide');
    guide.href = 'https://arxiv.org/pdf/1910.06389#page=' + (page + 1);
    guide.textContent = 'Feldführer · S. ' + page;
  });
  window.formRecipes = {};
  cases.forEach(([name, gamma, u, detail], i) => {
    const id = i + 1;
    select.add(new Option(id + ' · ' + name, id));
    window.formRecipes[id] = {gamma: track(gamma), u: track(u), hold: true, detail};
  });
  const requested = new URLSearchParams(location.search).get('preset');
  select.value = Object.hasOwn(window.formRecipes, requested) ? requested : '9';

})();

(() => {
  const dialog = document.getElementById('form-gallery');
  const grid = document.getElementById('form-grid');
  const select = document.getElementById('form-preset');
  document.getElementById('browse-forms').addEventListener('click', () => {
    dialog.showModal();
    if (grid.childElementCount) return;
    for (const option of Array.from(select.options).slice(1)) {
      const button = document.createElement('button');
      const recipe = window.formRecipes[option.value];
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.textContent = option.text;
      const settings = document.createElement('small');
      const describe = keys => keys.map(([time, value]) => `${time}%: ${value}`).join(' → ');
      settings.textContent = `Γ ${describe(recipe.gamma)} · u ${describe(recipe.u)}`;
      button.append(canvas, label, settings);
      grid.append(button);
      const at = (keys, t) => keys.findLast(([time]) => time <= t)[1];
      window.drawForm(canvas, 100, t => ({gamma: at(recipe.gamma, t), u: at(recipe.u, t)}), Number(option.value));
      button.onclick = () => {
        select.value = option.value;
        select.dispatchEvent(new Event('change'));
        dialog.close();
      };
    }
  });
})();
