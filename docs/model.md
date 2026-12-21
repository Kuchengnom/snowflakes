# Modell

Grundlage: Demange et al. 2017, „A phase field model for snow crystal growth in three dimensions“, npj Computational Materials 3, 15. https://www.nature.com/articles/s41524-017-0015-1

## Gleichungen

_Wird aus dem Paper übertragen (Schritt 1)._

## Parameter

| Symbol | Bedeutung | Rolle im Experiment |
| --- | --- | --- |
| Γ | Wachstumsform (Temperatur-Proxy) | offen |
| u₀ | Übersättigung (Feuchte) | offen |
| L_sat | Anlagerungsrate | offen |
| ε_z | Anisotropie z | offen |

## Diskretisierung

_Gittergröße, Zeitschritt, Randbedingungen der GPU-Umsetzung. Paper: 400×400×64._

Aktueller Stand der Implementierung und nächste Prüfschritte: [Solver and timeline handoff](solver-handoff.md).
