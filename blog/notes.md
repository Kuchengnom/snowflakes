# Experiment-Notizen für den Blogpost

## 2026-12-12: Erster Prototyp

Ziel: Das 3D-Phasenfeldmodell von Demange et al. (2017) im Browser zum Laufen bringen. Stand: Schritt 1 des Plans, noch ohne Blockchain-Daten.

Was gebaut wurde:

1. WebGPU-Compute-Shader rechnet zwei Felder pro Gitterzelle: Phase (Eis oder Dampf) und Übersättigung.
2. three.js zeigt die Eisoberfläche als Mesh, live während des Wachstums.
3. Slider für u₀, Γ, L_sat, ε_xy, ε_z. Die Parameter stehen in der URL, ein Link reproduziert also die Flocke.
4. Export als PNG und GLB.

Beobachtungen:

1. Erster Lauf mit fester Übersättigung am Rand: Der Kristall wächst unbegrenzt und füllt die ganze Box. Mit begrenzter Dampfmenge wie im Paper hört das auf.
2. Mit ε_xy = 0.2 aus dem Paper wird das explizite Verfahren instabil, im ganzen Volumen entstehen Eisbrocken. Mit ε_xy = 0.02 entsteht ein glattes Sechseck-Plättchen, mit 0.05 ein scharfes Sechseck mit leicht eingezogenen Seiten, also der Beginn der Verzweigung an den Ecken.
3. Ohne Abschluss am Rand bleibt das Mesh offen. Das Feld wird darum mit einer Schicht Dampf aufgefüllt, bevor die Oberfläche berechnet wird.

Offene Punkte für den nächsten Eintrag:

1. Dendriten (Äste) brauchen ein größeres Gitter oder höhere Übersättigung. Testen auf echter GPU.
2. Höheres ε_xy stabilisieren, damit die Formen aus dem Paper erreichbar werden.
3. Reproduzierbarkeit über verschiedene GPUs prüfen (Schritt 3).

Bildideen: Draufsicht Sechseck (ε_xy 0.05), Seitenansicht Plättchen, Fehlbild mit instabilen Eisbrocken als „so nicht“.
