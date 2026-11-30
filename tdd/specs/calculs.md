# Spécifications — Moteurs de calcul et explications

**Domaine :** `CALC`
**Source :** `tdd/docs/cdc/cahier-des-charges-v1.md` (v1.3 du 24/11/2026), `tdd/docs/cr/cr-001.md` (§5 arbitrages validés, §6 suite à valider à la recette, Q21)

Pré-requis commun à toutes les spécifications du domaine : l'utilisateur est connecté avec un compte authentifié (R-16).

Principe commun : le temps de parcours, le niveau, les quantités d'eau et de nourriture, la liste d'équipement et le verdict sont calculés par des **règles fixes**, jamais par une IA (R-05, R-20, REQ-012, CDC §6 Hors périmètre, CR-001/Q21). Seule la rédaction des explications en langage courant (`SPEC-CALC-07`, REQ-009) peut faire appel à une IA, et seulement si elle est gratuite.

Vocabulaire : le « niveau » désigne toujours le niveau de l'utilisateur (`SPEC-CALC-02`). Le verdict prend une « valeur » : favorable, défavorable ou à risque, de la moins grave à la plus grave dans cet ordre (R-19 les appelle « niveaux »).

Domaines voisins auxquels ce domaine renvoie :

- `TRAIL` : trajet choisi, trajet conseillé, état et désactivation des sentiers (REQ-003, REQ-004, REQ-008). Le domaine `TRAIL` utilise en retour les heures estimées de passage et le verdict calculés ici.
- `METEO` : prévisions par zone à l'heure de passage, historique des pluies récentes, vigilances officielles, fraîcheur et indisponibilité des sources (REQ-007, REQ-103, REQ-104, R-03, R-07, R-10).
- `REF` : règles de sécurité de chaque sentier du panel pilote, cotations, altitudes des tronçons, points d'eau (REQ-023, REQ-032).
- `AUTH` : profil facultatif (âge, poids, taille, VMA), consentement et retrait (REQ-016, REQ-018, REQ-019, R-13, R-17).
- `ARCH` : paramètres sans modification de l'application (REQ-115) : paliers de VMA, valeurs par défaut du profil, âge maximal des données. Ce domaine introduit des paramètres additionnels **hors liste littérale de `REQ-115`** *(extensions d'équipe, déjà centralisées dans `SPEC-ARCH-05` de `tdd/specs/architecture.md`)* : pourcentage de VMA de l'allure (`SPEC-CALC-01`), fenêtre des pluies récentes (`SPEC-CALC-06`), distance maximale d'un point d'eau au tracé (`SPEC-CALC-05`), activation et délai maximal d'attente de l'IA gratuite (`SPEC-CALC-07`).
- `ADMIN` : état d'un sentier forcé par l'administrateur, alertes (REQ-021, REQ-022, R-08).
- `GPX` : contenu du fichier `.gpx` (REQ-011).
- `COMP` : réutilise le verdict côté trail pour le score comparatif (REQ-028).

---

## SPEC-CALC-01 — Temps de parcours et heures estimées de passage

**Exigence :** REQ-005 (avec règles R-03, R-05, R-13, R-17, R-20 ; contrainte 7 du CDC §7 ; exigences REQ-107, REQ-115 ; en appui : REQ-001, REQ-002)
**Statut :** revue IA faite
**Version :** v6 (26/11/2026)

### Règle

> Le temps de parcours est estimé par une règle fixe, à partir de la VMA de l'utilisateur,
> et corrigé par le dénivelé de chaque tronçon. Sans VMA, une allure par défaut s'applique et
> l'utilisateur en est averti. Le calcul donne aussi l'heure estimée de passage sur chaque
> tronçon, à partir de l'heure de départ saisie.

### Portée

- Couvre le temps estimé de chaque tronçon et du parcours entier, pour le trajet choisi comme pour le trajet conseillé.
- Couvre l'heure estimée de passage sur chaque tronçon, à l'aller et au retour.
- Couvre l'allure de randonnée comme l'allure de trail.
- Couvre l'allure par défaut et l'avertissement quand la VMA est absente (R-17).
- Ne couvre pas la saisie et le contrôle de la VMA → domaine `AUTH` (REQ-016).
- Ne couvre pas la météo prévue à l'heure de passage → domaine `METEO` (REQ-007, R-03).
- Ne couvre pas la difficulté du parcours → `SPEC-TRAIL-06`.
- Ne couvre pas le niveau déduit de la VMA → `SPEC-CALC-02`.
- Ne couvre pas le recalcul pendant la sortie → hors périmètre (R-04).

### Scénarios nominaux

