# Polbehandlung im GPU-Vergleich

Die Messungen verwenden 64 × 64 × 32 Zellen, Δx = 0,8, Γ = 0,5,
u₀ = 0,8, Lsat = 1,6, εxy = 0,2 und εz = 0,05. Der Keim hat Radius
8 und halbe Höhe 1 Gitterzelle. Filterung und periodische Ränder sind aktiv.
Verglichen werden Δt = 0,0005 und 0,00025 auf demselben Gitter.

Die [ersten Messungen](results/polar-cap-screen.json) enthalten t = 0,1
und 1 für sin² und die beiden Polkappen. Der [Lauf mit Kappe 0,25](results/polar-cap25-growth.json)
enthält zusätzlich t = 5. Die Ergebnisse für [sin²](results/polar-sin2-growth.json) und [Kappe 0,0625](results/polar-cap0625-growth.json) liegen ebenfalls vor. Die Differenzen beziehen sich auf alle Voxel der
jeweils vollständigen Phasen- und Dampffelder. Die Kappenbreite ist ein
Modellparameter. Diese Versuche prüfen frühe Zeitschrittempfindlichkeit
und liefern keine Validierung der späteren Verzweigung.

Für eine Wiederholung einen lokalen HTTP-Server auf Port 8749 im
Projektverzeichnis starten und anschließend ausführen.

```sh
MODE=sin2 node tests/webgpu-spectral/run-polar-screen.mjs > /tmp/sin2.json
CAP=.0625 node tests/webgpu-spectral/run-polar-screen.mjs > /tmp/cap0625.json
CAP=.25 node tests/webgpu-spectral/run-polar-screen.mjs > /tmp/cap25.json
```

Der Versuch benötigt Node.js 22 und Chrome mit WebGPU. Unter anderen
Installationspfaden kann CHROME_PATH gesetzt werden. HTTP_PORT und DEBUG_PORT
ändern bei Bedarf die lokalen Ports. Fortschritt erscheint auf stderr.
Die gespeicherte Übersicht enthält die ersten beiden Zeitpunkte der Läufe.
Das Skript berechnet bis t = 5 und benötigt dafür mehrere Minuten je Modus.

Bei t = 5 beträgt der Unterschied im Phasenfeld für sin² RMS 0,000118 und maximal 0,00352. Für Kappe 0,25 sind es RMS 0,000397 und maximal 0,01094. Für Kappe 0,0625 sind es RMS 0,0167 und maximal 0,589. Alle Felder blieben bis t = 5 endlich. Zwei Zeitschritte erlauben keine Bestimmung der Konvergenzordnung.

## Größeres Wachstumsscreening

Mit der Kappe 0,25 lief die Simulation auf 128 × 128 × 64 Zellen
bei Δx = 0,8 und Δt = 0,0125 bis t = 50. Alle anderen Parameter
entsprechen dem Vergleich oben. Die Forschungsansicht `grow.html` kann
diesen Lauf mit der Einstellung „Smooth polar cap“ und Kappenbreite 0,25
bei den Zeitpunkten 25 und 50 wiederholen.

[Messwerte](results/polar-cap25-large.json) und [3D-Ansicht bei t = 50](results/polar-cap25-large-t50.png)
zeigen eine weiterhin geschlossene, gelappte Platte. Beide Zeitpunkte
blieben endlich und ohne Kontakt mit einer Gitterfläche. Bei t = 50
reicht das Eis aber von z = 1 bis 62 bei 64 Zellen. Die eine freie
Zelllage je Seite reicht für einen belastbaren Referenzvergleich nicht aus.
Der Lauf ist
ein Formscreening. Eine Zeitschritt- und Gitterverfeinerung bei dieser
Auflösung steht aus.
