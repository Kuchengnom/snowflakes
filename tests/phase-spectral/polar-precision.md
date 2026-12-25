# Sensitivität gegenüber der Startpräzision

Mit `python3 tests/phase-spectral/polar_precision.py` lässt sich
`results/polar-seed-precision.json` neu erzeugen. NumPy und SciPy sind nötig.

Das Experiment verwendet ein periodisches 16 × 16 × 8-Gitter mit Δx = 0,8,
Γ = 0,5, u₀ = 0,8, Lsat = 1,6, εxy = 0,2 und εz = 0,05.
Der Keim hat Radius 4 und halbe Höhe 1 Gitterzelle. Die Filterung ist aus.
Beide Rechnungen verwenden denselben CPU-Solver in Float64. Nur der
Anfangszustand der zweiten Rechnung wird einmal nach Float32 gerundet.
Die Messung vergleicht das Phasenfeld bei Modellzeit 0,025 für drei
Zeitschritte, mit sin²-Glättung, ohne Glättung und mit einer experimentellen
Polkappe der Breite sin²(ψ) = 0,0625.

Ohne Glättung entstehen bereits durch diese einmalige Rundung deutlich
größere Unterschiede. Bei der ungetaperten Winkelenergie enthält die
Ableitung nach dem horizontalen Gradienten einen Faktor 1/r, wobei r
dessen horizontale Länge ist. Nahe der Polachse verstärkt dieser Faktor
kleine Änderungen der Richtung. Die Glättung schwächt diesen Anteil ab
und verändert dabei die Energie des Modells.

Bei Δt = 0,00025 beträgt die maximale anfängliche Phasenänderung
2,88 × 10⁻⁸. Bei t = 0,025 beträgt der RMS-Unterschied 0,00252 ohne
Glättung, 1,63 × 10⁻⁸ mit sin² und 1,77 × 10⁻⁸ mit Polkappe. Beide
Startfelder werden anschließend ausdrücklich in Float64 weitergerechnet.

Die Messung isoliert die Empfindlichkeit gegenüber dem Startfeld.
Sie misst weder fortlaufende Float32-Rechnung auf der GPU noch die
Konvergenz gegen das veröffentlichte Modell oder die Kristallform.
