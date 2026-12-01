# CASE-CALC-14 — Équipement adapté aux seuils météo (pluie, soleil, froid, vent) et socle de base (REQ-012)

**Spécification :** `SPEC-CALC-04`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-003`, `ADR-008`

## Ce que ce cas protège

Afin que le randonneur prépare un sac complet sans équipement superflu, la grille paramétrée `REQ-012` (pluie, fort soleil, température basse, vent fort) doit ajouter chaque équipement dont le seuil est atteint dans la zone à l'heure de passage avec son motif `(condition, zone, heure)`, et conserver uniquement la liste de base fixe lorsqu'aucun seuil météo n'est franchi (`cas limite 4`).

## Cas

```gherkin
Étant donné une grille paramétrée d'équipements (liste de base fixe + règles météo pour pluie, rayonnement/soleil, température basse et vent fort)
Quand le moteur évalue un parcours où les 4 conditions déclenchantes surviennent sur des zones et heures de passage identifiées
Alors la liste retournée contient la liste de base plus chaque équipement ajouté avec son motif (condition, zone, heure de passage)
Et quand un parcours ne franchit aucun seuil météo (cas limite 4)
Alors seule la liste de base fixe est retournée sans aucun ajout météo
```

## Données

*Grille `REQ-012` paramétrée pour le test (en attente de validation client dans `tdd/docs/regles-calcul.md`) :*

| Règle / Liste | Seuil paramétré | Équipement(s) |
|---|---|---|
| Liste de base fixe | Toujours incluse | `Chaussures adaptées`, `Réserve d'eau`, `Trousse de secours` |
| Pluie | `pluie >= 0,5 mm/h` | `Veste imperméable`, `Protection de sac` |
| Fort soleil / UV | `indiceUv >= 6` | `Lunettes de soleil`, `Crème solaire`, `Casquette` |
| Température basse | `temperature <= 8 °C` | `Couche thermique chaude`, `Gants` |
| Vent fort | `ventRafales >= 50 km/h` | `Coupe-vent` |

| Scénario | Zones et créneaux de passage (`UTC+4`) | Conditions prévues |
|---|---|---|
| Parcours A (4 conditions) | `Crête Bébour` (`08:00`) ; `Piton Bleu` (`10:00`) | `Crête Bébour` (`08:00`) : `7 °C`, `rafales 55 km/h`, `pluie 0 mm/h`, `UV 3` ; `Piton Bleu` (`10:00`) : `18 °C`, `rafales 20 km/h`, `pluie 2,0 mm/h`, `UV 7` |
| Parcours B (`cas limite 4`, neutre) | `Plaine calme` (`09:00`) | `16 °C`, `rafales 15 km/h`, `pluie 0 mm/h`, `UV 4` |

## Résultat attendu, calculé à la main

| Parcours | Équipements retournés | Motifs attendus |
|---|---|---|
| Parcours A | Base (`Chaussures adaptées`, `Réserve d'eau`, `Trousse de secours`) + `Couche thermique chaude`, `Gants`, `Coupe-vent`, `Veste imperméable`, `Protection de sac`, `Lunettes de soleil`, `Crème solaire`, `Casquette` | Chaque ajout porte `(condition, zone, heure)` — ex. `Couche thermique chaude` : `(Température <= 8 °C : 7 °C, Crête Bébour, 08:00)` ; `Coupe-vent` : `(Vent >= 50 km/h : 55 km/h, Crête Bébour, 08:00)` ; `Veste imperméable` : `(Pluie >= 0,5 mm/h : 2,0 mm/h, Piton Bleu, 10:00)` ; `Crème solaire` : `(UV >= 6 : 7, Piton Bleu, 10:00)` |
| Parcours B (`cas limite 4`) | Uniquement les `3` éléments de la liste de base | `[]` (aucun ajout météo) |

## Ce que ce cas ne vérifie pas

- La couverture spécifique des zones et heures au retour → `CASE-CALC-15` ;
- La déduplication d'un équipement déclenché plusieurs fois → `CASE-CALC-16` ;
- L'absence ou la péremption d'une prévision → `CASE-CALC-17`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_14_equipement_seuils_meteo_et_liste_de_base`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-14.test.ts`

## Revue du test automatisé

- [ ] Le test couvre les 4 types de seuils météo (`pluie`, `soleil/UV`, `température basse`, `vent`) avec motif `(condition, zone, heure)`.
- [ ] Le test vérifie `cas limite 4` (liste de base conservée sans condition déclenchante).
- [ ] Le nom du test contient `CASE_CALC_14`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

