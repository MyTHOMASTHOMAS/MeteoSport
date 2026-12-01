# CASE-GPX-08 — Aller-retour : l'aller puis le retour, fin au point de départ

**Spécification :** `SPEC-GPX-02`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Pour une sortie en aller-retour, la montre doit guider jusqu'au point de demi-tour puis
ramener l'utilisateur à son départ. La trace contient l'aller puis le retour, en un seul
segment continu, la forme la mieux reconnue par les montres (décision du 30/11/2026).
Si cette règle casse, la montre s'arrête au demi-tour, coupe la trace en deux ou ne
ramène pas au point de départ.

## Cas

```gherkin
Étant donné un tracé validé « Roche Écrite » en aller-retour sur le sentier S5
Et S5 enregistré de r1 à r4, r4 étant le point de demi-tour
Et un plafond de points de 500, non atteint
Quand le document GPX est produit
Alors il contient une seule trace et un seul segment
Et les points de la trace sont, dans l'ordre : r1, r2, r3, r4, r3, r2, r1
Et le dernier point a exactement la position du premier
```

## Données

| Élément | Valeur |
|---|---:|
| Jeu de référence | `server/tests/jeux-reference/gpx/aller-retour-roche-ecrite.json` |
| S5, sens d'enregistrement | r1 → r2 → r3 → r4 |
| Positions (mètres Est, Nord, depuis une origine en UTM 40 Sud ; stockées en WGS 84) | r1 (0, 0) ; r2 (200, 150) ; r3 (350, 400) ; r4 (500, 700) |
| Point de demi-tour | r4 |
| Plafond de points | 500 |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Traces (`trk`) | 1 | une seule trace |
| Segments (`trkseg`) | 1 | trace continue, pas un segment par sens |
| Points de la trace | 7 | 2 × 4 − 1 (demi-tour r4 non dupliqué) |
| Ordre des points | r1, r2, r3, r4, r3, r2, r1 | aller, puis retour en sens inverse |
| Dernier point | r1 | la trace se termine au point de départ |
| Occurrences de r4 | 1 | le demi-tour n'est pas répété |

## Ce que ce cas ne vérifie pas

- la validation de la sortie entière, couverte par `CASE-GPX-01` ;
- la simplification d'un aller-retour au-delà du plafond (`2k − 1` points), couverte par `CASE-GPX-19` ;
- un aller-retour par un autre chemin au retour, non prévu en v1 (`ARB-TRAIL-03`) ;
- le nom du fichier en aller-retour (point de demi-tour comme arrivée), couvert par `CASE-GPX-10`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_08_aller_retour_un_segment_fin_au_depart`
**Fichier :** server/tests/tests-unitaires/gpx/case-gpx-08.test.ts

## Revue du test automatisé

- [ ] Le test lit le jeu de référence et appelle le moteur du document GPX, sans base ni réseau.
- [ ] Le test vérifie l'ordre complet des 7 points.
- [ ] Le test compare la position du dernier point à celle du premier sans arrondi.
- [ ] Le test échoue si le retour est volontairement mis dans un second segment ou une seconde trace.
- [ ] Le test échoue si le point de demi-tour est volontairement dupliqué.
- [ ] Le nom du test contient `CASE_GPX_08`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