```gherkin
Scénario : Temps de parcours avec VMA renseignée
  Étant donné un utilisateur dont la VMA est renseignée
  Et un trajet choisi composé de 3 tronçons
  Quand le temps de parcours est calculé
  Alors un temps estimé est donné pour chaque tronçon et pour le parcours entier
  Et le temps du parcours entier est la somme des temps des tronçons
  Et aucun avertissement de valeur par défaut n'est affiché

Scénario : Correction par le dénivelé
  Étant donné deux tronçons de même longueur
  Et que le premier est plat et que le second a 500 m de dénivelé positif
  Quand le temps de parcours est calculé pour le même utilisateur
  Alors le temps estimé du second tronçon est supérieur à celui du premier

Scénario : VMA absente
  Étant donné un utilisateur sans VMA dans son profil
  Quand le temps de parcours est calculé
  Alors l'allure déduite de la VMA par défaut paramétrée est utilisée
  Et l'utilisateur est averti que le temps de parcours n'est pas personnalisé

Scénario : Allure de randonnée et allure de trail
  Étant donné un premier utilisateur dont la VMA le place au palier de niveau le plus bas
  Et un second utilisateur dont la VMA le place au palier de niveau le plus haut
  Quand le temps de parcours d'un même trajet est calculé pour chacun
  Alors, par déduction selon le palier de niveau, le temps du premier est calculé avec l'allure de randonnée
  Et le temps du second est calculé avec l'allure de trail

Scénario : Heures estimées de passage
  Étant donné une heure de départ à 06h00
  Et un premier tronçon estimé à 1h30 et un second tronçon estimé à 2h00
  Quand les heures de passage sont calculées
  Alors le premier tronçon est parcouru de 06h00 à 07h30
  Et le second tronçon est parcouru de 07h30 à 09h30
  Et l'heure estimée d'arrivée est 09h30

Scénario : Aller-retour
  Étant donné une sortie en aller-retour
  Quand les heures de passage sont calculées
  Alors le retour commence à l'heure estimée d'arrivée de l'aller
  Et chaque tronçon a une heure estimée de passage à l'aller et une au retour
  Et le temps du retour tient compte du dénivelé dans le sens du retour
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Tronçon en descente (dénivelé négatif) | La correction propre à la descente s'applique si la règle validée en prévoit une ; le temps estimé n'est jamais nul ni négatif. |
| 2 | VMA modifiée dans le profil | Les temps sont recalculés au prochain affichage ; pour une même VMA, le résultat est identique (`SPEC-CALC-08`). |
| 3 | Profil partiel : poids renseigné, VMA absente | L'allure par défaut s'applique ; l'avertissement nomme la VMA comme donnée remplacée. |
| 4 | Ajustement du trajet par l'utilisateur | Recalcul complet des temps et des heures de passage (`SPEC-TRAIL-02`, AC-4). |
| 5 | Tronçon sans altitude dans le référentiel | Exception à AC-1 : aucune altitude n'est supposée *(filet de résilience défensif hors CDC validé le 26/11/2026, complémentaire au refus à l'import `SPEC-REF-04`, AC-7)*. Le temps de ce tronçon, les heures de passage suivantes et le temps total ne sont pas estimés ; le manque est signalé, et les calculs qui en dépendent (`SPEC-CALC-03`, `SPEC-CALC-04`, `SPEC-CALC-06` ; ainsi que `SPEC-TRAIL-05` cas limite 13) l'indiquent aussi *(décision validée le 26/11/2026)*. |
| 6 | Heure estimée d'arrivée après le coucher du soleil ou après minuit | Signalé à l'utilisateur *(décision d'équipe validée le 26/11/2026, hors CDC pour le coucher du soleil)* ; aligné sur `SPEC-TRAIL-01` (cas limite 8 et « Ce qui n'est pas défini ») et cohérent avec `SPEC-METEO-04` (cas limite 2 pour les passages après minuit). |
| 7 | Consentement retiré : VMA effacée | L'allure par défaut s'applique et l'utilisateur en est averti (`R-13`, `R-17`). |

### Ce qui n'est pas défini

- *26/11/2026* — Règle de calcul et référence publique citée (`R-05`, validation à la recette selon `CR-001/§6` et `ADR-008`). Principe validé le 26/11/2026 : effort équivalent (distance augmentée du dénivelé positif converti en distance, avec correction propre à la descente si la référence publique retenue en prévoit une), et allure égale à un pourcentage paramétrable de la VMA *(extension d'équipe hors liste littérale de `REQ-115`, centralisée dans `SPEC-ARCH-05`)*. Formule exacte et référence publique : en attente de recette client.
- *26/11/2026* — Valeur par défaut quand la VMA est absente : R-17 et REQ-115 parlent d'une valeur par défaut du profil, REQ-005 d'une « allure par défaut ». Décision validée le 26/11/2026 = un seul paramètre, la VMA par défaut, dont découlent l'allure (`SPEC-CALC-01`) et le niveau (`SPEC-CALC-02`), pour qu'ils restent cohérents.
- *26/11/2026* — Choix entre allure de randonnée et allure de trail : décision validée le 26/11/2026 = déduite du niveau (palier bas = randonnée, palier haut = trail ; l'allure par défaut est une allure de randonnée ; l'affectation des paliers intermédiaires sera arrêtée à la recette avec le nombre de paliers retenu sous `R-20`).
- *26/11/2026* — R-17 parle de « profil » : l'âge, le poids ou la taille interviennent-ils dans le temps de parcours ? Décision validée le 26/11/2026 = seule la VMA intervient.
- *26/11/2026* — Pauses et ravitaillements inclus ou non dans le temps estimé. Décision validée le 26/11/2026 = non inclus, et l'affichage le précise.
- *26/11/2026* — Effet de la météo prévue (pluie, boue) sur l'allure. Décision validée le 26/11/2026 = aucun effet sur le temps ; la météo agit sur le verdict (`SPEC-CALC-06`).
- *26/11/2026* — Définition de « l'heure de passage » d'un tronçon (entrée, milieu ou plage entrée–sortie). Décision validée le 26/11/2026 = plage entrée–sortie, transmise au domaine `METEO`.
- *26/11/2026* — Précision d'affichage. Décision validée le 26/11/2026 = arrondi aux 5 minutes à l'affichage seulement, calcul non arrondi.
- *26/11/2026* — Tronçon sans altitude (cas limite 5) : effet sur les calculs en aval. Décision de résilience validée le 26/11/2026 : aucun calcul n'est fait à partir d'un temps manquant, et le manque est signalé à chaque étape (`SPEC-CALC-03`, `SPEC-CALC-04`, `SPEC-CALC-06`). Dans `SPEC-CALC-06`, les critères horaires dépendants sont marqués « non évaluables », le verdict vaut au moins « défavorable », jamais « favorable », et porte la mention « verdict incomplet » *(décision validée le 26/11/2026 dans `SPEC-CALC-06`)*.
- *26/11/2026* — Sens de « fin de la journée » (cas limite 6) : coucher du soleil ou minuit. Décision d'équipe validée le 26/11/2026 *(hors CDC pour le coucher du soleil)* : une arrivée après le coucher du soleil est signalée pour la sécurité ; une arrivée après minuit sort du cadre d'une sortie à la journée (`REQ-002`, `R-18`, `SPEC-TRAIL-01`) et exploite la prévision du lendemain selon `SPEC-METEO-04` (cas limite 2). Ni le CDC ni `REQ-032` ne prévoient ce signalement ni la donnée « heure du coucher du soleil » ; le signalement s'appuie sur les données astronomiques du domaine `METEO` (`SPEC-METEO-01`, initialement cataloguées pour le solunaire de `REQ-024`). Décision alignée sur `SPEC-TRAIL-01` (cas limite 8).

### Critères d'acceptation

- [ ] AC-1 — Un temps estimé est donné pour chaque tronçon et pour le parcours ; le total est la somme des tronçons, sauf le cas d'un tronçon sans altitude (cas limite 5) (`CASE-CALC-01`).
- [ ] AC-2 — À longueur égale, un dénivelé positif augmente le temps estimé ; aucun temps n'est nul ni négatif (`CASE-CALC-02`).
- [ ] AC-3 — Sans VMA, l'allure par défaut s'applique et l'utilisateur en est averti (`CASE-CALC-03`).
- [ ] AC-4 — Les heures de passage se cumulent depuis l'heure de départ saisie, à l'aller puis au retour (`CASE-CALC-04`).
- [ ] AC-5 — La règle de calcul couvre une allure de randonnée et une allure de trail, appliquées par déduction selon le palier de niveau VMA (décision validée le 26/11/2026 ; affectation des paliers intermédiaires arrêtée avec les paliers `R-20` à la recette) (`CASE-CALC-05`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| « Allure par défaut » (REQ-005) et « niveau par défaut » (`SPEC-CALC-02`) sont deux paramètres qui peuvent devenir incohérents ; R-17 et REQ-115 parlent d'une valeur par défaut du profil. | Acceptée | Hypothèse d'une seule VMA par défaut, dont découlent l'allure et le niveau. |
| AC-5 (allure de randonnée et de trail) n'a pas de scénario nominal. | Acceptée | Scénario « Allure de randonnée et allure de trail » ajouté. |
| Le cas limite 1 renvoie à une correction de descente que l'hypothèse de calcul ne prévoit pas. | Acceptée | Hypothèse et cas limite 1 alignés. |
| Le cas limite 5 contredit AC-1, ne dit rien des calculs en aval et applique R-07, qui vise les sources externes, au référentiel interne. | Acceptée | Cas limite 5 réécrit, AC-1 précisé, hypothèse ajoutée. |
| « Fin de la journée » est ambigu (coucher du soleil ou minuit). | Acceptée | Cas limite 6 précisé, hypothèse ajoutée. |
| R-03 (heure de passage) et REQ-115 (paramètres) ne sont pas cités. | Acceptée | Ajoutés dans l'en-tête. |
| Décision d'équipe du 26/11/2026 : effort équivalent + `% VMA`, VMA par défaut unique, déduction randonnée/trail par palier (`AC-5`), plage entrée–sortie, exclusion pauses/météo et arrondi d'affichage à 5 min | Acceptée (v5) | Choix de modélisation figés ; formule exacte, référence publique (`R-05` / `ADR-008`) et paliers intermédiaires restent en attente recette (`CR-001/§6`). |
| Décision d'équipe du 26/11/2026 : maintien du signalement après coucher du soleil (`SPEC-METEO-01`) et filet défensif en cas de tronçon sans altitude (`cas limite 5`) | Acceptée (v6) | Cohérence avec `SPEC-TRAIL-01` et mesure de résilience complémentaire à `SPEC-REF-04` `AC-7`. |

---

## SPEC-CALC-02 — Niveau de l'utilisateur par paliers de VMA

**Exigence :** REQ-010 (partiel, avec `SPEC-TRAIL-04`), REQ-115 (partiel, avec `SPEC-ARCH-05`) (avec règles R-13, R-17, R-20)
**Statut :** revue IA faite
**Version :** v5 (26/11/2026)

### Règle

> Le niveau de l'utilisateur se déduit de sa VMA, par paliers paramétrables. Sans VMA, le
> niveau déduit de la VMA par défaut paramétrée s'applique et l'utilisateur en est averti.
> Le niveau n'a aucun effet sur la difficulté d'un sentier, qui reste sa cotation officielle.

### Portée

- Couvre la correspondance entre une VMA et un palier de niveau.
- Couvre le niveau déduit de la VMA par défaut et l'avertissement quand la VMA est absente (R-17).
- Couvre l'effet d'un changement des paliers paramétrés.
- Ne couvre pas l'usage du niveau pour suggérer une trace → `SPEC-TRAIL-04`.
- Ne couvre pas la difficulté d'un sentier → `SPEC-TRAIL-06`.
- Ne couvre pas le mécanisme de paramétrage → domaine `ARCH` (REQ-115).

### Scénarios nominaux

```gherkin
Scénario : VMA comprise dans un palier
  Étant donné des paliers paramétrés « débutant » de 0 à moins de 11 km/h, « intermédiaire » de 11 à moins de 14 km/h et « confirmé » à partir de 14 km/h
  Et un utilisateur dont la VMA est 15 km/h
  Quand son niveau est calculé
  Alors son niveau est « confirmé »

Scénario : VMA égale à une borne
  Étant donné les mêmes paliers
  Et un utilisateur dont la VMA est 14 km/h
  Quand son niveau est calculé
  Alors son niveau est « confirmé »

Scénario : VMA absente
  Étant donné un utilisateur sans VMA dans son profil
  Quand son niveau est calculé
  Alors le niveau déduit de la VMA par défaut paramétrée est utilisé
  Et l'utilisateur est averti que le niveau déduit de la VMA par défaut est utilisé

Scénario : Paliers modifiés par paramétrage
  Étant donné les paliers « intermédiaire » de 11 à moins de 14 km/h et « confirmé » à partir de 14 km/h
  Et un utilisateur dont la VMA est 13,5 km/h, donc de niveau « intermédiaire »
  Quand la borne basse du palier « confirmé » est paramétrée à 13 km/h
  Alors le niveau de l'utilisateur devient « confirmé » sans modification de l'application
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | VMA égale à la borne entre deux paliers | Rattachée au palier supérieur, dont elle est la borne basse (décision validée le 26/11/2026). |
| 2 | VMA inférieure au premier palier ou supérieure au dernier | Rattachée respectivement au premier ou au dernier palier *(décision validée le 26/11/2026 ; les bornes continues au démarrage sont contrôlées par `SPEC-ARCH-05` cas limite 2)*. |
| 3 | Consentement retiré : VMA effacée | Le niveau déduit de la VMA par défaut s'applique et l'utilisateur en est averti (R-13). |
| 4 | Deux utilisateurs de même VMA | Même niveau (`SPEC-CALC-08`). |

### Ce qui n'est pas défini

