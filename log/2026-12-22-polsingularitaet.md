# Polsingularität und Flusssteifigkeit
Datum: 2026-12-22

## Frage
Lässt sich die Richtungs-Singularität der horizontalen Anisotropie begrenzen, ohne die Winkelenergie überall zu verändern, und bleibt das Wachstum dabei numerisch nachvollziehbar?

## Vorgehen
Die Gleichungen und Ergebnisse von [Demange et al. (2017)](https://doi.org/10.1038/s41524-017-0015-1) dienen weiterhin als Vergleich. Die Publikation verweist für fehlende Orientierungen auf Supplement 2; dessen Verfahren konnte hier nicht verifiziert werden. Die neue Polkappe ist daher ein eigener experimenteller Ansatz, keine behauptete Reproduktion des Supplements.

Für s = (pₓ² + pᵧ²)/|p|² wird der vorhandene horizontale Anisotropieanteil mit smoothstep(s/s₀) multipliziert; der Übergang ist stetig differenzierbar. Außerhalb der Polkappe ist die bisherige Winkelenergie identisch; an der Polachse verschwindet ihre Richtungsabhängigkeit. s₀ = 0,0625 und 0,25 entsprechen Winkelradien von etwa 14,5° und 30°. CPU- und WebGPU-Version berechnen die Ableitung aus derselben modifizierten Energie. Die Breite bleibt ein zu untersuchender Modellparameter.

## Ergebnis
Eine unabhängige CPU-Diagnose rundet nur das Anfangsfeld einmal auf Float32 und rechnet anschließend beide Fälle in Float64. Eine Anfangsänderung von maximal 2,88 × 10⁻⁸ führt bei t = 0,025 und Δt = 0,00025 zu einem Phasen-RMS-Unterschied von 0,00252 ohne Glättung, 1,63 × 10⁻⁸ mit sin² und 1,77 × 10⁻⁸ mit der schmalen Polkappe. [Skript und Parameter](https://github.com/Kuchengnom/snowflakes/blob/main/tests/phase-spectral/polar-precision.md) dokumentieren diesen kleinen Test; er prüft keine Wachstumsmorphologie.

Die analytischen Kappen-Ableitungen bestehen Differenzenquotienten- und Grenzwerttests. Für kleine Gitter stimmen CPU und WebGPU nach 100 Schritten bei s₀ = 0,0625 mit und ohne Filter bis auf maximal etwa 6 × 10⁻⁶ überein. Das prüft Implementierungskonsistenz, keine räumliche Konvergenz.

Bei 64 × 64 × 32 Zellen, Δx = 0,8, den Farnparametern Γ = 0,5, u₀ = 0,8, Lsat = 1,6, εxy = 0,2 und εz = 0,05, Filter und identischem Keim wurden Δt = 0,0005 und 0,00025 verglichen. Bei t = 1 betrug der Phasen-RMS-Unterschied 0,000029 für sin², 0,000906 für die schmale und 0,000051 für die breite Kappe. Die Felder blieben endlich und ohne Eis an den sechs Rändern. Zwei Zeitschritte zeigen keine Konvergenzordnung; die [Messungen und Reproduktion](https://github.com/Kuchengnom/snowflakes/blob/main/tests/webgpu-spectral/polar-screen.md) betreffen frühes Wachstum.

Bei t = 5 betragen die entsprechenden RMS-Unterschiede 0,000118, 0,01671 und 0,000397; die größten lokalen Phasenunterschiede sind 0,00352, 0,5888 und 0,01094. Alle drei Versuche blieben endlich und randfrei. Die schmale Kappe zeigt damit trotz des stabilen Startpräzisionstests eine erhebliche Zeitschrittempfindlichkeit; auch die breite Kappe ist noch nicht konvergenzvalidiert.

Ein größeres 3D-Screening mit breiter Kappe (128 × 128 × 64, Δx = 0,8, Δt = 0,0125, übrige Parameter wie oben) ergibt bei t = 50 eine [geschlossene gelappte Platte](https://github.com/Kuchengnom/snowflakes/blob/main/tests/webgpu-spectral/results/polar-cap25-large-t50.png) ohne überzeugende Seitenäste. Die positiven Phasenwerte berühren zwar keine Gitterfläche, reichen aber in z bis auf eine Zelllage an beide Flächen heran. Das Gebiet ist deshalb für einen belastbaren Referenzvergleich zu klein; auch eine Zeit- oder Gitterkonvergenz dieses Laufs wurde nicht nachgewiesen. Die [vollständigen Messwerte](https://github.com/Kuchengnom/snowflakes/blob/main/tests/webgpu-spectral/results/polar-cap25-large.json) enthalten t = 25 und 50.

Eine zusätzliche [Steifigkeitsdiagnose](https://github.com/Kuchengnom/snowflakes/blob/main/tests/phase-spectral/stiffness-scan.md) differenziert den tatsächlich implementierten Γ-skalierten Phasenfluss nach dem Gradienten. Für Γ = 0,5 und dieselbe Anisotropie wurden negative Eigenwerte des symmetrischen Fluss-Jacobians gefunden, auch außerhalb der Polkappe. Ein automatisierter horizontaler Grenzfall zeigt, dass die vorhandene Behandlung fehlender Orientierungen allein dort keine positive Flusssteifigkeit sicherstellt. Die Scanwerte sind Richtungsstichproben, keine vollständige Stabilitätsanalyse des gekoppelten Systems. Sie erklären nicht, welches Verfahren das Referenz-Supplement tatsächlich verwendet.

## Nächster Schritt
Die längeren Rechnungen und Verfeinerung getrennt auswerten. Vor einer belastbaren Referenzvalidierung muss die Behandlung der negativen Steifigkeit mathematisch geklärt und gegen Gitter-, Zeitschritt- und Modellparameteränderungen geprüft werden. Ein überzeugend verzweigter 3D-Phasenfeldkristall ist weiterhin offen.
