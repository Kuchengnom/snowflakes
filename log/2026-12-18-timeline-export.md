# Timeline Studio – Export und Browserspeicher
Datum: 2026-12-18

## Frage
Wie lassen sich ein gewachsener Kristall als 3D-Modell herunterladen und seine Wachstumseinstellungen später weiterbearbeiten?

## Vorgehen
Der Dialog „Speichern & Export“ pausiert die Wiedergabe. Er exportiert das angezeigte WebGPU-Mesh als GLB und speichert auf Wunsch die benannten Timeline-Daten im localStorage des Browsers. Beim Laden wird der Verlauf bis zum gespeicherten Zeitpunkt neu berechnet.

## Ergebnis
Chrome lieferte für Deckelsäule A bei 4 % vor und nach dem Laden identische GLB-Dateien mit 736 Dreiecken. Nach der Umstellung auf den gemeinsamen Solver ergab derselbe Test 896 Dreiecke und erneut bytegleiche Dateien. Der Test prüfte auch Löschen, beschädigte Einträge, gesperrten Speicher und die mobile Ansicht. Die Schemaansicht unterstützt Timeline-Speicherung, der Modellexport benötigt WebGPU. Browserdaten können beim Löschen der Websitedaten verloren gehen.

## Nächster Schritt
Exportierte Modelle in einer 3D-Anwendung prüfen und weitere Formen sowie späte Wachstumszustände testen. Die physikalische Genauigkeit wurde mit diesem Exporttest nicht bewertet.