- *24/11/2026* — Nombre, libellés et bornes des paliers (`R-20`, `REQ-115`, validation à la recette selon `CR-001/§6`). Les valeurs des scénarios sont des exemples.
- *26/11/2026* — Borne inclusive ou exclusive. Décision validée le 26/11/2026 : la borne basse d'un palier lui appartient, la borne haute appartient au palier suivant.
- *26/11/2026* — Niveau par défaut : décision validée le 26/11/2026 = le plus bas, par prudence ; il découle de la VMA par défaut (`SPEC-CALC-01`), paramétrée dans le premier palier.
- *24/11/2026* — Usage exact du niveau dans la suggestion de trace (filtre par distance, par durée estimée ou par cotation) : voir `SPEC-TRAIL-04`.
- *26/11/2026* — VMA inférieure au premier palier ou supérieure au dernier (cas limite 2). Décision validée le 26/11/2026 : rattachement respectivement au premier ou au dernier palier (les bornes continues au démarrage étant contrôlées par `SPEC-ARCH-05` cas limite 2).

### Critères d'acceptation

- [ ] AC-1 — Une VMA renseignée donne le palier paramétré correspondant ; une VMA égale à une borne relève du palier dont c'est la borne basse (`CASE-CALC-06`).
- [ ] AC-2 — Sans VMA, le niveau déduit de la VMA par défaut s'applique et l'utilisateur en est averti (`CASE-CALC-07`).
- [ ] AC-3 — Une modification des paliers change le niveau calculé sans modifier l'application (`CASE-CALC-08`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Bornes contradictoires : « au-delà de 14 » (> 14), l'hypothèse « borne basse comprise » (≥ 14) et AC-1 « bornes comprises » ; le scénario « Paliers modifiés » part d'une VMA de 14 classée « intermédiaire ». | Acceptée | Paliers écrits « de … à moins de … », VMA du scénario 3 passée à 13,5 km/h, AC-1 réécrit, scénario « VMA égale à une borne » ajouté. |
| Le niveau par défaut est un paramètre séparé de l'allure par défaut. | Acceptée | Le niveau par défaut découle de la VMA par défaut (`SPEC-CALC-01`). |
| REQ-010 et REQ-115 sont citées mais rattachées principalement à `TRAIL` et `ARCH`. | Acceptée | Couverture marquée « partiel » ici, en articulation avec `SPEC-TRAIL-04` et `SPEC-ARCH-05`. |
| Décision d'équipe du 26/11/2026 : borne basse incluse, niveau par défaut le plus bas via VMA par défaut et rattachement hors bornes au 1er / dernier palier | Acceptée (v5) | Cohérence avec `SPEC-CALC-01` et `SPEC-ARCH-05` ; valeurs exactes des paliers `R-20` en attente recette (`CR-001/§6`). |

---

## SPEC-CALC-03 — Quantités d'eau et de nourriture

**Exigence :** REQ-013 (avec règles R-03, R-05, R-07, R-09, R-13, R-17 ; exigences REQ-103, REQ-115 ; en appui : REQ-107)
**Statut :** revue IA faite
**Version :** v6 (26/11/2026)

### Règle

> Les quantités d'eau et de nourriture à emporter sont calculées par des règles fixes, à
> partir du profil (ou des valeurs par défaut signalées), de la durée estimée du parcours et
> de la météo prévue. La chaleur prévue augmente la quantité d'eau. Les points d'eau du
> parcours ne réduisent jamais la quantité d'eau à emporter.

### Portée

- Couvre le calcul de la quantité d'eau et de la quantité de nourriture pour un itinéraire.
- Couvre la correction de la quantité d'eau par la chaleur prévue aux heures de passage.
- Couvre les valeurs par défaut et l'avertissement quand le profil est incomplet (R-17).
- Couvre l'indépendance des quantités vis-à-vis des points d'eau (R-09).
- Ne couvre pas la durée estimée → `SPEC-CALC-01`.
- Ne couvre pas la liste d'équipement → `SPEC-CALC-04`.
- Ne couvre pas l'affichage des points d'eau → `SPEC-CALC-05`.
- Ne couvre pas la collecte des températures prévues → domaine `METEO`.

### Scénarios nominaux

```gherkin
Scénario : Quantités avec profil complet
  Étant donné un utilisateur dont l'âge, le poids, la taille et la VMA sont renseignés
  Et un itinéraire d'une durée estimée de 5h00
  Quand les quantités sont calculées
  Alors une quantité d'eau et une quantité de nourriture sont affichées
  Et aucun avertissement de valeur par défaut n'est affiché

Scénario : La chaleur augmente la quantité d'eau
  Étant donné le même utilisateur et le même itinéraire
  Et que la température prévue aux heures de passage est nettement plus élevée dans le second calcul (suffisante pour franchir un palier si la formule validée procède par tranches)
  Quand les quantités sont calculées dans les deux cas
  Alors la quantité d'eau du second calcul est supérieure à celle du premier

Scénario : Une durée plus longue augmente les quantités
  Étant donné le même utilisateur et la même météo prévue
  Quand les quantités sont calculées pour une durée de 3h00 puis de 6h00
  Alors les quantités d'eau et de nourriture pour 6h00 sont supérieures à celles pour 3h00

Scénario : Profil incomplet
  Étant donné un utilisateur sans poids dans son profil
  Quand les quantités sont calculées
  Alors le poids par défaut paramétré est utilisé
  Et l'utilisateur est averti que les quantités ne sont pas personnalisées
  Et l'avertissement nomme le poids comme donnée remplacée

Scénario : Points d'eau sans effet sur la quantité
  Étant donné deux itinéraires de même durée et de même météo prévue
  Et que seul le second passe par des points d'eau
  Quand les quantités sont calculées
  Alors la quantité d'eau est identique pour les deux itinéraires
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Température prévue indisponible ou périmée pour une zone traversée | Aucune température n'est supposée (R-07). La quantité de base est affichée comme un minimum, avec un message nommant la ou les zones sans prévision (conformément à `R-07` et `SPEC-METEO-06`) et indiquant que la correction de chaleur n'a pas pu être appliquée (hypothèse, voir « Ce qui n'est pas défini »). |
| 2 | Aller-retour | La durée prise en compte est celle de l'aller et du retour. |
| 3 | Températures différentes selon les zones traversées | La correction est calculée tronçon par tronçon, selon la température prévue à l'heure de passage (hypothèse, voir « Ce qui n'est pas défini »). |
| 4 | Consentement retiré : données de forme effacées | Les valeurs par défaut s'appliquent et l'utilisateur en est averti (R-13). |
| 5 | Arrondi des quantités | Toujours arrondies au-dessus, jamais en dessous du besoin calculé (décision validée le 26/11/2026). |
| 6 | VMA absente, poids renseigné | La durée estimée repose sur la VMA par défaut (`SPEC-CALC-01`) : l'utilisateur est averti que les quantités ne sont pas personnalisées et l'avertissement nomme la VMA (hypothèse, R-17). |
| 7 | Deux températures plus ou moins élevées, mais dans la même tranche *(si la loi retenue à la recette procède par tranches, hypothèse d'équipe)* | Même quantité d'eau dans la même tranche (ou quantité supérieure ou égale en loi continue) : une température plus élevée ne diminue jamais la quantité. |
| 8 | Durée estimée ou heure de passage non estimable suite à un tronçon sans altitude (`SPEC-CALC-01` cas limite 5) | Aucun calcul n'est fait à partir d'un temps manquant *(filet défensif validé le 26/11/2026 avec `SPEC-CALC-01`, hors CDC)* : les quantités dépendant du tronçon ou de la durée totale manquante ne sont pas estimées et le manque est signalé à l'utilisateur. |

### Ce qui n'est pas défini

- *24/11/2026* — Formules et références publiques citées (R-05, validation à la recette selon `CR-001/§6`). Hypothèse retenue : eau en litres par heure selon une loi croissante (par tranches de température ou continue selon le modèle validé à la recette — hypothèse d'équipe : par tranches), ajustée au poids ; nourriture en kilocalories par heure selon le poids et la durée.
- *24/11/2026* — Données du profil qui interviennent (âge, poids, taille, VMA). Hypothèse retenue : le poids directement, et la VMA au travers de la durée estimée (`SPEC-CALC-01`) ; l'âge et la taille ne servent pas.
- *24/11/2026* — Avertissement quand l'âge ou la taille manquent, alors qu'ils ne servent pas aux quantités. Hypothèse retenue : aucun avertissement sur les quantités ; l'absence est signalée au niveau du profil (domaine `AUTH`, R-17).
- *26/11/2026* — « Chaleur » : température seule ou indice de chaleur (température et humidité). Décision validée le 26/11/2026 : température seule.
- *26/11/2026* — Unités et forme d'affichage (litres, kilocalories, équivalents en portions). Décision validée le 26/11/2026 *(précision d'affichage d'équipe hors CDC)* : litres arrondis au quart de litre supérieur, kilocalories arrondies à la centaine supérieure.
- *26/11/2026* — Quantités calculées pour le trajet choisi, le trajet conseillé ou le seul tracé validé. L'objectif 3 du CDC vise « un itinéraire validé ». Décision validée le 26/11/2026 : pour chaque trajet affiché, ce qui couvre l'itinéraire validé.
- *26/11/2026* — Température prévue indisponible ou périmée pour une zone traversée (cas limite 1). Hypothèse retenue : la quantité de base est affichée comme un minimum, avec un message nommant la ou les zones sans prévision (`R-07`, `SPEC-METEO-06`) et indiquant que la correction de chaleur n'a pas pu être appliquée ; à confirmer à la recette.
- *26/11/2026* — Températures différentes selon les zones traversées (cas limite 3). Décision validée le 26/11/2026 : la correction de chaleur est calculée tronçon par tronçon, selon la température prévue à l'heure estimée de passage.

### Critères d'acceptation

- [ ] AC-1 — Pour un itinéraire, une quantité d'eau et une quantité de nourriture sont affichées, sauf durée non estimable sur tronçon sans altitude (cas limite 8) (`CASE-CALC-09`).
- [ ] AC-2 — À entrées égales, une température prévue plus élevée augmente ou maintient la quantité d'eau — selon la loi validée à la recette, continue ou par tranches — et ne la diminue jamais (R-05) (`CASE-CALC-10`).
- [ ] AC-3 — Une durée plus longue augmente les quantités (`CASE-CALC-11`).
- [ ] AC-4 — Une donnée absente du profil **utilisée par les règles de calcul** (poids, VMA, ou âge/taille si la formule validée à la recette les exploite) est remplacée par sa valeur par défaut et l'avertissement la nomme (`CASE-CALC-12`).
- [ ] AC-5 — La présence de points d'eau ne modifie jamais la quantité d'eau (`CASE-CALC-13`).
- [ ] AC-6 — Si la température prévue pour une zone traversée est indisponible ou périmée, aucune température n'est supposée et le manque est signalé explicitement par un message nommant la ou les zones sans prévision (conformément à `R-07` et `SPEC-METEO-06`) et indiquant que la correction de chaleur n'a pas pu être appliquée, sans valeur inventée (`REQ-103`) (`CASE-CALC-37`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Avec un calcul par tranches de température, une température plus élevée dans la même tranche ne change pas la quantité : le scénario « chaleur » et AC-2 échoueraient. | Acceptée | Scénario et AC-2 formulés par tranche ; cas limite 7 ajouté. |
| Sans VMA, la durée n'est pas personnalisée, donc les quantités non plus (R-17), mais aucun avertissement n'est prévu. | Acceptée | Cas limite 6 et hypothèse sur les données du profil ajoutés. |
| La durée est citée comme une donnée du profil. | Acceptée | Hypothèse reformulée. |
| L'objectif 3 du CDC (« itinéraire validé ») n'est pas repris dans l'hypothèse sur les trajets concernés. | Acceptée | Hypothèse complétée. |
| Décision d'équipe du 26/11/2026 : température seule, calcul tronçon par tronçon (`cas limite 3`), arrondis au quart de litre / centaine de kcal supérieurs et calcul par trajet affiché | Acceptée (v5) | Modélisation et précision d'affichage validées ; formule exacte, loi de chaleur et référence publique (`R-05` / `ADR-008`) en attente recette (`CR-001/§6`). |
| Décision d'équipe du 26/11/2026 : propagation du filet défensif en cas de tronçon sans altitude (`cas limite 8`) | Acceptée (v6) | Alignement avec `SPEC-CALC-01` (`cas limite 5`) sans valeur inventée. |

---

## SPEC-CALC-04 — Liste d'équipement selon la météo prévue

**Exigence :** REQ-012 (avec règles R-03, R-07 ; exigence REQ-103 ; règles fixes selon CR-001/§5.2 n° 4)
**Statut :** revue IA faite
**Version :** v7 (26/11/2026)

### Règle

> L'application propose une liste d'équipement déduite de la météo prévue sur l'ensemble du
> parcours, aux heures estimées de passage. Elle suit une grille fixe (pluie, ensoleillement,
> température, vent), proposée par l'équipe et validée à la recette. Un équipement est proposé
> dès qu'une zone traversée remplit sa condition.

### Portée

- Couvre la correspondance entre les conditions prévues et les équipements de la grille.
- Couvre la prise en compte de toutes les zones traversées, aux heures de passage, aller et retour.
- Couvre l'indication du motif de chaque équipement proposé *(précision ergonomique d'équipe hors libellé littéral de REQ-012)*.
- Couvre le cas d'une prévision indisponible ou périmée pour une zone (R-07, REQ-103).
- Ne couvre pas le contenu chiffré de la grille → validation à la recette (REQ-012, CR-001/§6).
- Ne couvre pas les quantités d'eau et de nourriture → `SPEC-CALC-03`.
- Ne couvre pas le verdict sur les conditions → `SPEC-CALC-06`.

### Scénarios nominaux

```gherkin
Scénario : Pluie prévue sur une zone traversée
  Étant donné un itinéraire qui traverse les zones « Z1 » et « Z2 »
  Et que de la pluie est prévue sur « Z2 » à l'heure estimée de passage
  Quand la liste d'équipement est calculée
  Alors elle contient un vêtement de pluie
  Et le motif indique la pluie prévue sur « Z2 » et l'heure de passage *(précision ergonomique d'équipe)*

