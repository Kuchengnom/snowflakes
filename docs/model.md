# Modell: 3D-Phasenfeld für Schneekristalle

Quelle: G. Demange, H. Zapolsky, R. Patte, M. Brunel (2017). *A phase field model for snow crystal growth in three dimensions.* npj Computational Materials 3, 15. https://doi.org/10.1038/s41524-017-0015-1

Die folgenden Gleichungen sind sinngemäß aus dem Paper übernommen, nicht wörtlich. Table 1, Methods und Supplementary Material 2 (Regularisierung) wurden am 2026-12-18 nachgelesen.

## Felder

1. φ: Phasenfeld, Eis = +1, Dampf = −1, Interface bei φ = 0.
2. u: reduzierte Übersättigung des Wasserdampfs, Startwert u₀ überall gleich.

## Gleichungen

Phasenfeld, Gl. 1 wie gedruckt:

A(n)² ∂ₜφ = φ − φ³ + λ B(n) (1 − φ²)² u + ½ ∇_Γ·(|∇φ|² ∂A²/∂∇φ + A² ∇_Γφ)

Umgesetzt (Standard, siehe unten „Faktor ½“):

A(n)² ∂ₜφ = φ − φ³ + λ B(n) (1 − φ²)² u + ∇_Γ·(|∇φ|² A ∂A/∂∇φ + k A² ∇_Γφ), k = 1

Diffusion:

∂ₜu = D̃ ∇_Γ·(q(φ) ∇_Γu) − (L_sat / 2) B(n) ∂ₜφ

1. n = −∇φ / |∇φ|
2. ∇_Γ = (∂ₓ, ∂ᵧ, Γ ∂_z)
3. q(φ) = 1 − φ, unterdrückt Diffusion im Eis
4. Oberflächenspannung: A(n) = 1 + ε_xy cos(6θ) + ε_z cos(2ψ), θ = Winkel in der Basalebene, ψ = Winkel zur c-Achse
5. Kinetik: B(n) = √(nₓ² + nᵧ² + Γ² n_z²)

## Parameter

| Symbol | Bedeutung | Werte im Paper |
|---|---|---|
| Γ | Wachstumsform (stellvertretend für Temperatur) | 0.4 horizontal (Plättchen), 3.0 vertikal (Säulen) |
| u₀ | Übersättigung (Feuchte) | 0.3 bis 0.8, Abb. 2: 0.6 |
| L_sat | Anlagerungsrate | 1.0, für einzelne Formen 1.6 und 1.8 |
| ε_xy | sechszählige Anisotropie | 0.2 (Γ < 1), 0.1 (Γ ≥ 1) |
| ε_z | basal/prismatische Anisotropie | 0.05 bis 0.5, je Morphologie (Table 1) |
| λ | Kopplung | 3.0 |
| D̃ | Diffusionskonstante | 0.6267 λ |

Numerik im Paper: Fourier-spektral, semi-implizit, periodische Ränder. Horizontal: Δx = 0.8, Δt = 0.05, Gitter 400 × 400 × 64. Vertikal: Δx = 0.4, Δt = 0.01, Gitter 128 × 128 × 256. Keim: Scheibe mit Radius 8 Δx.

## Table 1 (Auszug)

| Form | Γ | u₀ | L_sat | ε_z |
|---|---|---|---|---|
| stellar dendrite | 0.5 | 0.7 | 1.0 | 0.05 |
| fern dendrite | 0.5 | 0.8 | 1.6 | 0.05 |
| dendritic arms plate | 0.4 | 0.6 | 1.0 | 0.1 |
| stellar plate | 0.5 | 0.5 | 1.8 | 0.3 |
| solid plate | 0.25 | 0.4 | 2.0 | 0.2 |
| needles | 3.0 | 0.8 | 1.0 | 0.5 |
| hollow prism | 3.0 | 0.3 | 3.0 | 0.5 |

Diese Formen sind im Prototyp als Presets hinterlegt. Formen mit Parameterwechsel während des Wachstums (capped column, scrolls on plate, sectored plate) fehlen noch.

## Regularisierung (Supplementary Material 2)

