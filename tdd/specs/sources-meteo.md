# Spécifications — Sources externes, météo et fraîcheur

**Domaine :** `METEO`

---

## SPEC-METEO-01 — Catalogue des sources de données

**Exigence :** REQ-102, REQ-113, REQ-024 (partiel : retrait d'un critère de pêche sans source gratuite) (avec contraintes 2, 3 et 4 du CDC §7 ; en appui : R-07, R-08, R-10, R-19, REQ-021)
**Renvois :** hébergement et exécution à coût nul REQ-102 → `SPEC-ARCH-11` (plafonds de quotas externalisés → `SPEC-ARCH-05`) ; critères de pêche REQ-024 et données marines CR-001/Q09 → `SPEC-PECHE-02`, `SPEC-REF-06` ; vigilances officielles R-19 → `SPEC-CALC-06`, `SPEC-METEO-06` ; état des sentiers et saisie manuelle / forçage CDC §1, REQ-021, R-08 → `SPEC-REF-06`, `SPEC-ADMIN-02` ; cotation officielle REQ-032 → `SPEC-REF-01` ; points d'eau REQ-014 → `SPEC-REF-03`, `SPEC-CALC-05`
**Statut :** proposé
**Version :** v1.3 (26/11/2026)

### Règle

> Chaque source de données externe est gratuite et documentée : producteur, données
> fournies, fréquence de mise à jour, quotas, conditions d'utilisation et justification
> de sa fiabilité. Aucune source payante n'est admise, et l'usage prévu reste sous les
> quotas de chaque source.

### Portée

- Couvre la liste des types de données externes nécessaires et la source retenue pour chacun : prévisions météo (pluie, vent, température, ensoleillement), vigilances officielles (R-19), état des sentiers (CR-001/Q36), données marines (houle, marée, vent (sur le spot) ; CR-001/Q09), données astronomiques du solunaire *(décision d'équipe du 26/11/2026 : phases et position de la lune, lever et coucher du soleil par calcul astronomique interne ; REQ-024 ne détaillant pas le solunaire)*.
- Couvre également, en types annexes ou optionnels selon les sources retenues : la source de la cotation officielle des sentiers (`REQ-032`, `REQ-113` ; propriété `SPEC-REF-01`) et, si les points d'eau proviennent d'une source externe, leur source gratuite (`REQ-014`, `REQ-113` ; propriété `SPEC-REF-03` / `SPEC-CALC-05`, sans élargir littéralement `REQ-104`).
- Le solunaire est produit par calcul astronomique interne à partir de règles publiques *(décision d'équipe du 26/11/2026 : 0 € et hors quota)* et figure au catalogue via sa fiche documentant la méthode et sa référence au lieu d'un producteur externe. Le calcul du critère solunaire pour un spot relève de `SPEC-PECHE-02`.
- Couvre la fiche documentaire de chaque source et l'estimation du nombre d'appels comparé aux quotas.
- Chaque source retenue couvre le territoire de La Réunion (contrainte 4 du CDC §7, CR-001/Q05).
- Couvre le cas d'un type de donnée sans source gratuite, en distinguant trois suites selon la nature de la donnée : (a) pour un critère de pêche de `REQ-024` (hors clarté estimée), retrait du calcul et signalement (`SPEC-PECHE-02`), (b) pour l'état des sentiers (CDC §1, CR-001/Q36), saisie manuelle par l'administrateur via le mécanisme unique de forçage `REQ-021` / `R-08` (`SPEC-ADMIN-02`, `SPEC-REF-06`), (c) pour les prévisions météo et vigilances officielles (`R-07`, `REQ-103`), signalement d'indisponibilité sans valeur inventée (`SPEC-METEO-06`).
- Ne couvre pas le choix technique des services ni leur mode d'accès → hors spécification.
- Ne couvre pas l'usage des données dans les calculs → `SPEC-CALC-01`, `SPEC-CALC-03`, `SPEC-CALC-04`, `SPEC-CALC-06`, `SPEC-PECHE-02`.
- Ne couvre pas les données calculées sans source externe (heure de passage, clarté estimée de l'eau) → `SPEC-CALC-01`, `SPEC-PECHE-02`.

### Scénarios nominaux

```gherkin
Scénario : Source documentée
  Étant donné une source de prévisions météo retenue
  Quand on consulte le catalogue des sources
  Alors sa fiche indique le producteur, les données fournies, la fréquence de mise à jour, les quotas, les conditions d'utilisation et la justification de sa fiabilité
  Et son coût est nul

Scénario : Usage sous les quotas
  Étant donné le découpage météo paramétré et la fréquence de mise à jour de chaque source
  Quand on estime le nombre d'appels quotidiens nécessaires
  Alors cette estimation est inférieure au quota de chaque source

Scénario : Critère de pêche sans source gratuite
  Étant donné un critère de pêche de REQ-024 (hors clarté estimée) pour lequel aucune source gratuite n'a été trouvée
  Quand le catalogue est établi
  Alors ce critère est marqué « sans source »
  Et les calculs de recommandation de pêche qui l'utilisent le retirent et signalent ce retrait (REQ-024, SPEC-PECHE-02)
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Seule une source payante fournit une donnée | Source refusée (`REQ-102`, contrainte 2) : si la donnée est un critère de pêche de `REQ-024` (hors clarté), elle est marquée « sans source », retirée du calcul et signalée (`SPEC-PECHE-02`) ; pour l'état des sentiers, saisie manuelle administrateur (`REQ-021`, `R-08` → `SPEC-ADMIN-02`) ; pour les prévisions météo ou vigilances, signalement d'indisponibilité sans valeur inventée (`R-07`, `REQ-103` → `SPEC-METEO-06`) |
| 2 | Quota d'une source atteint en cours de journée | Plus aucun appel jusqu'au renouvellement du quota ; les données concernées suivent `SPEC-METEO-06` |
| 3 | Source qui met à jour ses données toutes les 3 heures | Ses données ne sont pas redemandées avant leur prochaine mise à jour prévue, pour économiser le quota *(choix technique d'équipe en appui de REQ-102 et contrainte 3, supposant la régularité de publication de la source)* |
| 4 | Conditions d'utilisation qui interdisent l'usage prévu (public, mention de source…) | Source refusée, ou mentions exigées affichées dans l'application |
| 5 | Changement des conditions d'une source après sa sélection | La fiche est mise à jour ; si la source devient payante, elle est retirée |
| 6 | Source gratuite ne couvrant pas le territoire de La Réunion | Source non retenue au catalogue (contrainte 4 du CDC §7, `CR-001/Q05`) ; si aucune source gratuite ne couvre La Réunion pour cette donnée, même traitement qu'une absence de source gratuite (`Portée`, `AC-4`) |

### Ce qui n'est pas défini

- *24/11/2026* — Sources retenues pour chaque type de donnée : à choisir par l'équipe et à présenter au client (REQ-113 : revue de la liste avec le client).
- *24/11/2026* — Source automatique de l'état des sentiers : non identifiée ; à défaut, saisie manuelle par l'administrateur via le mécanisme unique de forçage administrateur (CDC §1, CR-001/Q36 ; `REQ-021`, `R-08` → `SPEC-ADMIN-02`, `SPEC-REF-06`).
- *24/11/2026* — Disponibilité d'une source gratuite pour la houle et la marée à La Réunion : à vérifier ; sinon retrait signalé du critère (REQ-024).
- *26/11/2026* — Cadence d'interrogation des sources (cas limite 3, AC-5) : le CDC (`REQ-102`, `REQ-113`, contrainte 3) exige le respect des quotas et la documentation de la fréquence sans imposer la non-réinterrogation avant publication ; hypothèse technique d'équipe supposant la régularité des publications des sources.
- *26/11/2026* — Sources annexes de la cotation officielle des sentiers (`REQ-032`, `REQ-113` → `SPEC-REF-01`) et des points d'eau (`REQ-014`, `REQ-113` → `SPEC-REF-03`, `SPEC-CALC-05`) : à documenter au catalogue si une source externe est retenue (sans élargir littéralement `REQ-104`).
- *26/11/2026* — Granularité géographique (commune, zone côtière, île entière) et échelle de niveaux des vigilances officielles (`R-19`, dont la qualification de vigilance « majeure » utilisée par `SPEC-CALC-06`, qui pose à titre d'hypothèse les vigilances de niveau orange, rouge et alertes cycloniques sur les communes traversées) : à préciser avec le choix de la source retenue au catalogue (`REQ-113`) et son rattachement au découpage (`SPEC-METEO-02`).
- *26/11/2026* — Grandeur fournie pour l'ensoleillement (indice UV, couverture nuageuse ou durée d'ensoleillement, `REQ-012` / `SPEC-CALC-04`) : dépend de la source météo gratuite retenue au catalogue (`REQ-113`).

### Critères d'acceptation

- [ ] AC-1 — Chaque source utilisée couvre le territoire de La Réunion (contrainte 4 du CDC §7) et a une fiche complète dans le catalogue (`CASE-METEO-01`).
- [ ] AC-2 — Aucune source du catalogue n'est payante (`CASE-METEO-02`).
- [ ] AC-3 — L'estimation des appels quotidiens reste sous le quota de chaque source pour le découpage paramétré (`CASE-METEO-03`).
- [ ] AC-4 — En l'absence de source gratuite : un critère de pêche de `REQ-024` (hors clarté estimée) est marqué « sans source », retiré du calcul et ce retrait est signalé (`SPEC-PECHE-02`) ; l'absence de source automatique d'état des sentiers renvoie à la saisie manuelle administrateur (`REQ-021`, `R-08`, `SPEC-ADMIN-02`) ; l'absence de source de prévisions ou vigilances entraîne le signalement d'indisponibilité sans valeur inventée (`R-07`, `REQ-103`, `SPEC-METEO-06`) (`CASE-METEO-04`).
- [ ] AC-5 — *(Choix technique d'équipe en appui de REQ-102 et contrainte 3)* Une donnée n'est pas redemandée avant sa prochaine mise à jour prévue par la source (`CASE-METEO-05`).
- [ ] AC-6 — Les critères vent, houle, marée, solunaire et pluie de `REQ-024` ont chacun une source gratuite cataloguée, une méthode de calcul documentée (solunaire : méthode de calcul astronomique interne documentée au catalogue — décision d'équipe du 26/11/2026) ou la mention « sans source ». La clarté estimée de l'eau, calculée à partir des pluies récentes (R-10), n'a pas de source externe à cataloguer : sa méthode relève de `SPEC-PECHE-02`. Les éventuelles sources externes retenues pour la cotation officielle (`SPEC-REF-01`) et les points d'eau (`SPEC-REF-03`, `SPEC-CALC-05`) figurent également au catalogue (`REQ-113`) (`CASE-METEO-06`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| `C-02`, `M-01`, `M-02`, `M-03`, `M-10`, `V-01`, `V-03` (audit CDC v1.3) | Acceptée (v1.1) | Restriction du retrait `REQ-024` aux critères de pêche et distinction des 3 suites d'absence de source (`AC-4`) ; qualification solunaire et cadence (`AC-5`, `AC-6`) ; ajout `REQ-024`/`contrainte 4`/`R-10`/`R-19`, cotation/points d'eau (`SPEC-REF-01`/`03`, `SPEC-CALC-05`), ancre priorité multi-sources (`SPEC-REF-06`), résolution `SPEC-*-nn`. |
| Points 2 et 3 (audit itération 2) | Acceptée (v1.2) | Vérification couverture La Réunion en `AC-1` et cas limite 6 (contrainte 4) ; ouverture des points ensoleillement (`REQ-012` / `SPEC-CALC-04`) et granularité des vigilances majeures (`R-19` / `SPEC-CALC-06`) dans « Ce qui n'est pas défini ». |
| Décision d'équipe du 26/11/2026 : priorité entre informations d'état externes contradictoires (`SPEC-REF-06` cas limite 6 / `AC-7`) et calcul astronomique interne du solunaire | Acceptée (v1.3) | Points ouverts clos : priorité multi-sources figée (plus récente pour une même source, « fermé » par prudence entre deux sources à jour) ; solunaire figé par calcul astronomique interne (0 € et hors quota, méthode documentée au catalogue). |

---

## SPEC-METEO-02 — Découpage géographique météo

**Exigence :** REQ-108 (avec règle R-03 et contraintes 4 et 7 du CDC §7 ; en appui : R-07, REQ-103, R-10, R-19)
**Renvois :** rattachement indirect des sentiers et spots aux zones REQ-032 (partiel : « les données externes (météo…) sont rattachées aux éléments de ces référentiels »), par la zone de R-03 ← `SPEC-REF-06` ; sentiers et spots eux-mêmes REQ-032 → `SPEC-REF-01`, `SPEC-REF-02` ; critères de sécurité propres à chaque sentier R-06, consignés pour le panel pilote REQ-023 → `SPEC-REF-05` ; prévisions 3 jours des zones et spots REQ-031 → `SPEC-METEO-03` ; pluies récentes R-10 → `SPEC-METEO-05` ; vigilances officielles R-19 et indisponibilité R-07 → `SPEC-METEO-06`, `SPEC-CALC-06` ; mécanisme technique de paramétrage → `SPEC-ARCH-05`
**Statut :** proposé
**Version :** v1.4 (30/11/2026)

### Règle

> La météo est obtenue par zone. Les zones sont des communes, des secteurs d'altitude
> ou des stations météo. Le découpage et ses limites se paramètrent au déploiement,
> sans modifier l'application, pour rester sous les quotas des sources.

### Portée

- Couvre la définition d'une zone météo : identifiant, nom, type (commune, secteur d'altitude, station), emprise géographique, plage d'altitude éventuelle.
- Couvre l'attribution d'une zone à chaque point d'un tracé de sentier, selon sa position et son altitude (et donc à chaque tronçon d'itinéraire), ainsi qu'à chaque spot de pêche selon sa position précise (`REQ-032`) *(décision d'équipe du 26/11/2026 alignée avec `SPEC-REF-06` : `position précise` pour les prévisions `REQ-031` et vigilances `R-19`, distincte du `secteur de pluie` `R-10` pour la clarté de l'eau dans `SPEC-REF-02`)*.
- Couvre le rattachement indirect à ces zones des vigilances officielles (`R-19`, `SPEC-METEO-06`, `SPEC-CALC-06`) et de l'historique interne des pluies récentes (`R-10`, `SPEC-METEO-05`), tel que rattaché par `SPEC-REF-06`.
- Couvre les zones désignées explicitement par les spots (secteur de pluie, `SPEC-REF-02`) et, le cas échéant, par les critères de sécurité du panel pilote (`SPEC-REF-05`) *(hypothèses de modélisation d'équipe hors CDC, voir « Ce qui n'est pas défini »)*.
- Ne couvre pas les sentiers et les spots eux-mêmes → `SPEC-REF-01`, `SPEC-REF-02`.
- Ne couvre pas le mécanisme technique de paramétrage → `SPEC-ARCH-05`.

### Scénarios nominaux

```gherkin
Scénario : Attribution d'une zone selon l'altitude
  Étant donné une commune découpée en deux secteurs d'altitude : en dessous et au-dessus de 1 500 m
  Et un tronçon de sentier situé dans cette commune à 1 800 m
  Quand l'application attribue une zone à ce tronçon
  Alors le tronçon est rattaché à la zone « secteur d'altitude au-dessus de 1 500 m »

Scénario : Modification du découpage au déploiement
  Étant donné un découpage paramétré
  Quand on modifie la limite d'altitude d'un secteur dans le paramétrage
  Et que l'application est redémarrée
  Alors les tronçons sont rattachés selon la nouvelle limite, sans modification de l'application
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Point exactement sur une limite d'altitude | Rattaché à la zone du secteur d'altitude supérieur (limite incluse dans ce secteur) — hypothèse de modélisation retenue par l'équipe |
| 2 | Point qui n'appartient à aucune zone | Météo indisponible pour ce point ; aucune zone voisine n'est utilisée à sa place. Le message suit la nomenclature de `SPEC-METEO-06` (ligne « hors découpage ») : il nomme le sentier et la portion concernée (ou le spot), avec la mention « hors des zones météo couvertes », sans terme générique |
| 3 | Deux zones se chevauchent : un même point (position et altitude) appartient à deux zones | Paramétrage refusé au démarrage, avec le motif. Une commune découpée en secteurs d'altitude n'est pas un chevauchement tant que les plages d'altitude ne se recouvrent pas ; une commune entière et un secteur de cette même commune qui se recouvrent sont refusés |
| 4 | Zone supprimée ou renommée dans le paramétrage alors qu'un spot ou un critère de sécurité la désigne | Paramétrage accepté au démarrage ; chaque référence devenue invalide est signalée à l'équipe, avec la liste des éléments concernés. Les conséquences relèvent des référentiels : clarté de l'eau indisponible pour le spot (`SPEC-REF-02`, cas limite 6), critère du sentier pilote transmis comme non évaluable sans valeur inventée ni présomption de conformité (`SPEC-REF-05`, cas limite 6 ; `R-07`) |
| 5 | Tronçon qui traverse plusieurs zones | Découpé en autant de tronçons que de zones traversées |

### Ce qui n'est pas défini

- *24/11/2026* — Découpage initial (zones et limites) pour le panel pilote et la côte : à proposer par l'équipe selon les sources et leurs quotas (`SPEC-METEO-01`).
- *25/11/2026* — Point exactement sur une limite d'altitude : le CDC (R-03, REQ-108) ne dit rien ; hypothèse de modélisation retenue par l'équipe = secteur supérieur, limite incluse.
- *30/11/2026* — Point exactement sur la frontière 2D entre deux emprises compatibles en altitude : le CDC (R-03, REQ-108) ne dit rien ; précision d'équipe (`ADR-002`) = une frontière 2D partagée sans surface intérieure commune (aire > 0) n'est pas un chevauchement (`AC-3`), et le point est rattaché de façon déterministe (`REQ-107`) à une seule zone (`AC-1`), à savoir le premier identifiant de zone par ordre lexicographique parmi les zones dont l'emprise couvre ce point (frontière incluse).
- *25/11/2026* — Définition du chevauchement (cas limite 3) : recouvrement d'un même point (position et altitude) par deux zones, de types identiques ou différents (R-03, REQ-108) ; déduction de AC-1, le CDC ne la formule pas. Le refus bloquant au démarrage en cas de chevauchement (cas limite 3, AC-3) est une précision technique d'équipe (cohérente avec `SPEC-ARCH-05` AC-2), `REQ-108` et `R-03` n'imposant pas les modalités de contrôle au démarrage.
- *25/11/2026* — Zone désignée par un spot ou un critère puis retirée du découpage (cas limite 4) : le CDC ne dit rien. Décision de l'équipe du 25/11/2026 = le paramétrage n'est pas bloqué ; la référence invalide rend la donnée non évaluable dans le référentiel concerné (`SPEC-REF-02`, `SPEC-REF-05`). Un contrôle bloquant au paramétrage a été écarté. Mode de signalement à l'équipe : non défini.
- *26/11/2026* — Désignation explicite d'une zone météo par les spots (secteur de pluie ↔ zone météo, `SPEC-REF-02`) et optionnellement par les critères de sécurité du panel pilote (`SPEC-REF-05`) : hypothèses de modélisation d'équipe hors CDC (pour un critère de sécurité, la zone est par défaut celle traversée par le tronçon selon `R-03`).
- *26/11/2026* — Rattachement géographique d'un spot de pêche pour les prévisions `REQ-031` (`SPEC-METEO-03`) et les vigilances `R-19` vs clarté de l'eau `R-10` : décision d'équipe alignée avec `SPEC-REF-06` = rattachement du spot à sa zone météo par sa `position précise` (`REQ-032`) dans le découpage `REQ-108` pour les prévisions et vigilances, indépendamment du `secteur de pluie` facultatif (`R-10`, `SPEC-REF-02` cas limite 3 où son absence ne rend indisponible que la clarté de l'eau). À confirmer à la recette.
- *24/11/2026* — Choix du type de zone selon la partie de l'île (commune, secteur d'altitude ou station) : décidé par zone dans le paramétrage ; règle de choix à documenter.

### Critères d'acceptation

- [ ] AC-1 — Chaque point d'un tracé (selon sa position et son altitude) et chaque spot de pêche (selon sa position précise, *décision d'équipe du 26/11/2026 alignée sur `SPEC-REF-06` pour les prévisions `REQ-031` et vigilances `R-19`*) est rattaché à au plus une zone (`CASE-METEO-07`).
- [ ] AC-2 — Modifier le découpage dans le paramétrage change le rattachement sans modifier l'application (`CASE-METEO-08`).
- [ ] AC-3 — *(Avec précision technique d'équipe sur le refus bloquant au démarrage, cohérente avec `SPEC-ARCH-05` AC-2)* Un paramétrage dont deux zones se chevauchent est refusé au démarrage (`CASE-METEO-09`).
- [ ] AC-4 — Un point (de sentier ou un spot) sans zone n'emprunte jamais la météo d'une zone voisine (`CASE-METEO-10`).
- [ ] AC-5 — *(Décision d'équipe du 25/11/2026 hors CDC, cohérente avec `SPEC-ARCH-05` AC-3)* Une zone retirée du découpage alors qu'un spot ou un critère la désigne ne bloque pas le démarrage ; la référence invalide est signalée à l'équipe (`CASE-METEO-33`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| `C-01`, `M-04`, `M-05`, `M-10` (audit CDC v1.3) | Acceptée (v1.1) | Réconciliation du cas limite 4 avec `SPEC-REF-05` / `R-07` (non évaluable, pas de désactivation automatique) ; ajout `(ou le spot)` au cas limite 2 et `AC-4` ; traçabilité `contraintes 4 et 7`, `R-07`, `REQ-103`, `R-10`, `R-19`, couverture vigilances/pluies récentes et qualification des hypothèses d'équipe (`AC-5`, désignations explicites) ; résolution `SPEC-ARCH-05`. |
| Points 1, 5 et `V-02` (audit itération 2) | Acceptée (v1.2) | Ajout renvoi `SPEC-METEO-03`, couverture des spots par `position précise` (`REQ-032`) en `Portée`/`AC-1` et hypothèse duale (`REQ-031`/`R-19` vs `R-10`) à réconcilier avec `SPEC-REF-06` ; qualification du refus bloquant en `AC-3` et « Ce qui n'est pas défini » (`SPEC-ARCH-05` AC-2). |
| Décision d'équipe du 26/11/2026 : confirmation de l'hypothèse duale et réconciliation avec `SPEC-REF-06` | Acceptée (v1.3) | `position précise` du spot utilisée pour les prévisions `REQ-031` et vigilances `R-19` ; `secteur de pluie` (`SPEC-REF-02`) conservé pour la clarté de l'eau `R-10` ; aligné avec `SPEC-REF-06` (`v1.5`). |
| Décision d'équipe du 30/11/2026 : point exactement sur une frontière 2D (`ADR-002`) | Acceptée (v1.4) | Frontière 2D partagée non assimilée à un chevauchement (`AC-3`, aire intérieure commune > 0) et rattachement déterministe (`REQ-107`, `AC-1`) au premier identifiant de zone par ordre lexicographique (frontière incluse). |

---

## SPEC-METEO-03 — Prévisions sur 3 jours

**Exigence :** REQ-031 (avec règle R-18 ; en appui : R-07, REQ-103, REQ-104)
**Renvois :** rattachement zones ↔ points de tracé / spots → `SPEC-METEO-02` ; recherche et recommandation bornées au jour même R-18 → `SPEC-TRAIL-01`, `SPEC-TRAIL-04`, `SPEC-PECHE-01` ; zones d'un itinéraire REQ-031 → `SPEC-TRAIL-02`, `SPEC-TRAIL-07` ; spot de pêche REQ-031 → `SPEC-PECHE-03` ; date de mise à jour et indisponibilité des prévisions REQ-103, REQ-104, R-07 → `SPEC-METEO-06`
**Statut :** proposé
**Version :** v1.2 (26/11/2026)

### Règle

> L'application affiche les prévisions météo du jour même, du lendemain et du
> surlendemain, heure par heure et par jour, pour les zones d'un itinéraire ou pour
> le spot de pêche consulté. La recherche et la recommandation restent limitées au jour même.

### Portée

- Couvre les données prévues affichées : pluie, vent, température, ensoleillement, et pour un spot les données marines disponibles (extension de l'équipe, voir « Ce qui n'est pas défini »).
- Couvre les deux vues : heure par heure et synthèse par jour.
- Ne couvre pas la recherche ou la recommandation pour un autre jour → hors périmètre (R-18).
- Ne couvre pas l'affichage de l'historique météo → hors périmètre (CR-001/Q13).
- Ne couvre pas la météo à l'heure de passage sur un itinéraire → `SPEC-METEO-04`.

### Scénarios nominaux

```gherkin
Scénario : Prévisions d'un spot
  Étant donné un spot de pêche rattaché à une zone météo
  Quand l'utilisateur consulte ses prévisions
  Alors il voit les prévisions heure par heure et la synthèse par jour pour aujourd'hui, demain et après-demain
  Et chaque prévision indique sa date de mise à jour

Scénario : Prévisions d'un itinéraire
  Étant donné un itinéraire qui traverse trois zones météo
  Quand l'utilisateur consulte les prévisions
  Alors il voit les prévisions des trois zones, sur les 3 jours, heure par heure et par jour, avec leur date de mise à jour (REQ-031, REQ-104)
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | La source ne couvre pas tout le surlendemain | Les heures non couvertes sont affichées comme indisponibles, sans extrapolation (`R-07`) ; la synthèse du jour concerné est indiquée comme partielle ou incomplète, sans valeur inventée |
| 2 | Consultation tard le soir | Les heures passées du jour même ne sont plus affichées comme prévisions — hypothèse, voir « Ce qui n'est pas défini » |
| 3 | Donnée marine sans source gratuite | Affichée comme non disponible, avec le motif (`SPEC-METEO-01`) |
| 4 | Changement de jour pendant la consultation | Au rechargement, « aujourd'hui » désigne le nouveau jour |

### Ce qui n'est pas défini

- *24/11/2026* — Contenu exact de la synthèse par jour (minimum, maximum, cumul de pluie…) : à proposer par l'équipe.
- *24/11/2026* — Fuseau horaire : hypothèse retenue = heure de La Réunion pour tous les affichages et calculs.
- *25/11/2026* — Données marines dans les prévisions d'un spot : REQ-031 ne parle que de « prévisions météo ». Leur affichage sur 3 jours est une extension de l'équipe, justifiée par leur usage dans la recommandation (REQ-024) ; il dépend de leur disponibilité gratuite (`SPEC-METEO-01`). À valider à la recette.
- *25/11/2026* — Heures passées du jour même (cas limite 2) : REQ-031 et R-18 ne prescrivent pas de retirer les créneaux écoulés de la vue des prévisions. Hypothèse de l'équipe = ils ne sont plus affichés comme prévisions. À valider à la recette.
- *26/11/2026* — Grandeur retenue pour l'ensoleillement affiché (`REQ-031`, en lien avec `REQ-012` / `SPEC-CALC-04`) : dépend de la source gratuite cataloguée dans `SPEC-METEO-01` (`REQ-113`).

### Critères d'acceptation

- [ ] AC-1 — Les prévisions couvrent le jour même, le lendemain et le surlendemain, heure par heure et par jour (`CASE-METEO-11`).
- [ ] AC-2 — Les prévisions sont disponibles pour chaque zone d'un itinéraire et pour un spot (`CASE-METEO-12`).
- [ ] AC-3 — Une heure non couverte par la source est indiquée comme indisponible sans extrapolation (`R-07`), et la synthèse journalière correspondante est marquée comme partielle ou incomplète (`CASE-METEO-13`).
- [ ] AC-4 — *(Hypothèse d'équipe hors CDC, à valider à la recette)* Les heures passées du jour même ne sont plus affichées comme prévisions dans la vue horaire ; les créneaux écoulés d'un tronçon d'itinéraire relèvent de `SPEC-METEO-04` (AC-4) (`CASE-METEO-14`).
- [ ] AC-5 — Après un changement de jour, « aujourd'hui » désigne le nouveau jour au rechargement (`CASE-METEO-15`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| `M-06`, `M-10` (audit CDC v1.3) | Acceptée (v1.1) | Complément scénario itinéraire (`REQ-031`, `REQ-104`), synthèse partielle au cas limite 1 (`R-07`), qualification `AC-4`, ajout `R-07`/`REQ-103`/`REQ-104` en en-tête et résolution `SPEC-*-nn`. |
| Points 3, 4 et `V-01` (audit itération 2) | Acceptée (v1.2) | Ajout renvoi `SPEC-METEO-02`, rappel de la grandeur d'ensoleillement depuis `SPEC-METEO-01`, et alignement de `AC-3` sur le cas limite 1 (synthèse partielle sans extrapolation). |

---

## SPEC-METEO-04 — Météo à l'heure de passage

**Exigence :** REQ-007, REQ-002 (partiel : affichage séparé de la météo de chaque passage en aller-retour) (avec règles R-03, R-18 ; en appui : R-07, REQ-103, REQ-104 et contrainte 7 du CDC §7)
**Renvois :** saisie aller-retour et distinction des deux passages REQ-002 → `SPEC-TRAIL-01` ; construction des tronçons d'itinéraire → `SPEC-TRAIL-02`, `SPEC-TRAIL-07` ; calcul de l'heure de passage REQ-005 → `SPEC-CALC-01` ; verdict exploitant la météo REQ-029 → `SPEC-CALC-06` ; recherche bornée au jour même R-18 → `SPEC-TRAIL-01`, `SPEC-TRAIL-04` ; non-adaptation pendant la sortie R-04 → hors périmètre (CDC §6) ; fraîcheur et indisponibilité R-07, REQ-103, REQ-104 → `SPEC-METEO-06`
**Statut :** proposé
**Version :** v1.1 (26/11/2026)

### Règle

> La météo d'un tronçon est celle prévue, pour la zone qu'il traverse, à l'heure
> estimée de passage sur ce tronçon. En aller-retour, chaque passage a sa propre météo.

### Portée

- Couvre la sélection de la prévision horaire de la zone à l'heure estimée de passage.
- Couvre l'aller-retour : un tronçon emprunté deux fois a deux heures de passage et deux météos.
- Ne couvre pas le calcul de l'heure de passage → `SPEC-CALC-01`.
- Ne couvre pas le verdict qui exploite cette météo → `SPEC-CALC-06`.
- Ne couvre pas l'adaptation pendant la sortie → hors périmètre (R-04).

### Scénarios nominaux

```gherkin
Scénario : Météo d'un tronçon à l'heure de passage
  Étant donné un départ à 6 h
  Et un tronçon dans la zone « Cirque de Mafate » avec un passage estimé à 9 h 20
  Quand la météo de l'itinéraire est établie
  Alors ce tronçon affiche la prévision de la zone « Cirque de Mafate » pour le créneau de 9 h
  Et la date de mise à jour de cette prévision est indiquée (REQ-104, SPEC-METEO-06)

Scénario : Aller-retour
  Étant donné un aller-retour qui passe sur le même tronçon à 8 h puis à 14 h
  Quand la météo de l'itinéraire est établie
  Alors le tronçon affiche séparément la prévision de 8 h et celle de 14 h
  Et chaque prévision indique sa date de mise à jour (REQ-104, SPEC-METEO-06)
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Heure de passage entre deux créneaux horaires | Prévision du créneau qui contient l'heure de passage (créneau commencé) — hypothèse de modélisation retenue |
| 2 | Heure de passage après minuit (sortie qui finit tard) | Prévision du lendemain utilisée pour ce tronçon ; la recherche reste celle du jour même (R-18) ; si la source ne couvre pas l'heure de passage après minuit : cas limite 3 |
| 3 | Heure de passage hors de la période couverte par la source | Météo indisponible pour ce tronçon, signalée (`SPEC-METEO-06`) |
| 4 | Heure de départ déjà passée *(en l'absence de blocage amont — point à coordonner avec `SPEC-TRAIL-01` cas limite 3 — ou lors de la reconsultation ultérieure dans la journée d'un itinéraire déjà préparé)* | Calcul fait sur l'heure saisie ; les créneaux passés utilisent les dernières prévisions reçues sous réserve des règles d'horodatage (`REQ-104`), de fraîcheur et d'indisponibilité sans extrapolation de `SPEC-METEO-06` (si absentes ou périmées, signalées indisponibles sans valeur inventée — `R-07`, `REQ-103`) : valeur de la dernière prévision reçue (jamais une observation), rattachée à un tronçon d'itinéraire et non à une vue horaire *(décision de l'équipe du 25/11/2026 hors CDC)*. Ce n'est pas un historique météo affiché (`CDC §6 Hors périmètre`, `CR-001/Q13`) |
| 5 | Tronçon sans zone | Météo indisponible pour ce tronçon (`SPEC-METEO-02`) ; message selon la nomenclature de `SPEC-METEO-06` (ligne « hors découpage ») |
| 6 | Traversée d'une même zone sur plusieurs créneaux horaires (par exemple de 9 h 20 à 12 h 10 dans « Cirque de Mafate ») | Coupée en tronçons par créneau : prévisions de 9 h, 10 h, 11 h et 12 h de la zone, chacune sur la portion parcourue pendant ce créneau (R-03, REQ-007) — hypothèse de découpage, voir « Ce qui n'est pas défini » |

### Ce qui n'est pas défini

- *25/11/2026* — Créneau retenu entre deux créneaux horaires (créneau commencé) : hypothèse de modélisation, non définie par R-03 / REQ-007.
- *25/11/2026* — Départ déjà passé (cas limite 4) : le CDC ne dit rien. Tension inter-spécifications à coordonner avec `SPEC-TRAIL-01` (cas limite 3, qui refuse une heure de départ modifiée déjà passée) : le cas limite 4 ne s'applique qu'en l'absence de blocage amont ou lors de la reconsultation ultérieure dans la journée d'un itinéraire déjà préparé. Décision de l'équipe du 25/11/2026 = dernière prévision reçue (sous réserve d'être présente et non périmée selon `SPEC-METEO-06`, sinon signalée indisponible — `R-07`, `REQ-103`) conservée pour les créneaux écoulés, rattachée au tronçon, jamais une observation ; elle n'est pas présentée dans la vue horaire de `SPEC-METEO-03` (cas limite 2), ce qui préserve l'interdiction d'afficher un historique (`CDC §6 Hors périmètre`, `CR-001/Q13`). Usage dans les calculs : `SPEC-CALC-06`.
- *25/11/2026* — Itinéraires en boucle ou passages multiples hors aller-retour : non prévus par le CDC (REQ-002) ; R-03 s'applique par tronçon et par heure de passage.
- *25/11/2026* — Pas de découpage des tronçons pour la météo : R-03 et REQ-007 demandent la prévision « heure par heure » à l'heure estimée de passage. Hypothèse retenue = un tronçon est coupé à chaque changement de zone et à chaque changement de créneau horaire ; chaque tronçon porte la prévision de sa zone pour le créneau où il est parcouru (cas limite 6). Une traversée de 3 heures dans une même zone donne donc au moins 3 tronçons et 3 prévisions. Position des coupures selon l'allure : `SPEC-CALC-01`.

### Critères d'acceptation

- [ ] AC-1 — Chaque tronçon affiche la prévision de sa zone au créneau de son heure de passage (`CASE-METEO-16`).
- [ ] AC-2 — En aller-retour, chaque passage a sa propre prévision (`CASE-METEO-17`).
- [ ] AC-3 — Un passage hors période couverte est signalé comme indisponible (`CASE-METEO-18`).
- [ ] AC-4 — *(Décision de l'équipe du 25/11/2026 hors CDC, en l'absence de blocage amont ou en reconsultation)* Pour un départ déjà passé, les tronçons des créneaux écoulés portent la dernière prévision reçue à jour avec sa date (`REQ-104`, `SPEC-METEO-06`), jamais une observation (et sont signalés indisponibles si la donnée est absente ou périmée, `R-07`, `REQ-103`), et cette prévision n'apparaît pas dans la vue horaire (`CASE-METEO-32`).
- [ ] AC-5 — *(Hypothèse de modélisation d'équipe)* Une traversée d'une même zone sur plusieurs créneaux horaires affiche une prévision par créneau parcouru (`CASE-METEO-34`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| `C-03`, `C-04`, `M-05`, `M-07`, `M-10` (audit CDC v1.3) | Acceptée (v1.1) | Ajout `REQ-002` partiel en exigence et correction renvoi aller-retour → `SPEC-TRAIL-01` ; coordination `SPEC-TRAIL-01` cas limite 3, rattachement fraîcheur/`R-07` et remplacement `REQ-029` → `CDC §6 Hors périmètre, CR-001/Q13` (cas limite 4 et « Ce qui n'est pas défini ») ; retrait `(J+2)` trompeur, rappel `REQ-104`, qualification `AC-4`/`AC-5`, suppression méta-note et résolution `SPEC-*-nn`. |

---

## SPEC-METEO-05 — Historique interne des pluies récentes

**Exigence :** R-10 (arbitrage CR-001/§5.1 : historique constitué en interne ; avec R-07, REQ-103, CDC §6 non-affichage de l'historique ; en appui de REQ-024 et REQ-029)
**Renvois :** cumul consommé par l'estimation de la clarté de l'eau REQ-024 → `SPEC-PECHE-02` ; mention de pluie récente dans le verdict REQ-029 → `SPEC-CALC-06` ; critères de sécurité du panel pilote R-06 → `SPEC-REF-05`, `SPEC-CALC-06` ; paramétrage externalisé de la fenêtre et de la durée de conservation → `SPEC-ARCH-05` ; découpage zonal → `SPEC-METEO-02`, `SPEC-REF-02`, `SPEC-REF-06` ; non-affichage de l'historique météo → hors périmètre (CDC §6, CR-001/Q13)
**Statut :** proposé
**Version :** v1.1 (26/11/2026)

### Règle

> L'application constitue un historique interne des pluies en conservant, zone par
> zone, les données reçues des sources météo. Elle en tire des cumuls de pluie par
> zone et par période. Cet historique n'est jamais affiché à l'utilisateur.

### Portée

- Couvre la conservation des pluies reçues, par zone et par heure.
- Couvre la conservation et le cumul par zone du découpage météo (`SPEC-METEO-02`) ; l'assimilation des « bassins versants côtiers » (`R-10`) à des zones de ce découpage est une hypothèse de modélisation d'équipe (voir « Ce qui n'est pas défini », alignée sur `SPEC-REF-02`).
- Couvre le calcul d'un cumul de pluie sur une période donnée, pour une zone, et son caractère disponible ou non.
- Couvre les trous dans l'historique.
- Ne couvre pas l'interprétation du cumul, qui reste dans les domaines qui l'utilisent :
  - déclenchement des critères des sentiers pilotes (R-06) → `SPEC-REF-05` pour leur contenu, `SPEC-CALC-06` pour leur évaluation ;
  - verdict et mention d'une pluie récente parmi les critères qui posent problème (REQ-029) → `SPEC-CALC-06` ;
  - estimation de la clarté de l'eau (REQ-024, R-10) → `SPEC-PECHE-02`.
- Ne couvre pas l'affichage de l'historique → hors périmètre (CR-001/Q13).

### Scénarios nominaux

```gherkin
Scénario : Cumul de pluie sur 24 heures
  Étant donné l'historique d'une zone complet sur les dernières 24 heures
  Et 12 mm de pluie répartis sur ces 24 heures
  Quand on demande le cumul sur 24 heures pour cette zone
  Alors le cumul vaut 12 mm
  Et la période couverte est retournée au domaine appelant (sans affichage d'historique à l'utilisateur)

Scénario : Constitution de l'historique
  Étant donné des données de pluie reçues pour une zone à 10 h
  Quand ces données sont reçues
  Alors elles sont conservées dans l'historique de cette zone pour ce créneau
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Trou d'une ou plusieurs heures dans la période demandée | Cumul déclaré indisponible, sans estimation ; le domaine utilisateur en tire la conséquence (par exemple clarté affichée comme indisponible, R-10) |
| 2 | Première mise en service : historique plus court que la période demandée | Cumul indisponible jusqu'à ce que l'historique couvre la période |
| 3 | Même créneau reçu plusieurs fois | Seule la donnée la plus récente est conservée |
| 4 | Données plus anciennes que la durée de conservation paramétrée | Supprimées de l'historique |
| 5 | Zone retirée du découpage | Son historique n'est plus alimenté ni utilisé |

### Ce qui n'est pas défini

- *24/11/2026* — Nature des pluies conservées (pluie observée si une source gratuite la fournit, sinon dernière prévision reçue pour l'heure écoulée) : à décider avec le catalogue des sources (`SPEC-METEO-01`).
- *24/11/2026* — Période des « pluies récentes » et durée de conservation de l'historique : à fixer avec les critères du panel pilote (REQ-023, validation à la recette) et l'estimation de la clarté (R-10). Ces paramètres techniques internes sont externalisés via `SPEC-ARCH-05`, hors liste fermée de `REQ-115`.
- *26/11/2026* — Correspondance « bassin versant côtier » (`R-10`) ↔ zone du découpage météo (`SPEC-METEO-02`) : `R-10` ne relie pas explicitement les bassins versants côtiers au découpage de `REQ-108` ; hypothèse de modélisation d'équipe alignée sur `SPEC-REF-02` et `SPEC-REF-06`.

### Critères d'acceptation

- [ ] AC-1 — Les pluies reçues sont conservées par zone et par heure (`CASE-METEO-19`).
- [ ] AC-2 — Le cumul sur une période complète est exact (`CASE-METEO-20`).
- [ ] AC-3 — Un trou dans la période rend le cumul indisponible, sans estimation (`CASE-METEO-21`).
- [ ] AC-4 — L'historique n'est affiché sur aucun écran (`CASE-METEO-22`).
- [ ] AC-5 — Avant que l'historique couvre la période demandée (mise en service), le cumul est indisponible ; un créneau reçu plusieurs fois ne conserve que la donnée la plus récente (`CASE-METEO-23`).
- [ ] AC-6 — Les données plus anciennes que la durée de conservation sont supprimées de l'historique (`CASE-METEO-24`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| `M-08`, `M-10` (audit CDC v1.3) | Acceptée (v1.1) | Traçabilité `R-07`/`REQ-103`/`CDC §6`/`REQ-024`/`REQ-029` et `SPEC-ARCH-05` ; levée d'ambiguïté UI au scénario 1 ; mention de l'hypothèse « bassins versants côtiers » ; résolution `SPEC-*-nn`. |

---

## SPEC-METEO-06 — Fraîcheur et indisponibilité des données

**Exigence :** REQ-103, REQ-104, REQ-115 (partiel : consommation de l'âge maximal paramétré ; paramétrage technique → `SPEC-ARCH-05`) (avec règle R-07 ; en appui : R-08, R-10, R-19, REQ-014, REQ-021 ; vigilances officielles de R-19 et points d'eau de REQ-014 par extension d'équipe, REQ-104 ne les citant pas)
**Renvois :** paramétrage de l'âge maximal REQ-115 → `SPEC-ARCH-05` ; écran général d'absence de connexion REQ-109 → `SPEC-ARCH-06` ; vigilance officielle majeure R-19 → `SPEC-CALC-06` ; forçage administrateur R-08, REQ-021 → `SPEC-ADMIN-02`, `SPEC-REF-06`, `SPEC-TRAIL-05` ; points d'eau REQ-014 → `SPEC-REF-03`, `SPEC-CALC-05` ; exploitation de l'indisponibilité dans les calculs, le routage et le comparateur → `SPEC-CALC-03` à `SPEC-CALC-06`, `SPEC-PECHE-02`, `SPEC-COMP-01`, `SPEC-COMP-02`, `SPEC-TRAIL-05`, `SPEC-TRAIL-07` (effets routage REQ-103) ; affichage des dates de mise à jour REQ-104 → `SPEC-PECHE-01`, `SPEC-PECHE-03`
**Statut :** proposé
**Version :** v1.3 (26/11/2026)

### Règle

> Chaque information externe affichée indique sa date de mise à jour. Si une source
> est indisponible, ou si sa donnée dépasse l'âge maximal paramétré pour son type,
> l'application l'indique clairement pour le secteur concerné et n'invente aucune
> valeur de remplacement.

Le **secteur** de R-07 désigne l'élément auquel la donnée manquante est rattachée, et le message le nomme *(précision d'équipe en appui de R-07 ; libellés exacts à confirmer à la recette selon « Ce qui n'est pas défini »)* :

| Type de donnée | Secteur indiqué à l'utilisateur |
|---|---|
| Prévisions météo, vigilances | La zone météo, par son nom, et les tronçons ou le spot qui en dépendent |
| Météo d'un point hors découpage (aucune zone, `SPEC-METEO-02`) | Le sentier et la portion concernée (ou le spot), avec la mention « hors des zones météo couvertes » *(libellé exact à confirmer à la recette)* : il n'y a pas de nom de zone à afficher |
| Données marines | Le spot de pêche |
| État d'un sentier | Le sentier |
| Points d'eau (si source externe, `SPEC-REF-03`, `SPEC-CALC-05`) | Le sentier ou parcours concerné (aucun point d'eau affiché, avec avertissement `R-09` ; `SPEC-CALC-05`) |

Les pluies récentes forment un cumul interne non affiché (`SPEC-METEO-05`) : leur indisponibilité se répercute sur l'estimation de la clarté (« clarté indisponible », R-10, secteur : le spot) ou sur l'évaluabilité des critères de sécurité (secteur : le sentier), sans message d'historique dédié.

Tout message d'indisponibilité affiché à l'utilisateur reprend cette nomenclature *(précision d'équipe en appui de R-07 ; libellés exacts à confirmer à la recette)*. Les termes génériques comme « ce secteur » ou « cette zone » non nommée sont proscrits.

### Portée

- Couvre l'horodatage de chaque information externe : météo, données marines, état des sentiers (REQ-104) et, par extension de l'équipe, vigilances officielles (`R-19`) et points d'eau si issus d'une source externe (`REQ-014`, `SPEC-REF-03`, `SPEC-CALC-05` ; voir « Ce qui n'est pas défini »).
- Couvre l'âge maximal paramétrable par type de donnée.
- Couvre le message d'indisponibilité par secteur, selon le tableau ci-dessus, et l'absence d'extrapolation.
- Couvre l'indisponibilité d'une source externe alors que l'utilisateur est connecté (R-07, REQ-103).
- Ne couvre pas l'effet d'une donnée indisponible sur le verdict, le routage ou la recommandation → `SPEC-CALC-03` à `SPEC-CALC-06`, `SPEC-PECHE-02`, `SPEC-COMP-01`, `SPEC-COMP-02`, `SPEC-TRAIL-05`, `SPEC-TRAIL-07` (ni l'affichage UI de la date `REQ-104` côté spots → `SPEC-PECHE-01`, `SPEC-PECHE-03`).
- Ne couvre pas l'absence de connexion internet de l'utilisateur (mode avion, zone sans réseau) : écran d'indisponibilité général qui invite à se reconnecter (REQ-109) → `SPEC-ARCH-06`.

### Scénarios nominaux

```gherkin
Scénario : Donnée à jour
  Étant donné un âge maximal de 6 heures pour les prévisions météo
  Et une prévision mise à jour il y a 2 heures pour une zone
  Quand elle est affichée
  Alors elle s'affiche avec sa date de mise à jour

Scénario : Donnée périmée
  Étant donné un âge maximal de 6 heures pour les prévisions météo
  Et une dernière prévision reçue il y a 9 heures pour une zone
  Quand la météo de cette zone est demandée
  Alors un message indique que les prévisions ne sont pas disponibles pour cette zone, nommée
  Et la date de la dernière mise à jour est indiquée (si une donnée antérieure a été reçue, R-07)
  Et aucune valeur n'est présentée comme prévision courante

Scénario : Source indisponible
  Étant donné la source de données marines indisponible
  Quand l'utilisateur consulte un spot de pêche
  Alors un message indique que les données marines ne sont pas disponibles pour ce spot
  Et si une donnée antérieure a déjà été reçue, sa date de dernière mise à jour est indiquée ; sinon aucune date n'est inventée (R-07)
  Et les autres données disponibles du spot restent affichées
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Donnée exactement à l'âge maximal | Encore à jour (limite incluse) — hypothèse, voir « Ce qui n'est pas défini » |
| 2 | Une seule zone d'un itinéraire est périmée | Message pour cette zone seulement ; les autres zones restent affichées |
| 3 | Valeur manquante pour une heure dans une donnée à jour | Indiquée comme manquante pour cette heure, sans interpolation |
| 4 | Âge maximal modifié dans le paramétrage | Appliqué aux affichages suivants, sans modifier l'application |
| 5 | Source des vigilances officielles indisponible | Message explicite ; l'absence de vigilance n'est jamais présentée comme confirmée |
| 6 | Source qui ne fournit pas de date de mise à jour | La date de réception par l'application est affichée, et précisée comme telle — hypothèse de repli équipe (REQ-104, REQ-113) |
| 7 | L'utilisateur n'a pas de connexion internet | Pas de message par secteur : l'écran général d'absence de connexion s'affiche (REQ-109, `SPEC-ARCH-06`) |
| 8 | L'utilisateur est connecté mais une source externe ne répond pas | Message par secteur selon la règle ; jamais l'écran d'absence de connexion |
| 9 | État d'un sentier avec forçage administrateur actif alors que la source automatique est indisponible ou périmée | Le forçage administrateur prime et remplace l'information automatique avec sa date (`R-08`, `SPEC-ADMIN-02`, `SPEC-REF-06` cas limite 8, `SPEC-TRAIL-05`) ; sans forçage actif et sans fermeture connue ni règle déclenchée (y compris si le dernier état reçu avant péremption était « fermé »), aucune désactivation n'est maintenue et l'état affiché bascule sur `« inconnu — source indisponible »` avec la date de la dernière information connue si elle existe et l'invitation à vérifier l'état avant de partir (`R-07`, `REQ-103`, `REQ-104`, `SPEC-REF-06` cas limite 3, `SPEC-TRAIL-05` cas limite 3 — décision d'équipe du 26/11/2026) |
| 10 | Source indisponible sans aucune donnée reçue antérieurement | Message d'indisponibilité affiché pour le secteur concerné sans date de mise à jour inventée (`R-07`, `SPEC-REF-06` cas limite 2) |

### Ce qui n'est pas défini

- *24/11/2026* — Âge maximal de chaque type de donnée (paramétrable, REQ-115) : valeurs à proposer par l'équipe selon la fréquence de mise à jour des sources retenues.
- *25/11/2026* — Date de réception affichée faute de date de mise à jour fournie par la source : hypothèse de repli équipe, sous réserve de la revue des métadonnées des sources (REQ-113).
- *25/11/2026* — Horodatage et âge maximal appliqués aussi aux vigilances (`R-19`) et aux points d'eau si issus d'une source externe (`REQ-014`, `SPEC-REF-03`, `SPEC-CALC-05`) : extensions d'équipe (`R-07`) ; `REQ-104` ne cite littéralement que météo, données marines et état des sentiers.
- *25/11/2026* — Âge maximal unique par type de donnée, quel que soit l'horizon de prévision (jour, lendemain, surlendemain) : suit R-07 et REQ-115, qui ne distinguent pas par horizon.
- *24/11/2026* — Libellés exacts des messages d'indisponibilité (y compris nomenclature de secteurs) : à proposer par l'équipe et à confirmer à la recette.
- *25/11/2026* — Donnée exactement à l'âge maximal (cas limite 1) : R-07 parle de « l'âge au-delà duquel une donnée n'est plus à jour » ; la limite incluse dans la validité est une déduction de l'équipe. À valider à la recette.

### Critères d'acceptation

- [ ] AC-1 — Chaque information externe affichée porte sa date de mise à jour ; en cas d'indisponibilité ou de péremption, aucune date n'est inventée si aucune donnée antérieure n'a été reçue (`R-07`, `CASE-METEO-25`).
- [ ] AC-2 — Au-delà de l'âge maximal, la donnée n'est plus présentée comme courante et un message s'affiche pour la zone, le spot ou le sentier concerné (`CASE-METEO-26`).
- [ ] AC-3 — En coupant chaque source, un message explicite s'affiche et aucune valeur n'est inventée (`CASE-METEO-27`).
- [ ] AC-4 — L'indisponibilité d'une zone ou d'une source n'empêche pas l'affichage des autres (`CASE-METEO-28`).
- [ ] AC-5 — Modifier l'âge maximal dans le paramétrage change le comportement sans modifier l'application (`CASE-METEO-29`).
- [ ] AC-6 — *(Précision d'équipe en appui de R-07 ; libellés exacts à confirmer à la recette)* Chaque message d'indisponibilité nomme la zone, le spot, le sentier (ou le parcours/point d'eau concerné) selon la nomenclature, y compris pour un point hors découpage, sans terme générique (`CASE-METEO-30`).
- [ ] AC-7 — Une source externe en panne et une absence de connexion de l'utilisateur produisent deux affichages distincts (`CASE-METEO-31`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| `M-09`, `M-10`, `V-02` (audit CDC v1.3) | Acceptée (v1.1) | Qualification de la nomenclature et alignement recette (`AC-6`), ajout cas limites 9–10 (forçage `R-08` prioritaire, point ouvert partagé `SPEC-REF-06`/`SPEC-TRAIL-05`, absence de date antérieure `R-07`), ajout secteur « points d'eau » (`SPEC-REF-03`, `SPEC-CALC-05`), ajout `REQ-115` partiel en en-tête et résolution `SPEC-*-nn`. |
| Point 6 (audit itération 2) | Acceptée (v1.2) | Resserrement des renvois `CALC` à `SPEC-CALC-03`–`SPEC-CALC-06`, ajout `SPEC-TRAIL-07` (`REQ-103`) et distinction entre `SPEC-PECHE-02` (indisponibilité métier) et `SPEC-PECHE-01`/`SPEC-PECHE-03` (affichage `REQ-104`). |
| Décision d'équipe du 26/11/2026 : synchronisation avec `SPEC-REF-06` et `SPEC-TRAIL-05` sur le libellé `« inconnu — source indisponible »` et la fermeture périmée | Acceptée (v1.3) | Point ouvert clos : sans forçage actif ni règle déclenchée, un dernier état « fermé » devenu périmé bascule sur `« inconnu — source indisponible »` sans désactivation maintenue, avec date antérieure si elle existe (`R-07`, `REQ-103`, `REQ-104`). |