Scénario : Fort ensoleillement
  Étant donné qu'un fort ensoleillement est prévu sur une zone traversée à l'heure de passage
  Quand la liste d'équipement est calculée
  Alors elle contient une casquette et des lunettes de soleil

Scénario : Température basse en altitude
  Étant donné un itinéraire vers le Piton des Neiges
  Et qu'une température sous le seuil de froid de la grille est prévue sur la zone du sommet à l'heure de passage
  Quand la liste d'équipement est calculée
  Alors elle contient une couche chaude

Scénario : Vent fort
  Étant donné qu'un vent au-dessus du seuil de la grille est prévu sur une zone traversée à l'heure de passage
  Quand la liste d'équipement est calculée
  Alors elle contient un coupe-vent
  Et le motif indique le vent prévu, la zone et l'heure de passage *(précision ergonomique d'équipe)*
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Même équipement déclenché par plusieurs zones | L'équipement apparaît une seule fois ; le motif cite toutes les zones concernées. |
| 2 | Prévision indisponible ou périmée pour une zone | La liste est calculée sur les zones disponibles ; un message nomme la zone sans prévision ; aucune condition n'est supposée (R-07). |
| 3 | Condition remplie seulement au retour | L'équipement est proposé ; le motif précise le passage concerné. |
| 4 | Aucune condition de la grille remplie | Aucun équipement météo ajouté ; seule la liste de base fixe s'affiche (décision validée le 26/11/2026 ; contenu exact à confirmer à la recette, voir « Ce qui n'est pas défini »). |
| 5 | Vigilance officielle majeure sur le secteur | La liste est affichée ; l'alerte prioritaire relève du verdict (`SPEC-CALC-06`). |
| 6 | Heure de passage non estimable suite à un tronçon sans altitude (`SPEC-CALC-01` cas limite 5) | Aucun calcul n'est fait à partir d'une heure manquante *(filet défensif validé le 26/11/2026 avec `SPEC-CALC-01`, hors CDC)* : les conditions du tronçon concerné ne sont pas évaluées sans valeur inventée et le manque est signalé à l'utilisateur. |

### Ce qui n'est pas défini

