# Spécifications — Référentiels internes

**Domaine :** `REF`  
**Sources CDC :** `tdd/docs/cdc/cahier-des-charges-v1.md` (v1.3 — 24/11/2026)

---

## SPEC-REF-01 — Référentiel des sentiers officiels balisés

**Exigence :** REQ-032 (avec règle R-01 et contrainte 4 du CDC §7 — La Réunion uniquement ; en appui : REQ-023, R-02, R-07, R-08, REQ-021, REQ-103, REQ-104)
**Renvois :** construction d'itinéraire REQ-003 → `SPEC-TRAIL-02`, `SPEC-TRAIL-03` ; affichage de l'état et de sa date REQ-004 → `SPEC-TRAIL-05` ; cotation officielle consommée par REQ-006 / R-20 → `SPEC-TRAIL-06`, `SPEC-CALC-02` ; temps de parcours REQ-005 → `SPEC-CALC-01` ; disponibilité par défaut R-02 → `SPEC-TRAIL-05` ; trajet conseillé limité au panel pilote REQ-008 → `SPEC-TRAIL-07` ; absence d'information sans valeur inventée R-07, REQ-103, REQ-104 → `SPEC-METEO-06` ; catalogue des sources REQ-113 → `SPEC-METEO-01` ; forçage administrateur R-08 / REQ-021 → `SPEC-ADMIN-02`
**Statut :** proposé
**Version :** v1.4 (26/11/2026)

### Règle

> Les sentiers officiels balisés forment un référentiel interne. Seuls les sentiers
> de ce référentiel peuvent être proposés à l'utilisateur. Chaque sentier porte son
> tracé, sa cotation officielle et son appartenance éventuelle au panel pilote.

### Portée

- Couvre les informations portées par chaque sentier : identifiant interne, nom, cotation officielle (`REQ-032`), appartenance au panel pilote (`REQ-023`), ainsi que *(déduction d'équipe pour `REQ-005` et `R-03`)* tracé avec altitudes, longueur et dénivelés positif et négatif.
- Couvre les points de jonction entre sentiers, qui permettent d'enchaîner plusieurs sentiers dans un itinéraire *(hypothèse de modélisation d'équipe, voir « Ce qui n'est pas défini »)*.
- Couvre l'état initial d'un sentier à son entrée dans le référentiel. Le vocabulaire suit `REQ-004`, `R-02` et `R-07` / `REQ-103` (aligné avec `SPEC-REF-06` et `SPEC-TRAIL-05`) :
  - **état affiché (`REQ-004`)** : `ouvert`, `fermé`, ou `désactivé par une règle de sécurité` ; un forçage administrateur actif (`R-08`, `REQ-021`) remplace l'état issu de la source en amont de l'évaluation des règles de sécurité (`SPEC-TRAIL-05`, `SPEC-ADMIN-02`) ;
  - **absence d'information ou donnée indisponible/périmée (`R-07`, `REQ-103`, `REQ-104`)** : aucune valeur courante n'est inventée ; l'indisponibilité ou la péremption (y compris lorsqu'un dernier état « fermé » reçu devient périmé sans forçage actif `R-08` ni règle déclenchée) est affichée sous le libellé commun **`« inconnu — source indisponible »`** (aligné avec `SPEC-TRAIL-05`), avec la date de la dernière information connue si elle existe et l'invitation à vérifier l'état avant de partir, sans maintenir de désactivation sur une donnée périmée ;
  - **désactivé / disponible (`R-02`)** : un sentier est disponible par défaut (`R-02`) ; il est désactivé s'il est déclaré fermé (source à jour ou forçage actif) ou si une règle de sécurité est déclenchée.
  À son entrée dans le référentiel, tant qu'aucune information externe ni forçage actif n'est présent, un sentier est **disponible par défaut** (`R-02`), sans date d'information d'état reçue, et son absence d'information d'état est signalée sans état confirmé inventé (`R-07`, `REQ-103`).
- Ne couvre pas le chargement du référentiel → `SPEC-REF-04`.
- Ne couvre pas les points d'eau → `SPEC-REF-03`.
- Ne couvre pas les critères de sécurité du panel pilote → `SPEC-REF-05`.
- Ne couvre pas la construction de l'itinéraire → `SPEC-TRAIL-02`, `SPEC-TRAIL-03`.
- Ne couvre pas le forçage de l'état d'un sentier par l'administrateur → `SPEC-ADMIN-02`.
- Ne couvre pas les sentiers non balisés ou hors de La Réunion → hors périmètre (Contrainte 4 du CDC §7 ; CR-001/Q05, Q16).

### Scénarios nominaux

