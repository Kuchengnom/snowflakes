# Spektrales Wachstum auf größerem 3D-Gitter
Datum: 2026-12-22

## Frage
Erzeugt der experimentelle Spektralsolver mit größerem Rechengebiet die Verzweigung des Farn-Dendriten aus Abbildung 1 von [Demange et al. (2017)](https://doi.org/10.1038/s41524-017-0015-1)? Welche der neuen visuellen Referenzen können die Arbeit ergänzen?

## Vorgehen
Ein WebGPU-Lauf mit periodischen Rändern verwendet 256 × 256 × 128 Zellen, Δx = 0,8, Δt = 0,025, Γ = 0,5, u₀ = 0,8, Lsat = 1,6, εxy = 0,2 und εz = 0,05. Der geglättete Keim hat Radius 8 und angenommene halbe Höhe 1 Gitterzelle. Die sin²-Polglättung und der optionale 2/3-Filter sind aktiv. Das verändert das veröffentlichte Modell; die Filterung entfernt nicht alle Aliasing-Anteile. Das Paper nennt für horizontales Wachstum 400 × 400 × 64 Zellen, Δx = 0,8 und Δt = 0,05. Die eigene FFT unterstützt derzeit nur Zweierpotenzen. Das Paper beschreibt einen scheibenförmigen Keim mit Radius 8Δx, aber nicht das hier angenommene diffuse Profil und die Höhe.

Die Berechnung verwendet die Forschungsansicht `tests/webgpu-spectral/grow.html`. Gemessen werden die tatsächlichen positiven Phasenfeldwerte und Kontakte mit allen sechs Gitterflächen. Die Bilder zeigen eine Projektion der Eisdicke und einen Vertikalschnitt aus dem berechneten Feld; sie sind keine extrudierten zweidimensionalen Kristalle.

Zusätzlich prüfen automatisierte Tests die abgeleitete Winkelenergie gegen zentrale Differenzenquotienten an 4.096 vorgegebenen zufälligen Richtungen sowie die Phasengleichung im isotropen Grenzfall gegen eine analytische rechte Seite. Das prüft die gewählte modifizierte Gleichung, nicht ihre Übereinstimmung mit der Referenzmorphologie.

## Ergebnis
Bei t = 25 zeigt die Rechnung eine kompakte facettierte Platte. Bei t = 50 ist sie sechszählig gelappt, aber noch weitgehend geschlossen und ohne überzeugende Seitenäste. Zu diesem Zeitpunkt beschreibt das Paper den Beginn der Verzweigungsinstabilität. Das Ergebnis ist damit noch keine erfolgreiche Reproduktion. Bei t = 50 liegen die Ausdehnungen des positiven Phasenfelds bei 68,8 × 59,2 × 33,6 W₀; alle sechs Randflächen sind eisfrei. φ liegt zwischen −1,052 und 1,042, u zwischen −0,173 und 0,801.

Zum Vergleich: Ein früherer Lauf mit 128 × 128 × 64 Zellen und Δt = 0,0125 hatte bei t = 50 dieselben gemessenen Ausdehnungen und 126.790 statt 126.701 positive Zellen. Da gleichzeitig Gittergebiet und Zeitschritt geändert wurden, ist dies weder eine isolierte Randprüfung noch ein Konvergenznachweis. Die Verzweigung und ihre räumliche Konvergenz bleiben offen.

Bei t = 75 sind sechs Lappen stärker ausgeprägt; auch die [3D-Ansicht](../tests/webgpu-spectral/results/growth-256x256x128-t75.png) zeigt weiterhin keine klaren Seitenäste. Der Kristall bleibt randfrei und misst 86,4 × 76,8 × 48,0 W₀. Die [Messwerte](../tests/webgpu-spectral/results/growth-256x256x128.json) enthalten alle drei Zeitpunkte; [Projektion und Schnitt](../tests/webgpu-spectral/results/growth-256x256x128-t75-sections.png) zeigen das berechnete Feld. Die großen Rohfelder wurden für die Untersuchung lokal unter `/private/tmp/snow-reference-t75-{f,u}.f32` abgelegt und sind nicht Bestandteil des Repositoriums.

Für einen kontrollierten Vergleich lässt sich die Polglättung nun abschalten. Der ungetaperte Azimut ist an der Polachse singulär; die dort eingesetzte numerische Konvention löst dieses Problem nicht. In einem CPU/GPU-Vergleich mit leicht asymmetrischem Startfeld lagen alle Einzelschrittfehler unter 2 × 10⁻⁵. Nach 100 Schritten überschritten drei von acht Kombinationen die bisherige Fehlertoleranz 10⁻⁴; der größte beobachtete Phasenfehler betrug 0,003991. Die Langzeitwerte werden deshalb als Diagnose ausgegeben und nicht als bestandene Genauigkeitsprüfung gezählt. Ein Test zeigt zudem, dass der ungetaperte anisotrope Fluss beim Annähern an den Pol stark anwächst. Die neue Option ist ein Forschungswerkzeug, kein validiertes Preset.

Ein kurzer [Zeitschrittvergleich ohne Polglättung](../tests/webgpu-spectral/results/untapered-timestep-screen.json) auf 64 × 64 × 32 Zellen mit Filter, Δt = 0,0005 beziehungsweise 0,00025 und sonst gleichen Farnparametern blieb bis t = 5 endlich und randfrei. Die Unterschiede im Phasenfeld erreichten bei t = 5 jedoch RMS 0,0229 und maximal 0,676. Zwei Zeitschritte zeigen keine Konvergenzordnung; der Befund spricht gegen eine belastbare Forminterpretation dieser Läufe.

Ein [dritter Zeitschritt](../tests/webgpu-spectral/results/untapered-timestep-fine.json) von 0,000125 wurde bis t = 1 gerechnet. Beim Übergang von 0,0005 auf 0,00025 und dann auf 0,000125 sanken die RMS-Differenzen des Phasenfelds nur von 0,01012 auf 0,00876; die maximalen Unterschiede stiegen von 0,312 auf 0,332. Das belegt keine hinreichende Konvergenz. `tests/webgpu-spectral/refine.html` erlaubt, solche Vergleiche zu wiederholen.

[monman53s Snowflake-Simulator](https://github.com/monman53/snowflake) liefert einen interessanten Vergleich für Wachstum und Darstellung und nennt das Gittermodell von Gravner und Griffeath als Grundlage. [Vivian Wus Snowflake Generator](https://viviariums.com/projects/snowflake/) ist eine visuelle Referenz: Laut Projektbeschreibung erzeugt ein Fragment-Shader die Form auf einer Ebene. Keines der beiden Projekte validiert die 3D-Phasenfeldrechnung. Im gesichteten Repository von monman53 war keine Lizenz zur Codeübernahme erkennbar. [SnowSystemThreeJS](https://github.com/achrefelouafi/SnowSystemThreeJS) ist eine spätere Referenz für eine Schneefallansicht.

## Nächster Schritt
Die Polbehandlung und Filterung getrennt prüfen und einen Zeit- und Gittervergleich auf gleicher physikalischer Domäne durchführen. Erst eine reproduzierbare, randfreie Verzweigung mit nachvollziehbarem Referenzvergleich als 3D-Demo-Preset anbieten.