- *24/11/2026* — Contenu et seuils de la grille d'équipement (`REQ-012`, validation à la recette selon `CR-001/§6`).
- *26/11/2026* — Liste de base toujours proposée, quelles que soient les conditions (lampe frontale, couverture de survie, trousse de secours…) et indication du motif (zone et heure) pour chaque équipement. Décision validée le 26/11/2026 *(précisions d'équipe hors libellé littéral de `REQ-012`)* : principe de liste de base fixe et affichage du motif (zone et heure) validés ; le contenu chiffré/détaillé de la grille et de la liste de base reste à arrêter à la recette.
- *24/11/2026* — Mesure de « l'ensoleillement » : indice UV, couverture nuageuse ou durée d'ensoleillement, selon les sources gratuites retenues (`SPEC-METEO-01` du domaine `METEO`).
- *26/11/2026* — Liste calculée pour le trajet choisi, le trajet conseillé ou le seul tracé validé. L'objectif 3 du CDC vise « un itinéraire validé ». Décision validée le 26/11/2026 : pour chaque trajet affiché, ce qui couvre l'itinéraire validé.

### Critères d'acceptation

- [ ] AC-1 — Chaque condition de la grille remplie sur une zone traversée, à l'heure de passage, ajoute l'équipement correspondant, avec son motif *(précision ergonomique d'équipe validée le 26/11/2026, hors libellé littéral de `REQ-012`)* (`CASE-CALC-14`).
- [ ] AC-2 — Toutes les zones et tous les passages, aller et retour, sont pris en compte, sauf le cas d'un tronçon sans altitude empêchant d'estimer l'heure de passage (cas limite 6) (`CASE-CALC-15`).
- [ ] AC-3 — Un équipement déclenché plusieurs fois n'apparaît qu'une fois (`CASE-CALC-16`).
- [ ] AC-4 — Si la prévision d'une zone traversée est indisponible ou périmée, un message explicite nommant la ou les zones concernées le signale (conformément à `R-07`, `REQ-103` et `SPEC-METEO-06`) et aucune condition n'est supposée (`CASE-CALC-17`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| R-05 ne cite pas l'équipement ; R-03 (météo de la zone à l'heure de passage) fonde le calcul mais n'est pas citée. | Acceptée | En-tête corrigé. |
| Le vent fait partie de la grille (REQ-012) mais aucun scénario ne le couvre. | Acceptée | Scénario « Vent fort » ajouté. |
| « Au sommet » ne correspond pas au découpage en zones (R-03). | Acceptée | Remplacé par « sur la zone du sommet ». |
| L'objectif 3 du CDC (« itinéraire validé ») n'est pas repris dans l'hypothèse sur les trajets concernés. | Acceptée | Hypothèse complétée. |
| Décision d'équipe du 26/11/2026 : liste de base fixe (`cas limite 4`), affichage du motif zone/heure (`AC-1`) et calcul par trajet affiché | Acceptée (v6) | Principe fonctionnel validé ; contenu chiffré de la grille (`REQ-012`) et grandeur d'ensoleillement (`SPEC-METEO-01`) en attente recette (`CR-001/§6`). |
| Décision d'équipe du 26/11/2026 : propagation du filet défensif en cas de tronçon sans altitude (`cas limite 6`, `AC-2`) | Acceptée (v7) | Alignement avec `SPEC-CALC-01` (`cas limite 5`) sans valeur inventée. |

---

## SPEC-CALC-05 — Points d'eau potable, à titre indicatif

**Exigence :** REQ-014 (avec règles R-07, R-09 ; exigence REQ-103 ; REQ-104 par extension inter-specs si source externe, alignée sur `SPEC-REF-03` et `SPEC-METEO-06` ; en appui : REQ-115 pour l'extension paramétrée dans `SPEC-ARCH-05`)
**Statut :** revue IA faite
**Version :** v6 (26/11/2026)

### Règle

> L'application affiche les points d'eau potable du référentiel situés sur le parcours, à titre
> indicatif. Ils sont toujours accompagnés d'un avertissement : leur disponibilité peut varier,
> il faut emporter toute sa réserve d'eau. Ils ne modifient jamais la quantité d'eau calculée.

### Portée

- Couvre l'affichage (avec déduplication à l'affichage, voir cas limite 5) des points d'eau situés sur le parcours, aller et retour.
- Couvre l'avertissement de la règle R-09, présent à chaque affichage.
- Couvre le cas d'un parcours sans point d'eau connu.
- Ne couvre pas l'import des points d'eau → domaine `REF` (REQ-032, voir « Ce qui n'est pas défini »).
- Ne couvre pas la quantité d'eau → `SPEC-CALC-03`.
- Ne couvre pas la présence des points d'eau dans le fichier `.gpx` → domaine `GPX`.

### Scénarios nominaux

```gherkin
Scénario : Points d'eau sur le parcours
  Étant donné un itinéraire qui passe par deux points d'eau du référentiel
  Quand l'itinéraire est affiché
  Alors les deux points d'eau sont affichés à leur position sur le parcours
  Et l'avertissement indique que leur disponibilité peut varier et qu'il faut emporter toute sa réserve d'eau

Scénario : Aucun point d'eau connu
  Étant donné un itinéraire qui ne passe par aucun point d'eau du référentiel
  Quand l'itinéraire est affiché
  Alors un message indique qu'aucun point d'eau n'est connu sur ce parcours
  Et il rappelle d'emporter toute sa réserve d'eau
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Point d'eau proche du tracé sans être dessus | Affiché s'il est à moins d'une distance maximale paramétrable du tracé *(extension validée le 26/11/2026 hors liste de `REQ-115`, paramétrée via `SPEC-ARCH-05`)*. |
| 2 | Point d'eau situé sur un sentier fermé ou désactivé | Affiché avec l'état du sentier ; l'avertissement reste présent. |
| 3 | L'utilisateur a déjà consulté l'avertissement | L'avertissement reste affiché ; il n'est jamais masqué. |
| 4 | Source des points d'eau indisponible ou périmée | Aucun point d'eau n'est affiché ; un message le signale en nommant le sentier ou parcours concerné (conformément à `SPEC-METEO-06`), avec l'avertissement de la règle R-09 ; aucune donnée n'est supposée (R-07, REQ-103). |
| 5 | Point d'eau partagé à la jonction de deux sentiers consécutifs ou emprunté à l'aller et au retour (`SPEC-REF-03`, portée et cas limite 2) | Dédupliqué à l'affichage sur l'itinéraire : affiché une seule fois à sa position sur le parcours *(décision d'équipe validée le 26/11/2026, voir « Ce qui n'est pas défini »)*. |

### Ce qui n'est pas défini

- *26/11/2026* — Origine des points d'eau : `REQ-032` ne cite que les sentiers et les spots de pêche. Choix de catalogue à arrêter en `ADR-005` / `REQ-113` : s'ils proviennent d'une source externe gratuite importée dans le référentiel des sentiers (`SPEC-REF-03`, `SPEC-METEO-01`), la date de mise à jour de cette source est affichée à l'utilisateur *(extension inter-specs validée le 26/11/2026 hors lettre de `REQ-032`/`REQ-104`, alignée sur `SPEC-REF-03` AC-4 et `SPEC-METEO-06`)*.
- *26/11/2026* — Distance maximale entre un point d'eau et le tracé pour qu'il soit affiché *(extension validée le 26/11/2026 hors liste littérale de `REQ-115`, centralisée dans `SPEC-ARCH-05`)*.
- *24/11/2026* — Inclusion des points d'eau dans le fichier `.gpx` (points de passage) : tranchée dans `SPEC-GPX-02`. Hypothèse retenue : les mêmes points d'eau que ceux affichés ici, chacun avec l'avertissement de la règle R-09 ; si la source est indisponible, le fichier le dit.
- *24/11/2026* — Texte exact de l'avertissement : à valider à la recette (`R-09`, validation à la recette ; distinct du modèle de CGU qui relève de `REQ-020` / `R-14`).
- *26/11/2026* — Déduplication à l'affichage d'un point d'eau partagé à la jonction de deux sentiers consécutifs ou emprunté à l'aller et au retour (`SPEC-REF-03`, portée et cas limite 2). Décision validée le 26/11/2026 : affichage unique à sa position sur le parcours.

### Critères d'acceptation

- [ ] AC-1 — Les points d'eau du référentiel situés sur le parcours sont affichés à leur position et, *(extension inter-specs validée le 26/11/2026 hors lettre de `REQ-032`/`REQ-104`)* s'ils proviennent d'une source externe, avec la date de mise à jour de leur source (`CASE-CALC-18`).
- [ ] AC-2 — Tout affichage de points d'eau, ou de leur absence, porte l'avertissement de la règle R-09 (`CASE-CALC-19`).
- [ ] AC-3 — Sans point d'eau connu, un message le dit et rappelle d'emporter toute sa réserve (`CASE-CALC-20`).
- [ ] AC-4 — Si la source des points d'eau est indisponible ou périmée, aucun point d'eau n'est affiché ni supposé, un message le signale pour le sentier ou parcours concerné (conformément à `SPEC-METEO-06`) et l'avertissement de la règle R-09 reste affiché (`R-07`, `REQ-103`) (`CASE-CALC-38`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| REQ-032 ne cite pas les points d'eau ; s'ils viennent d'une source externe, REQ-104 impose d'afficher leur date de mise à jour, et R-07 s'applique si la source manque. | Acceptée | Hypothèse sur l'origine, cas limite 4 et AC-1 complétés. |
| Décision d'équipe du 26/11/2026 : déduplication d'affichage (`cas limite 5`), extension distance max (`SPEC-ARCH-05`) et affichage conditionnel de la date de source (`AC-1`) | Acceptée (v6) | Choix fonctionnels et paramétrage figés ; catalogue source (`REQ-113` / `ADR-005`) et libellé exact `R-09` restent en attente ADR/recette. |

---

## SPEC-CALC-06 — Verdict sur les conditions d'un itinéraire

**Exigence :** REQ-029 (avec règles R-02, R-03, R-05, R-06, R-07, R-08, R-10, R-19 ; exigence REQ-103 ; en appui : REQ-021, REQ-107, REQ-115 pour les extensions paramétrées)
**Statut :** revue IA faite
**Version :** v8 (26/11/2026)

### Règle

> Pour un itinéraire, l'application donne un verdict à trois valeurs : favorable, défavorable
> ou à risque. Il combine les règles de sécurité propres à chaque sentier et une grille
> générale (pluie, vent, chaleur), évaluées sur chaque zone à l'heure estimée de passage, ainsi
> que la pluie récente. L'application indique les critères qui posent problème, sans afficher
> d'historique météo. Hors panel pilote, seule la grille générale s'applique et le verdict porte
> la mention « indicatif, sentier non calibré ». En cas de vigilance officielle majeure sur le
> secteur, une alerte prioritaire s'affiche et aucune sortie n'est jugée favorable.

### Portée

- Couvre le calcul du verdict pour le trajet choisi et pour le trajet conseillé.
- Couvre la liste des critères qui posent problème, avec leur zone (ou le sentier / les communes concernées) et, pour les critères horaires de prévision ou de règle à l'heure de passage, l'heure et le passage (aller ou retour).
- Couvre la pluie récente comme critère, sans affichage de l'historique (R-10).
- Couvre la mention « indicatif, sentier non calibré » hors panel pilote.
- Couvre l'alerte prioritaire et le plafond du verdict en cas de vigilance officielle majeure.
- Couvre le cas d'une donnée indisponible ou périmée (R-07).
- Ne couvre pas la désactivation d'un sentier ni l'affichage de son état → `SPEC-TRAIL-05` (couvre en revanche l'impact sur le verdict d'un sentier fermé, forcé `R-08` ou à état non évaluable, voir cas limites 8 et 11).
- Ne couvre pas le contenu et les seuils des règles de chaque sentier → domaine `REF` (REQ-023).
- Ne couvre pas la collecte des prévisions, des vigilances et de l'historique des pluies → domaine `METEO`.
- Ne couvre pas l'explication en langage courant → `SPEC-CALC-07`.
- Ne couvre pas le score comparatif trail / pêche → domaine `COMP` (`REQ-028` ; note de coordination : dans `SPEC-COMP-02`, tout verdict trail au moins « défavorable » — « défavorable » ou « à risque », y compris par fermeture de sentier ou vigilance majeure `R-19` — compte pour déclencher le cas double défavorable de `REQ-028` si l'activité pêche est également défavorable).

### Scénarios nominaux

```gherkin
Scénario : Verdict favorable
  Étant donné un itinéraire du panel pilote
  Et que tous ses sentiers sont ouverts
  Et que toutes les données nécessaires (état des sentiers, prévisions, pluie récente, vigilances) sont disponibles et à jour
  Et qu'aucune règle de ses sentiers ni aucun critère de la grille générale n'est déclenché aux heures de passage
  Et qu'aucune vigilance officielle majeure ne concerne la zone ou les communes traversées par l'itinéraire
  Quand le verdict est calculé
  Alors le verdict est « favorable »
  Et aucun critère n'est signalé comme posant problème

Scénario : Verdict défavorable par la grille générale
  Étant donné un itinéraire du panel pilote
  Et que le vent prévu sur la zone « Z2 » à 10h00 dépasse le seuil d'inconfort de la grille générale, sans atteindre son seuil de danger *(structuration validée le 26/11/2026 ; seuils chiffrés à arrêter à la recette)*
  Quand le verdict est calculé
  Alors le verdict est « défavorable »
  Et le critère « vent » est signalé pour la zone « Z2 » à 10h00

Scénario : Verdict à risque par une règle du sentier
  Étant donné un itinéraire qui emprunte le sentier « S2 » du panel pilote
  Et que la règle « radier submersible » de « S2 » est déclenchée à l'heure estimée de passage
  Quand le verdict est calculé
  Alors le verdict est « à risque »
  Et la règle « radier submersible » de « S2 » est signalée comme critère posant problème

Scénario : Pluie récente sur un sentier du panel pilote
  Étant donné un itinéraire qui emprunte le sentier « S3 » du panel pilote
  Et que « S3 » a une règle « boue » fondée sur la pluie récente
  Et que le cumul des pluies récentes sur sa zone dépasse le seuil de cette règle
  Quand le verdict est calculé
  Alors le verdict est « à risque »
  Et la règle « boue » de « S3 » est signalée, avec la pluie récente pour motif
  Et aucun historique météo n'est affiché

Scénario : Pluie récente hors panel pilote
  Étant donné un itinéraire dont aucun sentier n'appartient au panel pilote
  Et que le cumul des pluies récentes sur une zone traversée dépasse le seuil de la grille générale
  Quand le verdict est calculé
  Alors le critère « pluie récente » de la grille générale est signalé
  Et aucun historique météo n'est affiché

Scénario : Itinéraire hors panel pilote
  Étant donné un itinéraire dont aucun sentier n'appartient au panel pilote
  Quand le verdict est calculé
  Alors le verdict repose sur la seule grille générale
  Et il porte la mention « indicatif, sentier non calibré »

Scénario : Vigilance officielle majeure
  Étant donné une vigilance officielle majeure en cours sur la zone ou les communes traversées par l'itinéraire
  Et qu'aucun autre critère n'est déclenché
  Quand le verdict est calculé
  Alors une alerte prioritaire s'affiche avant le verdict
  Et le verdict est « à risque » (il n'est jamais « favorable » ; décision validée le 26/11/2026)
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Plusieurs critères de valeurs différentes | La valeur la plus grave l'emporte (favorable < défavorable < à risque) ; tous les critères déclenchés sont listés. |
| 2 | Aller-retour : critère déclenché seulement au retour | Pris en compte ; le critère précise le passage concerné (retour). |
| 3 | Prévision indisponible ou périmée pour une zone | Le critère est affiché « non évaluable ». Le verdict vaut au moins « défavorable », jamais « favorable », et porte la mention « verdict incomplet » *(décision validée le 26/11/2026)* . |
| 4 | Historique des pluies récentes manquant | Le critère « pluie récente » est affiché « non évaluable », sans estimation (R-07, R-10) ; même effet sur le verdict que le cas 3 *(décision validée le 26/11/2026)*. |
| 5 | Vigilance officielle majeure sur une autre zone ou d'autres communes hors du parcours | Aucun effet sur le verdict de l'itinéraire. |
| 6 | Itinéraire mêlant sentiers du panel pilote et sentiers hors panel | Les règles propres s'appliquent aux sentiers du panel ; la mention « indicatif, sentier non calibré » s'affiche sur les sentiers hors panel et qualifie le verdict global de l'itinéraire mixte *(décision validée le 26/11/2026)*. |
| 7 | Trajet choisi et trajet conseillé affichés ensemble | Chacun a son propre verdict. |
| 8 | Sentier du trajet déclaré fermé (sans règle déclenchée) | Le verdict est « à risque » *(décision validée le 26/11/2026, voir « Ce qui n'est pas défini »)*. Le sentier fermé est inscrit dans la liste des critères posant problème (avec son nom et la date de l'information reprise par coordination de `SPEC-TRAIL-05` / `REQ-004`, conformément à `REQ-029` et `AC-2`) ; si la fermeture résulte d'un forçage administrateur (`R-08`, `REQ-021`), la mention du forçage et sa date y sont reprises (cohérent avec `SPEC-TRAIL-05` ; le motif enregistré au titre de `R-08` reste interne à l'administration). |
| 9 | Source des vigilances officielles indisponible ou périmée | Un message le dit pour la zone ou les tronçons concernés (en les nommant selon `SPEC-METEO-06`) et invite à consulter les bulletins officiels ; l'absence de vigilance n'est pas supposée. Le verdict vaut au moins « défavorable », jamais « favorable », et porte la mention « verdict incomplet » *(décision validée le 26/11/2026, R-19)*. |
| 10 | Heure de passage non estimable suite à un tronçon sans altitude (`SPEC-CALC-01` cas limite 5) | Aucun calcul horaire n'est fait à partir d'un temps manquant *(filet défensif validé le 26/11/2026 avec `SPEC-CALC-01`, hors CDC)* : les critères horaires dépendants sont marqués « non évaluables » sans valeur inventée (aligné sur `SPEC-TRAIL-05` cas limite 13) et le manque est signalé sur le verdict ; comme aux cas limites 3, 4 et 9 *(décision validée le 26/11/2026)*, le verdict vaut au moins « défavorable », jamais « favorable », et porte la mention « verdict incomplet ». |
| 11 | Source d'état d'un sentier indisponible ou périmée (sans forçage en cours ni fermeture connue à jour, conformément à `SPEC-TRAIL-05` cas limite 3) | Aucun état n'est inventé (`R-07`, `REQ-103`). Côté verdict, le critère lié à l'état du sentier est affiché « non évaluable » (le libellé d'affichage d'état « inconnu — source indisponible » relève de `SPEC-TRAIL-05`). Comme aux cas limites 3, 4 et 9 *(décision validée le 26/11/2026)*, le verdict vaut au moins « défavorable », jamais « favorable », et porte la mention « verdict incomplet ». |

### Ce qui n'est pas défini

- *24/11/2026* — Grille générale chiffrée : seuils de pluie, de vent et de chaleur pour chaque niveau (`R-19`, validation à la recette selon `CR-001/§6`).
- *26/11/2026* — Frontière entre « défavorable » et « à risque ». Décision validée le 26/11/2026 : « à risque » quand une règle de sécurité d'un sentier est déclenchée, qu'un seuil de danger de la grille est dépassé, qu'un sentier est fermé ou qu'une vigilance majeure est en cours ; « défavorable » quand seul un seuil d'inconfort de la grille est dépassé *(seuils chiffrés arrêtés à la recette selon `CR-001/§6`)*.
- *26/11/2026* — Valeur imposée par une vigilance officielle majeure : « défavorable » ou « à risque ». Décision validée le 26/11/2026 : « à risque » (note de coordination `SPEC-COMP-02` : côté comparateur `REQ-028`, un verdict trail « à risque » compte également comme au moins défavorable).
- *24/11/2026* — Définition d'une « vigilance officielle majeure » (types et niveaux concernés) et périmètre géographique concerné : à fixer avec le domaine `METEO` (`SPEC-METEO-01`, `SPEC-METEO-06`). Hypothèse retenue : vigilances de niveau orange et rouge, et alertes cycloniques, sur les communes traversées.
- *26/11/2026* — Période prise en compte pour la « pluie récente ». Décision validée le 26/11/2026 : 48 heures, paramétrable *(extension validée hors liste littérale de `REQ-115`, centralisée dans `SPEC-ARCH-05`)*.
- *26/11/2026* — Verdict quand une donnée manque : mention « verdict incomplet » ou quatrième état « non évaluable ». Décision validée le 26/11/2026 : mention « verdict incomplet » et critère « non évaluable », sans quatrième valeur (R-19 en fixe trois).
- *26/11/2026* — Valeur du verdict quand une donnée manque (prévision, pluies récentes, vigilances, état des sentiers — cas limites 3, 4, 9 et 11) et qu'aucun autre critère n'est déclenché. Décision validée le 26/11/2026 : « défavorable » au minimum ; un autre critère plus grave (« à risque ») l'emporte.
- *26/11/2026* — Heure de passage non estimable suite à un tronçon sans altitude (`SPEC-CALC-01` cas limite 5, cas limite 10 ici) *(filet défensif validé le 26/11/2026 hors lettre stricte de `R-07`)*. Décision validée le 26/11/2026 : les critères horaires dépendants sont marqués « non évaluables » sans valeur inventée, et le verdict global (comme aux cas limites 3, 4, 9 et 11) vaut au moins « défavorable », jamais « favorable », avec la mention « verdict incomplet ».
- *26/11/2026* — Pluie récente hors panel pilote : R-19 limite la grille générale à la pluie, au vent et à la chaleur prévus, alors que REQ-029 fait de la pluie récente un critère de tout itinéraire. Décision validée le 26/11/2026 : la grille générale comprend un critère « pluie récente », avec ses propres seuils (`R-19`, `REQ-029`, valeurs chiffrées arrêtées à la recette selon `CR-001/§6`).

### Critères d'acceptation

- [ ] AC-1 — Le verdict prend l'une des trois valeurs : favorable, défavorable ou à risque ; la valeur la plus grave des critères l'emporte (`CASE-CALC-21`).
- [ ] AC-2 — Chaque critère déclenché est listé avec sa zone (ou son sentier / commune concernée) et, pour les critères horaires de prévision ou de règle à l'heure de passage, son heure et son passage, aller ou retour (`CASE-CALC-22`).
- [ ] AC-3 — Les règles propres au sentier s'appliquent sur le panel pilote, en plus de la grille générale (`CASE-CALC-23`).
- [ ] AC-4 — Hors panel pilote, seule la grille générale s'applique et la mention « indicatif, sentier non calibré » est affichée (`CASE-CALC-24`).
- [ ] AC-5 — Une vigilance officielle majeure sur la zone ou les communes traversées affiche une alerte prioritaire et empêche le verdict « favorable » (`CASE-CALC-25`).
- [ ] AC-6 — La pluie récente est un critère du verdict ; aucun historique n'est affiché (`CASE-CALC-26`).
- [ ] AC-7 — Une donnée indisponible ou périmée est signalée sans valeur inventée (`R-07`, `REQ-103`) et rend son critère non évaluable ; *(décision validée le 26/11/2026)* ce critère est affiché « non évaluable », le verdict vaut alors au moins « défavorable » et porte la mention « verdict incomplet » (`CASE-CALC-27`).
- [ ] AC-8 — Si une heure de passage n'est pas estimable suite à un tronçon sans altitude (`SPEC-CALC-01` cas limite 5), aucun calcul horaire dépendant n'est inventé *(filet défensif d'équipe validé le 26/11/2026, hors lettre stricte de `R-07`)* : les critères horaires dépendants sont affichés « non évaluables », le verdict vaut alors au moins « défavorable », jamais « favorable », et porte la mention « verdict incomplet » *(décision validée le 26/11/2026)* (`CASE-CALC-39`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Avec une donnée manquante, le verdict « n'est pas favorable » sans que sa valeur soit fixée : CASE-CALC-27 n'est pas testable. | Acceptée | « Défavorable » au minimum ; cas limites 3 et 4, AC-7 et hypothèse mis à jour. |
| Le cas d'une source de vigilances indisponible n'est pas traité. | Acceptée | Cas limite 9 ajouté. |
| Hors panel pilote, la pluie récente n'est jamais évaluée, alors que REQ-029 l'exige ; le scénario « Pluie récente » signale le critère et non la règle du sentier, à l'inverse du scénario « radier ». | Acceptée | Scénario du panel pilote réécrit, scénario hors panel ajouté, hypothèse ajoutée. |
| « Seuil défavorable » ne correspond pas aux seuils d'inconfort et de danger de l'hypothèse. | Acceptée | Scénario harmonisé. |
| L'ordre des valeurs du verdict est implicite ; « niveau » désigne aussi le niveau de l'utilisateur. | Acceptée | Ordre explicité au cas limite 1 ; « valeur » utilisé pour le verdict. |
| Le scénario « Vigilance » ne reprend pas l'hypothèse « à risque ». | Acceptée | Scénario précisé. |
| R-02 (sentier fermé) et R-03 (heure de passage) ne sont pas citées. | Acceptée | Ajoutées dans l'en-tête. |
| Décision d'équipe du 26/11/2026 : structuration inconfort (`défavorable`) vs danger (`à risque`) et inclusion de la « pluie récente » dans la grille générale hors panel (`REQ-029`) | Acceptée (v6) | Modélisation `R-19`/`REQ-029` figée ; valeurs chiffrées des seuils en attente recette (`CR-001/§6`). |
| Décision d'équipe du 26/11/2026 : filet défensif en cas de tronçon sans altitude (`cas limite 10`, `AC-8`) et extension fenêtre pluies récentes (`48 heures`, `SPEC-ARCH-05`) | Acceptée (v7) | Résilience et paramétrage validés ; traitement du verdict « à risque » et du verdict incomplet encore ouvert pour recette. |
| Décision d'équipe du 26/11/2026 : classification « à risque » (vigilance majeure & sentier fermé) avec extension `SPEC-COMP-02` (`à risque` ≥ `défavorable` pour `REQ-028`), traitement « non évaluable » / « verdict incomplet » / plancher « défavorable » (`AC-7`, `AC-8`) et mention sur itinéraire mixte (`cas limite 6`) | Acceptée (v8) | Modélisation complète du verdict et coordination sécurité avec `SPEC-COMP-02` validées. |

---

## SPEC-CALC-07 — Explications en langage courant

**Exigence :** REQ-009 (avec règles R-02, R-05, R-07, R-08, R-19 ; exigences REQ-021, REQ-102, REQ-103, REQ-115 pour les extensions centralisées dans `SPEC-ARCH-05` ; contraintes 2, 3 et 9 du CDC §7)
**Statut :** revue IA faite
**Version :** v5 (26/11/2026)

### Règle

> L'application explique en langage courant pourquoi le trajet conseillé diffère du trajet
> choisi et pourquoi les conditions sont jugées favorables ou non. Les explications
> reformulent les résultats déjà calculés par les règles fixes : elles n'en produisent aucun.
> Elles sont rédigées par une IA seulement si elle est gratuite, sinon par des textes types.

### Portée

- Couvre l'explication de l'écart entre le trajet conseillé et le trajet choisi, y compris lorsque la distance ou la durée estimée du trajet conseillé issu du mode suggestion (`SPEC-TRAIL-04`) sort de la plage demandée (`SPEC-TRAIL-07`, cas limite 11).
- Couvre l'explication du verdict et des critères qui posent problème.
- Couvre le choix entre une IA gratuite et des textes types, et le passage aux textes types quand l'IA n'est pas disponible.
- Couvre le contrôle que l'explication reste fidèle aux résultats calculés.
- Ne couvre pas le calcul du verdict → `SPEC-CALC-06`.
- Ne couvre pas le calcul du trajet conseillé → `SPEC-TRAIL-07`.
- Ne couvre pas le choix d'une IA gratuite → décision d'architecture (`tdd/specs/architecture.md`, `SPEC-ARCH-05`, `SPEC-ARCH-11` ; `tdd/docs/adr/` — `ADR-009` à rédiger).
- Ne couvre pas l'explication des quantités et de l'équipement → non demandé par REQ-009.

### Scénarios nominaux

```gherkin
Scénario : Explication d'un verdict défavorable
  Étant donné un verdict « défavorable » dont le critère est le vent sur la zone « Z2 » à 10h00
  Quand l'explication est affichée
  Alors elle reprend la valeur « défavorable »
  Et elle cite le vent, la zone « Z2 » et l'heure 10h00
  Et elle ne contient aucune valeur absente des résultats calculés

Scénario : Explication du trajet conseillé
  Étant donné un trajet choisi dont le sentier « S2 » est désactivé par sa règle « radier submersible »
  Et un trajet conseillé qui évite « S2 »
  Quand l'explication est affichée
  Alors elle indique que le trajet conseillé évite « S2 »
  Et elle cite la règle « radier submersible » et l'heure de passage concernée

Scénario : Aucune IA gratuite disponible
  Étant donné qu'aucune IA gratuite n'est activée
  Quand une explication est demandée
  Alors l'explication est construite à partir des textes types
  Et elle contient les mêmes informations : valeur du verdict, critères, zones, heures, sentiers évités

Scénario : IA indisponible ou quota épuisé
  Étant donné qu'une IA gratuite est activée
  Et qu'elle ne répond pas ou que son quota gratuit est épuisé
  Quand une explication est demandée
  Alors l'explication est construite à partir des textes types
  Et l'affichage n'est ni bloqué ni retardé au-delà du délai paramétré
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Texte rédigé par l'IA qui contredit le verdict calculé (autre valeur, critère absent) | Le texte est écarté ; les textes types s'appliquent (hypothèse). |
| 2 | Texte rédigé par l'IA qui contient une valeur absente des résultats (seuil, quantité, durée) | Le texte est écarté ; les textes types s'appliquent (hypothèse). |
| 3 | Critère « non évaluable » ou verdict incomplet | L'explication dit quelle donnée manque, sans rien supposer à sa place (R-07). |
| 4 | Pas de trajet conseillé | Seul le verdict est expliqué. |
| 5 | Itinéraire hors panel pilote | L'explication reprend la mention « indicatif, sentier non calibré ». |
| 6 | Verdict favorable | L'explication indique brièvement qu'aucun critère ne pose problème. |
| 7 | Vigilance officielle majeure | L'explication mentionne la vigilance en premier. |
| 8 | Sentier évité parce qu'il est déclaré fermé, sans règle déclenchée | L'explication indique la fermeture et la date de cette information, sans citer de règle ; en cas de forçage administrateur (`R-08`, `REQ-021`), elle mentionne le forçage et sa date (cohérent avec `SPEC-TRAIL-05` et `AC-2` ; le motif enregistré au titre de `R-08` n'est pas exposé). |
| 9 | Trajet conseillé situé dans un autre secteur | L'explication indique qu'aucune variante du secteur du trajet choisi n'était disponible (`SPEC-TRAIL-07`). |
| 10 | Mode suggestion (`SPEC-TRAIL-04`) : trajet conseillé dont la distance ou la durée estimée sort de la plage demandée | L'explication mentionne l'écart avec la plage demandée et le motif du changement (`SPEC-TRAIL-07`, cas limite 11). |

### Ce qui n'est pas défini

- *26/11/2026* — Existence d'une IA gratuite compatible avec la contrainte de 0 € et les quotas (`REQ-102`) : à trancher par une décision d'architecture (`tdd/docs/adr/`, `ADR-009` à rédiger). Principe validé le 26/11/2026 : les textes types sont la base livrée ; l'IA est une option activable par paramètre *(extension validée le 26/11/2026 hors liste littérale de `REQ-115`, centralisée dans `SPEC-ARCH-05`)*.
- *24/11/2026* — Données transmises à l'IA. Hypothèse retenue : uniquement les résultats calculés (valeur du verdict, critères, zones, heures, sentiers), jamais les données du profil ni aucune donnée personnelle.
- *24/11/2026* — Méthode de contrôle de fidélité d'un texte rédigé par l'IA (cas limites 1 et 2).
- *24/11/2026* — Mention signalant un texte rédigé automatiquement. Hypothèse retenue : mention discrète « texte rédigé automatiquement ».
- *26/11/2026* — Délai maximal d'attente de l'IA avant de passer aux textes types *(extension validée le 26/11/2026 hors liste littérale de `REQ-115`, centralisée dans `SPEC-ARCH-05`)*.

### Critères d'acceptation

- [ ] AC-1 — L'explication du verdict reprend sa valeur et chaque critère posant problème, avec sa zone (ou son sentier / commune concernée) et, pour les critères horaires de prévision ou de règle à l'heure de passage, son heure et son passage, aller ou retour (`CASE-CALC-28`).
- [ ] AC-2 — L'explication du trajet conseillé nomme les sentiers évités et le motif de leur désactivation (la règle de sécurité déclenchée ou la fermeture du sentier, avec mention du forçage `R-08` le cas échéant), ainsi que, le cas échéant, le changement de secteur ou l'écart de distance ou de durée par rapport à la plage demandée en mode suggestion (`SPEC-TRAIL-04`, `SPEC-TRAIL-07`) (`CASE-CALC-29`).
- [ ] AC-3 — Sans IA gratuite activée, ou si elle ne répond pas, les textes types s'appliquent sans bloquer l'affichage (`CASE-CALC-30`).
- [ ] AC-4 — Une explication ne contient aucun résultat ni aucune valeur qui ne vienne des règles fixes (`CASE-CALC-31`).
- [ ] AC-5 — Aucune donnée du profil n'est transmise à l'IA (`CASE-CALC-32`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| AC-2 ne parle que d'une règle, alors qu'un sentier peut être désactivé parce qu'il est fermé (R-02). | Acceptée | AC-2 élargi ; cas limite 8 ajouté. |
| L'explication d'un trajet conseillé situé dans un autre secteur n'est pas prévue. | Acceptée | Cas limite 9 ajouté. |
| « Niveau » est ambigu entre le niveau de l'utilisateur et la valeur du verdict. | Acceptée | « Valeur du verdict » utilisé partout. |
| Décision d'équipe du 26/11/2026 : validation de l'extension des paramètres d'activation et de délai d'attente de l'IA (`SPEC-ARCH-05`) | Acceptée (v5) | Centralisation du paramétrage validée ; faisabilité et choix technique d'une IA gratuite renvoyés à `ADR-009`. |

---

## SPEC-CALC-08 — Règles fixes, citées et reproductibles

**Exigence :** REQ-107, REQ-115 (avec règles R-05, R-17, R-20 ; exigences REQ-012, REQ-104 ; en appui : R-19, REQ-029 pour la couverture du verdict de `SPEC-CALC-06`)
**Statut :** revue IA faite
**Version :** v5 (26/11/2026)

### Règle

> Le temps de parcours, le niveau, les quantités d'eau et de nourriture, la liste d'équipement
> et le verdict sont calculés par des règles fixes, validées par le client. Les règles du temps,
> des quantités et du verdict sont tirées de références publiques citées (R-05) ; les paliers de
> niveau et la grille d'équipement sont proposés par l'équipe et validés à la recette (R-20,
> REQ-012). Pour les mêmes entrées et les mêmes paramètres, ils donnent toujours le même
> résultat. Aucune IA n'intervient dans ces calculs.

### Portée

- Couvre la reproductibilité de chaque calcul de `SPEC-CALC-01` à `SPEC-CALC-04` et `SPEC-CALC-06`.
- Couvre la vérification par des jeux de données de référence.
- Couvre la citation de la référence publique des règles visées par R-05 (temps, quantités, verdict).
- Couvre la validation par le client de chaque règle du domaine *(la consignation de la date exacte de validation dans la documentation est une convention de traçabilité d'équipe validée le 26/11/2026, hors exigences CDC)*.
- Couvre l'effet d'un changement de paramètre.
- Ne couvre pas le texte des explications, qui peut varier d'une rédaction à l'autre → `SPEC-CALC-07`.
- Ne couvre pas le mécanisme de paramétrage → domaine `ARCH` (REQ-115).

### Scénarios nominaux

```gherkin
Scénario : Mêmes entrées, même résultat
  Étant donné un itinéraire, une heure de départ, un profil, des prévisions et des paramètres fixés
  Quand le temps, le niveau, les quantités, l'équipement et le verdict sont calculés deux fois, à des moments différents
  Alors les deux calculs donnent des résultats identiques

Scénario : Jeu de données de référence
  Étant donné un jeu de données de référence avec ses résultats attendus, validés à la recette
  Quand chaque calcul est exécuté sur ce jeu
  Alors chaque résultat est égal au résultat attendu

Scénario : Changement de paramètre
  Étant donné un résultat calculé avec un jeu de paramètres
  Quand la VMA par défaut est modifiée par paramétrage
  Alors le temps de parcours d'un utilisateur sans VMA change en conséquence
  Et celui d'un utilisateur avec VMA reste identique

Scénario : Référence citée
  Étant donné une règle de calcul du temps, des quantités ou du verdict
  Quand on consulte sa documentation
  Alors elle cite sa référence publique et atteste sa validation par le client *(avec sa date selon la convention de traçabilité d'équipe)*

Scénario : Règle validée à la recette
  Étant donné les paliers de niveau ou la grille d'équipement
  Quand on consulte leur documentation
  Alors elle atteste leur validation par le client à la recette *(avec sa date selon la convention de traçabilité d'équipe)*
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | IA indisponible ou désactivée | Aucun calcul n'est modifié ; seule la rédaction des explications change de mode. |
| 2 | Heure courante différente entre deux calculs | Elle n'intervient que par les entrées explicites (heure de départ saisie, prévisions reçues). |
| 3 | Prévisions mises à jour entre deux calculs | Les entrées diffèrent, le résultat peut différer ; la date de la prévision utilisée est affichée (REQ-104). |
| 4 | Deux utilisateurs aux profils identiques | Mêmes résultats. |

### Ce qui n'est pas défini

- *24/11/2026* — Liste des références publiques retenues pour chaque règle (R-05, validation à la recette selon `CR-001/§6`).
- *24/11/2026* — Lieu où sont consignées les références et les traces/dates de validation (document de règles, ADR, référentiel). Hypothèse retenue : un document de règles de calcul sous `tdd/docs/` (à créer, `ADR-008` à rédiger), cité par les CASE.
- *24/11/2026* — Tolérance d'égalité pour les résultats non entiers dans les jeux de référence. Hypothèse retenue : égalité stricte avant arrondi d'affichage.

### Critères d'acceptation

- [ ] AC-1 — Deux calculs sur les mêmes entrées et les mêmes paramètres donnent des résultats identiques (`CASE-CALC-33`).
- [ ] AC-2 — Chaque calcul donne le résultat attendu sur les jeux de données de référence (`CASE-CALC-34`).
- [ ] AC-3 — Un changement de paramètre modifie le résultat sans modifier l'application, et seulement pour les calculs qui l'utilisent (`CASE-CALC-35`).
- [ ] AC-4 — Chaque règle du temps, des quantités et du verdict cite sa référence publique et chaque règle du domaine est validée par le client (`R-05`, `R-20`, `REQ-012`) ; *(convention de traçabilité d'équipe validée le 26/11/2026, hors exigences CDC)* sa documentation porte la date de validation par le client (`CASE-CALC-36`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| AC-4 exige une référence publique pour toutes les règles ; R-05 ne l'exige que pour le temps, les quantités et la sécurité. Pour la grille d'équipement, REQ-012 demande seulement une validation à la recette. | Acceptée | Règle, portée, scénarios et AC-4 limités à R-05 ; validation à la recette pour les paliers et la grille. |
| Le scénario « Mêmes entrées » oublie le niveau, alors que la portée l'inclut. | Acceptée | Niveau ajouté. |
| Le paramètre par défaut est une VMA par défaut (`SPEC-CALC-01`). | Acceptée | Scénario « Changement de paramètre » aligné. |
| Décision d'équipe du 26/11/2026 : maintien de la convention de traçabilité datée de validation client dans la documentation de règles (`AC-4`, `ADR-008`) | Acceptée (v5) | Traçabilité documentaire validée ; références publiques `R-05` et création du document sous `tdd/docs/` restent à produire en recette / `ADR-008`. |
