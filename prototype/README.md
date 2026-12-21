# Snowflakes – Prototyp

Schneekristallwachstum im Browser nach dem 3D-Phasenfeldmodell von Demange et al. (2017), npj Computational Materials 3, 15.

## Starten

Statischer Build ohne Bundler. Irgendeinen lokalen Webserver im Ordner starten, z. B.:

    npx http-server -p 8080 .

Dann http://localhost:8080 öffnen. Benötigt WebGPU (aktuelles Chrome, Edge, Safari ab iOS/iPadOS/macOS 26).

Ohne WebGPU, bei abgelehntem Shader oder wenn die GPU die Simulation beendet, zeigt die Seite eine einfache Ansicht: den vorberechneten Kristall `edition/model.glb` in WebGL, mit dem Grund als Hinweis. Die Timeline startet ohne WebGPU in der schematischen Ansicht. Auf Touch-Geräten verkleinert die Seite das Standardgitter auf 128 × 128 × 48 und begrenzt die Schritte pro Frame; explizite Links behalten ihr Gitter, solange es in einen GPU-Puffer passt.

## Aufbau

1. `src/sim/solver.js`: WebGPU-Compute-Shader für Phasenfeld und Diffusion
2. `src/sim/anisotropy.js`: A(n) und Regularisierung (JS-Referenz, Tabelle für den Shader); Prüfung mit `node ../tools/check-anisotropy.mjs`
3. `src/render/surfacenets.js`: Isofläche φ = 0 als Mesh
4. `src/render/scene.js`: three.js-Szene
5. `src/ui/controls.js`: Parameter, Presets (Table 1 des Papers), URL-Hash
6. `vendor/three/`: three.js r187 (MIT-Lizenz), lokal per Import-Map; `src/fallback.js`: einfache Ansicht ohne WebGPU
7. `../docs/model.md`: Gleichungen und Abweichungen vom Paper
8. `../blog/notes.md`: Experiment-Notizen für den Blogpost

Parameter stehen im URL-Hash, ein Link reproduziert also dieselbe Simulation.