Oberhalb ε_xy > (1 + ε_z cos 2φ)/35 bzw. ε_z > (1 + ε_xy cos 6θ)/3 wird die Steifigkeit A + A'' für manche Orientierungen negativ (θ: Winkel in der Basalebene, φ: Winkel zur c-Achse). Das Supplement erweitert die 2D-Methode von Eggleston, McFadden und Voorhees (2001) auf 3D:

1. Grenzwinkel θ_m(φ) aus 6 ε_xy sin(6θ_m) cos θ_m / sin θ_m = 1 + ε_xy cos 6θ_m + ε_z cos 2φ, analog φ_m(θ) aus 2 ε_z sin(2φ_m) cos φ_m / sin φ_m = 1 + ε_xy cos 6θ + ε_z cos 2φ_m. Für φ_m gilt geschlossen cos² φ_m = (1 + ε_xy cos 6θ − ε_z)/(2 ε_z).
2. Für |θ| < θ_m: A = A₁(φ) + B₁ cos θ, für φ < φ_m: A = A₂(θ) + B₂ cos φ, im Überlapp gewichtet mit α = |θ − θ_m| / √((θ − θ_m)² + (φ − φ_m)²). Koeffizienten so, dass A und A' am Sektorrand stetig sind (Supplement Gl. 4).
3. Umsetzung: `prototype/src/sim/anisotropy.js` (JS-Referenz), gleiche Rechnung in WGSL in `solver.js`. θ_m(φ) als Tabelle mit 65 Stützstellen, im Shader mit zwei Newton-Schritten nachgeschärft. Ohne Newton erzeugt die lineare Interpolation Knicke in A entlang φ.
4. Prüfung mit `node tools/check-anisotropy.mjs` (Steifigkeit numerisch über alle Winkel ab φ = 10°; an der c-Achse ist A schon im Paper unstetig, weil cos 6θ dort nicht definiert ist):

| Fall | ε_xy | ε_z | min. Steifigkeit θ, roh → regularisiert | min. Steifigkeit φ, roh → regularisiert |
|---|---|---|---|---|
| Plättchen aus Lab Note 1 | 0.05 | 0.05 | −0.80 → 0.00 | 0.81 → 0.81 |
| stellar dendrite | 0.2 | 0.05 | −6.05 → 0.00 | 0.66 → 0.66 |
| dendritic arms plate | 0.2 | 0.1 | −6.10 → 0.00 | 0.52 → 0.52 |
| stellar plate | 0.2 | 0.3 | −6.30 → −22.5 | −0.04 → −0.85 |
| needles, hollow prism | 0.1 | 0.5 | −3.00 → −3.04 | −0.49 → −0.80 |

Für die Plättchen und Dendriten (ε_z ≤ 0.1) wirkt die Regularisierung wie vorgesehen. Bei ε_z ≥ 0.3 bleiben negative Werte, und zwar dort, wo sich θ- und φ-Sektor berühren: Die Gewichtung mit α ist an der Sektorecke nicht glatt, und φ_m(θ) setzt mit einer Wurzel ein. Das folgt aus den Formeln des Supplements, nicht aus der Umsetzung. Offen, ob die Autoren hier zusätzlich glätten.

## Faktor ½ in Gl. 1

Gedruckt steht ½ vor der ganzen Klammer, also auch vor A²∇_Γφ. Aus der freien Energie F = ∫ [f(φ) + ½ A² |∇φ|²] folgt aber ∇·(A²∇φ + ½ |∇φ|² ∂A²/∂∇φ): das ½ gehört nur zum ersten Term. Nur diese Form ist variationell und passt zur Asymptotik von Karma und Rappel (1996), aus der das Paper D̃ = 0.6267 λ übernimmt. Mit ½ vor A²∇φ wäre das Gleichgewichtsprofil tanh(d) statt tanh(d/√2). Der Prototyp rechnet darum standardmäßig mit k = 1; k = ½ (wie gedruckt) ist im UI wählbar.

## Umsetzung im Prototyp (Abweichungen)