```gherkin
Scénario : Consultation d'un sentier du référentiel
  Étant donné le sentier « Roche Écrite » présent dans le référentiel avec sa cotation officielle
  Quand l'application a besoin de ses informations
  Alors elle obtient son tracé avec altitudes, sa longueur, ses dénivelés et sa cotation officielle
  Et elle sait qu'il appartient au panel pilote

Scénario : Enchaînement de deux sentiers partageant un point de jonction
  Étant donné deux sentiers du référentiel qui partagent un point de jonction
  Quand un itinéraire passe de l'un à l'autre par cette jonction
  Alors le passage se fait par ce point de jonction

Scénario : Un sentier absent du référentiel n'existe pas pour l'application
  Étant donné un sentier balisé sur le terrain mais absent du référentiel
  Quand l'application recherche des sentiers dans ce secteur
  Alors ce sentier n'est jamais proposé
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Sentier sans point de jonction avec un autre | Il reste utilisable seul (départ et arrivée sur ce sentier) |
| 2 | Sentier nouvellement entré dans le référentiel sans information d'état reçue | Disponible par défaut (`R-02`), utilisable dans un trajet choisi, sans date d'information d'état ; l'absence d'information d'état est signalée à l'affichage sans valeur inventée (`R-07`, `REQ-103`, `SPEC-REF-06`, `SPEC-TRAIL-05`) |
| 3 | Sentier hors panel pilote | Utilisable dans un itinéraire (trajet choisi, `R-01`, `REQ-003`) ; jamais dans un trajet conseillé (`REQ-008`) ; aucun critère de sécurité propre (`SPEC-REF-05`) |
| 4 | Deux sentiers portant le même nom | Distingués par leur identifiant interne |
| 5 | Sentier sans altitude sur une partie du tracé | *(Hypothèse d'équipe cohérente avec `SPEC-CALC-01` cas limite 5)* Refusé à l'import (`SPEC-REF-04`, cas limite 9) : les altitudes sont nécessaires au temps de parcours et au découpage météo (voir « Ce qui n'est pas défini » pour le filet résiduel dans `SPEC-CALC-01` / `SPEC-TRAIL-05`) |
| 6 | Information externe d'état déjà reçue lors du chargement du sentier | Elle est rattachée avec sa date dès le chargement (`SPEC-REF-06`) |
| 7 | Forçage administrateur au moment du chargement | Impossible pour un sentier nouveau : un forçage ne porte que sur un sentier déjà présent. Pour un sentier mis à jour, le forçage existant est conservé (`SPEC-REF-04`) |

### Ce qui n'est pas défini

- *24/11/2026* — Échelle de la cotation officielle (libellés, nombre de niveaux) : reprise telle que publiée par la source officielle retenue, définie conjointement avec `SPEC-TRAIL-06`, et dont la fiche de source est documentée au catalogue des sources (`SPEC-METEO-01`, `REQ-113`). Conformément à `REQ-032`, `SPEC-REF-04` refuse à l'import tout sentier dépourvu de cotation officielle, en coexistence avec le filet défensif côté affichage de `SPEC-TRAIL-06` (cas limite 1, `CASE-TRAIL-25`) si un sentier en base était néanmoins sans cotation.
- *24/11/2026* — Liste des sentiers chargés au-delà du panel pilote : à fixer par l'équipe, selon les sources gratuites disponibles (`REQ-102`).
- *24/11/2026* — Tracé avec altitudes, longueur et dénivelés : `REQ-032` n'impose au sentier que sa cotation officielle. Ces données sont une déduction d'équipe, nécessaires au calcul du temps de parcours (`REQ-005` → `SPEC-CALC-01`) et au rattachement des tronçons aux zones météo (`R-03` → `SPEC-METEO-02`). Le refus strict à l'import d'un sentier sans altitude sur une partie du tracé (`SPEC-REF-04`, cas limite 9) est une hypothèse d'équipe cohérente avec `SPEC-CALC-01` cas limite 5 (« Le référentiel doit garantir les altitudes à l'import »), tandis que `SPEC-CALC-01` cas limite 5 et `SPEC-TRAIL-05` cas limite 13 conservent un filet de résilience défensif si un tronçon était néanmoins dépourvu d'altitude.
- *24/11/2026* — Points de jonction entre sentiers : ni `REQ-032` ni `REQ-003` n'imposent de structure de graphe. La notion de point de jonction (scénario « Enchaînement » et AC-3 de `SPEC-REF-01` uniquement) est une hypothèse de modélisation d'implémentation de l'équipe. Elle ne doit pas bloquer l'ajustement d'itinéraire demandé par `REQ-003` ; à confirmer avec `SPEC-TRAIL-02` et `SPEC-TRAIL-03`.
- *24/11/2026* — Représentation de l'appartenance au panel pilote : par principe de neutralité de modèle de l'en-tête du CDC (interdiction de figer une structure de données), l'appartenance d'un sentier au panel pilote peut dériver directement de sa présence dans la composition de l'un des 3 parcours pilotes (`SPEC-REF-05`) sans imposer de double attribut redondant (voir `SPEC-REF-04`, cas limite 14).

### Critères d'acceptation

- [ ] AC-1 — Chaque sentier du référentiel porte un identifiant, un nom et une cotation officielle (`REQ-032`) ; *(déduction d'équipe pour `REQ-005` et `R-03`)* il porte également un tracé avec altitudes, une longueur et des dénivelés (`CASE-REF-01`).
- [ ] AC-2 — Les sentiers du panel pilote sont identifiables comme tels (`REQ-023`) (`CASE-REF-02`).
- [ ] AC-3 — *(Hypothèse de modélisation d'équipe — hors CDC)* Deux sentiers partageant un point de jonction peuvent être enchaînés ; cette modélisation reste à confirmer avec `SPEC-TRAIL-02` / `SPEC-TRAIL-03` et ne doit pas bloquer l'ajustement d'itinéraire de `REQ-003` (`CASE-REF-03`).
- [ ] AC-4 — Un sentier absent du référentiel n'est jamais proposé (`CASE-REF-04`).
- [ ] AC-5 — Un sentier entre dans le référentiel comme disponible par défaut (`R-02`), sans date d'information d'état, et l'absence d'information d'état est signalée sans état confirmé inventé (`R-07`, `REQ-103`) (`CASE-REF-05`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Retrait « vérifié / non vérifié », alignement `R-02`/`R-07`/`SPEC-TRAIL-05`, qualification altitudes/jonctions/panel, résolution `SPEC-*-nn` | Acceptée (v1.1) | Audit CDC v1.3 (`A-01`, `A-02`, `A-03`, `A-10`, `A-11`, `A-14`, `A-15`, `V-01`, `V-02`). |
| Décision d'équipe du 26/11/2026 : glossaire commun « inconnu — source indisponible » et bascule en indisponible sans désactivation d'un dernier état « fermé » périmé | Acceptée (v1.4) | Alignement complet avec `SPEC-TRAIL-05` et `R-07` : informer l'utilisateur de ce qui est réellement connu et daté sans maintenir d'état périmé. |
| En-tête `**Exigence :**` complété, reformulation forçage en amont dans Portée, renvoi corrigé vers `SPEC-REF-04` cas limite 14, ancre stable de neutralité CDC, traçabilité cotation `SPEC-TRAIL-06` | Acceptée (v1.2) | Audit itération 2 (mineures 3–6, `V-02`, `V-03`). |
| En-tête `**Exigence :**` complété (`REQ-104`, `R-08`, `REQ-021` en appui) | Acceptée (v1.3) | Audit itération 3 (`MIN-02`). |

---

## SPEC-REF-02 — Référentiel des spots de pêche

**Exigence :** REQ-032 (avec contrainte 4 du CDC §7 — La Réunion uniquement ; en appui : R-07, R-10)
**Renvois :** position précise consommée par le calcul de distance REQ-025 → `SPEC-PECHE-01` ; secteur de pluie consommé par REQ-024 / R-10 → `SPEC-PECHE-02` ; découpage météo R-03 / REQ-108 → `SPEC-METEO-02` ; indisponibilité sans valeur inventée R-07 → `SPEC-METEO-06` ; alertes rattachées (Réserve naturelle marine, risque requin) R-11 / REQ-026, REQ-027 → `SPEC-ADMIN-03`, `SPEC-ADMIN-04`
**Statut :** proposé
**Version :** v1.3 (26/11/2026)

### Règle

> Les spots de pêche forment un référentiel interne. Seuls les spots de ce référentiel
> peuvent être recommandés. Chaque spot porte une position précise, sans distinction
> de technique de pêche.

### Portée

- Couvre les informations portées par chaque spot : identifiant interne, nom, position précise (`REQ-032`) et, *(ajout descriptif facultatif d'équipe hors `REQ-032`)* commune (information descriptive ; la position fait foi).
- Couvre la désignation, pour chaque spot, du secteur de pluie qui sert à estimer la clarté de l'eau (`R-10`). *(Hypothèse de modélisation d'équipe, voir « Ce qui n'est pas défini »)* Ce secteur est rattaché à une zone du découpage météo paramétré (`R-03`, `REQ-108`) ; `R-10` parle de « bassins versants côtiers » sans les relier explicitement à ce découpage. Le spot y fait seulement référence ; la zone elle-même n'appartient pas aux référentiels → `SPEC-METEO-02`.
- Couvre l'absence de distinction entre techniques (bord, chasse sous-marine) : un seul type « spot de pêche » (CR-001/Q08 ; arbitrage CR-001/§5.1).
- Ne couvre pas le chargement du référentiel → `SPEC-REF-04`.
- Ne couvre pas l'évaluation des conditions d'un spot → `SPEC-PECHE-02`.
- Ne couvre pas les alertes rattachées aux spots (Réserve naturelle marine, risque requin) → `SPEC-ADMIN-03`, `SPEC-ADMIN-04`.
- Ne couvre pas la cartographie des zones réglementées en mer → hors périmètre (CR-001/Q32).

### Scénarios nominaux

```gherkin
Scénario : Consultation d'un spot du référentiel
  Étant donné un spot de pêche à Saint-Paul présent dans le référentiel
  Quand l'application a besoin de ses informations
  Alors elle obtient son identifiant interne, son nom, sa position précise et, si elle est renseignée, sa commune
  Et le secteur de pluie qui lui est rattaché

Scénario : Un spot absent du référentiel n'est jamais recommandé
  Étant donné un lieu de pêche connu mais absent du référentiel
  Quand l'application recommande des spots
  Alors ce lieu n'apparaît jamais
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Deux spots très proches l'un de l'autre | Deux spots distincts, chacun avec son identifiant |
| 2 | Spot dont la position est hors de La Réunion | Refusé à l'import (`SPEC-REF-04`, cas limite 2 ; Contrainte 4) |
| 3 | Spot sans secteur de pluie rattaché | Accepté ; la clarté de l'eau est affichée comme indisponible pour ce spot (`R-10`) |
| 4 | Spot utilisé pour la chasse sous-marine et la pêche du bord | Un seul spot, sans attribut de technique |
| 5 | Spot sans commune renseignée | Accepté : la commune est un ajout descriptif facultatif, la position précise fait foi (`REQ-032`) |
| 6 | Secteur de pluie désigné par le spot supprimé ou renommé dans le découpage météo après l'import | Traité comme le cas 3 : clarté de l'eau indisponible, sans valeur inventée (`R-07`, `R-10`). La référence invalide est signalée à l'équipe (voir « Ce qui n'est pas défini ») |
| 7 | Spot situé à La Réunion mais à l'intérieur des terres (hors littoral) | *(Tolérance technique d'équipe sans contrôle géométrique « littoral », à confirmer à la recette — le CDC §1/§3 situant la pêche sur le littoral)* Accepté à l'import tant que la position est à La Réunion (`SPEC-REF-04`, cas limite 2) |

