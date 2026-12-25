# Spektraler 3D-Solver: vom Testfeld zur Kristallform
Datum: 2026-12-21

## Frage
Kann eine dreidimensionale Phasenfeldrechnung mit spektralen Ableitungen einen verzweigten Schneekristall erzeugen, dessen Wachstum mit dem Modell von Demange und Kollegen vergleichbar ist?

## Vorgehen
Der bestehende explizite Solver zeigte bei starker Anisotropie eine ausgeprägte Abhängigkeit von Zeitschritt und Gitter. Für einen neuen Versuch entstanden ein periodischer CPU-Spektralsolver und eine separate WebGPU-Version mit eigener dreidimensionaler FFT. Das Rechenmodell verwendet weiterhin eine experimentelle sin²-Abschwächung der horizontalen Anisotropie an den Polen; sie weicht dort von der veröffentlichten Funktion ab. Die konkrete semi-implizite Aufspaltung ist eine eigene Näherung. Die Publikation nennt weder alle Details ihrer Aufspaltung noch die Höhe und das diffuse Profil des Anfangskeims.

Die FFT wurde in Chrome gegen eine direkte diskrete Fouriertransformation geprüft, darunter Achsenlängen bis 512. Die GPU-Felder wurden auf kleinen rechteckigen Gittern nach einem und nach 100 Schritten mit einer Float64-CPU-Rechnung verglichen. Weitere Tests prüfen periodische Moden, Nyquist-Frequenzen und die optionale spektrale Abschneidung. Diese Abschneidung vermindert Aliasing quadratischer Produkte; sie beseitigt nicht sämtliche Aliasing-Fehler der nichtpolynomialen Terme.

Für den Wachstumslauf verwendete der GPU-Solver Γ = 0,5, u₀ = 0,8, Lsat = 1,6, εxy = 0,2 und εz = 0,05, ein Gitter von 128 × 128 × 64 Zellen, Δx = 0,8, Δt = 0,0125 und einen glatten Keim mit Radius 8 und angenommener halber Höhe 1 Gitterzelle. Die optionale Abschneidung war eingeschaltet. Der Vergleich mit [Demange et al. (2017)](https://doi.org/10.1038/s41524-017-0015-1) bleibt vorläufig: Die Autoren verwendeten für horizontales Wachstum ein 400 × 400 × 64 großes Gitter, Δx = 0,8, Δt = 0,05 und ein semi-implizites Fourier-Verfahren. Das GPU-Verfahren unterstützt bislang Zweierpotenzen als Gittergrößen.

## Ergebnis
Die GPU- und CPU-Felder stimmten in den kleinen Vergleichsfällen nach 100 Schritten bis auf maximal etwa 6,4 × 10⁻⁶ überein. Das prüft die Umsetzung der gewählten Näherung, nicht die Übereinstimmung mit der veröffentlichten Kristallform. Der GPU-Wachstumslauf erzeugte bis Modellzeit 50 eine facettierte, noch weitgehend geschlossene 3D-Platte; keine Eiszelle berührte eine Gitterfläche. Überzeugende Seitenäste waren nicht zu sehen.

Bei Modellzeit 25 blieben die äußeren Abmessungen beim Vergleich von Δt = 0,0125, 0,00625 und 0,003125 gleich. Der mittlere Unterschied des Phasenfelds zwischen aufeinanderfolgenden Verfeinerungen sank von 0,00218 auf 0,00130; der größte lokale Unterschied sank von 0,222 auf 0,0855. Diese Prüfung betrifft einen frühen Zeitpunkt und eine Gitterauflösung. Sie belegt keine Konvergenz späterer Verzweigungen. Ein separater CPU-Lauf auf 96 × 96 × 32 Zellen berührte bei Modellzeit 50 beide vertikalen Gitterflächen und ist deshalb kein gültiger Formvergleich.

Die reproduzierbaren Einstellungen und Messwerte liegen unter [tests/webgpu-spectral](https://github.com/Kuchengnom/snowflakes/tree/main/tests/webgpu-spectral/) und [tests/phase-spectral](https://github.com/Kuchengnom/snowflakes/tree/main/tests/phase-spectral/). Die getestete WebGPU-3D-Ansicht ist ein **Versuchsstand**, kein validiertes Demo-Preset. Die zuvor erstellte verzweigte Ansicht nach Reiter verwendet ein ebenes Zellmodell mit dargestellter Dicke und ist keine Lösung des dreidimensionalen Phasenfeldmodells.

## Nächster Schritt
Den Spektralsolver auf einem größeren, ausreichend hohen Gitter über die im Paper gezeigten späteren Wachstumsstadien ausführen. Gitter, Zeitschritt, Randabstand, Filterung und Polbehandlung getrennt vergleichen und die tatsächliche 3D-Oberfläche mit der Referenzfolge beurteilen. Erst bei einer reproduzierbaren, randfreien und nachvollziehbar verglichenen Verzweigung soll die Lösung als Beispiel ins Studio.