1. Explizite finite Differenzen auf der GPU (WebGPU-Compute-Shader) statt spektral und semi-implizit.
2. Zeitschritt: Minimum aus zwei Grenzen. Diffusion: Δt = 0.8 Δx² / (4 D̃ (2 + Γ²)). Phasenfeld: Δt = 0.8 Δx² / (2 K (2 + Γ²)), K = größter Wert von Steifigkeit / A über alle Orientierungen der unregularisierten Anisotropie (`stiffnessFactor`). Für ε_xy = 0.2, ε_z = 0.05 ist K ≈ 10.6; Δt sinkt bei Δx = 0.8, Γ = 0.5 von 0.030 auf 0.011. Das Paper nutzt mit dem semi-impliziten Verfahren Δt = 0.05, braucht also rund 5-mal weniger Schritte.
3. Ränder wählbar: periodisch (wie im Paper, Standard), geschlossen ohne Fluss, oder Reservoir mit u = u₀ außerhalb der Box. Bei den ersten beiden ist die Dampfmenge begrenzt und u₀ nur Anfangswert; ein neuer u₀-Wert startet die Simulation neu. Im Reservoir-Modus wirkt u₀ sofort.
4. Anisotroper Fluss auf den Zellflächen. ∂A/∂(∂ᵢφ) wird numerisch per zentraler Differenz bestimmt.
5. Keim: flache Scheibe, Radius 8 Δx wie im Paper, halbe Höhe 2 Δx (Plättchen) bzw. 4 Δx (Säulen).
6. Gitter in den Presets kleiner als im Paper (256 × 256 × 48 statt 400 × 400 × 64; 96 × 96 × 192 statt 128 × 128 × 256), per Slider bis Paper-Größe.
7. Isofläche φ = 0 per Surface Nets auf der CPU, alle 8 Frames neu berechnet, bei großen Gittern seltener.
8. Links ohne `boundary` im Hash stammen von vor dieser Änderung und rechnen wie damals (geschlossener Rand, keine Regularisierung).

## Stabilität bei ε_xy = 0.2

Die Instabilität aus Lab Note 1 (Eiskeime im ganzen Volumen) kam vor allem vom Zeitschritt: Er berücksichtigte nur die Diffusion von u, nicht die Steifigkeit des anisotropen Phasenfeldterms. Bei ε_xy = 0.2 ist diese bis zu 10-mal größer als im isotropen Fall.

Testläufe am 2026-12-18, headless Chromium mit WebGPU auf der CPU (SwiftShader), Γ = 0.5, u₀ = 0.7, L_sat = 1, ε_xy = 0.2, ε_z = 0.05, periodischer Rand. „Fremdeis“ = Eiszellen, die nicht mit dem Keim verbunden sind.

| Gitter | Δt | Faktor k | Regularisierung | Schritte (t) | Ergebnis |
|---|---|---|---|---|---|
| 48 × 48 × 12 | 0.030 (alt) | 1 | aus | 400 (12) | 57 Zellen Fremdeis, u bis −0.42: Fehler aus Lab Note 1 reproduziert |
| 48 × 48 × 12 | 0.030 (alt) | ½ | an | 600 (18) | kein Fremdeis, u bis −0.15 |
| 48 × 48 × 12 | 0.011 (neu) | ½ und 1 | an und aus | 600 (6.4) | alle stabil |
| 96 × 96 × 24 | 0.011 | ½ | an | 3000 (32) | stabil, kein Fremdeis; Sechseck mit eingezogenen Kanten, Ecken wachsen voraus (Beginn der Verzweigung) |
| 96 × 96 × 24 | 0.011 | 1 (Standard) | an | 2000 (21) | stabil, kein Fremdeis; Sechseck mit stärker gerundeten Ecken, wächst schneller als mit ½ |
| 96 × 96 × 24 | 0.011 | ½ | aus | 3000 (32) | kein NaN, aber einzelne Fremdeis-Zellen, u bis −0.28, Form fast quadratisch: Gitterrichtungen statt Sechseck |

Damit: Der neue Zeitschritt beseitigt die Instabilität, die Regularisierung ist für die richtige Form nötig. Dendriten mit Seitenästen brauchen nach Fig. 1 des Papers Zeiten um t = 50 bis 100 auf 400 × 400 × 64; das ist auf einer echten GPU zu prüfen, nicht im CPU-Renderer.

[Solver and timeline handoff](https://github.com/Kuchengnom/snowflakes/blob/main/docs/solver-handoff.md) · [Fundstellen zu Kristallformen](https://github.com/Kuchengnom/snowflakes/blob/main/docs/references/README.md)