### Ce qui n'est pas défini

- *24/11/2026* — Définition du « secteur de pluie » d'un spot (bassin versant côtier, `R-10`) : hypothèse de modélisation retenue par l'équipe (hors CDC) = une zone du découpage météo paramétré (`REQ-108`), dont les pluies récentes servent à estimer la clarté. Le spot désigne cette zone par son identifiant. Le découpage relève de `SPEC-METEO-02`.
- *24/11/2026* — Liste initiale des spots chargés : à proposer par l'équipe ; côtes concernées : toute l'île (CR-001/Q09).
- *26/11/2026* — Commune du spot : `REQ-032` n'exige que la position précise. *(Choix d'équipe hors CDC, à confirmer à la recette)* Commune ajoutée comme information descriptive facultative seulement.
- *24/11/2026* — Mode de signalement à l'équipe d'une zone référencée devenue invalide après l'import (cas limite 6) : non défini. Pour un spot, la conséquence reste la clarté indisponible (`R-07`, `R-10`), sans autre effet sur le spot.
- *26/11/2026* — Position d'un spot à l'intérieur des terres (cas limite 7) : le CDC situe sur le plan métier la pêche sur le littoral (§1, §3 obj. 5, CR-001/Q09) sans définir de contrôle géométrique « littoral ». *(Tolérance technique d'équipe à confirmer à la recette)* Contrôle d'import limité à la position à La Réunion (`SPEC-REF-04`, cas limite 2).

### Critères d'acceptation

- [ ] AC-1 — Chaque spot porte un identifiant, un nom et une position précise (`REQ-032`) ; *(ajout descriptif facultatif d'équipe hors CDC)* la commune peut être renseignée sans être exigée (`CASE-REF-06`).
- [ ] AC-2 — Aucun spot ne porte d'attribut de technique de pêche (`CASE-REF-07`).
- [ ] AC-3 — Un spot absent du référentiel n'est jamais recommandé (`CASE-REF-08`).
- [ ] AC-4 — *(Avec hypothèse d'équipe secteur de pluie ↔ zone météo `REQ-108`)* Un spot sans secteur de pluie est accepté, et la clarté de l'eau est affichée comme indisponible, sans estimation (`R-10`, via `SPEC-PECHE-02`) (`CASE-REF-09`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Qualification ajout `commune`, lien secteur de pluie ↔ `REQ-108`, tolérance littoral, résolution `SPEC-*-nn`, Contrainte 4 | Acceptée (v1.1) | Audit CDC v1.3 (`A-13`, `A-14`, `A-15`, `A-16`). |
| Alignement lexical `AC-4` sur `R-10` (« affichée comme indisponible, sans estimation ») | Acceptée (v1.2) | Audit itération 2 (mineure 6). |
| En-tête `**Exigence :**` complété (`R-07`, `R-10` en appui) et correction lexicale (« sur le plan métier ») | Acceptée (v1.3) | Audit itération 3 (`MIN-02`, `MIN-04`). |

---

## SPEC-REF-03 — Points d'eau des sentiers

**Exigence :** Support de `REQ-014` (avec règle `R-09` ; en appui : `R-07`, `REQ-104` ; hypothèse d'équipe : intégration au référentiel des sentiers de `REQ-032`)
**Renvois :** affichage des points d'eau, date de source et avertissement REQ-014, REQ-104, R-07, R-09 → `SPEC-CALC-05` ; fraîcheur et indisponibilité de source R-07, REQ-103, REQ-104 → `SPEC-METEO-06` ; chargement par import → `SPEC-REF-04`
**Statut :** proposé
**Version :** v1.2 (26/11/2026)

### Règle

> Les points d'eau potable sont enregistrés dans le référentiel des sentiers *(hypothèse d'équipe)*,
> avec leur position et le ou les sentiers sur lesquels ils se trouvent. Ils ont un statut
> strictement indicatif.

### Portée

- Couvre les informations d'un point d'eau : identifiant, position, un ou plusieurs sentiers de rattachement, nom éventuel.
- Couvre leur caractère indicatif, porté dans le référentiel (`R-09`).
- Couvre, si les points d'eau proviennent d'une source externe gratuite (ex. OSM, CR-001/Q35 ; extension inter-specs portée par `SPEC-CALC-05` au titre de `REQ-104` et `R-07`), la conservation de la date de mise à jour de cette source et le signalement de son indisponibilité ou péremption vers `SPEC-CALC-05` et `SPEC-METEO-06`.
- Ne couvre pas l'affichage des points d'eau, de leur date de source et de l'avertissement `R-09` → `SPEC-CALC-05`.
- Ne couvre pas l'éventuelle déduplication à l'affichage d'un point d'eau partagé entre deux sentiers consécutifs (règle d'affichage non spécifiée au CDC, à trancher côté `SPEC-CALC-05` si besoin).
- Ne couvre pas les abris, gîtes et échappatoires → hors périmètre (CR-001/Q17).
- Ne couvre pas la vérification de la disponibilité réelle de l'eau → hors périmètre (CR-001/Q35).

### Scénarios nominaux

```gherkin
Scénario : Points d'eau d'un sentier
  Étant donné un sentier du référentiel qui compte deux points d'eau
  Quand l'application demande les points d'eau de ce sentier
  Alors elle obtient les deux points avec leur position
  Et chacun est marqué comme indicatif
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Sentier sans point d'eau | Aucun point d'eau renvoyé ; ce n'est pas une erreur |
| 2 | Point d'eau situé au point de jonction de deux sentiers | Rattaché aux deux sentiers, sous un seul identifiant ; son affichage (et éventuelle déduplication le long d'un itinéraire) relève de `SPEC-CALC-05` |
| 3 | Point d'eau sans sentier de rattachement, ou *(hypothèse d'équipe hors CDC)* au-delà de la distance maximale paramétrée du tracé de son sentier | Refusé à l'import (`SPEC-REF-04`, cas limite 8) |
| 4 | Source externe des points d'eau indisponible ou périmée | La date de la dernière mise à jour disponible est conservée et l'indisponibilité/péremption est signalée sans donnée supposée (`R-07`, `SPEC-CALC-05`, `SPEC-METEO-06`) |

### Ce qui n'est pas défini

- *24/11/2026* — Points d'eau enregistrés dans le référentiel des sentiers et chargés par import : déduction de l'équipe. `REQ-014` demande seulement leur affichage sur le parcours ; ni `REQ-014` ni `REQ-032` ne disent qu'ils font partie du référentiel. À confirmer avec le client.
- *24/11/2026* — Distance maximale entre un point d'eau et le tracé de son sentier *(hypothèse d'équipe hors CDC)* : à proposer par l'équipe.
- *24/11/2026* — Source des points d'eau : à choisir parmi les sources gratuites et à documenter (`REQ-102`, `REQ-113`).
- *26/11/2026* — Date de mise à jour et péremption des points d'eau (`REQ-104`, `R-07`) : `REQ-104` ne cite littéralement que météo, données marines et état des sentiers, mais `SPEC-CALC-05` (cas limite 4, AC-1) exige la date de source et le traitement d'indisponibilité si les points d'eau proviennent d'une source externe. À confirmer à la recette avec le choix de la source (`REQ-102`, `REQ-113`).

### Critères d'acceptation

- [ ] AC-1 — Chaque point d'eau est rattaché à au moins un sentier et porte une position (`CASE-REF-10`).
- [ ] AC-2 — Tout point d'eau est marqué comme indicatif (`CASE-REF-11`).
- [ ] AC-3 — Chaque point d'eau porte un identifiant unique, qui permet son rattachement non ambigu à un ou plusieurs sentiers (`CASE-REF-12`).
- [ ] AC-4 — *(Extension inter-specs alignée sur `SPEC-CALC-05`)* Si les points d'eau proviennent d'une source externe, la date de mise à jour de cette source est conservée et son indisponibilité/péremption est signalée sans donnée supposée (`R-07`, `REQ-104`) (`CASE-REF-13`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Retrait ownership `REQ-032`, ajout traçabilité date/péremption alignée sur `SPEC-CALC-05`, nettoyage renvoi décompte, qualification distance max | Acceptée (v1.1) | Audit CDC v1.3 (`A-04`, `A-05`, `A-12`, `A-14`, `V-04`). |
| En-tête `**Exigence :**` complété (`R-07`, `REQ-104` en appui) | Acceptée (v1.2) | Audit itération 3 (`MIN-02`). |

---

## SPEC-REF-04 — Chargement des référentiels par import

**Exigence :** REQ-032, REQ-023 (avec règle R-01 et contrainte 4 du CDC §7 — La Réunion uniquement ; en appui : R-06, R-07, R-08, R-11, R-19, REQ-104 ; arbitrage CR-001/§5.3 : référentiels internes chargés par import)
**Renvois :** forçage d'état conservé R-08 / REQ-021 → `SPEC-ADMIN-02` ; alertes conservées R-11 / REQ-022 → `SPEC-ADMIN-03` ; points d'eau (`SPEC-REF-03`, `REQ-104`, `R-07`) → `SPEC-CALC-05`, `SPEC-METEO-06` ; composition et critères des parcours pilotes R-06 → `SPEC-REF-05` ; grille générale hors panel R-19 → `SPEC-CALC-06` ; existence des zones météo R-03 / REQ-108 → `SPEC-METEO-02`
**Statut :** proposé
**Version :** v1.5 (30/11/2026)

### Règle

> Les référentiels des sentiers (avec les critères de sécurité et la composition des
> parcours pilotes, et par hypothèse d'équipe les points d'eau) et des spots de pêche
> sont chargés par import. Un import contrôle chaque élément, refuse ceux qui sont
> incomplets ou incohérents, et rend compte de ce qui a été ajouté, mis à jour ou refusé.

### Portée

- Couvre le contrôle des éléments importés : champs obligatoires, position à La Réunion (Contrainte 4), cohérence du tracé *(altitudes comprises : hypothèse d'équipe)*, points d'eau *(hypothèse d'équipe)*, critères de sécurité des sentiers pilotes *(zone météo existante si zone dédiée ; critères refusés sur un sentier hors panel)*, composition des parcours pilotes.
- Couvre l'ajout, la mise à jour d'un élément déjà présent et le compte rendu d'import.
- Couvre la conservation, lors d'une mise à jour, de l'état forcé et des alertes d'un sentier, et des alertes d'un spot (le forçage d'état ne concerne que les sentiers, `R-08`).
- Couvre *(extension inter-specs alignée sur `SPEC-CALC-05`)* la conservation de la date de mise à jour de source lors de l'import des points d'eau s'ils proviennent d'une source externe (`REQ-104`, `R-07`).
- Couvre *(choix technique d'équipe hors CDC, voir « Ce qui n'est pas défini »)* le chargement éventuel d'une table d'alias de correspondance avec les sources externes.
- Couvre le lancement de l'import réservé à l'équipe projet *(décision d'équipe du 26/11/2026 : opération technique lors de l'installation et des mises à jour du référentiel, sans écran d'import dans l'espace d'administration web, conformément à `REQ-023` et `SPEC-ADMIN-01`)*.
- Ne couvre pas la suppression ou le retrait d'un élément déjà importé → hors périmètre V1 *(décision d'équipe du 26/11/2026 : aucun mécanisme de retrait explicite en V1 ; un sentier qui ne doit plus être emprunté est forcé à « fermé » sans limite par l'administrateur selon `REQ-021` / `R-08`)*.
- Ne couvre pas le contenu de chaque référentiel → `SPEC-REF-01`, `SPEC-REF-02`, `SPEC-REF-03`, `SPEC-REF-05`.
- Ne couvre pas la modification des sentiers depuis l'espace d'administration → hors périmètre (`REQ-023` : statuts et alertes seulement).

### Scénarios nominaux

```gherkin
Scénario : Premier import des sentiers
  Étant donné un référentiel des sentiers vide
  Et un fichier d'import de 3 sentiers valides
  Quand l'import est lancé
  Alors les 3 sentiers sont ajoutés
  Et le compte rendu indique 3 ajoutés, 0 mis à jour, 0 refusé

Scénario : Nouvel import d'un sentier déjà présent
  Étant donné le sentier « Roche Écrite » déjà présent dans le référentiel
  Quand un import contient ce même sentier avec une cotation corrigée
  Alors le sentier est mis à jour, sans doublon
  Et le compte rendu l'indique comme mis à jour

Scénario : Élément refusé
  Étant donné un fichier d'import contenant un sentier sans cotation officielle
  Quand l'import est lancé
  Alors ce sentier est refusé avec le motif « cotation officielle manquante »
  Et les autres sentiers valides du fichier sont chargés
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Élément incomplet : sentier sans identifiant, sans nom, sans cotation officielle (`REQ-032`) ou sans tracé *(déduction d'équipe)* ; spot sans identifiant, sans nom ou sans position précise (`REQ-032` ; la commune est facultative, `SPEC-REF-02`) ; point d'eau *(hypothèse d'équipe)* sans identifiant ou sans position (le nom est facultatif, `SPEC-REF-03`) | Refusé avec le motif |
| 2 | Position (spot ou point d'eau) ou tracé (sentier) hors de La Réunion | Refusé avec le motif (Contrainte 4) |
| 3 | Sentier appartenant à un parcours du panel pilote sans critère de sécurité propre | Accepté *(décision d'équipe du 26/11/2026, cohérente avec `R-19`)* : un sentier pilote sans sensibilité propre n'est pas tenu d'avoir au moins un critère ; il relève de la grille générale (`R-19`) |
| 4 | Même identifiant deux fois dans un fichier | *(Choix d'équipe hors CDC, voir « Ce qui n'est pas défini »)* Les deux occurrences sont refusées, motif « doublon » ; un élément déjà présent garde son contenu antérieur |
| 5 | Mise à jour d'un sentier dont l'état est forcé par l'administrateur, ou d'un spot qui porte des alertes | Sentier : le forçage et les alertes rattachées sont conservés (`R-08`, `R-11`). Spot : les alertes rattachées sont conservées (`R-11`) |
| 6 | Élément présent dans le référentiel mais absent du nouveau fichier | Non supprimé automatiquement ; signalé dans le compte rendu |
| 7 | Fichier illisible ou vide | Import refusé en entier ; référentiel inchangé |
| 8 | Point d'eau sans sentier de rattachement, ou *(hypothèse d'équipe hors CDC)* au-delà de la distance maximale paramétrée du tracé de son sentier | Point d'eau refusé avec le motif (`SPEC-REF-03`) |
| 9 | Sentier sans altitude sur une partie du tracé | *(Hypothèse d'équipe cohérente avec `SPEC-CALC-01` cas limite 5)* Refusé avec le motif (`SPEC-REF-01`) |
| 10 | Critère de sécurité dont la zone météo référencée n'existe pas dans le découpage paramétré | Critère refusé avec le motif (`SPEC-REF-05`, `SPEC-METEO-02`) |
| 11 | Parcours pilote qui référence un sentier absent du référentiel et du fichier | Composition refusée avec le motif (`SPEC-REF-05`) |
| 12 | Même identifiant de source (alias) porté par deux éléments *(si table d'alias utilisée)* | *(Choix technique d'équipe hors CDC, voir « Ce qui n'est pas défini »)* Les deux alias sont refusés, motif « correspondance ambiguë » ; les éléments eux-mêmes sont chargés |
| 12 bis | Alias entrant attribué à un élément B alors qu'il est déjà porté en base par un autre élément A *(si table d'alias utilisée)* | *(Choix technique d'équipe hors CDC, aligné sur `AC-9` et `ADR-002`)* L'alias existant sur A est conservé ; le nouvel alias sur B est refusé avec le motif « alias déjà utilisé par un autre élément en base » ; B est tout de même chargé |
| 13 | Suppression ou retrait d'un élément du référentiel (y compris appartenant au panel pilote) | *(Hors périmètre V1 — décision d'équipe du 26/11/2026)* Aucun mécanisme de retrait explicite n'est prévu en V1 : un élément absent d'un nouveau fichier n'est pas supprimé automatiquement (cas 6), et la fermeture durable d'un sentier relève du forçage administrateur à « fermé » sans limite de durée (`R-08`, `REQ-021`) |
| 14 | Appartenance au panel pilote et composition des parcours pilotes | *(Choix de modélisation hors CDC)* Par principe de neutralité de modèle de l'en-tête du CDC (interdiction de figer une structure de données), l'appartenance au panel pilote peut dériver directement de la composition des 3 parcours pilotes (`SPEC-REF-05`) sans imposer de double attribut redondant. Si un double marquage est néanmoins utilisé techniquement, sa cohérence peut être contrôlée à l'import (choix d'équipe) |
| 15 | Sentier non pilote porteur de critères de sécurité | Refusé avec le motif « critères réservés au panel pilote » (`SPEC-REF-05`, cas limite 5 ; `REQ-023`, `R-19`) |

### Ce qui n'est pas défini

- *26/11/2026* — Cotation officielle à l'import et filet défensif côté affichage : conformément à `REQ-032`, `SPEC-REF-04` refuse à l'import tout sentier dépourvu de cotation officielle, tout en coexistant avec le filet défensif de `SPEC-TRAIL-06` (cas limite 1, `CASE-TRAIL-25` : « cotation non renseignée ») si un sentier en base était néanmoins sans cotation.
- *24/11/2026* — Refus à l'import d'un sentier sans altitude sur une partie du tracé (cas limite 9) : hypothèse d'équipe cohérente avec `SPEC-CALC-01` cas limite 5 (« Le référentiel doit garantir les altitudes à l'import »), à valider avec le filet résilient de `SPEC-CALC-01` / `SPEC-TRAIL-05`.
- *24/11/2026* — Doublon d'identifiant dans un fichier (cas limite 4) : refus des deux occurrences, choix d'équipe par prudence hors CDC.
- *24/11/2026* — Table d'alias et doublon d'alias (cas limite 12) : choix technique d'équipe hors CDC (pour éviter toute ambiguïté lors du rattachement dans `SPEC-REF-06`).
- *30/11/2026* — Conflit d'alias inter-imports (cas limite 12 bis, `ADR-002`) : choix technique d'équipe hors CDC aligné sur le non-écrasement (`AC-9`) — refus du seul nouvel alias en conflit sur B et conservation de l'alias existant sur A.
- *24/11/2026* — Format du fichier d'import : choix technique de l'équipe, hors spécification.

### Critères d'acceptation

- [ ] AC-1 — Un import valide ajoute les éléments et produit un compte rendu exact (ajoutés, mis à jour, refusés) (`CASE-REF-14`).
- [ ] AC-2 — Un nouvel import met à jour un élément existant sans le dupliquer (`CASE-REF-15`).
- [ ] AC-3 — Un élément invalide (champ obligatoire manquant selon son type : sentier sans identifiant, nom, cotation officielle ou tracé ; spot sans identifiant, nom ou position précise ; point d'eau sans identifiant ou position — voir cas limite 1 — ou position/tracé hors de La Réunion — Contrainte 4) est refusé avec son motif, sans bloquer les éléments valides (`CASE-REF-16`).
- [ ] AC-4 — Une mise à jour d'un sentier conserve son forçage d'état (`R-08`) et ses alertes (`R-11`) ; une mise à jour d'un spot conserve ses alertes (`R-11`) (`CASE-REF-17`).
- [ ] AC-5 — Un fichier illisible laisse le référentiel inchangé (`CASE-REF-18`).
- [ ] AC-6 — *(Hypothèse d'équipe hors CDC)* Un point d'eau sans sentier de rattachement ou au-delà de la distance maximale paramétrée du tracé est refusé avec son motif (`CASE-REF-19`).
- [ ] AC-7 — *(Hypothèse d'équipe cohérente avec `SPEC-CALC-01` cas limite 5)* Un sentier sans altitude sur une partie de son tracé est refusé avec son motif (`CASE-REF-20`).
- [ ] AC-8 — *(Avec hypothèse d'équipe zone dédiée)* Un critère dont la zone météo référencée n'existe pas dans le découpage paramétré (`SPEC-METEO-02`), ou un parcours pilote qui référence un sentier absent, est refusé avec son motif (`CASE-REF-21`).
- [ ] AC-9 — *(Choix technique d'équipe hors CDC)* Si une table d'alias de source est utilisée, les alias sont chargés avec leur élément et un alias en conflit (porté par deux éléments du fichier ou déjà utilisé en base par un autre élément, cas limites 12 et 12 bis) est refusé sans bloquer le chargement des éléments (`CASE-REF-22`).
- [ ] AC-10 — Un sentier non pilote porteur de critères de sécurité est refusé avec le motif « critères réservés au panel pilote » (`REQ-023`, `R-19`) (`CASE-REF-23`).
- [ ] AC-11 — *(Extension inter-specs alignée sur `SPEC-CALC-05`)* Si les points d'eau proviennent d'une source externe, la date de mise à jour de leur source est conservée lors de l'import (`REQ-104`, `R-07`) (`CASE-REF-24`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Retrait de l'import explicite de retrait et du refus de retrait pilote (hors CDC), réintégration tension `REQ-032`↔`REQ-023` sur persona administrateur, retrait AC bloquants hors CDC (`A-10`), qualification hypothèses (`A-02`, `A-05`, `A-12`, `V-03`), Contrainte 4 | Acceptée (v1.1) | Audit CDC v1.3 (`A-02`, `A-05`, `A-08`, `A-10`, `A-12`, `A-14`, `A-15`, `A-16`, `V-03`). |
| Ancres stables de neutralité CDC et documentation de la coexistence refus import cotation (`REQ-032`) ↔ filet défensif `SPEC-TRAIL-06` | Acceptée (v1.2) | Audit itération 2 (mineure 5, `V-03`). |
| Typage des champs obligatoires par nature d'élément et distinction position/tracé (cas limites 1–2, `AC-3`), en-tête `**Exigence :**` et renvoi `R-19` complétés | Acceptée (v1.3) | Audit itération 3 (`MIN-01`, `MIN-02`, `V-01`). |
| Décision d'équipe du 26/11/2026 : import réservé à l'équipe projet (hors UI admin) et aucun mécanisme de retrait en V1 | Acceptée (v1.4) | Respecte la borne d'administration `SPEC-ADMIN-01` (`REQ-023`) et évite tout mécanisme de suppression hors CDC en V1 (`REQ-021` / `R-08` suffit). |
| Décision d'équipe du 26/11/2026 : aucune obligation d'au moins un critère par sentier pilote ni de double modélisation marqueur/composition | Acceptée (v1.4) | Aligne `SPEC-REF-04` (cas limites 3 et 14) sur `R-19` et la neutralité de modèle du CDC. |
| Décision d'équipe du 30/11/2026 : conflit d'alias inter-imports (`ADR-002`, cas limite 12 bis) | Acceptée (v1.5) | Aligne `ADR-002` et `SPEC-REF-04` (`AC-9`) : refus du seul nouvel alias en conflit sur B avec motif dédié et conservation de l'alias existant sur A. |

---

## SPEC-REF-05 — Critères de sécurité du panel pilote

**Exigence :** REQ-023 (avec règle R-06 ; en appui : R-02, R-07, R-19 ; arbitrage CR-001/§5.3 : panel pilote fermé)
**Renvois :** calcul du trajet conseillé REQ-008 / R-06 → `SPEC-TRAIL-07` ; désactivation d'un sentier R-02 → `SPEC-TRAIL-05` ; zones du découpage météo paramétré R-03 / REQ-108 et indisponibilité R-07 → `SPEC-METEO-02`, `SPEC-METEO-06` ; évaluation des critères et grille générale hors panel R-19 → `SPEC-CALC-06`
**Statut :** proposé
**Version :** v1.5 (26/11/2026)

### Règle

> Chaque sentier des parcours du panel pilote (La Possession → Mafate, Roche Écrite,
> Piton des Neiges) peut porter ses propres critères de sécurité. Un critère décrit une
> sensibilité du terrain et la condition qui désactive le sentier. Les critères sont
> proposés par l'équipe, validés à la recette et consignés dans le référentiel.

### Portée

- Couvre la composition des 3 parcours pilotes en sentiers du référentiel ; le panel est fermé (arbitrage CR-001/§5.3). *(Décision validée le 26/11/2026 avec `SPEC-TRAIL-07` : `REQ-023` et `CR-001/§5.3` bornent strictement le panel aux seuls 3 parcours uniques sans variantes.)*
- Couvre le contenu d'un critère : sensibilité (radier submersible, boue, ravine… — `R-06`), condition de déclenchement validée à la recette (`REQ-023`, par exemple donnée observée ou prévue, seuil et période éventuelle — sans imposer de schéma figé à 5 champs avant recette), et zone météo concernée (référencée explicitement *(hypothèse d'équipe zone dédiée)* ou déduite de la zone du découpage météo traversée par le tronçon selon `R-03` et `SPEC-METEO-02`).
- Couvre la traçabilité du statut de validation à la recette requis par `REQ-023` (« proposés par l'équipe, validés à la recette et consignés dans le référentiel ») avant mise en service des critères.
- Couvre le fait qu'un critère déclenché désactive le sentier (`R-02`).
- Lorsqu'un critère désigne une zone météo dédiée *(hypothèse d'équipe)*, celle-ci est une référence à une zone du découpage météo paramétré (`R-03`, `REQ-108`). Les zones elles-mêmes ne font pas partie des référentiels → `SPEC-METEO-02`.
- Ne couvre pas l'évaluation des critères à partir de la météo → `SPEC-CALC-06`.
- Ne couvre pas le calcul du trajet conseillé → `SPEC-TRAIL-07`.
- Ne couvre pas la modification des critères depuis l'espace d'administration → hors périmètre (`REQ-023`).
- Ne couvre pas les sentiers hors panel pilote, qui n'ont pas de critères propres (`R-19` : grille générale seule) → `SPEC-CALC-06`.

### Scénarios nominaux

```gherkin
Scénario : Critère d'un radier submersible
  Étant donné un sentier du parcours La Possession → Mafate qui traverse un radier
  Et un critère validé à la recette « radier submersible : pluie cumulée sur 24 h supérieure ou égale au seuil, zone météo associée »
  Quand l'application consulte les critères de ce sentier
  Alors elle obtient la sensibilité, la condition de déclenchement validée à la recette (donnée, seuil et période éventuelle) et la zone météo associée (explicite — hypothèse d'équipe — ou déduite du tronçon)
  Et elle sait que ce critère est validé à la recette

Scénario : Parcours pilote composé de sentiers
  Étant donné le parcours pilote « Piton des Neiges »
  Quand l'application consulte sa composition
  Alors elle obtient la liste ordonnée des sentiers du référentiel qui le forment
  Et chacun de ces sentiers appartient au panel pilote
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Sentier pilote avec plusieurs critères | Chaque critère est indépendant ; un seul critère déclenché suffit à désactiver le sentier |
| 2 | Sentier commun à deux parcours pilotes | Un seul jeu de critères, partagé par les deux parcours |
| 3 | Critère dont la zone météo référencée explicitement *(hypothèse d'équipe zone dédiée)* n'existe pas dans le découpage paramétré | Refusé à l'import (`SPEC-REF-04`, cas limite 10) |
| 4 | Ajout d'un 4e parcours au panel | Non prévu : le panel est fermé ; toute extension passe par une nouvelle décision client |
| 5 | Sentier hors panel pilote porteur de critères | Refusé à l'import : les critères sont réservés au panel pilote (`REQ-023` ; `R-19` : hors panel, grille générale seule) |
| 6 | Zone météo d'un critère supprimée ou renommée dans le découpage après l'import | Le critère n'est pas évaluable : il n'est jamais traité comme respecté et aucune valeur n'est inventée (`R-07`). La référence invalide est signalée à l'équipe (`SPEC-ARCH-05`), et le critère est transmis comme non évaluable vers `SPEC-CALC-06` et `SPEC-TRAIL-05` (cas limite 4), sans désactivation automatique du sentier *(décision d'équipe du 26/11/2026)* |
| 7 | Critère non encore validé à la recette | Non activé comme règle de sécurité en production tant que la validation à la recette (`REQ-023`) n'est pas enregistrée |

### Ce qui n'est pas défini

- *24/11/2026* — Valeurs des seuils pour chaque sentier pilote et sensibilité (`R-06` : radier, boue, ravine…) : à proposer par l'équipe et à valider à la recette client (`REQ-023`, CR-001/§6 point 2).
- *26/11/2026* — Mode de signalement à l'équipe lorsqu'une zone référencée par un critère disparaît du découpage (cas limite 6) : à préciser dans `ADR-003` (`SPEC-ARCH-05`) ; le comportement fonctionnel est tranché (critère « non évaluable » sans désactivation automatique).
- *24/11/2026* — Liste exacte des sentiers qui forment chaque parcours pilote, notamment l'arrivée exacte du parcours La Possession → Mafate : à proposer par l'équipe et à valider avec le client.
- *24/11/2026* — Types de données observées utilisables dans un critère : la pluie est certaine (CR-001/Q34) ; le vent ou d'autres données restent à décider selon les sources gratuites disponibles (`SPEC-METEO-01`).
- *26/11/2026* — Format exact des conditions de déclenchement des critères (`REQ-023`, `R-06`) : arrêté avec les critères validés à la recette (conditions instantanées à l'heure de passage selon `R-03` ou sur une période donnée), sans schéma figé à 5 champs ni période systématique imposés avant recette.
- *26/11/2026* — Contenu du panel pilote (clôturé conjointement avec `SPEC-TRAIL-07`, `REQ-008`) : décision validée le 26/11/2026 conforme à `REQ-023` et `CR-001/§5.3` = maintien définitif de 3 listes ordonnées uniques (`La Possession → Mafate`, `Roche Écrite`, `Piton des Neiges`) sans variantes déclarées.
- *26/11/2026* — Zone météo dédiée explicite sur un critère de sécurité (`AC-2`, cas limite 3) : par défaut, la zone météo est celle traversée par le tronçon (`R-03`). La possibilité de désigner explicitement une zone dédiée sur un critère est une option d'équipe hors CDC à valider à la recette (`REQ-023`).

### Critères d'acceptation

- [ ] AC-1 — Les 3 parcours pilotes sont décrits comme une liste ordonnée de sentiers du référentiel (`CASE-REF-25`).
- [ ] AC-2 — Chaque critère consigné sur un sentier du panel pilote précise la sensibilité (`R-06`), sa condition de déclenchement validée à la recette (`REQ-023`, par exemple donnée observée ou prévue, seuil et période éventuelle) et la zone météo associée *(explicite — hypothèse d'équipe zone dédiée — ou déduite du tronçon selon `R-03`)* (`CASE-REF-26`).
- [ ] AC-3 — Un sentier hors panel ne porte aucun critère (`CASE-REF-27`).
- [ ] AC-4 — Un sentier commun à deux parcours n'a qu'un jeu de critères (`CASE-REF-28`).
- [ ] AC-5 — Un critère dont la zone météo a disparu du découpage n'est jamais traité comme respecté : il est signalé non évaluable sans valeur inventée (`R-07`) et la référence invalide est signalée à l'équipe (`CASE-REF-29`).
- [ ] AC-6 — Chaque critère du panel pilote porte son statut de validation à la recette (`REQ-023`) ; un critère non validé à la recette n'est pas activé comme règle de sécurité en service (`CASE-REF-30`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Retrait exigence bloquante « au moins un critère », alignement cas limite 6 sur `R-07`/`SPEC-TRAIL-05`, ajout statut validation recette `REQ-023`, résolution `SPEC-*-nn` | Acceptée (v1.1) | Audit CDC v1.3 (`A-07`, `A-10`, `A-14`, `A-15`, `A-16`). |
| Suppression effective du schéma figé à 5 champs (Portée, scénario Gherkin, `AC-2` / `CASE-REF-26`, « Ce qui n'est pas défini ») et ouverture du point d'arbitrage sur les variantes des 3 parcours pilotes (`SPEC-TRAIL-07`) | Acceptée (v1.2) | Audit itération 2 (critiques 1–2, `V-01`). |
| En-tête `**Exigence :**` complété (`R-02`, `R-07`, `R-19`) et qualification de l'option d'équipe « zone météo dédiée » (`AC-2`, Portée, « Ce qui n'est pas défini ») | Acceptée (v1.3) | Audit itération 3 (`MIN-02`, `MIN-03`). |
| Décision d'équipe du 26/11/2026 : pas d'exigence d'au moins un critère par sentier pilote, et critère « non évaluable » sans désactivation automatique si une zone disparaît | Acceptée (v1.4) | Cohérence avec `R-19`, `R-07`, `SPEC-TRAIL-05` (cas limite 4) et `SPEC-ARCH-05`. |
| Décision d'équipe du 26/11/2026 : maintien strict des 3 parcours pilotes uniques sans variantes (`Portée`, nettoyage de la référence `SPEC-TRAIL-07`) | Acceptée (v15) | Conformité littérale avec `REQ-023`, `CR-001/§5.3` et réalignement avec `SPEC-TRAIL-07`. |

---

## SPEC-REF-06 — Rattachement des données externes aux référentiels

**Exigence :** REQ-032 (avec règles R-02, R-07, R-08 ; exigences REQ-021, REQ-024, REQ-103, REQ-104)
**Renvois :** état des sentiers REQ-004, R-02 → `SPEC-TRAIL-05` ; forçage administrateur prioritaire R-08, REQ-021 → `SPEC-ADMIN-02` ; données marines et clarté des spots REQ-024, R-10 → `SPEC-PECHE-02` ; fraîcheur et indisponibilité REQ-103, REQ-104, R-07, REQ-115 → `SPEC-METEO-06` ; météo par zone R-03, REQ-108 → `SPEC-METEO-02` ; pluies récentes R-10 → `SPEC-METEO-05` ; vigilances officielles R-19 → `SPEC-METEO-06`, `SPEC-CALC-06` ; catalogue des sources REQ-113 → `SPEC-METEO-01`
**Statut :** proposé
**Version :** v1.6 (26/11/2026)

### Règle

> Les données externes propres à un élément des référentiels sont rattachées à cet
> élément par son identifiant interne (ou sa position/zone pour les données géographiques) :
> l'état d'un sentier à ce sentier, les données marines d'un spot à ce spot. Une donnée qui
> ne correspond à aucun élément n'est jamais affichée. En l'absence de donnée à jour ou en
> cas d'indisponibilité de source, aucune valeur courante n'est inventée et l'indisponibilité
> est signalée avec la date de la dernière information connue si elle existe (`R-07`, `REQ-103`, `REQ-104`).

### Portée

- Couvre la correspondance entre une information reçue d'une source et un sentier ou un spot du référentiel.
- Couvre le sort d'une information sans correspondance.
- Couvre le signalement d'absence de donnée ou de donnée périmée/indisponible lors du rattachement (`R-07`, `REQ-103`, `REQ-104`), dont les effets d'affichage et de routage sont portés par `SPEC-TRAIL-05` et `SPEC-METEO-06`.
- Ne couvre pas la météo elle-même ni les autres données zonales : leur rattachement aux éléments des référentiels (`REQ-032`) est indirect, par la zone du découpage météo paramétré (`REQ-108`) : (a) pour les prévisions météo (`REQ-031`), les vigilances officielles (`R-19` → `SPEC-METEO-06`, `SPEC-CALC-06`) et les pluies sur les sentiers, par la zone traversée par le tronçon (`R-03`) ou contenant la `position précise` du spot (`REQ-032`) ; (b) pour l'estimation de la clarté de l'eau d'un spot (`R-10` → `SPEC-METEO-05`, `SPEC-PECHE-02`), par la zone désignée comme `secteur de pluie` du spot (`SPEC-REF-02`). Les zones ne font pas partie des référentiels (`REQ-032` n'en cite que deux : sentiers et spots) ; la correspondance élément → zone est portée par `SPEC-METEO-02`.
- Ne couvre pas la collecte, la fraîcheur et l'indisponibilité des sources → `SPEC-METEO-01`, `SPEC-METEO-06`.
- Ne couvre pas le forçage par l'administrateur, qui prime sur l'information automatique → `SPEC-ADMIN-02` (`R-08`).

### Scénarios nominaux

```gherkin
Scénario : État d'un sentier reçu d'une source
  Étant donné une information de fermeture reçue pour un sentier que le référentiel connaît
  Quand l'information est rattachée
  Alors le sentier du référentiel porte cet état et la date de l'information

Scénario : Information sans correspondance
  Étant donné une information de fermeture reçue pour un sentier absent du référentiel
  Quand l'information est traitée
  Alors elle n'est rattachée à aucun élément
  Et elle est consignée pour que l'équipe vérifie la correspondance

Scénario : Sentier sans information d'état
  Étant donné un sentier du référentiel pour lequel aucune information d'état n'a été reçue ni forcée
  Quand sa fiche ou un itinéraire qui l'emprunte est affiché
  Alors le sentier reste disponible par défaut dans un trajet choisi (R-02)
  Et son absence d'information d'état est signalée sans date ni état confirmé inventé (R-07, REQ-103)

Scénario : Données marines d'un spot reçues d'une source
  Étant donné des données marines reçues d'une source pour un spot du référentiel (identifié par son identifiant, sa position précise ou sa zone)
  Quand l'information est rattachée
  Alors ce spot porte ces données et leur date de mise à jour
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Une information concerne plusieurs sentiers | Rattachée à chacun d'eux |
| 2 | Un sentier ne reçoit aucune information externe et n'a pas de forçage actif | Il reste disponible par défaut (`R-02`), sans date d'information d'état, et l'affichage indique le libellé indicatif `« aucune information d'état — disponible par défaut »`, sans état confirmé inventé (`R-07`, `REQ-103`, `SPEC-TRAIL-05` cas limite 3 bis) |
| 3 | Source d'état indisponible ou dernière information plus ancienne que l'âge maximal paramétré (y compris si le dernier état reçu était « fermé ») | En l'absence de forçage actif (`R-08`) et de règle déclenchée, l'état affiché bascule sur `« inconnu — source indisponible »` sans maintenir de désactivation sur la donnée périmée, avec la date de la dernière information connue si elle existe (`R-07`, `REQ-103`, `REQ-104`, `SPEC-METEO-06`, `SPEC-TRAIL-05`) et une invitation à vérifier l'état avant de partir |
| 4 | Information externe sur un sentier dont l'état est forcé | Conservée, mais le forçage reste affiché tant qu'il est actif (`R-08`) |
| 5 | Le nom d'un sentier diffère entre la source et le référentiel | La correspondance ne dépend pas du nom affiché ; elle peut reposer sur les identifiants de source ou alias *(choix technique d'équipe hors CDC, `SPEC-REF-04`, cas limite 12)* |
| 6 | Deux informations d'état externes à jour et contradictoires reçues pour un même sentier | *(Décision d'équipe du 26/11/2026)* Pour une même source, l'information la plus récente fait foi. Entre deux sources distinctes à jour sans priorité définie au catalogue (`SPEC-METEO-01`), l'état le plus restrictif (« fermé ») l'emporte par prudence (un forçage administrateur actif `R-08` primant toujours sur toute source externe) |
| 7 | Spot sans donnée marine reçue, ou donnée marine plus ancienne que l'âge maximal paramétré | Données marines affichées comme indisponibles ou périmées pour ce spot, sans valeur inventée, avec la date de la dernière information si elle existe (`R-07`, `REQ-103`, `REQ-104`) |
| 8 | État fixé par un forçage administrateur (y compris saisie manuelle faute de source automatique, CDC §1) | Relève du mécanisme unique de forçage `R-08` / `REQ-021` (`SPEC-ADMIN-02` : durée fixée ou sans limite jusqu'au retrait, avec auteur, date et motif). Tant que le forçage est actif, il remplace l'information automatique avec sa date (`R-08`, `SPEC-TRAIL-05`) ; aucune exemption parallèle hors `R-08` n'est créée |
| 9 | Fin d'un forçage administrateur (échéance de la durée fixée ou retrait) | L'état suit de nouveau la dernière information reçue d'une source et ses règles de fraîcheur (cas limite 3 ; `SPEC-ADMIN-02`, `SPEC-TRAIL-05`) ; en l'absence de source à jour, l'indisponibilité est signalée sans état inventé (`R-07`) |

### Ce qui n'est pas défini

- *24/11/2026* — Source automatique de l'état des sentiers : non identifiée ; à défaut, saisie manuelle par l'administrateur via le mécanisme de forçage `REQ-021` / `R-08` (CDC §1, CR-001/Q36, `SPEC-ADMIN-02`).
- *26/11/2026* — Correspondance entre identifiants des sources et identifiants internes : le CDC (`REQ-032`, `REQ-024`) exige le rattachement aux éléments sans imposer d'alias. Une table d'alias chargée avec chaque élément (`SPEC-REF-04`, cas limite 12) est un choix technique d'équipe possible (pour les états de sentiers comme pour les données marines, qui peuvent aussi être rattachées par la position précise du spot `REQ-032` ou sa zone côtière). La nature des identifiants publiés par les sources retenues est à documenter au catalogue des sources (`SPEC-METEO-01`, `REQ-113`).
- *26/11/2026* — `REQ-032` demande que la météo soit rattachée aux éléments des référentiels sans en fixer le mécanisme. Décision d'équipe alignée sur `SPEC-METEO-02` : le rattachement est indirect par la zone du découpage météo paramétré (`REQ-108`) — via la zone traversée par le tronçon (`R-03`) ou contenant la `position précise` du spot (`REQ-032`) pour les prévisions (`REQ-031`) et vigilances (`R-19`), et via le `secteur de pluie` facultatif (`SPEC-REF-02`) pour la clarté de l'eau d'un spot (`R-10`). À confirmer à la recette.

### Critères d'acceptation

- [ ] AC-1 — Une information externe est rattachée à chaque élément du référentiel qu'elle concerne, avec sa date ; un élément qui n'a reçu aucune information reste sans date (`CASE-REF-31`).
- [ ] AC-2 — Une information sans correspondance n'est jamais affichée et elle est consignée (`CASE-REF-32`).
- [ ] AC-3 — *(Choix de robustesse d'équipe hors CDC — sous réserve des identifiants publiés par les sources retenues au catalogue `SPEC-METEO-01`, `REQ-113`)* La correspondance ne dépend pas du nom affiché (`CASE-REF-33`).
- [ ] AC-4 — Sans forçage actif ni règle déclenchée, aucun état confirmé n'est inventé (`R-07`, `REQ-103`) : (1) si aucune donnée d'état n'a jamais été reçue pour le sentier, il reste disponible par défaut (`R-02`) sans date et affiche le libellé indicatif « aucune information d'état — disponible par défaut » ; (2) si la source d'état est indisponible ou la dernière information reçue est périmée (y compris si un dernier état « fermé » reçu est devenu périmé), l'état affiché est « inconnu — source indisponible » (sans maintenir de désactivation sur la donnée périmée), avec la date de la dernière information connue si elle existe (`REQ-104`, `SPEC-TRAIL-05` cas limites 3 et 3 bis et `AC-4`) (`CASE-REF-34`).
- [ ] AC-5 — Les données marines reçues pour un spot sont rattachées à ce spot (via son identifiant, sa position précise `REQ-032` ou sa zone), avec leur date de mise à jour (`REQ-104`) ; sans donnée reçue ou à jour, elles sont affichées comme indisponibles pour ce spot, sans valeur inventée (`R-07`, `REQ-103`) (`CASE-REF-35`).
- [ ] AC-6 — Un état fixé par un forçage administrateur actif (y compris saisie manuelle faute de source automatique, CDC §1) remplace l'information automatique avec sa date (`R-08`, `SPEC-ADMIN-02`) ; à l'échéance ou au retrait du forçage, l'état suit de nouveau la source et ses règles de fraîcheur (`CASE-REF-36`).
- [ ] AC-7 — *(Décision d'équipe du 26/11/2026)* Entre deux informations d'état externes à jour et contradictoires pour un même sentier, la plus récente fait foi pour une même source, et l'état le plus restrictif (« fermé ») l'emporte par prudence entre deux sources distinctes sans priorité définie au catalogue (`SPEC-METEO-01`), sous réserve de la priorité absolue d'un forçage administrateur actif (`R-08`) (`CASE-REF-37`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Retrait « vérifié / non vérifié » et conservation impérative d'une fermeture périmée, unification saisie manuelle sous `R-08`/`SPEC-ADMIN-02`, retrait dépendance alias en AC-5, renvois `R-19`/`R-10`, arbitrage cas limite 6, résolution `SPEC-*-nn` | Acceptée (v1.1) | Audit CDC v1.3 (`A-01`, `A-06`, `A-09`, `A-11`, `A-14`, `A-15`, `A-16`, `V-02`, `V-03`). |
| En-tête `**Exigence :**` complété avec `R-07`, `R-08`, `REQ-021`, `REQ-024`, `REQ-103`, `REQ-104` | Acceptée (v1.2) | Audit itération 2 (mineure 6). |
| En-tête `**Exigence :**` complété avec `R-02` (sans surcharger `R-03`/`R-10`/`R-19` hors portée) et qualification `AC-3` sous réserve du catalogue `SPEC-METEO-01` | Acceptée (v1.3) | Audit itération 3 (`MIN-02`, `MIN-03`). |
| Décision d'équipe du 26/11/2026 : glossaire commun « inconnu — source indisponible » et bascule sans désactivation d'un dernier état « fermé » devenu périmé | Acceptée (v1.4) | Clôture du point ouvert avec `SPEC-TRAIL-05` : l'utilisateur est informé de la péremption avec la date de la dernière info connue et invité à vérifier ailleurs avant de partir (`R-07`, `REQ-103`, `REQ-104`). |
| Décision d'équipe du 26/11/2026 : priorité entre états externes contradictoires (cas limite 6, `AC-7` / `CASE-REF-37`) | Acceptée (v1.4) | Règle fixée : plus récente pour une même source, « fermé » par prudence entre deux sources à jour sans priorité au catalogue (`SPEC-METEO-01`), `R-08` primant toujours. |
| Décision d'équipe du 26/11/2026 : réconciliation du rattachement des spots avec `SPEC-METEO-02` | Acceptée (v1.5) | Prévisions `REQ-031` et vigilances `R-19` rattachées via la `position précise` du spot ; `secteur de pluie` réservé à la clarté de l'eau (`R-10`, `SPEC-REF-02`). |
| Décision d'équipe du 26/11/2026 : scission d'`AC-4` (`CASE-REF-34`) alignée sur `SPEC-TRAIL-05` `cas limite 3 bis` | Acceptée (v1.6) | Distinction entre absence historique de donnée (« aucune information d'état — disponible par défaut », `R-02`) et source indisponible/périmée (« inconnu — source indisponible »). |
