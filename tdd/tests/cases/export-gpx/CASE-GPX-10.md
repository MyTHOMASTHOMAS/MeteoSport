# CASE-GPX-10 — Nom du parcours, date de préparation, mention d'aide indicative et nom du fichier

**Spécification :** `SPEC-GPX-02`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Sur le terrain, le fichier est seul (contrainte 6) : il doit dire quel parcours il
contient, quand il a été préparé, et qu'il n'est qu'une aide indicative qui ne remplace
ni les bulletins officiels ni la vérification de la météo et de l'état des sentiers
(extension de `R-14`, décision du 30/11/2026). Le nom du parcours et celui du fichier
viennent du tracé validé, pas des lieux saisis. Si cette règle casse, l'utilisateur part
avec un fichier ancien sans le savoir, le prend pour une information à jour, ou ne
retrouve pas son parcours sur la montre.

## Cas

```gherkin
Étant donné un tracé validé en aller simple de « La Possession » à « Mafate »
Et une alerte administrateur « éboulement signalé » en cours sur un de ses sentiers
Et une pluie prévue de 12 mm sur sa zone
Et l'horloge du test au 23/01/2027 à 22h30 UTC
Quand le document GPX et le nom du fichier sont produits
Alors le nom du parcours contient « La Possession » puis « Mafate »
Et la date et l'heure de préparation sont le 24/01/2027 à 02h30, heure de La Réunion
Et la mention contient les quatre éléments du gabarit d'aide indicative
Et le document ne contient ni « éboulement signalé » ni la pluie prévue
Et le fichier s'appelle « meteosport_la-possession_mafate_2027-01-24.gpx »

Étant donné un tracé issu d'une suggestion par distance au départ du lieu saisi « Saint-Denis », sans arrivée saisie
Et ce tracé en aller simple de « Le Brûlé » à l'extrémité de la trace « Roche Écrite »
Quand le document GPX et le nom du fichier sont produits à la même heure
Alors le nom du parcours contient « Le Brûlé » puis « Roche Écrite », et pas « Saint-Denis »
Et le fichier s'appelle « meteosport_le-brule_roche-ecrite_2027-01-24.gpx »

Étant donné une recherche de « Hell-Bourg » à « Piton des Neiges » en aller-retour
Et un trajet conseillé validé situé dans un autre secteur, de « Cilaos » au point de demi-tour « Piton des Neiges »
Quand le document GPX et le nom du fichier sont produits à la même heure
Alors le nom du parcours contient « Cilaos » puis « Piton des Neiges », et pas « Hell-Bourg »
Et le fichier s'appelle « meteosport_cilaos_piton-des-neiges_2027-01-24.gpx »

Quand le premier document est produit une seconde fois à 22h45 UTC
Alors les deux documents sont identiques, hormis la date et l'heure de préparation
```

## Données

| Élément | Valeur |
|---|---:|
| Jeux de référence | `server/tests/jeux-reference/gpx/la-possession-mafate.json`, `suggestion-le-brule-roche-ecrite.json`, `conseille-autre-secteur-cilaos.json` |
| Horloge injectée, 1re production | 23/01/2027 à 22h30 UTC |
| Horloge injectée, 2e production | 23/01/2027 à 22h45 UTC |
| Fuseau du processus de test | UTC (`ADR-011`, point 7) |
| Alerte `R-11` présente dans le contexte | « éboulement signalé » |
| Prévision présente dans le contexte | pluie de 12 mm |
| Lieu saisi de la suggestion | « Saint-Denis », sans arrivée |
| Lieux saisis de la troisième situation | « Hell-Bourg » → « Piton des Neiges », aller-retour |
| Trajet conseillé de la troisième situation | « Cilaos » → demi-tour « Piton des Neiges », autre secteur |
| Éléments du gabarit de mention | aide indicative ; ne remplace pas les bulletins officiels ; ne contient ni les prévisions météo ni un état complet et actualisé des sentiers ; à vérifier avant le départ |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Heure de préparation à La Réunion | 24/01/2027 02h30 | 22h30 UTC + 4 h, passage au lendemain |
| Date dans le nom du fichier | 2027-01-24 | date de La Réunion, pas la date UTC 2027-01-23 |
| Nom du 1er fichier | `meteosport_la-possession_mafate_2027-01-24.gpx` | minuscules, espace remplacé par un tiret |
| Nom du 2e fichier | `meteosport_le-brule_roche-ecrite_2027-01-24.gpx` | « Brûlé » → « brule », « Écrite » → « ecrite » ; arrivée = extrémité de la trace |
| Nom du 3e fichier | `meteosport_cilaos_piton-des-neiges_2027-01-24.gpx` | départ du trajet conseillé ; arrivée = point de demi-tour |
| Éléments de la mention présents | 4 sur 4 | gabarit fixe versionné (`ADR-010`) |
| « éboulement signalé » ou « 12 mm » dans le document | 0 | ni alerte `R-11` ni météo dans le fichier (décision du 30/11/2026) |
| « Saint-Denis » ou « Hell-Bourg » dans le nom du parcours ou du fichier | 0 | noms tirés du tracé validé, pas des lieux saisis (cas limite 10) |
| Différences entre les deux productions | date et heure seulement | production déterministe (cas limite 4) |
| Attribut `creator` | `MeteoSport` | `ADR-010`, point 5 |

## Ce que ce cas ne vérifie pas

- la liste des sentiers fermés ou désactivés dans la mention, couverte par `CASE-GPX-14` ;
- les points d'eau et le rappel d'emporter sa réserve, couverts par `CASE-GPX-11` ;
- l'absence de donnée personnelle dans le fichier et dans son nom, couverte par `CASE-GPX-12` ;
- les noms accentués dans le contenu du fichier, couverts par `CASE-GPX-17` ;
- le texte exact de la mention, à aligner sur le modèle de CGU à la recette (`REQ-020`, `R-14`) ;
- l'en-tête de téléchargement qui porte le nom du fichier (`ADR-010`), sans critère dans la spec.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_10_nom_parcours_date_mention_nom_fichier`
**Fichier :** server/tests/tests-unitaires/gpx/case-gpx-10.test.ts

## Revue du test automatisé

- [ ] Le test injecte l'horloge et tourne sous le fuseau UTC.
- [ ] Le test vérifie la mention à partir du gabarit versionné, sans recopier son texte.
- [ ] Le test cherche l'alerte et la prévision du contexte dans tout le document.
- [ ] Le test compare les deux productions après avoir retiré uniquement la date et l'heure de préparation.
- [ ] Le test échoue si la date du nom du fichier est volontairement calculée en UTC.
- [ ] Le test échoue si le nom du parcours est volontairement tiré des lieux saisis.
- [ ] Le test échoue si l'arrivée d'un aller-retour est volontairement prise à la fin de la trace (le départ) au lieu du point de demi-tour.
- [ ] Le test échoue si la translittération des accents est volontairement retirée du nom du fichier.
- [ ] Le nom du test contient `CASE_GPX_10`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
