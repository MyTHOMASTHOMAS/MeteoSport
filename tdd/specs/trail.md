# Spécifications — Trail : recherche, routage et trajet conseillé

**Domaine :** `TRAIL`
**Source :** `tdd/docs/cdc/cahier-des-charges-v1.md` (v1.3 du 24/11/2026), `tdd/docs/cr/cr-001.md` (§5 arbitrages validés)

Pré-requis commun à toutes les spécifications du domaine : l'utilisateur est connecté avec un compte authentifié (R-16).
R-16 s'applique à `SPEC-TRAIL-01` à `SPEC-TRAIL-08` ; il n'est pas répété dans chaque en-tête.

Domaines voisins auxquels ce domaine renvoie :

- `CALC` (`tdd/specs/calculs.md`) : temps de parcours et heures estimées de passage (REQ-005 → `SPEC-CALC-01`), niveau par paliers de VMA (R-20 → `SPEC-CALC-02`), quantités d'eau et de nourriture (REQ-013 → `SPEC-CALC-03`), équipement (REQ-012 → `SPEC-CALC-04`), verdict (REQ-029 → `SPEC-CALC-06`), explications (REQ-009 → `SPEC-CALC-07`).
- `METEO` (`tdd/specs/sources-meteo.md`) : prévisions par zone, fraîcheur et indisponibilité des sources (REQ-007, REQ-103, REQ-104). La clause de REQ-002 « en aller-retour, la météo de chaque passage est affichée séparément » relève du domaine `METEO`. Elle est couverte par `SPEC-METEO-04` (`tdd/specs/sources-meteo.md`, AC-2 : en aller-retour, chaque passage a sa propre prévision). `TRAIL` fournit les deux passages distincts (`SPEC-TRAIL-01`, AC-5).
- `REF` (`tdd/specs/referentiels.md`) : référentiel des sentiers, cotations, critères de sécurité du panel pilote (REQ-023, REQ-032).
- `ADMIN` (`tdd/specs/administration.md`) : forçage de l'état d'un sentier, création et retrait des alertes (REQ-021, REQ-022, REQ-026). L'affichage des alertes en cours sur le trajet choisi et le trajet conseillé est couvert par `SPEC-TRAIL-05` (REQ-026 partiel, R-11). L'affichage sur la **page de chaque sentier** (REQ-026, R-11) est porté par `SPEC-TRAIL-08` (décision du 25/11/2026 : propriétaire UI page sentier = `TRAIL`, sous garantie transverse de `SPEC-ADMIN-04`).
- `ARCH` (`tdd/specs/architecture.md`) : paramétrage de l'âge maximal des données (REQ-115) et paramétrage étendu de la plage de durée cible par palier (`SPEC-TRAIL-04` → `SPEC-ARCH-05`).
- `GPX` (`tdd/specs/export-gpx.md`) : validation et export du tracé retenu (REQ-011).

---

## SPEC-TRAIL-01 — Saisie des critères d'une recherche départ → arrivée

**Exigence :** REQ-001, REQ-002 (avec règle R-18 ; contrainte 4 ; en appui : REQ-008 pour le filtre de difficulté maximale)
**Statut :** revue IA faite
**Version :** v8 (26/11/2026)

### Règle

> L'utilisateur prépare une sortie trail à la journée, pour le jour même. Il saisit un point
> de départ, un point d'arrivée, une heure de départ pré-remplie avec l'heure courante, le type
> de sortie (aller simple ou aller-retour) et le dénivelé qu'il accepte.

### Portée

- Couvre la saisie et le contrôle des critères de la recherche départ → arrivée.
- Couvre le choix entre aller simple et aller-retour, et le dénivelé accepté.
- Couvre la saisie facultative d'une difficulté maximale, filtre cité par REQ-008 (hypothèse, voir « Ce qui n'est pas défini »).
- Couvre la date de la recherche, fixée au jour même.
- Couvre le contrôle territorial à La Réunion uniquement (contrainte 4 du CDC §7 : départ et arrivée à La Réunion).
- Couvre, en aller-retour, la distinction des deux passages (aller et retour) sur chaque sentier.
- Ne couvre pas la construction de l'itinéraire → `SPEC-TRAIL-02`.
- Ne couvre pas le second mode de recherche par distance ou niveau → `SPEC-TRAIL-04`.
- Ne couvre pas le calcul des heures estimées de passage, aller et retour → `SPEC-CALC-01` (`tdd/specs/calculs.md`).
- Ne couvre pas l'affichage de la météo de chaque passage → domaine `METEO` (REQ-007 ; clause aller-retour de REQ-002 → `SPEC-METEO-04` dans `tdd/specs/sources-meteo.md`).
- Ne couvre pas les sorties sur plusieurs jours, les étapes et les gîtes → hors périmètre.
- Ne couvre pas une recherche pour un autre jour que le jour même → hors périmètre.

### Scénarios nominaux

```gherkin
Scénario : Ouverture du formulaire de recherche
  Étant donné un utilisateur connecté
  Et qu'il est 07h12 le 24/11/2026
  Quand il ouvre la recherche d'itinéraire trail
  Alors l'heure de départ est pré-remplie avec 07h12
  Et la date de la sortie est le 24/11/2026, sans possibilité d'en choisir une autre

Scénario : Heure pré-remplie non modifiée
  Étant donné un utilisateur qui a ouvert le formulaire à 07h12
  Et qu'il n'a pas modifié l'heure de départ pré-remplie
  Quand il lance la recherche à 07h15
  Alors la recherche est acceptée
  Et l'heure de départ transmise est 07h15

Scénario : Recherche en aller simple
  Étant donné un utilisateur connecté sur le formulaire de recherche
  Quand il saisit le départ « La Possession », l'arrivée « Mafate »
  Et qu'il choisit « aller simple » et un dénivelé accepté de 2 500 m
  Et qu'il lance la recherche
  Alors la recherche est transmise avec ces critères et la date du jour

Scénario : Recherche en aller-retour
  Étant donné un utilisateur connecté sur le formulaire de recherche
  Quand il choisit « aller-retour » entre « La Possession » et « Mafate »
  Et qu'il lance la recherche
  Alors la recherche est transmise avec le type « aller-retour »
  Et chaque sentier emprunté figure deux fois dans l'itinéraire : un passage aller et un passage retour
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Départ ou arrivée non renseigné | La recherche n'est pas lancée ; le champ manquant est signalé. |
| 2 | Départ identique à l'arrivée en aller simple | La recherche n'est pas lancée ; un message invite à choisir l'aller-retour ou un autre point d'arrivée. |
| 3 | Heure de départ modifiée par l'utilisateur et antérieure à l'heure courante | Refusée avec un message (décision validée le 26/11/2026, hors lettre stricte de REQ-001 ; coordonnée avec `SPEC-METEO-04` cas limite 4 dans `tdd/specs/sources-meteo.md`, qui ne couvre que l'absence de blocage amont ou la reconsultation dans la journée). L'heure pré-remplie non modifiée n'est jamais refusée : elle est remise à l'heure courante au lancement (décision validée le 26/11/2026, voir « Ce qui n'est pas défini »). |
| 3 bis | Heure de départ absente (vidée) ou syntaxiquement invalide | La recherche n'est pas lancée ; le champ manquant ou invalide est signalé (REQ-001). |
| 4 | Dénivelé accepté absent, nul, négatif ou non numérique | Refusé avec un message (caractère obligatoire et positif : décision d'équipe validée le 26/11/2026, hors lettre stricte de REQ-002). |
| 5 | Tentative de choisir une autre date (paramètre forcé, ancien lien) | La date est ramenée au jour même (R-18). |
| 6 | Départ ou arrivée hors de La Réunion | Refusé : seuls les points de La Réunion sont acceptés (contrainte 4). |
| 7 | Utilisateur non connecté | Aucun accès au formulaire (R-16). |
| 8 | Heure estimée d'arrivée après le coucher du soleil ou après minuit | Signalée à l'utilisateur ; la recherche n'est pas refusée (vérification après calcul d'arrivée : `SPEC-CALC-01` cas limite 6 dans `tdd/specs/calculs.md`). Le signalement « après le coucher du soleil » est une décision d'équipe validée le 26/11/2026 (hors CDC), s'appuyant sur les données astronomiques de `SPEC-METEO-01` (`tdd/specs/sources-meteo.md`). |

### Ce qui n'est pas défini

- *24/11/2026* — Forme de saisie du départ et de l'arrivée (lieu nommé, point sur une carte, point d'accès du référentiel) et règle de rattachement d'un lieu comme « La Possession » à un point d'entrée sur un sentier du référentiel.
- *26/11/2026* — Heure de départ déjà passée : refus ou acceptation (coordonné avec `SPEC-METEO-04` cas limite 4 dans `tdd/specs/sources-meteo.md`, qui ne couvre que l'absence de blocage amont ou la reconsultation dans la journée). Décision validée le 26/11/2026 : une heure saisie/modifiée par l'utilisateur et antérieure à l'heure courante est refusée, la recherche servant à préparer une sortie à venir ; l'heure pré-remplie non modifiée est remise à l'heure courante au lancement, pour ne pas refuser la valeur proposée par l'application quand quelques minutes se sont écoulées.
- *24/11/2026* — Aller-retour : retour par le même tracé inversé, ou boucle possible. Hypothèse retenue : même tracé inversé.
- *26/11/2026* — Dénivelé accepté : dénivelé positif cumulé maximal, sur l'aller seul ou sur toute la sortie en aller-retour. Décision validée le 26/11/2026 : dénivelé positif cumulé sur toute la sortie, et caractère obligatoire et positif du champ (hors lettre stricte de REQ-002) — obligatoire dans le mode départ → arrivée (REQ-002 : « l'utilisateur choisit … le dénivelé accepté ») ; facultatif dans le mode `SPEC-TRAIL-04` (REQ-010 ne le cite pas).
- *26/11/2026* — REQ-008 cite des « filtres choisis par l'utilisateur (difficulté…) » qui n'apparaissent pas dans REQ-001 et REQ-002. Décision validée le 26/11/2026 : les filtres sont le type de sortie, le dénivelé accepté et une difficulté maximale facultative, exprimée dans l'échelle de cotation officielle (`SPEC-TRAIL-06`). Ces filtres s'appliquent au trajet choisi construit (`SPEC-TRAIL-02`) et au trajet conseillé (`SPEC-TRAIL-07`).
- *26/11/2026* — Sortie dont l'heure de fin estimée dépasse la journée : décision validée le 26/11/2026, alignée sur `SPEC-CALC-01` (cas limite 6 dans `tdd/specs/calculs.md`) = une arrivée estimée après minuit est signalée comme hors du cadre d'une sortie à la journée (REQ-002, R-18) ; une arrivée estimée après le coucher du soleil est signalée pour la sécurité (hors CDC), s'appuyant sur les données astronomiques cataloguées par `SPEC-METEO-01` (`tdd/specs/sources-meteo.md`, cataloguées pour le solunaire REQ-024 ; aucune donnée dédiée « coucher du soleil » n'est exigée pour le trail par le CDC ni REQ-032). Dans les deux cas, la recherche n'est pas refusée : l'utilisateur garde la main sur son trajet choisi.
- *24/11/2026* — Météo de chaque passage en aller-retour (clause de REQ-002). Elle relève du domaine `METEO` et est couverte par `SPEC-METEO-04` (AC-2), `tdd/specs/sources-meteo.md` ayant été rétabli dans le dépôt le 25/11/2026. `TRAIL` fournit seulement les deux passages distincts (AC-5) ; aucun AC météo n'est ajouté dans `TRAIL` (doublon du domaine `METEO`).

### Critères d'acceptation

- [ ] AC-1 — À l'ouverture, l'heure de départ vaut l'heure courante et la date est celle du jour, non modifiable ; une heure pré-remplie non modifiée est remise à l'heure courante au lancement *(décision d'équipe validée le 26/11/2026, hors lettre stricte de REQ-001)* (`CASE-TRAIL-01`).
- [ ] AC-2 — L'utilisateur peut choisir aller simple ou aller-retour, saisir un dénivelé accepté et, s'il le souhaite, une difficulté maximale *(filtre facultatif : décision d'équipe validée le 26/11/2026, dérivée de REQ-008)* ; ces critères sont transmis à la recherche (`CASE-TRAIL-02`).
- [ ] AC-3 — Une date autre que celle du jour (paramètre forcé, ancien lien) est ramenée au jour même et n'est jamais prise en compte (`R-18`, cas limite 5) (`CASE-TRAIL-03`).
- [ ] AC-4 — Une saisie incomplète ou invalide (départ ou arrivée absent, départ identique à l'arrivée en aller simple — cas limite 2 —, départ ou arrivée hors de La Réunion — contrainte 4, cas limite 6 —, heure de départ absente ou syntaxiquement invalide — cas limite 3 bis —, dénivelé absent, nul, négatif ou non numérique — caractère obligatoire et positif validé le 26/11/2026 hors lettre stricte de REQ-002 —, heure modifiée déjà passée — refus validé le 26/11/2026 hors lettre de REQ-001) bloque la recherche avec un message (`CASE-TRAIL-04`).
- [ ] AC-5 — En aller-retour, chaque sentier emprunté figure dans l'itinéraire avec deux passages distincts, aller et retour (`CASE-TRAIL-05`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Le cas limite 3 refuse une heure passée, alors que l'heure pré-remplie devient passée dès la minute suivante : la valeur proposée par l'application serait refusée. | Acceptée | Heure pré-remplie non modifiée remise à l'heure courante au lancement ; scénario, cas limite 3, hypothèse, AC-1 et AC-4 mis à jour. |
| Le scénario aller-retour et AC-5 vérifiaient les heures de passage, qui relèvent de `SPEC-CALC-01` (doublon de son scénario « Aller-retour »), hors de la portée annoncée. | Acceptée | Scénario et AC-5 limités à la distinction des deux passages ; renvoi à `SPEC-CALC-01` ajouté dans la portée. |
| Le dépassement de la journée restait ouvert sans hypothèse, alors que `SPEC-CALC-01` renvoie à cette spec avec une hypothèse. | Acceptée | Hypothèse alignée sur `SPEC-CALC-01` ; cas limite 8 ajouté. |
| Les filtres de REQ-008 ne sont définis nulle part : AC-3 de `SPEC-TRAIL-07` n'est pas testable. | Acceptée | Hypothèse : type de sortie, dénivelé accepté, difficulté maximale facultative ; portée et AC-2 mis à jour. |
| La clause de REQ-002 sur la météo de chaque passage n'est couverte par aucune spec existante. | Acceptée | Renvoi explicite au domaine `METEO` dans la portée et dans la liste des domaines voisins. |
| La contrainte 4 est utilisée (cas limite 6) sans être citée. | Acceptée | Ajoutée dans l'en-tête. |
| Validation itération 1 (A-01) : la clause aller-retour de REQ-002 serait orpheline. | Partiellement acceptée | Elle est portée par `SPEC-METEO-04` (`tdd/specs/sources-meteo.md`, alors absente localement : point ouvert à l'époque). Renvoi précisé ; pas d'AC météo dans `TRAIL` (doublon). |
| Validation itération 1 (A-12, A-13) : refus d'une heure passée et coucher du soleil absents du CDC. | Acceptée | Marqués « à valider à la recette » ; donnée « coucher du soleil » marquée proposition d'équipe hors CDC. |
| Validation itération 2 (C-01, V-01, critique) : `SPEC-METEO-04` n'existe plus dans le dépôt (`7e4094f`). | Acceptée | Renvois de l'en-tête et de la portée corrigés : clause aller-retour de REQ-002 non couverte à ce jour ; entrée datée ajoutée ; pas d'AC météo ajouté dans `TRAIL` (rejet de A-01 maintenu). *(Résolu depuis par le rétablissement de `SPEC-METEO-04` dans `tdd/specs/sources-meteo.md`.)* |
| Validation itération 2 (V-02) : le caractère obligatoire du dénivelé accepté était laissé ouvert alors qu'AC-4 le rendait obligatoire. | Acceptée | Hypothèse explicitée (obligatoire en départ → arrivée, facultatif en mode `SPEC-TRAIL-04`) ; AC-4 précisé. |
| Audit CDC v1.3 (`M-04`, `M-05`, `M-02`, `V-02`) | Acceptée (v5) | En-tête complété (`REQ-008` en appui) ; coordination ouverte avec `SPEC-METEO-04` cas limite 4 ; ancrage du coucher du soleil sur les données astronomiques de `SPEC-METEO-01` et renvoi `SPEC-CALC-01` cas limite 6 ; qualification de `AC-2` et `AC-4` ; retrait des identifiants `ARB-*` non sourcés et normalisation des chemins sous `tdd/specs/`. |
| Audit CDC v1.3 itération 3 (`ANOM-04`, `ANOM-06`) | Acceptée (v6) | Retrait de `R-16` de l'en-tête conformément à la règle du domaine (ligne 7) ; ajout du `cas limite 3 bis` et précision d'`AC-4` (`CASE-TRAIL-04`) pour l'heure de départ absente ou syntaxiquement invalide (`REQ-001`). |
| Audit CDC v1.3 itération 4 (`M-01`, `M-02`, `V-05`) | Acceptée (v7) | Contrôle territorial `contrainte 4` ajouté en `Portée` et `AC-4` avec le `cas limite 2` (`CASE-TRAIL-04`) ; remise à l'heure courante qualifiée d'hypothèse dans `AC-1` (`CASE-TRAIL-01`) ; `AC-3` aligné sur « ramenée au jour même » (`R-18`). |
| Décision d'équipe du 26/11/2026 : remise à l'heure courante (`AC-1`), refus de l'heure modifiée passée (`cas limite 3`, coordonné avec `SPEC-METEO-04`), dénivelé obligatoire/positif (`AC-4`), filtre facultatif difficulté maximale (`AC-2`) et signalement après coucher du soleil (`cas limite 8`, `SPEC-METEO-01`) | Acceptée (v8) | Règles de saisie et de cohérence avec `SPEC-CALC-01` et `SPEC-METEO-04` confirmées. |

---

## SPEC-TRAIL-02 — Construction du trajet choisi sur sentiers officiels balisés

**Exigence :** REQ-003 (avec règles R-01, R-02 ; en appui : REQ-032, REQ-008 pour le filtre de difficulté maximale, et REQ-004, REQ-005, REQ-006, REQ-007, REQ-009, REQ-012, REQ-013, REQ-014, REQ-026, REQ-029, R-11 pour les recalculs déclenchés à l'ajustement)
**Statut :** revue IA faite
**Version :** v8 (26/11/2026)

### Règle

> À partir des critères saisis, l'application construit le trajet choisi en n'empruntant que
> des sentiers officiels balisés du référentiel interne. L'utilisateur peut ajuster ce trajet,
> toujours sur des sentiers du référentiel. Un sentier fermé ou désactivé n'est pas retiré du
> trajet choisi : il y reste affiché avec une alerte.

### Portée

- Couvre la construction du trajet choisi entre le départ et l'arrivée, dans la limite du dénivelé accepté et, si elle est saisie, de la difficulté maximale (hypothèse de `SPEC-TRAIL-01`, « Ce qui n'est pas défini », dérivée de REQ-008).
- Couvre l'ajustement du trajet choisi par l'utilisateur.
- Couvre le maintien d'un sentier fermé ou désactivé dans le trajet choisi, avec une alerte.
- Ne couvre pas le cas où aucun itinéraire valide n'existe → `SPEC-TRAIL-03`.
- Ne couvre pas la détermination de l'état de chaque sentier → `SPEC-TRAIL-05`.
- Ne couvre pas le trajet conseillé → `SPEC-TRAIL-07`.
- Ne couvre pas le calcul du temps de parcours, de l'eau, de la nourriture, de l'équipement, du verdict et des explications → domaine `CALC` (`tdd/specs/calculs.md`).
- Ne couvre pas l'annulation d'une validation GPX antérieure lors d'un ajustement du trajet choisi → domaine `GPX` (`SPEC-GPX-01` AC-4 dans `tdd/specs/export-gpx.md`, REQ-011).
- Ne couvre pas les sentiers absents du référentiel interne et les tracés hors sentiers → hors périmètre.

### Scénarios nominaux

```gherkin
Scénario : Construction d'un trajet choisi sur le référentiel
  Étant donné un référentiel de sentiers qui relie « La Possession » à « Mafate »
  Et une recherche en aller simple avec un dénivelé accepté de 2 500 m
  Quand l'application construit le trajet choisi
  Alors chaque tronçon du trajet appartient à un sentier officiel balisé du référentiel
  Et le dénivelé positif cumulé du trajet ne dépasse pas 2 500 m
  Et la liste des sentiers empruntés est affichée dans l'ordre du parcours

Scénario : Sentier fermé conservé dans le trajet choisi
  Étant donné un trajet choisi qui emprunte le sentier « S2 »
  Et que le sentier « S2 » est fermé
  Quand le trajet choisi est affiché
  Alors le sentier « S2 » reste dans le trajet choisi
  Et une alerte signale qu'il est fermé

Scénario : Ajustement du trajet par l'utilisateur
  Étant donné un trajet choisi affiché
  Quand l'utilisateur remplace un sentier par un autre sentier du référentiel qui relie les mêmes points
  Alors le trajet choisi est mis à jour
  Et l'état des sentiers, les alertes administrateur en cours (REQ-026, R-11), la difficulté et les heures de passage sont recalculés
  Et la météo, le verdict, les explications, le trajet conseillé, les quantités d'eau et de nourriture, l'équipement et les points d'eau sont recalculés
  Et toute validation GPX antérieure est annulée (`SPEC-GPX-01` AC-4)
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Ajustement qui fait passer par un tracé absent du référentiel | Refusé ; le trajet choisi reste inchangé (R-01). |
| 2 | Ajustement qui fait dépasser le dénivelé accepté ou la difficulté maximale facultative saisie (`SPEC-TRAIL-01`) | Le trajet est mis à jour et le dépassement est signalé par un avertissement non bloquant (décision validée le 26/11/2026, voir « Ce qui n'est pas défini »). |
| 3 | Plusieurs itinéraires possibles entre départ et arrivée | Un seul trajet choisi est proposé : le plus court en distance parmi ceux qui respectent le dénivelé accepté et la difficulté maximale *(décision validée le 26/11/2026, voir « Ce qui n'est pas défini »)*. |
| 4 | Trajet choisi entièrement hors panel pilote | Le trajet est construit normalement ; aucun trajet conseillé ne peut être calculé hors panel pilote (REQ-008). Si un sentier du trajet est désactivé, le message indicatif d'indisponibilité s'affiche ; sans sentier désactivé, aucun message n'apparaît (`SPEC-TRAIL-07` AC-4 et AC-5). |
| 5 | Ajustement qui rend le trajet discontinu (départ et arrivée non reliés) | Refusé ; le trajet choisi reste inchangé. |
| 6 | Itinéraire le plus adapté aux critères qui passe par un sentier fermé, alors qu'un autre itinéraire entièrement ouvert existe | L'état des sentiers n'entre pas dans la construction : l'itinéraire le plus adapté aux critères est retenu, le sentier fermé y est signalé par une alerte et déclenche le trajet conseillé si ce sentier fermé appartient au panel pilote (sinon message d'indisponibilité selon `SPEC-TRAIL-07` AC-4) (hypothèse, voir « Ce qui n'est pas défini »). |

### Ce qui n'est pas défini

- *26/11/2026* — Critère de choix entre plusieurs itinéraires possibles (le plus court, le moins de dénivelé, le plus de sentiers du panel pilote…). Décision validée le 26/11/2026 : le plus court en distance parmi ceux qui respectent le dénivelé accepté et la difficulté maximale.
- *24/11/2026* — Forme de l'ajustement : remplacement d'un sentier, ajout d'un point de passage, choix d'une variante d'itinéraire proposée à l'utilisateur *(distinct d'une éventuelle « variante déclarée » d'un parcours du panel pilote évoquée avec `SPEC-REF-05` et `SPEC-TRAIL-07`)*.
- *26/11/2026* — Ajustement d'un trajet en aller-retour : remplacement symétrique sur les deux passages (aller et retour) ou ajustement indépendant par passage (à préciser à la recette).
- *26/11/2026* — Ajustement qui dépasse le dénivelé accepté ou la difficulté maximale facultative saisie (`SPEC-TRAIL-01`, `REQ-008`) : refus ou simple avertissement. Décision validée le 26/11/2026 : avertissement non bloquant, l'utilisateur garde la main sur son trajet choisi (symétrie avec le dénivelé accepté).
- *24/11/2026* — Prise en compte de l'état des sentiers dans la construction du trajet choisi. Hypothèse retenue : non. Le trajet choisi répond aux critères de l'utilisateur ; la réponse de sécurité est le trajet conseillé, affiché à côté (CR-001/§5.2 n° 6, R-02).

### Critères d'acceptation

- [ ] AC-1 — Tout tronçon du trajet choisi appartient à un sentier du référentiel interne (`CASE-TRAIL-06`).
- [ ] AC-2 — Le trajet construit respecte le dénivelé accepté et, si elle est saisie, la difficulté maximale *(filtre issu de `SPEC-TRAIL-01` / REQ-008, décision validée le 26/11/2026)* (`CASE-TRAIL-07`).
- [ ] AC-3 — Un sentier fermé ou désactivé reste dans le trajet choisi et porte une alerte (`CASE-TRAIL-08`).
- [ ] AC-4 — Un ajustement valide met à jour le trajet et déclenche le recalcul de l'état, des alertes administrateur en cours (REQ-026, R-11), de la difficulté, des heures de passage, de la météo, du verdict, des explications (`SPEC-CALC-07`), du trajet conseillé, des quantités, de l'équipement et des points d'eau (`SPEC-CALC-05`) *(toute validation GPX antérieure est annulée selon `SPEC-GPX-01` AC-4 dans `tdd/specs/export-gpx.md`)* (`CASE-TRAIL-09`).
- [ ] AC-5 — Un ajustement hors référentiel ou discontinu est refusé, sans modifier le trajet (`CASE-TRAIL-10`).
- [ ] AC-6 — *(Décision d'équipe validée le 26/11/2026)* Un ajustement valide qui fait dépasser le dénivelé accepté ou la difficulté maximale facultative saisie (`SPEC-TRAIL-01`) met à jour le trajet et affiche un avertissement non bloquant (cas limite 2) (`CASE-TRAIL-56`).
- [ ] AC-7 — *(Décision d'équipe validée le 26/11/2026)* Lorsque plusieurs itinéraires du référentiel respectent les critères, le trajet choisi retenu est le plus court en distance (cas limite 3) (`CASE-TRAIL-57`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| La spec ne dit pas si la construction évite les sentiers fermés quand un autre itinéraire existe. | Acceptée | Hypothèse ajoutée (l'état n'entre pas dans la construction) ; cas limite 6 ajouté. |
| La liste des recalculs après ajustement oublie la météo, le verdict, le trajet conseillé, les quantités et l'équipement. | Acceptée | Scénario d'ajustement et AC-4 complétés. |
| La difficulté maximale retenue comme filtre dans `SPEC-TRAIL-01` doit aussi borner la construction. | Acceptée | Portée, hypothèse de choix et AC-2 mis à jour. |
| Audit CDC v1.3 (`M-06`, `V-04`) | Acceptée (v4) | En-tête complété (`REQ-032`, et en appui `REQ-008`, `REQ-007`, `REQ-009`, `REQ-012`, `REQ-013`, `REQ-029`) ; `AC-2` qualifié ; entrée datée sur l'ajustement d'un trajet en aller-retour ajoutée dans « Ce qui n'est pas défini ». |
| Audit CDC v1.3 itération 2 (`ANOM-04`, `AJOUT-04`) | Acceptée (v5) | En-tête complété (`REQ-004`, `REQ-005`, `REQ-006`, `REQ-014`) sans `REQ-011` en propriété ; renvoi `SPEC-GPX-01` AC-4 ajouté en Portée, scénario et `AC-4` ; points d'eau et explications ajoutés au scénario d'ajustement et à `AC-4` ; « variante d'itinéraire proposée à l'utilisateur » clarifiée. |
| Audit CDC v1.3 itération 3 (`ANOM-05`) | Acceptée (v6) | Dépassement de la difficulté maximale facultative traité par avertissement non bloquant (`cas limite 2` et « Ce qui n'est pas défini ») ; distinction capacité / affichage du message précisée au `cas limite 4` et appartenance au panel pilote précisée au `cas limite 6` ; recalcul/mise à jour des alertes en cours (`REQ-026`, `R-11`) ajouté en en-tête d'appui, scénario d'ajustement et `AC-4` (`CASE-TRAIL-09`). |
| Audit CDC v1.3 itération 4 (`M-07`, `V-03`) | Acceptée (v7) | `Cas limite 3` harmonisé avec l'hypothèse « le plus court en distance » ; ajout d'`AC-6` (`CASE-TRAIL-56`, avertissement non bloquant du `cas limite 2`) et d'`AC-7` (`CASE-TRAIL-57`, sélection du plus court en distance). |
| Décision d'équipe du 26/11/2026 : sélection du trajet choisi le plus court en distance (`AC-7`) et avertissement non bloquant sur dépassement en ajustement (`AC-6`) | Acceptée (v8) | Choix de construction et d'ajustement confirmés. |

---

## SPEC-TRAIL-03 — Aucun itinéraire valide : contrainte bloquante et parcours proche

**Exigence :** REQ-003, REQ-010 (cas sans trace dans la plage de distance ou de niveau) (avec règle R-01 ; décision CR-001/§5.2 n° 11 intégrée à REQ-003 ; en appui : REQ-004, R-02, REQ-008, REQ-026, R-11 via `SPEC-TRAIL-02`, `SPEC-TRAIL-05` et `SPEC-TRAIL-07`)
**Statut :** revue IA faite
**Version :** v8 (26/11/2026)

### Règle

> Quand aucun itinéraire sur les sentiers du référentiel ne satisfait les critères saisis,
> l'application ne construit pas de trajet approximatif : elle indique quelle contrainte bloque
> et propose un parcours proche réalisable.

### Portée

- Couvre l'identification de la contrainte bloquante : départ et arrivée non reliés par le référentiel, dénivelé accepté insuffisant, difficulté maximale trop basse, point hors référentiel, et, dans le mode de `SPEC-TRAIL-04`, aucune trace dans la plage de distance ou dans la plage de durée du niveau (vérifié via `SPEC-TRAIL-04` AC-4, `CASE-TRAIL-17`).
- Couvre la proposition d'un parcours proche réalisable, qui respecte la règle R-01.
- Couvre le cas où aucun parcours proche n'existe.
- Ne couvre pas la construction nominale → `SPEC-TRAIL-02`.
- Ne couvre pas le trajet conseillé déclenché par un sentier désactivé → `SPEC-TRAIL-07`.

### Scénarios nominaux

```gherkin
Scénario : Dénivelé accepté insuffisant
  Étant donné que le seul itinéraire du référentiel entre « A » et « B » a un dénivelé positif de 1 800 m
  Et une recherche entre « A » et « B » avec un dénivelé accepté de 1 000 m
  Quand l'application cherche un itinéraire
  Alors elle indique que le dénivelé accepté est la contrainte bloquante
  Et elle indique le dénivelé minimal nécessaire, 1 800 m *(précision d'équipe validée le 26/11/2026, hors lettre stricte de REQ-003)*
  Et elle propose un parcours proche réalisable qui respecte 1 000 m de dénivelé

Scénario : Départ et arrivée non reliés par le référentiel
  Étant donné qu'aucun enchaînement de sentiers du référentiel ne relie « A » à « C »
  Quand l'utilisateur lance une recherche entre « A » et « C »
  Alors l'application indique que les deux points ne sont pas reliés par des sentiers officiels balisés
  Et elle propose un parcours proche réalisable depuis « A »

Scénario : Aucune trace dans la plage de distance
  Étant donné que les traces du référentiel depuis « A » mesurent au plus 32 km
  Quand l'utilisateur demande une suggestion de 40 à 50 km depuis « A »
  Alors l'application indique que la distance souhaitée est la contrainte bloquante
  Et elle propose la trace de 32 km, la plus proche de la plage saisie
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Plusieurs contraintes bloquantes simultanées | Toutes les contraintes bloquantes sont indiquées. |
| 2 | Aucun parcours proche réalisable | La contrainte bloquante est indiquée ; un message dit qu'aucun parcours proche n'a été trouvé ; aucun tracé n'est affiché (cas non prévu par REQ-003 ; application de R-01 : aucun tracé hors référentiel). |
| 3 | Point de départ ou d'arrivée trop éloigné de tout sentier du référentiel | La contrainte bloquante est indiquée (libellés indicatifs : « départ hors référentiel » ou « arrivée hors référentiel »). |
| 4 | Parcours proche dont un sentier est désactivé ou porte une alerte R-11 | Le parcours proche est affiché comme un trajet choisi, avec l'alerte du sentier désactivé (`SPEC-TRAIL-02`, AC-3) et les alertes administrateur R-11 en cours (`SPEC-TRAIL-05`, AC-6, REQ-026). Si un sentier désactivé fait partie du panel pilote, il déclenche un trajet conseillé comme pour tout trajet choisi (`SPEC-TRAIL-07`). |
| 5 | Aucune trace dans la plage de distance ou dans la plage de durée du niveau (`SPEC-TRAIL-04` cas limites 1 et 7) | La contrainte bloquante (« distance » ou « niveau ») est indiquée et la trace la plus proche est proposée (vérifié via `SPEC-TRAIL-04` AC-4, `CASE-TRAIL-17`). |

### Ce qui n'est pas défini

- *24/11/2026* — Définition d'un « parcours proche » : même départ et arrivée la plus proche, dénivelé le plus proche, ou même secteur. Hypothèse retenue : on garde le départ et on relâche d'abord l'arrivée, puis on cherche le parcours au dénivelé le plus proche sous la limite acceptée.
- *24/11/2026* — Parcours proche dans le mode de suggestion par distance ou par niveau (`SPEC-TRAIL-04`, cas limites 1 et 7). Hypothèse retenue : on garde le départ et on propose, parmi les traces qui respectent le dénivelé accepté et la difficulté maximale s'ils sont saisis, la trace du référentiel dont la longueur est la plus proche de la plage saisie (pour la distance) ou dont la durée estimée est la plus proche de la plage cible du palier (pour le niveau ; vérifié via `SPEC-TRAIL-04` AC-4, `CASE-TRAIL-17`) (sens de « réalisable », REQ-003).
- *24/11/2026* — Distance maximale entre un lieu saisi et le sentier le plus proche avant de déclarer le point hors référentiel.

### Critères d'acceptation

- [ ] AC-1 — Avec un dénivelé accepté insuffisant, l'application nomme cette contrainte, indique le dénivelé minimal nécessaire *(précision d'équipe validée le 26/11/2026, hors lettre stricte de REQ-003)* et propose un parcours proche (`CASE-TRAIL-11`).
- [ ] AC-2 — Avec un départ et une arrivée non reliés, l'application le dit et propose un parcours proche sur sentiers du référentiel (`CASE-TRAIL-12`).
- [ ] AC-3 — Sans parcours proche, seul le message est affiché, sans tracé inventé (`CASE-TRAIL-13`).
- [ ] AC-4 — Quand plusieurs contraintes bloquent, toutes sont indiquées (`CASE-TRAIL-38`).
- [ ] AC-5 — Un départ ou une arrivée trop éloigné de tout sentier du référentiel est signalé comme contrainte bloquante (libellés indicatifs : « départ hors référentiel » ou « arrivée hors référentiel ») (`CASE-TRAIL-39`).
- [ ] AC-6 — Quand la difficulté maximale saisie est trop basse pour tout itinéraire, l'application nomme cette contrainte et propose un parcours proche (`CASE-TRAIL-40`).
- [ ] AC-7 — Un parcours proche affiché comme trajet choisi présente les alertes de sentier fermé ou désactivé (`SPEC-TRAIL-02` AC-3) ainsi que les alertes administrateur en cours (`SPEC-TRAIL-05` AC-6, REQ-026, R-11) (`CASE-TRAIL-50`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| `SPEC-TRAIL-04` (cas limite 1) renvoie ici pour la contrainte « distance », que la portée ne couvrait pas ; l'hypothèse de parcours proche (relâcher l'arrivée) ne s'applique pas à ce mode. | Acceptée | Contrainte « distance » ajoutée à la portée, scénario et hypothèse propres au mode par distance ajoutés, REQ-010 cité dans l'en-tête. Le critère reste vérifié par `SPEC-TRAIL-04`, AC-4. |
| La difficulté maximale (`SPEC-TRAIL-01`) peut aussi être une contrainte bloquante. | Acceptée | Ajoutée à la portée. |
| Le cas limite 4 ne dit pas si un sentier désactivé du parcours proche déclenche un trajet conseillé. | Acceptée | Cas limite 4 complété. |
| Validation itération 2 (C-11) : R-07 (sources de données) cité à tort pour le refus d'un tracé inventé. | Acceptée (ajustée) | Fondement réduit à R-01 ; REQ-003 non cité, ce cas n'y étant pas prévu. |
| Validation itération 2 (C-12, V-04) : cas limites 1 et 3 et contrainte « difficulté maximale » sans AC ; contrainte « niveau » absente. | Acceptée | AC-4 (`CASE-TRAIL-38`), AC-5 (`CASE-TRAIL-39`), AC-6 (`CASE-TRAIL-40`) ajoutés ; plage de durée du niveau ajoutée à la portée. |
| Audit CDC v1.3 (`M-01`, `M-07`) | Acceptée (v5) | Retrait de la mention de zone ouverte obsolète ; qualification du dénivelé minimal nécessaire dans `AC-1` et scénario 1 ; symétrisation départ/arrivée hors référentiel (cas limite 3 et `AC-5`, libellés indicatifs) ; renvoi explicite à `SPEC-TRAIL-04` `AC-4` (`CASE-TRAIL-17`) pour la contrainte de niveau (cas limite 5 et « Ce qui n'est pas défini »). |
| Audit CDC v1.3 itération 2 (`ANOM-06`, `AJOUT-03`) | Acceptée (v6) | En-tête élargi à distance ou niveau (`REQ-010`) et `REQ-026`/`R-11` en appui ; cas limite 4 complété sur les alertes `R-11` (`SPEC-TRAIL-05` AC-6) ; `AC-7` (`CASE-TRAIL-50`) ajouté. |
| Audit CDC v1.3 itération 4 (`M-06`) | Acceptée (v7) | En-tête complété en appui par `REQ-004`, `R-02` et `REQ-008` mobilisés au `cas limite 4` et à `AC-7`. |
| Décision d'équipe du 26/11/2026 : maintien de l'affichage du dénivelé minimal nécessaire (`AC-1`) | Acceptée (v8) | Précision ergonomique d'équipe validée pour aider l'utilisateur à ajuster sa contrainte bloquante. |

---

## SPEC-TRAIL-04 — Suggestion de trace par distance ou par niveau

**Exigence :** REQ-010 (avec REQ-001 pour l'heure de départ, REQ-002 pour le type de sortie, REQ-005 pour la durée estimée via `SPEC-CALC-01` ; règles R-01, R-02, R-03, R-17, R-18, R-20 ; contrainte 4 du CDC §7 ; en appui : REQ-008 pour le filtre de difficulté maximale, REQ-115 et `SPEC-ARCH-05` dans `tdd/specs/architecture.md` pour le paramétrage de la plage de durée cible)
**Statut :** revue IA faite
**Version :** v11 (26/11/2026)

### Règle

> Second mode de recherche : depuis un point de départ, l'application suggère une trace sur
> sentiers officiels balisés qui correspond à une distance souhaitée (par exemple 40 à 50 km)
> ou à un niveau souhaité. La trace suggérée devient le trajet choisi et suit ensuite les mêmes
> règles que dans le mode départ → arrivée.

### Portée

- Couvre la saisie d'un point de départ, d'une heure de départ, du type de sortie (aller simple ou aller-retour) et d'une distance souhaitée ou du mode par niveau souhaité (niveau souhaité pré-rempli depuis la VMA et modifiable par l'utilisateur, décision validée le 26/11/2026), pour le jour même.
- Couvre la suggestion d'une trace sur sentiers du référentiel (R-01).
- Couvre la saisie facultative du dénivelé accepté et de la difficulté maximale (REQ-008).
- Couvre le pré-remplissage du niveau souhaité à partir du palier de VMA (R-20) ou d'un niveau par défaut signalé quand la VMA est absente (niveau par défaut : `SPEC-CALC-02` dans `tdd/specs/calculs.md`, déduit de la VMA par défaut, R-17), modifiable par l'utilisateur conformément à « niveau souhaité » de REQ-010 *(option b validée le 26/11/2026 par conformité littérale avec REQ-010)*.
- Ne couvre pas la construction départ → arrivée → `SPEC-TRAIL-02`.
- Ne couvre pas l'état des sentiers et le trajet conseillé, identiques aux deux modes → `SPEC-TRAIL-05`, `SPEC-TRAIL-07`.
- Ne couvre pas la contrainte bloquante et la trace proche quand aucune trace ne convient → `SPEC-TRAIL-03`.
- Ne couvre pas le calcul des paliers de VMA → domaine `CALC` (`SPEC-CALC-02`, `tdd/specs/calculs.md`) et paramétrage `ARCH` (REQ-115, `SPEC-ARCH-05` dans `tdd/specs/architecture.md`).

### Scénarios nominaux

```gherkin
Scénario : Suggestion par distance
  Étant donné un utilisateur connecté
  Quand il choisit le mode « suggestion par distance »
  Et qu'il saisit le départ « La Possession », l'heure de départ 07h12 et une distance de 40 à 50 km
  Et qu'il lance la recherche
  Alors l'application suggère une trace sur sentiers du référentiel
  Et la longueur de la trace est comprise entre 40 et 50 km
  Et la trace devient le trajet choisi

# Option (b) validée le 26/11/2026, conforme à « niveau souhaité » (REQ-010) : niveau pré-rempli depuis la VMA (R-20 / R-17) et modifiable par l'utilisateur
Scénario : Suggestion par niveau, VMA renseignée
  Étant donné un utilisateur dont la VMA le place au palier « confirmé » (palier d'exemple de `SPEC-CALC-02`)
  Quand il demande une suggestion par niveau depuis « La Possession » avec le niveau souhaité pré-rempli « confirmé » (ou un autre niveau souhaité qu'il sélectionne)
  Et qu'il n'a saisi aucune difficulté maximale
  Alors l'application suggère une trace dont la durée estimée, sur toute la sortie, est comprise dans la plage de durée cible du niveau souhaité retenu
  Et le niveau souhaité ou la VMA n'agit pas sur la cotation de la trace (R-20)

Scénario : Suggestion par niveau, VMA absente
  Étant donné un utilisateur sans VMA dans son profil
  Quand il ouvre le mode « suggestion par niveau »
  Alors l'application pré-remplit le niveau souhaité avec le niveau par défaut et l'avertit qu'une valeur par défaut est utilisée (R-17)
  Et l'utilisateur peut lancer la recherche avec ce niveau ou en sélectionner un autre
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Aucune trace du référentiel dans la plage de distance | Comportement de `SPEC-TRAIL-03` : la contrainte « distance » est indiquée et la trace à la distance la plus proche de la plage est proposée. |
| 2 | Distance minimale supérieure à la distance maximale | Saisie refusée avec un message. |
| 3 | En mode distance, borne de distance absente (non renseignée), nulle, négative ou non numérique | Saisie refusée avec un message. |
| 4 | Distance et niveau saisis ensemble | Choix mutuellement exclusif entre distance souhaitée et niveau souhaité, conforme au « ou » de REQ-010 : une saisie simultanée est empêchée ou refusée avec un message *(décision validée le 26/11/2026, voir « Ce qui n'est pas défini »)*. |
| 5 | Plusieurs traces conviennent | Une seule trace est suggérée. Par distance : celle dont la longueur est la plus proche du milieu de la plage *(décision validée le 26/11/2026)*. Par niveau : celle dont la durée estimée est la plus proche du milieu de la plage cible du niveau souhaité retenu *(décision validée le 26/11/2026, voir « Ce qui n'est pas défini »)*. |
| 6 | Heure de départ absente, invalide ou modifiée et déjà passée | Mêmes règles que `SPEC-TRAIL-01` (cas limites 3 et 3 bis, AC-1 et AC-4). |
| 7 | Aucune trace dont la durée estimée est dans la plage du niveau souhaité retenu | Comportement de `SPEC-TRAIL-03` : la contrainte « niveau » est indiquée et la trace dont la durée estimée est la plus proche de la plage est proposée. |
| 8 | Point de départ absent ou non renseigné, date autre que le jour même ou départ hors de La Réunion | Mêmes contrôles communs que `SPEC-TRAIL-01` (cas limites 1, 5 et 6, AC-3 et AC-4 : départ obligatoire, R-18 et contrainte 4). |
| 9 | Dénivelé accepté facultatif renseigné avec une valeur nulle, négative ou non numérique | Saisie refusée avec un message (`SPEC-TRAIL-01` cas limite 4 et AC-4 ; caractère strictement positif si renseigné : décision d'équipe validée le 26/11/2026). |

### Ce qui n'est pas défini

- *24/11/2026* — Forme de la distance : une valeur avec tolérance, ou une plage saisie par l'utilisateur. Hypothèse retenue : une plage minimum–maximum, sans tolérance paramétrable. Le « environ » de REQ-010 est couvert par la proposition de la trace la plus proche (`SPEC-TRAIL-03`) quand aucune trace n'est dans la plage.
- *24/11/2026* — Trace suggérée : aller simple vers une arrivée choisie par l'application, boucle, ou aller-retour. Hypothèse retenue : l'utilisateur choisit aussi aller simple ou aller-retour (REQ-002), ce qui rend applicable le filtre « type de sortie » du trajet conseillé (`SPEC-TRAIL-07`, AC-3) ; la distance saisie porte sur toute la sortie ; en aller-retour, le retour se fait par le même tracé inversé (`SPEC-TRAIL-01`).
- *26/11/2026* — Correspondance entre le niveau souhaité et les traces suggérées. R-20 dit que le profil influe sur le temps de parcours, pas sur la difficulté : le niveau doit-il filtrer par cotation, par distance ou par durée estimée ? Décision validée le 26/11/2026, conforme à R-20 : le niveau (palier pré-rempli depuis la VMA ou choisi) borne la **durée estimée** de la trace sur toute la sortie (aller et retour en aller-retour ; calculée par `CALC`, REQ-005), jamais sa cotation, selon une correspondance paramétrable palier → **plage de durée cible [durée min ; durée max]**. Le palier n'agit jamais sur la cotation (R-20) ; seule une difficulté maximale saisie par l'utilisateur peut écarter une trace par sa cotation. *(Extension d'équipe validée le 26/11/2026 hors liste littérale de REQ-115, centralisée dans `SPEC-ARCH-05` de `tdd/specs/architecture.md` ; les valeurs chiffrées des plages par palier relèvent du paramétrage et de la recette.)*
- *26/11/2026* — « Niveau souhaité » (REQ-010) : **décision validée le 26/11/2026 en faveur de l'option (b)** (niveau pré-rempli depuis la VMA ou le niveau par défaut signalé `R-17`, et modifiable librement par l'utilisateur conformément au mot « souhaité » de REQ-010 et aux personas CDC), assurant la cohérence avec la Portée.
- *26/11/2026* — Combinaison distance + niveau dans une même demande : décision validée le 26/11/2026, conforme au « ou » de REQ-010 = choix mutuellement exclusif entre distance et niveau.
- *26/11/2026* — Critère de choix entre plusieurs traces. Le critère de `SPEC-TRAIL-02` (le plus court) n'a pas de sens pour une plage de distance : il retiendrait toujours une trace proche du minimum. Décision validée le 26/11/2026 : par distance, la trace la plus proche du milieu de la plage (`AC-7`) ; par niveau, la trace dont la durée estimée est la plus proche du milieu de la plage cible du niveau souhaité retenu (`AC-8`).
- *24/11/2026* — Critères de ce mode nécessaires aux règles communes. REQ-010 ne cite que la distance ou le niveau, mais l'état des sentiers et le trajet conseillé dépendent des heures de passage (R-02, R-03). Hypothèse retenue : l'heure de départ est saisie comme dans `SPEC-TRAIL-01` (pré-remplie avec l'heure courante) ; le dénivelé accepté et la difficulté maximale sont facultatifs dans ce mode.
- *24/11/2026* — Prise en compte de l'état des sentiers dans la suggestion. Hypothèse retenue : non, comme pour la construction du trajet choisi (`SPEC-TRAIL-02`, « Ce qui n'est pas défini ») ; une trace suggérée qui emprunte un sentier désactivé suit `SPEC-TRAIL-05` et `SPEC-TRAIL-07`.

### Critères d'acceptation

- [ ] AC-1 — Une suggestion par distance renvoie une trace sur sentiers du référentiel dont la longueur, sur toute la sortie, est dans la plage saisie (`CASE-TRAIL-14`).
- [ ] AC-2 — *(Option b validée le 26/11/2026, conforme à « niveau souhaité » de REQ-010)* Le niveau souhaité est pré-rempli depuis le palier de VMA (`R-20`) et modifiable par l'utilisateur (`REQ-010`) ; la trace suggérée par niveau a une durée estimée (`SPEC-CALC-01`), sur toute la sortie, comprise dans la plage de durée cible du niveau souhaité retenu *(extension hors liste littérale de REQ-115 validée le 26/11/2026, centralisée dans `SPEC-ARCH-05`)* ; le niveau ou la VMA n'agit jamais sur la cotation (`R-20`) ; seule une difficulté maximale saisie par l'utilisateur (`SPEC-TRAIL-01`) peut écarter une trace par sa cotation (`CASE-TRAIL-15`).
- [ ] AC-3 — *(Option b validée le 26/11/2026)* Sans VMA, le niveau souhaité est pré-rempli avec le niveau par défaut (`SPEC-CALC-02`, déduit de la VMA par défaut, `R-17`), l'utilisateur en est averti et peut conserver ce niveau ou en sélectionner un autre (`CASE-TRAIL-16`).
- [ ] AC-4 — Sans trace possible dans la plage, la contrainte est indiquée et une trace proche est proposée (`CASE-TRAIL-17`).
- [ ] AC-5 — *(Extensions de cohérence inter-domaines validées le 26/11/2026 pour heure/type/filtres, hors lettre stricte de REQ-010 ; point de départ obligatoire requis par REQ-010)* Un point de départ absent ou non renseigné (`SPEC-TRAIL-01` cas limite 1 et AC-4), ou situé hors de La Réunion (`SPEC-TRAIL-01` cas limite 6 et AC-4, contrainte 4), bloque la recherche avec un message ; toute date forcée autre que celle du jour est ramenée au jour même et n'est jamais prise en compte, sans blocage (`SPEC-TRAIL-01` cas limite 5 et AC-3, R-18) ; l'heure de départ est pré-remplie, saisie et contrôlée comme dans le mode départ → arrivée (`SPEC-TRAIL-01` cas limites 3 et 3 bis, AC-1 et AC-4), le type de sortie (aller simple ou aller-retour) est choisi par l'utilisateur, et tous deux servent au calcul des heures de passage de la trace suggérée ; le dénivelé accepté (refusé s'il est renseigné avec une valeur nulle, négative ou non numérique, `SPEC-TRAIL-01` cas limite 4 et AC-4) et la difficulté maximale, s'ils sont saisis, sont transmis comme filtres (`CASE-TRAIL-33`).
- [ ] AC-6 — En mode distance, une plage de distance incomplète ou invalide (borne absente/non renseignée, minimum supérieur au maximum, valeur nulle, négative ou non numérique) est refusée avec un message (`CASE-TRAIL-41`).
- [ ] AC-7 — *(Décision validée le 26/11/2026)* Quand plusieurs traces conviennent, la trace suggérée par distance est celle dont la longueur est la plus proche du milieu de la plage (`CASE-TRAIL-42`).
- [ ] AC-8 — *(Décision validée le 26/11/2026)* Quand plusieurs traces conviennent en mode niveau, la trace suggérée est celle dont la durée estimée est la plus proche du milieu de la plage cible du niveau souhaité retenu (`CASE-TRAIL-51`).
- [ ] AC-9 — *(Décision validée le 26/11/2026, conforme au « ou » de REQ-010)* La recherche par distance et la recherche par niveau sont mutuellement exclusives ; la saisie simultanée des deux critères est empêchée ou refusée avec un message (`CASE-TRAIL-52`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Le cas limite 1 renvoie à `SPEC-TRAIL-03`, qui ne couvrait pas la contrainte « distance ». | Acceptée | Portée de `SPEC-TRAIL-03` complétée ; renvoi ajouté dans la portée. |
| Le cas limite 5 reprend le critère « le plus court », sans objet pour une plage de distance. | Acceptée | Critère propre au mode distance (milieu de la plage) ; critère du mode niveau laissé ouvert. |
| La portée et les scénarios supposent un niveau déduit de la VMA, alors que la question restait ouverte sans hypothèse. | Acceptée | Hypothèse ajoutée, avec réserve sur le mot « souhaité » de REQ-010. |
| Aucune heure de départ n'est saisie dans ce mode : les heures de passage, l'état des sentiers et le trajet conseillé ne peuvent pas être calculés. | Acceptée | Heure de départ ajoutée (portée, scénario, cas limite 6, hypothèse, AC-5 → `CASE-TRAIL-33`, numéro ajouté à la suite). |
| Validation itération 1 (A-16, critique) : AC-2 « tient compte du palier » n'est pas testable. | Acceptée | Hypothèse conforme à R-20 (niveau → durée cible, jamais cotation) ; scénario et AC-2 réécrits ; paramètre « durée cible par palier » inscrit comme extension hors REQ-115 (centralisée depuis dans `SPEC-ARCH-05`). |
| Validation itération 1 (A-15, A-17, V-05) : tolérance de distance, type de sortie, état des sentiers dans la suggestion. | Acceptée (A-15 sans tolérance) | Tolérance rejetée (hors REQ-115) ; type de sortie ajouté (portée, hypothèse, AC-5) ; hypothèse sur l'état des sentiers alignée sur `SPEC-TRAIL-02`. |
| Validation itération 2 (C-03, C-04, V-04) : « compatible avec la durée cible » sans oracle ; contradiction avec la difficulté maximale facultative ; cas sans trace dans la plage de durée. | Acceptée | Plage de durée cible [min ; max] sur toute la sortie (hypothèse, AC-2, scénario ; paramètre hors REQ-115) ; formulation R-20 corrigée ; cas limite 7 ajouté. |
| Validation itération 2 (C-05) : « niveau par défaut » absent du CDC. | Partiellement acceptée | Terme conservé (défini dans `SPEC-CALC-02`, déduit de la VMA par défaut, R-17) ; renvoi ajouté dans la portée et AC-3. |
| Validation itération 2 (C-06 a, C-15 a, V-06) : filtres facultatifs absents de la portée et d'AC-5 ; REQ-005 non cité ; cas limites 2, 3 et 5 sans AC. | Acceptée | Portée et AC-5 complétés ; REQ-005 ajouté à l'en-tête ; AC-6 (`CASE-TRAIL-41`) et AC-7 (`CASE-TRAIL-42`) ajoutés. |
| Validation du 25/11/2026, nouvelle session (C-3, C-14) : « niveau souhaité » restreint sans arbitrage ; origine du palier « confirmé ». | Acceptée (v5) | Hypothèse maintenue en attente d'arbitrage client sur « niveau souhaité » et le critère de choix par niveau ; origine du palier précisée dans le scénario. |
| Audit CDC v1.3 (`C-03`, `M-08`, `M-02`) | Acceptée (v6) | Alternative « niveau souhaité » rouverte sans trancher contre `REQ-010` ; scénarios niveau, `AC-2`, `AC-3`, `AC-5`, `AC-7` qualifiés conditionnels / à valider à la recette ; ajout `contrainte 4`, cas limite 8 (`R-18` / `contrainte 4`), renvoi `SPEC-ARCH-05` et options par défaut distance+niveau / départage par niveau ; retrait des identifiants `ARB-*`. |
| Audit CDC v1.3 itération 2 (`ANOM-02`, `ANOM-05`) | Acceptée (v7) | En-tête complété (`REQ-008`, `REQ-115`) sans `REQ-003` en propriété ; contradiction `Portée` / « niveau souhaité » levée en retenant le pré-remplissage VMA modifiable conforme à `REQ-010` (alternative non modifiable maintenue en arbitrage client) ; cas limite 6 complété (`AC-4`) ; contrôle du départ absent ajouté (cas limite 8, `AC-5`) ; hypothèses fermes et `AC-8` (`CASE-TRAIL-51`) / `AC-9` (`CASE-TRAIL-52`) ajoutés pour les cas limites 5 et 4. |
| Audit CDC v1.3 itération 3 (`ANOM-04`) | Acceptée (v8) | Précision « , sur toute la sortie, » ajoutée à `AC-1` (`CASE-TRAIL-14`) ; renvois du `cas limite 6` et d'`AC-5` complétés vers `SPEC-TRAIL-01` `cas limites 3 et 3 bis`. |
| Audit CDC v1.3 itération 4 (`C-01`, `V-04`, `M-07`) | Acceptée (v9) | Réécriture d'`AC-5` (`CASE-TRAIL-33`) pour dissocier le blocage (départ absent ou hors de La Réunion, `contrainte 4`, `AC-4`) du renvoi au jour même sans blocage (date autre que le jour même, `R-18`, `SPEC-TRAIL-01` cas limite 5 et `AC-3`) ; ajout du `cas limite 9` et du contrôle dans `AC-5` pour une saisie invalide du dénivelé accepté facultatif. |
| Audit CDC v1.3 itération 5 (`ANOM-04`) | Acceptée (v10) | Ajout de la borne de distance absente (non renseignée) en mode distance au `cas limite 3` et à `AC-6` (`CASE-TRAIL-41`). |
| Décision d'équipe du 26/11/2026 : option (b) retenue pour le niveau souhaité pré-rempli modifiable (`AC-2`, `AC-3`), plage de durée cible par palier (`SPEC-ARCH-05`), exclusion mutuelle (`AC-9`), départage au milieu de la plage (`AC-7`, `AC-8`) et reprise des contrôles communs (`AC-5`) | Acceptée (v11) | Conformité littérale avec « niveau souhaité » de `REQ-010` et harmonisation inter-modes avec `SPEC-TRAIL-01`. |

---

## SPEC-TRAIL-05 — État de chaque sentier emprunté

**Exigence :** REQ-004, REQ-026 (partiel : affichage sur le trajet choisi et le trajet conseillé ; avec `ADMIN`) (avec règles R-02, R-03, R-06, R-07, R-08, R-11 ; REQ-103, REQ-104 ; en appui : REQ-021, REQ-022, REQ-023, R-05, R-19, REQ-107)
**Statut :** revue IA faite
**Version :** v16 (26/11/2026)

### Règle

> Pour chaque sentier emprunté, l'application affiche son état (ouvert, fermé, ou désactivé par
> une règle de sécurité) et la date de cette information. Un sentier est disponible par défaut.
> Il est désactivé quand il est déclaré fermé ou quand l'une de ses règles de sécurité est
> déclenchée, à partir des données qu'elle utilise. Les données de prévision sont celles de la
> zone météo traversée, à l'heure estimée de passage (R-03). Un état forcé par
> l'administrateur remplace l'information reçue automatiquement.

Au sens de R-02, un sentier *désactivé* est un sentier affiché « fermé » ou « désactivé par une règle de sécurité » (REQ-004). Une alerte rattachée par l'administrateur (R-11) s'affiche sans désactiver le sentier : seule une fermeture (source ou forçage) ou une règle de sécurité le désactive (R-02). Une alerte R-11 est affichée si elle est en cours à l'instant de l'affichage, même si elle expire avant l'heure estimée de passage (décision d'arbitrage des 25–26/11/2026).

Au sens de R-08, l'« information reçue automatiquement » que remplace un forçage est l'état reçu de la source ; les règles de sécurité continuent de s'appliquer à un sentier forcé, y compris forcé « ouvert » (décision d'arbitrage des 25–26/11/2026 : lecture restrictive). L'administrateur ne peut donc pas lever par un forçage une désactivation par règle de sécurité. Ordre de priorité : l'état forcé en cours remplace l'état reçu de la source ; les règles de sécurité sont ensuite évaluées sur cet état. Un état « ouvert » (reçu ou forcé) dont une règle est déclenchée est affiché « désactivé par une règle de sécurité » (cas limite 7) ; un état « fermé » (reçu ou forcé) reste affiché « fermé », la règle déclenchée étant mentionnée dans l'alerte (cas limite 6). Conformément à `SPEC-REF-06` cas limite 8 (`tdd/specs/referentiels.md`), toute saisie manuelle faute de source automatique (CDC §1) relève de ce mécanisme unique de forçage administrateur (R-08, REQ-021, `SPEC-ADMIN-02`). Conformément à `SPEC-CALC-06` et `SPEC-CALC-07` (`tdd/specs/calculs.md`), l'**auteur** et le **motif** enregistrés au titre de R-08 restent internes à l'administration et ne sont jamais affichés à l'utilisateur final *(précision d'équipe / protection des données validée le 26/11/2026, alignée sur `SPEC-CALC-06` et `SPEC-CALC-07`, hors lettre explicite de R-08)* ; seuls l'état forcé et sa date sont exposés.

**Primauté d'une désactivation établie (R-02, R-08).** Une fermeture connue (état « fermé » reçu d'une source disponible et à jour, ou forçage « fermé » en cours) ou une règle de sécurité déclenchée désactive toujours le sentier, même si une autre information manque. Un forçage en cours remplace l'état d'une source indisponible ou périmée. Une règle déclenchée désactive aussi un sentier dont l'état de la source est inconnu. L'information manquante reste signalée (R-07). L'état inconnu ne s'applique qu'en l'absence de fermeture connue et de règle déclenchée. Lorsqu'un dernier état « fermé » reçu d'une source devient périmé sans forçage actif ni règle déclenchée (décision d'équipe du 26/11/2026), aucune désactivation n'est maintenue sur cette donnée périmée : le sentier bascule sur « inconnu — source indisponible » avec la date de la dernière information connue (REQ-104) et invite l'utilisateur à vérifier l'état avant de partir.

**Traçabilité :** les décisions d'arbitrage du 25/11/2026 (état inconnu, lecture restrictive du forçage R-08 et instant d'évaluation d'une alerte R-11) et les décisions d'équipe du 26/11/2026 (bascule d'un dernier état « fermé » devenu périmé, protection auteur/motif R-08, règle sur heure non estimable et `cas limite 3 bis`) sont validées dans cette spec (y compris l'acceptation de l'enjeu de sécurité ci-dessous).

Sentier à *état inconnu* (décision d'arbitrage des 25–26/11/2026) : ce terme désigne, dans cette spec et dans `SPEC-TRAIL-07`, un sentier, sans fermeture connue ni règle déclenchée, dont la source d'état est indisponible ou périmée sans forçage en cours, ou dont une règle de sécurité n'est pas évaluable. Une règle est non évaluable quand une donnée qu'elle utilise manque ou est périmée (prévision, pluie récente, rattachement d'un tronçon à une zone météo), ou quand l'heure de passage qui lui est nécessaire n'est pas estimable (décision validée le 26/11/2026, voir « Ce qui n'est pas défini »). L'état est affiché « inconnu — source indisponible » (pour la source d'état) ou la règle « non évaluable » (pour une donnée de règle manquante ou périmée) : c'est la forme du message R-07 / REQ-103, pas un quatrième état métier. Le message d'indisponibilité nomme le sentier et son secteur (R-07, REQ-103) et invite l'utilisateur à vérifier l'état avant de partir ; aucun état ni aucune valeur n'est inventé. Ce sentier à *état inconnu* n'est pas désactivé au sens de R-02 : dans le trajet choisi, il ne déclenche pas de trajet conseillé (question a) ; dans la recherche d'alternative, il écarte tout candidat au trajet conseillé qui l'emprunte (question b, `SPEC-TRAIL-07`, cas limites 3 et 8). L'exclusion d'un candidat à état inconnu est plus stricte que la disponibilité par défaut de R-02 (choix de prudence d'équipe validé). L'enjeu de sécurité de la question a est accepté : l'utilisateur peut partir sur un sentier réellement fermé sans alternative proposée ; le message d'indisponibilité est la seule protection.

*Cas distinct — sentier sans aucune source rattachée ni donnée d'état jamais reçue (cas limite 3 bis)* : en l'absence de forçage actif et de règle déclenchée, un tel sentier reste **disponible par défaut** (R-02), sans date inventée, et affiche au titre de REQ-004 le libellé indicatif « aucune information d'état — disponible par défaut » *(sans inventer d'état confirmé « ouvert » ; libellé distinct de « inconnu — source indisponible », décision validée le 26/11/2026 et alignée sur `SPEC-REF-06` `AC-4` / `CASE-REF-34` dans `tdd/specs/referentiels.md`)* (`SPEC-REF-06` cas limite 2). Dans le trajet choisi, il ne déclenche pas de trajet conseillé ; en vertu de la disponibilité par défaut de R-02, il reste admissible comme candidat au trajet conseillé dans `SPEC-TRAIL-07` *(décision validée le 26/11/2026)*.

### Portée

- Couvre la détermination de l'état effectif d'un sentier pour un passage donné.
- Couvre l'ordre de priorité entre état forcé par l'administrateur, état reçu de la source et règles de sécurité.
- Couvre l'affichage de l'état et de sa date, et l'alerte sur un sentier fermé ou désactivé.
- Couvre le cas d'une source d'état, ou d'une donnée utilisée par une règle, indisponible, périmée ou jamais reçue (R-07).
- Couvre l'évaluation déterministe des règles de sécurité des sentiers pour la désactivation d'un sentier (`R-02`) exclusivement par des règles fixes, jamais par une IA (R-05, REQ-107, `CR-001/§5.2 n° 4`). *(Répartition des responsabilités sur les critères de sécurité du panel pilote : `SPEC-REF-05` dans `tdd/specs/referentiels.md` couvre le contenu, les seuils détaillés et l'enregistrement du statut de validation dans le référentiel selon `REQ-023` et `R-06` ; `SPEC-TRAIL-05` couvre leur évaluation déterministe pour la désactivation d'un sentier ainsi que la vérification documentaire des citations publiques `R-05` et de l'attestation de validation client via `AC-10` / `CASE-TRAIL-55` ; `SPEC-CALC-06` dans `tdd/specs/calculs.md` couvre l'évaluation/combinaison des règles pour le verdict du parcours sans désactivation, selon `REQ-029` et `R-19`.)*
- Couvre la vérification documentaire de la citation des références publiques (`R-05`) et de l'attestation de validation client à la recette pour les règles de sécurité des sentiers du panel pilote (`AC-10` / `CASE-TRAIL-55`, en cohérence avec `SPEC-CALC-08` AC-4 dans `tdd/specs/calculs.md` ; consolidation sous `tdd/docs/` ouverte en « Ce qui n'est pas défini »).
- Ne couvre pas le rattachement d'un tronçon à une zone météo → `SPEC-METEO-02` (`tdd/specs/sources-meteo.md`, R-03, REQ-108).
- Couvre l'affichage, pour chaque sentier emprunté par le trajet choisi ou le trajet conseillé, des alertes en cours que l'administrateur y a rattachées (ex. : éboulement signalé, travaux) (REQ-026, R-11).
- Ne couvre pas l'affichage des alertes en cours sur la page d'un sentier → `SPEC-TRAIL-08`.
- Ne couvre pas la saisie du forçage par l'administrateur → domaine `ADMIN` (`SPEC-ADMIN-02` dans `tdd/specs/administration.md`, REQ-021).
- Ne couvre pas le contenu, les seuils détaillés et l'enregistrement du statut de validation des critères de sécurité de chaque sentier dans le référentiel → domaine `REF` (`SPEC-REF-05` `AC-6` / `CASE-REF-30` dans `tdd/specs/referentiels.md`, REQ-023, R-06).
- Ne couvre pas la collecte des états et des prévisions → domaine `METEO` (`tdd/specs/sources-meteo.md`).
- Ne couvre pas le paramétrage de l'âge maximal d'une donnée → domaine `ARCH` (`SPEC-ARCH-05` dans `tdd/specs/architecture.md`, REQ-115).
- Ne couvre pas la création, la modification et le retrait de ces alertes → domaine `ADMIN` (`SPEC-ADMIN-03`, `SPEC-ADMIN-04` dans `tdd/specs/administration.md`, REQ-022).

### Scénarios nominaux

```gherkin
Scénario : Sentier ouvert sans règle déclenchée
  Étant donné un sentier « S1 » déclaré ouvert par la source le 24/11/2026 à 06h00
  Et qu'aucune de ses règles de sécurité n'est déclenchée à l'heure estimée de passage
  Quand le trajet choisi est affiché
  Alors « S1 » est affiché « ouvert », avec la date « 24/11/2026 06h00 »

Scénario : Sentier désactivé par une règle de sécurité
  Étant donné un sentier « S2 » du panel pilote avec une règle « radier submersible »
  Et que la pluie prévue sur sa zone à l'heure estimée de passage dépasse le seuil de cette règle
  Quand le trajet choisi est affiché
  Alors « S2 » est affiché « désactivé par une règle de sécurité »
  Et l'alerte indique la règle déclenchée et l'heure de passage concernée
  Et la date affichée est celle de la prévision météo utilisée

Scénario : État forcé par l'administrateur
  Étant donné un sentier « S3 » déclaré ouvert par la source
  Et que l'administrateur a forcé « S3 » à l'état fermé jusqu'au 25/11/2026
  Quand le trajet choisi est affiché le 24/11/2026
  Alors « S3 » est affiché « fermé », avec la date du forçage
  Et une alerte signale que « S3 » est fermé (REQ-004, R-02)

Scénario : Alerte administrateur sur un sentier emprunté
  Étant donné un sentier « S4 » déclaré ouvert par la source
  Et que l'administrateur a rattaché à « S4 » l'alerte « éboulement signalé », en cours jusqu'au 26/11/2026
  Quand le trajet choisi qui emprunte « S4 » est affiché le 24/11/2026
  Alors l'alerte « éboulement signalé » est affichée pour « S4 »
  Et « S4 » reste affiché « ouvert » et n'est pas désactivé

Scénario : Alerte administrateur sur un sentier du trajet conseillé
  Étant donné un trajet conseillé qui emprunte le sentier « S4 »
  Et une alerte en cours rattachée par l'administrateur à « S4 »
  Quand le trajet conseillé est affiché
  Alors l'alerte est affichée pour « S4 »

Scénario : Forçage « ouvert » et règle de sécurité déclenchée (décision du 25/11/2026)
  Étant donné un sentier « S2 » du panel pilote déclaré fermé par la source
  Et que l'administrateur a forcé « S2 » à l'état ouvert
  Et que la pluie prévue à l'heure estimée de passage dépasse le seuil de sa règle « radier submersible »
  Quand le trajet choisi est affiché
  Alors « S2 » est affiché « désactivé par une règle de sécurité »
  Et l'alerte nomme la règle, l'heure de passage et mentionne le forçage « ouvert » et sa date

Scénario : Forçage « fermé » et source d'état indisponible
  Étant donné un sentier « S8 » dont la source d'état est indisponible
  Et que l'administrateur a forcé « S8 » à l'état fermé, forçage en cours
  Quand le trajet choisi est affiché
  Alors « S8 » est affiché « fermé », avec la date du forçage
  Et une alerte signale que « S8 » est fermé (REQ-004, R-02)
  Et « S8 » est désactivé

Scénario : Règle déclenchée et source d'état indisponible
  Étant donné un sentier « S9 » du panel pilote dont la source d'état est indisponible, sans forçage
  Et qu'une de ses règles de sécurité est déclenchée
  Quand le trajet choisi est affiché
  Alors « S9 » est affiché « désactivé par une règle de sécurité »
  Et un message signale que la source d'état est indisponible

Scénario : Règle déclenchée et autre règle non évaluable
  Étant donné un sentier « S10 » du panel pilote avec deux règles de sécurité
  Et que la première est déclenchée
  Et qu'une donnée utilisée par la seconde est indisponible
  Quand le trajet choisi est affiché
  Alors « S10 » est désactivé
  Et l'alerte nomme la règle déclenchée
  Et la seconde règle est affichée « non évaluable »

Scénario : Évaluation déterministe des règles de sécurité sans IA (R-05, REQ-107)
  Étant donné un sentier du panel pilote avec ses règles de sécurité, des données météo/sources et des paramètres fixés
  Quand l'évaluation des règles de sécurité pour la désactivation du sentier est exécutée deux fois à entrées identiques (y compris lorsque l'IA est indisponible ou désactivée)
  Alors les deux évaluations produisent exactement le même résultat par application de règles fixes sans appel à une IA

Scénario : Référence publique et validation client des règles de sécurité des sentiers (R-05, REQ-023)
  Étant donné les règles de sécurité des sentiers du panel pilote consolidées sous `tdd/docs/`
  Quand on consulte leur documentation de référence
  Alors chaque règle cite sa référence publique et atteste sa validation par le client à la recette
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Forçage arrivé à expiration | L'état reçu de la source s'applique de nouveau s'il est disponible et à jour ; en l'absence de source disponible et à jour (ou si aucune donnée n'a jamais été reçue), les cas limites 3 ou 3 bis s'appliquent (R-07, `SPEC-REF-06` cas limite 9). |
| 1 bis | Forçage sans limite (REQ-021), puis retiré par l'administrateur | L'état reçu de la source s'applique de nouveau dès le retrait s'il est disponible et à jour ; en l'absence de source disponible et à jour (ou si aucune donnée n'a jamais été reçue), les cas limites 3 ou 3 bis s'appliquent (R-07, R-08, `SPEC-REF-06` cas limite 9). |
| 2 | Aller-retour : règle non déclenchée à l'aller, déclenchée au retour | Le sentier est désactivé pour la sortie ; l'alerte précise le passage concerné (retour). |
| 3 | Source d'état du sentier indisponible ou périmée (y compris si le dernier état reçu avant péremption était « fermé »), sans forçage en cours ni règle déclenchée | État affiché « inconnu — source indisponible », avec la date de la dernière information connue si elle existe (REQ-104) et un message d'indisponibilité qui invite l'utilisateur à vérifier l'état du sentier avant de partir ; aucun état inventé (R-07, REQ-103). Le sentier n'est pas désactivé : il ne déclenche pas de trajet conseillé (`SPEC-TRAIL-07`, cas limite 8) et il écarte tout candidat au trajet conseillé qui l'emprunte (`SPEC-TRAIL-07`, cas limite 3) (décision d'arbitrage du 25/11/2026 et décision d'équipe du 26/11/2026). |
| 3 bis | Sentier sans aucune source rattachée ni donnée d'état jamais reçue, sans forçage en cours ni règle déclenchée | Le sentier reste disponible par défaut (R-02), sans date d'information d'état inventée, et affiche au titre de REQ-004 le libellé indicatif « aucune information d'état — disponible par défaut » *(sans inventer d'état confirmé « ouvert » ; aligné avec `SPEC-REF-06` `AC-4` dans `tdd/specs/referentiels.md`)* (`SPEC-REF-06` cas limite 2, R-07, REQ-103). Il ne déclenche pas de trajet conseillé et reste admissible comme candidat au trajet conseillé en vertu de R-02 (`SPEC-TRAIL-07`, cas limites 3 et 8 ; décision validée le 26/11/2026). |
| 4 | Aucune règle déclenchée ni fermeture connue, et donnée utilisée par une règle indisponible ou périmée, par exemple la prévision météo de la zone d'un sentier, y compris pour un passage estimé après la fin de l'horizon horaire de la source (par exemple une arrivée tardive, `SPEC-TRAIL-01` cas limite 8) | La règle est affichée « non évaluable », avec le même message d'indisponibilité et la même invitation à vérifier avant de partir ; aucune valeur de remplacement (R-07, REQ-103). Même traitement que le cas limite 3 (décision d'arbitrage du 25/11/2026). |
| 5 | Sentier hors panel pilote | Pas de règle de sécurité ; état ouvert ou fermé uniquement (R-06, REQ-023, R-19). |
| 6 | Sentier fermé et règle déclenchée en même temps | L'état « fermé » est affiché, la règle déclenchée est mentionnée dans l'alerte. |
| 7 | Sentier forcé « ouvert » par l'administrateur (ex. : déclaré fermé par la source, radier réparé) dont une règle de sécurité est déclenchée | Affiché « désactivé par une règle de sécurité » : le forçage ne lève pas la désactivation. L'alerte nomme la règle déclenchée et l'heure de passage concernée, et mentionne que le sentier est forcé « ouvert » par l'administrateur, avec la date du forçage (décision d'arbitrage du 25/11/2026 : lecture restrictive ; l'auteur et le motif enregistrés au titre de R-08 restent internes à l'administration). Sans règle déclenchée, le sentier est affiché « ouvert » (le forçage remplace l'état reçu, AC-2). |
| 8 | Alerte administrateur expirée ou retirée | Elle n'est plus affichée (R-11). |
| 9 | Alerte administrateur sans limite de durée (R-11, REQ-022) | Affichée tant qu'elle n'est pas retirée par l'administrateur. |
| 10 | Alerte administrateur en cours à l'affichage, qui expire avant l'heure estimée de passage sur le sentier | Affichée (décision d'arbitrage du 25/11/2026). |
| 11 | Source d'état indisponible, et forçage « fermé » en cours ou règle de sécurité déclenchée | Le sentier est désactivé : « fermé » avec le forçage, sinon « désactivé par une règle de sécurité ». Avec la règle seule, l'indisponibilité de la source reste signalée (R-02, R-07, R-08). |
| 12 | Sentier fermé (source à jour ou forçage en cours) ou règle déclenchée, et une autre règle non évaluable | Le sentier reste désactivé ; la règle non évaluable est signalée (R-02, R-07). |
| 13 | Heure de passage non estimable (par exemple après un tronçon sans altitude, `SPEC-CALC-01` cas limite 5 dans `tdd/specs/calculs.md`) | Toute règle qui a besoin de cette heure est « non évaluable » ; sans fermeture connue ni autre règle déclenchée, le sentier suit le cas limite 4 (décision validée le 26/11/2026). |

### Ce qui n'est pas défini

- *24/11/2026* — Date affichée pour un sentier désactivé par une règle de sécurité (REQ-004, REQ-104). Hypothèse retenue : la date de la prévision météo utilisée pour évaluer la règle ; pour une règle fondée sur d'autres données (pluie récente), la date de chaque donnée utilisée.
- *26/11/2026* — Heure de passage non estimable. Décision validée le 26/11/2026, par prudence : la règle qui en a besoin est non évaluable (R-07 : aucune valeur inventée).
- *26/11/2026* — Références publiques citées (`R-05`) pour les règles de sécurité des sentiers du panel pilote (`REQ-023`, `CR-001/§6`) : `SPEC-REF-05` (`tdd/specs/referentiels.md`) couvre le contenu, les seuils et la validation à la recette des critères (`REQ-023`, `R-06`), sans porter `R-05` ni la citation des références publiques. La consolidation documentaire de ces références publiques citées sous `tdd/docs/` à la recette reste ouverte à rattacher explicitement *(vérifiée par `AC-10` / `CASE-TRAIL-55`, en cohérence avec `SPEC-CALC-08` AC-4 dans `tdd/specs/calculs.md`)*.
- *26/11/2026* — Sentier sans aucune source rattachée ni donnée d'état jamais reçue (`cas limite 3 bis`) : décision validée le 26/11/2026 = retenu comme disponible par défaut (`R-02`), avec affichage du libellé indicatif « aucune information d'état — disponible par défaut » (sans inventer d'état confirmé « ouvert »), et admissible comme candidat au trajet conseillé (`SPEC-TRAIL-07`), en alignement avec `SPEC-REF-06` `AC-4` (`CASE-REF-34` dans `tdd/specs/referentiels.md`).

### Critères d'acceptation

- [ ] AC-1 — Chaque sentier emprunté affiche son état et la date de l'information, ainsi qu'une alerte lorsqu'il est « fermé » (REQ-004, R-02) ; pour une désactivation par règle, la date affichée est celle de la prévision ou de la donnée utilisée (REQ-004, REQ-104) (`CASE-TRAIL-18`).
- [ ] AC-2 — Un état forcé par l'administrateur prime sur l'état reçu de la source tant que le forçage est en cours (durée non expirée et non retiré) ; il ne prime pas sur les règles de sécurité (AC-7). L'auteur et le motif enregistrés au titre de R-08 restent internes à l'administration et ne sont pas affichés à l'utilisateur final *(précision d'équipe / protection des données alignée sur `SPEC-CALC-06` et `SPEC-CALC-07`, hors lettre explicite de R-08)* (`CASE-TRAIL-19`).
- [ ] AC-3 — Une règle de sécurité déclenchée à partir des données qu'elle utilise, pour un passage aller ou retour, désactive le sentier et produit une alerte qui la nomme, même si l'état de la source est inconnu ou si une autre règle n'est pas évaluable (R-02) (`CASE-TRAIL-20`).
- [ ] AC-4 — Une source d'état indisponible ou périmée (y compris si le dernier état devenu périmé était « fermé ») produit le libellé « inconnu — source indisponible » avec la date de la dernière information connue si elle existe (REQ-104) ; une règle de sécurité dont une donnée manque ou est périmée produit la mention « non évaluable » sur cette règle ; un sentier n'ayant jamais reçu aucune donnée d'état (et sans forçage actif) reste disponible par défaut (R-02) sans date inventée et affiche le libellé indicatif « aucune information d'état — disponible par défaut » *(sans inventer d'état confirmé « ouvert » ; aligné avec `SPEC-REF-06` `AC-4`)* (`SPEC-REF-06` cas limite 2). Le message d'indisponibilité nomme le sentier et son secteur, sans état ni valeur inventés ; en l'absence de fermeture connue (source à jour ou forçage en cours) et de règle déclenchée, le message invite à vérifier l'état avant de partir et le sentier n'est pas désactivé ; sinon, il reste désactivé *(R-02, R-07, R-08, REQ-103 ; décision d'arbitrage du 25/11/2026 et décision d'équipe du 26/11/2026)* (`CASE-TRAIL-21`).
- [ ] AC-5 — Un sentier hors panel pilote n'est jamais désactivé par une règle de sécurité (`CASE-TRAIL-22`).
- [ ] AC-6 — Toute alerte en cours à l'affichage, rattachée par l'administrateur à un sentier emprunté, s'affiche sur le trajet choisi et, le cas échéant, sur le trajet conseillé, même si elle expire avant l'heure estimée de passage *(décision d'arbitrage validée, 25–26/11/2026)* ; elle ne désactive pas le sentier et ne déclenche pas de trajet conseillé ; une alerte expirée ou retirée ne s'affiche plus ; une alerte sans limite reste affichée jusqu'à son retrait (REQ-026, R-11) (`CASE-TRAIL-34`).
- [ ] AC-7 — Un sentier forcé « ouvert » dont une règle de sécurité est déclenchée à l'heure estimée de passage est affiché « désactivé par une règle de sécurité » ; l'alerte nomme la règle et mentionne le forçage et sa date, sans exposer ni l'auteur ni le motif du forçage *(décision d'arbitrage lecture restrictive et précision d'équipe / protection des données validées les 25–26/11/2026, hors lettre explicite de R-08, alignées sur `SPEC-CALC-06` et `SPEC-CALC-07`)* (`CASE-TRAIL-35`).
- [ ] AC-8 — Toute donnée de prévision utilisée par une règle de sécurité est celle de la zone météo traversée par le tronçon, à son heure estimée de passage, aller ou retour ; si le rattachement du tronçon à une zone ou la prévision manque, la règle est non évaluable (R-03, R-07) (`CASE-TRAIL-45`).
- [ ] AC-9 — L'évaluation des règles de sécurité des sentiers pour la désactivation (`R-02`) est déterministe et reproductible exclusivement par règles fixes sans appel à une IA (à entrées et paramètres identiques, résultat identique, y compris lorsque l'IA est indisponible ou désactivée) (`R-05`, `REQ-107`, `CR-001/§5.2 n° 4`) (`CASE-TRAIL-53`).
- [ ] AC-10 — À l'issue de la consolidation documentaire sous `tdd/docs/` (voir « Ce qui n'est pas défini »), chaque règle de sécurité des sentiers du panel pilote cite sa référence publique et atteste sa validation par le client à la recette (`R-05`, `REQ-023`, `CR-001/§6`) (`CASE-TRAIL-55`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| L'hypothèse sur l'état inconnu ne dit pas s'il déclenche un trajet conseillé ; c'est un point de sécurité. | Acceptée | Hypothèse ajoutée, à confirmer à la recette ; cas limite correspondant ajouté dans `SPEC-TRAIL-07`. |
| R-03 (météo de la zone à l'heure de passage) est utilisée sans être citée. | Acceptée | Ajoutée dans l'en-tête, avec R-07 déjà utilisée. |
| L'âge maximal d'une donnée était renvoyé au domaine `METEO`, alors que son paramétrage relève de `ARCH` (REQ-115). | Acceptée | Portée corrigée. |
| Validation itération 1 (A-02, critique) : aucune spec ne garantit l'affichage des alertes administrateur sur l'itinéraire (REQ-026, R-11) ; exemple « Réserve marine » hors sujet (pêche). | Acceptée | Portée, scénario, cas limite 8 et AC-6 (`CASE-TRAIL-34`) ajoutés ; distinction alerte R-11 / désactivation R-02 posée sous la règle. |
| Validation itération 1 (V-01, critique) : un forçage « ouvert » lève-t-il une désactivation par règle ? | Hypothèse prudente maintenue | Cas limite 7 et AC-7 (`CASE-TRAIL-35`) ajoutés ; point ouvert pour arbitrage. |
| Validation itération 1 (A-05, A-10, A-11, A-19, V-03, V-06) : traçabilité REQ-103/104, état inconnu, hors panel, retrait du forçage, date d'une désactivation par règle, horizon horaire. | Acceptée | En-tête, cas limites 1 bis, 4, 5, hypothèses et AC-1, AC-2, AC-4 complétés. |
| Décision d'arbitrage en attente sur l'état inconnu : appliquer l'hypothèse retenue — (a) un sentier à état inconnu ne déclenche pas le trajet conseillé, message et invitation à vérifier ; (b) un candidat qui en emprunte un est écarté. | Acceptée (v4) | Cas limites 3 et 4, hypothèses et AC-4 alignés ; règle non évaluable traitée comme un état inconnu ; enjeu de sécurité rappelé. |
| Décision d'arbitrage en attente sur le forçage R-08 : lecture restrictive — le forçage remplace l'état reçu de la source, les règles de sécurité continuent de s'appliquer ; l'alerte mentionne le forçage. | Acceptée (v5) | Lecture de R-08 et ordre de priorité posés sous la règle ; cas limite 7, hypothèse, AC-2 et AC-7 alignés ; enjeu rappelé. |
| Validation itération 2 (C-08, V-05) : alerte R-11 non montrée sur le trajet conseillé ; alerte sans limite absente ; instant d'évaluation d'une alerte non fixé. | Acceptée (v6) | Scénario « trajet conseillé » ajouté ; cas limite 9 et AC-6 complétés ; hypothèse datée. |
| Validation itération 2 (C-10, C-13, C-14) : pas de scénario pour le cas limite 7 ; renvoi elliptique du cas limite 4 ; puce « Couvre » mal placée. | Acceptée (v6) | Scénario « Forçage « ouvert » et règle de sécurité déclenchée » ajouté ; renvoi reformulé (conservé) ; portée réordonnée. |
| Validation itération 2 (C-15 b) : R-19 cité à tort au cas limite 5. | Rejetée | R-19 est la seule phrase du CDC qui pose qu'un sentier hors panel n'a pas de règles propres (grille générale seule) ; citation conservée. |
| Arbitrage humain du 25/11/2026 : état inconnu, lecture restrictive du forçage R-08 et instant d'évaluation d'une alerte R-11 tranchés ; les hypothèses en place sont validées telles quelles. | Acceptée (v7) | Décisions posées sous la règle ; entrées correspondantes retirées de « Ce qui n'est pas défini » ; cas limites 3, 4 et 7, scénario « Forçage « ouvert » », AC-4 et AC-7 renvoient à la décision ; cas limite 10 ajouté et AC-6 précisé. |
| Validation du 25/11/2026, nouvelle session (A-1, critique) : l'état inconnu empêchait de désactiver un sentier fermé ou dont une règle est déclenchée. | Acceptée (v8) | Primauté d'une désactivation établie (R-02, R-08) ; définition de l'état inconnu, cas limites 3, 4, 11 et 12, trois scénarios, AC-3 et AC-4 alignés. |
| Idem (A-2, critique) : seules les règles déclenchées par la météo prévue désactivaient un sentier. | Acceptée (v8) | Règle étendue aux données utilisées par chaque règle (R-02, R-06) ; AC-1, AC-3, AC-4 et date affichée alignés. |
| Idem (C-2, critique) : aucun AC ne vérifiait la zone météo du tronçon (R-03). | Acceptée (v8) | AC-8 (`CASE-TRAIL-45`) ajouté ; rattachement renvoyé à `METEO`. |
| Idem (A-6, C-6, C-7, C-4) : heure non estimable, exclusion plus stricte que R-02, secteur, décisions non tracées. | Acceptée (v8) | Hypothèse prudente (cas limite 13) ; réserves ajoutées sous la règle ; message avec sentier et secteur. |
| Décision d'équipe du 26/11/2026 : dernier état « fermé » devenu périmé (alignement `REF` ↔ `TRAIL`). | Acceptée (v9) | Bascule sur « inconnu — source indisponible » sans désactivation maintenue, avec date de la dernière info connue (`REQ-104`) et invitation à vérifier l'état avant de partir ; point ouvert correspondant retiré de « Ce qui n'est pas défini ». |
| Audit CDC v1.3 (`M-02`, `M-03`, `M-09`, `V-05`) | Acceptée (v10) | En-tête complété (`REQ-021`, `REQ-022`, `REQ-023`, `R-19` en appui) ; renvoi `SPEC-METEO-02` mis à jour en Portée ; clôture du point sur la saisie manuelle via `SPEC-REF-06` cas limite 8 (`R-08`/`REQ-021`/`SPEC-ADMIN-02`) ; distinction « aucune donnée reçue » (cas limite 3 bis, `SPEC-REF-06` cas limite 2) vs « source indisponible/périmée » vs règle « non évaluable » (`AC-4`) ; exclusion explicite de l'auteur et du motif `R-08` hors UI finale (`AC-2`, `AC-7`, cas limite 7) ; retrait des identifiants `ARB-*`. |
| Audit CDC v1.3 itération 2 (`ANOM-03`, `AJOUT-02`, `ANOM-07`) | Acceptée (v11) | `R-05` et `REQ-107` ajoutés en appui dans l'en-tête et en Portée (évaluation déterministe par règles fixes sans IA) avec renvoi des références publiques vers `SPEC-REF-05` / `tdd/docs/` ; cas limites 1 et 1 bis complétés avec bascule vers les cas limites 3 ou 3 bis en l'absence de source à jour (`R-07`, `SPEC-REF-06` cas limite 9). |
| Audit CDC v1.3 itération 3 (`ANOM-01`, `AJOUT-01`, `ANOM-02`, `ANOM-03`) | Acceptée (v12) | Scénario et `AC-9` (`CASE-TRAIL-53`) ajoutés pour le déterminisme sans IA (`R-05`, `REQ-107`) ; retrait de l'attribution de `R-05` à `SPEC-REF-05`, clarification du triangle de responsabilité (`REF` / `TRAIL` / `CALC-06`) et ouverture en « Ce qui n'est pas défini » de la consolidation des références publiques `R-05` sous `tdd/docs/` ; scission claire du `cas limite 3 bis` (disponible par défaut `R-02`) vis-à-vis de l'état inconnu ; ajout de l'alerte « fermé » aux scénarios 3/7 et à `AC-1` (`REQ-004`, `R-02`) ; marqueur de qualification ajouté sur la non-exposition auteur/motif `R-08`. |
| Audit CDC v1.3 itération 4 (`M-03`, `M-04`) | Acceptée (v13) | Libellé indicatif « aucune information d'état — disponible par défaut » fixé au `cas limite 3 bis` et à `AC-4` (`CASE-TRAIL-21`), avec point d'alignement ouvert envers `SPEC-REF-06` `AC-4` (`CASE-REF-34`) ; ajout du scénario et d'`AC-10` (`CASE-TRAIL-55`) pour la citation des références publiques et la validation client (`R-05`, `REQ-023`). |
| Audit CDC v1.3 itération 5 (`ANOM-03`) | Acceptée (v14) | Harmonisation de la `Portée` avec `AC-10` (`CASE-TRAIL-55`) : séparation explicite entre la vérification documentaire `TRAIL` (citations `R-05` et attestation de validation client) et le contenu/seuils/enregistrement du statut de validation dans `SPEC-REF-05` (`AC-6` / `CASE-REF-30`). |
| Décision d'équipe du 26/11/2026 : confirmation du `cas limite 3 bis` (disponible par défaut `R-02`, admissible en candidat) et du libellé « aucune information d'état — disponible par défaut » aligné avec `SPEC-REF-06` `AC-4` | Acceptée (v15) | Cohérence `R-02`/`REQ-004` sans assimilation lexicale à l'état inconnu ; réalignement corrélatif appliqué dans `SPEC-REF-06`. |
| Décision d'équipe du 26/11/2026 : confirmation des arbitrages du 25/11/2026 (lecture restrictive `R-08`, état inconnu, alerte `R-11`), non-exposition auteur/motif `R-08` (`AC-2`, `AC-7`), règle sur heure non estimable (`cas limite 13`) et triangle `R-05` (`REF` / `TRAIL` / `CALC-06`) | Acceptée (v16) | Règles métier et responsabilités figées ; consolidation des références publiques `R-05` sous `tdd/docs/` maintenue pour la recette client (`AC-10` / `CASE-TRAIL-55`). |

---

## SPEC-TRAIL-06 — Difficulté du parcours

**Exigence :** REQ-006 (avec règle R-20 ; en appui : REQ-032)
**Statut :** revue IA faite
**Version :** v8 (26/11/2026)

### Règle

> La difficulté affichée est la cotation officielle enregistrée dans le référentiel des
> sentiers. Le profil de l'utilisateur n'a aucun effet sur la difficulté : il n'influe que sur
> le temps de parcours.

### Portée

- Couvre l'affichage de la cotation officielle de chaque sentier emprunté.
- Couvre l'affichage d'une difficulté pour l'ensemble du parcours.
- Couvre l'indépendance de la difficulté vis-à-vis du profil.
- Ne couvre pas l'enregistrement des cotations → domaine `REF` (`SPEC-REF-01`, `SPEC-REF-04` dans `tdd/specs/referentiels.md`, REQ-032).
- Ne couvre pas le temps de parcours → domaine `CALC` (`SPEC-CALC-01` dans `tdd/specs/calculs.md`, REQ-005).

### Scénarios nominaux

```gherkin
Scénario : Difficulté d'un parcours de plusieurs sentiers
  Étant donné un trajet choisi qui emprunte « S1 » coté « moyen » et « S2 » coté « difficile »
  Quand le trajet choisi est affiché
  Alors « S1 » affiche la cotation « moyen » et « S2 » la cotation « difficile »
  Et la difficulté du parcours affichée est « difficile », avec la mention « difficulté déduite de la cotation officielle la plus élevée des sentiers empruntés »

Scénario : Difficulté indépendante du profil
  Étant donné deux utilisateurs aux VMA différentes
  Quand ils affichent le même trajet choisi
  Alors la difficulté affichée est identique pour les deux
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Sentier sans cotation dans le référentiel | Affiché « cotation non renseignée » ; aucune cotation déduite. |
| 2 | Parcours dont un ou plusieurs sentiers sont sans cotation | Si au moins un sentier du parcours est coté, la difficulté du parcours est calculée sur les sentiers cotés et le manque est signalé ; si aucun sentier du parcours n'est coté, la difficulté du parcours est affichée « non renseignée » *(décision d'équipe validée le 26/11/2026, voir « Ce qui n'est pas défini »)*. |
| 3 | Profil vide (valeurs par défaut) | Aucun effet sur la difficulté. |

### Ce qui n'est pas défini

- *26/11/2026* — Règle d'agrégation de la difficulté d'un parcours de plusieurs sentiers. Décision validée le 26/11/2026 : la cotation la plus élevée parmi les sentiers empruntés, affichée avec la mention « difficulté déduite de la cotation officielle la plus élevée des sentiers empruntés » (`REQ-032` ne prévoyant de cotation que par sentier, pas par parcours).
- *24/11/2026* — Échelle de cotation officielle utilisée (nombre et libellés des niveaux) : à fixer avec le domaine `REF`.
- *26/11/2026* — Difficulté d'un parcours dont un ou plusieurs sentiers ne sont pas cotés : calculée sur les sentiers cotés, ou non affichée. Décision validée le 26/11/2026 : calculée sur les sentiers cotés avec un signalement du manque (car la difficulté réelle peut être plus élevée que celle affichée), et affichée « non renseignée » si aucun sentier du parcours n'est coté.

### Critères d'acceptation

- [ ] AC-1 — Chaque sentier emprunté affiche sa cotation officielle et *(décision d'équipe d'agrégation validée le 26/11/2026)* le parcours affiche une difficulté globale, égale à la cotation la plus élevée des sentiers empruntés et accompagnée de la mention indicative « difficulté déduite » (`CASE-TRAIL-23`).
- [ ] AC-2 — La difficulté est identique quel que soit le profil (`CASE-TRAIL-24`).
- [ ] AC-3 — Une cotation absente est signalée, jamais déduite ; pour la difficulté globale d'un parcours dont un ou plusieurs sentiers sont sans cotation *(décision d'équipe validée le 26/11/2026, cas limite 2)*, si au moins un sentier du parcours est coté, elle est calculée sur les seuls sentiers cotés avec signalement du manque, et si aucun sentier du parcours n'est coté, elle est affichée « non renseignée » (`CASE-TRAIL-25`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Le cas limite 2 est marqué « hypothèse » sans entrée datée dans « Ce qui n'est pas défini ». | Acceptée | Entrée ajoutée, avec la limite de cette hypothèse. |
| Validation itération 1 (A-18) : primauté d'une cotation officielle de parcours. | Rejetée partiellement | REQ-032 ne prévoit pas de cotation de parcours ; agrégation par maximum conservée, mention « difficulté déduite » ajoutée. |
| Validation du 25/11/2026, nouvelle session (C-18) : l'agrégation par maximum est une hypothèse rendue obligatoire par AC-1. | Acceptée (v4) | « À valider à la recette » ajouté. |
| Audit CDC v1.3 (`M-10`) | Acceptée (v5) | En-tête complété avec `REQ-032` en appui ; qualification explicite dans `AC-1` (`CASE-TRAIL-23`) et cas limite 2 des hypothèses d'agrégation et de calcul partiel à valider à la recette. |
| Audit CDC v1.3 itération 4 (`M-07`) | Acceptée (v6) | `Cas limite 2`, « Ce qui n'est pas défini » et `AC-3` étendus à un ou plusieurs sentiers sans cotation et au cas où aucun sentier n'est coté. |
| Audit CDC v1.3 itération 5 (`ANOM-05`) | Acceptée (v7) | Extension explicite d'`AC-3` (`CASE-TRAIL-25`) aux deux branches du `cas limite 2` (calcul partiel sur les seuls sentiers cotés avec signalement du manque si au moins un sentier est coté, et « non renseignée » si aucun sentier n'est coté). |
| Décision d'équipe du 26/11/2026 : agrégation par cotation maximale (`AC-1`) et calcul partiel / « non renseignée » (`cas limite 2`, `AC-3`) | Acceptée (v8) | Règles d'agrégation et de repli validées ; l'échelle exacte de cotation reste portée par le domaine `REF`. |

---

## SPEC-TRAIL-07 — Trajet conseillé

**Exigence :** REQ-008, REQ-023 (panel pilote) (avec règles R-01, R-02, R-03, R-04, R-06, R-07, R-11, R-19 ; REQ-103 ; en appui : REQ-004, REQ-009, REQ-026, REQ-029, R-05, REQ-107)
**Statut :** revue IA faite
**Version :** v14 (26/11/2026)

### Règle

> Quand un sentier du trajet choisi est désactivé, l'application affiche à côté un trajet
> conseillé. Ce trajet n'emprunte que des sentiers officiels balisés du panel pilote,
> disponibles à leur heure estimée de passage, et respecte les filtres choisis par
> l'utilisateur. Il peut se situer dans un autre secteur. L'adaptation se fait pendant la
> préparation seulement, en changeant de tracé, jamais en proposant un autre horaire.

Décisions d'arbitrage (25–26/11/2026) :

- *Sentier à état inconnu* (au sens de `SPEC-TRAIL-05`) : dans le trajet choisi, il ne déclenche pas de trajet conseillé, puisqu'il n'est pas désactivé au sens de R-02 ; le message d'indisponibilité invite à vérifier l'état avant de partir (question a). Un candidat qui l'emprunte, à l'aller ou au retour, est écarté : « disponible à l'heure estimée de passage » (AC-2) exige un état connu et toutes les règles évaluées (question b). L'enjeu de sécurité de la question a est accepté : l'utilisateur peut partir sur un sentier réellement fermé sans alternative proposée. *(Cas distinct — `SPEC-TRAIL-05` cas limite 3 bis, décision validée le 26/11/2026 : un sentier sans aucune source rattachée ni donnée d'état jamais reçue reste disponible par défaut selon R-02, ne déclenche pas de trajet conseillé et reste admissible comme candidat.)*
- *Candidat qui emprunte un sentier sous alerte R-11 en cours* (décision du 25/11/2026) : il est admissible, puisqu'une alerte R-11 ne désactive pas un sentier (R-02) ; l'alerte est affichée (`SPEC-TRAIL-05`, AC-6) ; à verdict égal (et à conservation départ/arrivée égale), un candidat sans alerte est préféré.
- *Plage de distance ou de durée du mode `SPEC-TRAIL-04`* (décision du 25/11/2026) : elle n'est pas un filtre du trajet conseillé ; seuls les filtres de `SPEC-TRAIL-01` s'appliquent. Un utilisateur qui demande 40 à 50 km peut recevoir un trajet conseillé nettement plus court, dans un autre secteur ; l'écart avec la plage demandée et le motif du changement sont expliqués par `SPEC-CALC-07` (`tdd/specs/calculs.md`, cas limite 10 et AC-2 / `CASE-CALC-29`, REQ-009).

### Portée

- Couvre le déclenchement du trajet conseillé par un sentier désactivé du trajet choisi.
- Couvre les contraintes du trajet conseillé : sentiers du panel pilote, strictement borné aux 3 parcours uniques de REQ-023 et `CR-001/§5.3` (`La Possession → Mafate`, `Roche Écrite`, `Piton des Neiges`) sans variantes *(décision validée le 26/11/2026 avec `SPEC-REF-05` dans `tdd/specs/referentiels.md`)*, aucun sentier désactivé, filtres de l'utilisateur (`SPEC-TRAIL-01`).
- Couvre la sélection déterministe du trajet conseillé exclusivement par des règles fixes, jamais par une IA (`R-05`, `REQ-107`, `CR-001/§5.2 n° 4`) ; le contenu, les seuils et la validation à la recette des critères de sécurité relèvent de `SPEC-REF-05` (`tdd/specs/referentiels.md`, `REQ-023`, `R-06`), leur évaluation déterministe pour la désactivation relève de `SPEC-TRAIL-05`, et la consolidation des références publiques citées (`R-05`) sous `tdd/docs/` à la recette est tracée dans `SPEC-TRAIL-05` (« Ce qui n'est pas défini »).
- Couvre l'affichage côte à côte du trajet choisi et du trajet conseillé, y compris (décision d'ownership UI validée le 26/11/2026) l'affichage explicite du verdict calculé par `SPEC-CALC-06` à côté de chacun des deux trajets (`REQ-029`, `AC-15` / `CASE-TRAIL-60`).
- Couvre les messages d'absence de trajet conseillé : libellés indicatifs « trajet conseillé non disponible pour ce parcours » (sentier désactivé hors panel pilote, REQ-008) et « aucun trajet conseillé disponible » (aucun candidat valide).
- Couvre l'absence de proposition d'un autre horaire de départ (R-04).
- Ne couvre pas l'explication en langage courant de l'écart entre les deux trajets → domaine `CALC` (`SPEC-CALC-07` dans `tdd/specs/calculs.md`, REQ-009).
- Ne couvre pas le calcul du verdict favorable / défavorable / à risque et l'alerte de vigilance officielle → domaine `CALC` (`SPEC-CALC-06` dans `tdd/specs/calculs.md`, REQ-029 ; l'affichage UI du verdict calculé à côté des trajets relève de `SPEC-TRAIL-07` `AC-15`).
- Ne couvre pas la validation et l'export du tracé retenu → domaine `GPX` (`tdd/specs/export-gpx.md`, REQ-011).
- Ne couvre pas l'adaptation pendant la sortie → hors périmètre.
- Ne couvre pas un trajet conseillé hors sentiers balisés ou hors panel pilote → hors périmètre.

### Scénarios nominaux

```gherkin
Scénario : Trajet conseillé lors d'une règle de sécurité déclenchée
  Étant donné un trajet choisi « La Possession → Mafate » qui emprunte le sentier « S2 »
  Et que « S2 » est désactivé par sa règle « radier submersible » à l'heure estimée de passage
  Et que le parcours « Roche Écrite » du panel pilote n'emprunte pas « S2 », est entièrement disponible et respecte les filtres de l'utilisateur
  Quand le trajet choisi est affiché
  Alors le trajet conseillé « Roche Écrite » est affiché à côté du trajet choisi
  Et le trajet conseillé n'emprunte pas « S2 »
  Et tous ses sentiers sont disponibles à leur heure estimée de passage

Scénario : Trajet conseillé dans un autre secteur lorsque les autres parcours sont filtrés ou indisponibles
  Étant donné un trajet choisi « La Possession → Mafate » dont un sentier est désactivé
  Et que le parcours « Piton des Neiges » du panel pilote dépasse le dénivelé accepté saisi par l'utilisateur
  Et que le parcours « Roche Écrite » du panel pilote est disponible et respecte les filtres de l'utilisateur
  Quand le trajet choisi est affiché
  Alors le trajet conseillé proposé est le parcours « Roche Écrite »

Scénario : Aucun sentier désactivé
  Étant donné un trajet choisi dont tous les sentiers sont disponibles
  Quand le trajet choisi est affiché
  Alors aucun trajet conseillé n'est affiché

Scénario : Sentier fermé par la source dans le panel pilote
  Étant donné un trajet choisi qui emprunte le sentier « S5 » du parcours « La Possession → Mafate » du panel pilote
  Et que « S5 » est déclaré fermé par la source
  Et que le parcours « Piton des Neiges » du panel pilote n'emprunte pas « S5 », est entièrement disponible et respecte les filtres de l'utilisateur
  Quand le trajet choisi est affiché
  Alors un trajet conseillé (« Piton des Neiges ») qui n'emprunte pas « S5 » est affiché à côté du trajet choisi

Scénario : Trajet choisi hors panel pilote
  Étant donné un trajet choisi hors panel pilote dont un sentier est fermé
  Quand le trajet choisi est affiché
  Alors un message indique que le trajet conseillé n'est pas disponible pour ce parcours

Scénario : Sentier à état inconnu dans le trajet choisi (décision du 25/11/2026)
  Étant donné un trajet choisi qui emprunte le sentier « S6 » du panel pilote
  Et que la source d'état de « S6 » est indisponible
  Et qu'aucun sentier du trajet choisi n'est fermé ni désactivé par une règle de sécurité
  Quand le trajet choisi est affiché
  Alors « S6 » est affiché « inconnu — source indisponible »
  Et un message invite l'utilisateur à vérifier l'état de « S6 » avant de partir
  Et aucun trajet conseillé n'est affiché

Scénario : Candidat écarté pour un sentier à état inconnu (décision du 25/11/2026)
  Étant donné un trajet choisi « La Possession → Mafate » en aller-retour qui emprunte le sentier « S2 »
  Et que « S2 » est désactivé par sa règle « radier submersible » à l'heure estimée de passage
  Et que le parcours « Piton des Neiges » du panel pilote emprunte le sentier « S7 »
  Et que la prévision météo de la zone de « S7 » est indisponible à l'heure estimée de passage du retour
  Et que le parcours « Roche Écrite » du panel pilote est entièrement disponible et respecte les filtres de l'utilisateur
  Quand le trajet choisi est affiché
  Alors « Piton des Neiges » n'est pas proposé comme trajet conseillé
  Et le trajet conseillé proposé est le parcours « Roche Écrite »

Scénario : Sélection déterministe du trajet conseillé sans IA (R-05, REQ-107)
  Étant donné un trajet choisi dont un sentier du panel pilote est désactivé, des états/prévisions et des paramètres fixés
  Quand la sélection du trajet conseillé est exécutée deux fois à entrées identiques (y compris lorsque l'IA est indisponible ou désactivée)
  Alors le même trajet conseillé (ou le même message d'absence) est sélectionné par des règles fixes sans appel à une IA

Scénario : Sélection prioritaire par meilleur verdict (R-19, REQ-029)
  Étant donné un trajet choisi « La Possession → Mafate » dont un sentier est désactivé
  Et que le parcours « Piton des Neiges » est entièrement disponible, respecte les filtres, est plus proche du point de départ mais a un verdict « à risque » (`SPEC-CALC-06`)
  Et que le parcours « Roche Écrite » est entièrement disponible, respecte les filtres, est plus éloigné mais a un verdict « favorable »
  Quand le trajet choisi est affiché
  Alors « Roche Écrite » est sélectionné comme trajet conseillé avant « Piton des Neiges » par priorité au meilleur verdict `R-19`
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Aucun candidat du panel pilote disponible et conforme aux filtres | Message indicatif « aucun trajet conseillé disponible » ; le trajet choisi reste affiché avec ses alertes. |
| 2 | Sentier du candidat disponible à l'aller mais désactivé au retour | Le candidat est écarté. |
| 3 | Candidat dont un sentier a un état inconnu (source indisponible/périmée) ou une règle non évaluable (prévision indisponible), à l'aller ou au retour | Le candidat est écarté *(décision d'arbitrage du 25/11/2026 ; `SPEC-TRAIL-05`, cas limites 3 et 4)*. *(Cas distinct — `SPEC-TRAIL-05` cas limite 3 bis, décision validée le 26/11/2026 : un sentier sans aucune source rattachée ni donnée d'état jamais reçue reste disponible par défaut selon R-02 et admissible comme candidat.)* |
| 4 | Un départ plus tôt rendrait le trajet choisi praticable | Aucun autre horaire n'est proposé (R-04). |
| 5 | L'utilisateur modifie lui-même son heure de départ | Recalcul complet ; c'est sa saisie, pas une proposition de l'application. |
| 6 | Trajet choisi partiellement dans le panel pilote | Le trajet conseillé est calculé dès qu'un sentier désactivé du trajet choisi appartient au panel pilote ; si le seul sentier désactivé est hors panel, le message indicatif « trajet conseillé non disponible pour ce parcours » s'affiche *(décision validée le 26/11/2026, voir « Ce qui n'est pas défini »)*. |
| 7 | Verdict « à risque » sans aucun sentier désactivé | Aucun trajet conseillé ; le verdict relève du domaine `CALC`. |
| 8 | Trajet choisi dont un sentier a un état inconnu ou une règle non évaluable (ou aucune source rattachée ni donnée jamais reçue, `SPEC-TRAIL-05` cas limite 3 bis), sans aucun sentier désactivé | Aucun trajet conseillé ; le message d'indisponibilité (ou d'absence d'information d'état) reste affiché et, en cas d'état inconnu ou de règle non évaluable, invite l'utilisateur à vérifier l'état du sentier avant de partir *(décisions validées des 25–26/11/2026 ; `SPEC-TRAIL-05`, cas limites 3, 3 bis et 4)*. |
| 9 | Vigilance officielle majeure sur le secteur (zones ou communes) traversé par le trajet conseillé (R-19) | L'alerte prioritaire s'affiche (domaine `CALC`, `SPEC-CALC-06` cas limite 5 et AC-5 / `CASE-CALC-25`). Le trajet conseillé n'est affiché que si un sentier du trajet choisi est désactivé ; lorsque la vigilance officielle majeure touche les zones ou communes traversées par ce trajet conseillé, il n'est jamais présenté comme favorable (en revanche, une vigilance majeure sur un autre secteur hors du trajet conseillé n'affecte pas son verdict, `SPEC-CALC-06` cas limite 5) *(décision validée le 26/11/2026, voir « Ce qui n'est pas défini »)*. |
| 10 | Deux candidats au même verdict, dont l'un emprunte un sentier sous alerte R-11 en cours | Les deux sont admissibles ; le candidat sans alerte est proposé *(décision d'arbitrage du 25/11/2026)*. Si seul le candidat sous alerte existe, il est proposé et l'alerte est affichée. |
| 11 | Mode `SPEC-TRAIL-04` : candidat dont la longueur ou la durée estimée sort de la plage demandée | Le candidat reste admissible : la plage n'est pas un filtre du trajet conseillé. S'il est retenu, l'écart avec la demande et le motif du changement sont expliqués (REQ-009 ; couvert par `SPEC-CALC-07` cas limite 10 et AC-2 / `CASE-CALC-29` dans `tdd/specs/calculs.md`) *(décision d'arbitrage du 25/11/2026)*. |
| 12 | Tous les candidats disponibles sont jugés « à risque » (`SPEC-CALC-06`), sans aucun candidat « favorable » ni « défavorable » | Un candidat disponible jugé « à risque » reste proposé en dernier recours, accompagné de son avertissement et de l'alerte prioritaire `R-19` le cas échéant *(décision validée le 26/11/2026, voir « Ce qui n'est pas défini »)*. |

### Ce qui n'est pas défini

- *26/11/2026* — Critère de choix entre plusieurs trajets conseillés possibles. Décision validée le 26/11/2026 (priorité sécurité, Objectif 2 du CDC et `R-19`) : (1) le candidat au meilleur verdict calculé par `SPEC-CALC-06` dans `tdd/specs/calculs.md` (`favorable` > `défavorable` > `à risque`, `REQ-029`, `R-19`) ; (2) à verdict égal, conservation du départ et de l'arrivée si disponible ; (3) à défaut ou à égalité, candidat sans alerte `R-11` en cours (décision d'arbitrage du 25/11/2026) ; (4) puis, y compris en vigilance officielle majeure touchant le secteur traversé par ces candidats où aucun d'eux n'est favorable, le plus proche du point de départ (`AC-14` / `CASE-TRAIL-59`).
- *26/11/2026* — Verdict minimal d'un trajet conseillé : décision validée le 26/11/2026 = si aucun candidat « favorable » ni « défavorable » n'est disponible, un candidat dont tous les sentiers sont disponibles mais jugé « à risque » (grille générale ou vigilance) reste proposé en dernier recours avec avertissement (et alerte prioritaire `R-19` le cas échéant) (`cas limite 12`, `AC-14` / `CASE-TRAIL-59`).
- *26/11/2026* — Distance maximale acceptable pour un trajet conseillé situé dans un autre secteur. Décision validée le 26/11/2026 : aucun plafond de distance ; le panel pilote est strictement limité aux 3 parcours uniques sans variantes (`REQ-023`), tout parcours du panel est candidat et le départage suit la règle ci-dessus.
- *26/11/2026* — Trajet choisi mêlant sentiers du panel pilote et sentiers hors panel (`cas limite 6`, `AC-4`) : décision validée le 26/11/2026 (lecture de « ailleurs » de REQ-008 = sentier désactivé hors panel) = calculé dès qu'un sentier désactivé appartient au panel pilote ; si le seul sentier désactivé est hors panel, message indicatif « trajet conseillé non disponible pour ce parcours ».
- *24/11/2026* — Filtres que respecte le trajet conseillé. Hypothèse retenue : ceux de `SPEC-TRAIL-01`, soit le type de sortie, le dénivelé accepté et la difficulté maximale s'ils sont saisis (le dénivelé est facultatif dans le mode `SPEC-TRAIL-04`).
- *26/11/2026* — Ajustabilité du trajet conseillé : décision validée le 26/11/2026 = non ajustable directement en v1 (aucun impact requis sur `SPEC-GPX-01` AC-4 dans `tdd/specs/export-gpx.md`).
- *26/11/2026* — Contenu du panel pilote (clôturé conjointement avec `SPEC-REF-05` dans `tdd/specs/referentiels.md`) : décision validée le 26/11/2026 conforme à `REQ-023` et `CR-001/§5.3` = maintien définitif des seuls **3 parcours uniques** (`La Possession → Mafate`, `Roche Écrite`, `Piton des Neiges`), sans variantes déclarées.
- *26/11/2026* — Trajet conseillé pendant une vigilance officielle majeure (`cas limite 9`, `AC-13`) : décision validée le 26/11/2026 = affiché selon les règles habituelles s'il est déclenché, avec l'alerte prioritaire, et jamais jugé favorable lorsque la vigilance officielle majeure touche le secteur (zones ou communes) traversé par ce trajet conseillé (`R-19`, `SPEC-CALC-06` cas limites 5 et 7).
- *26/11/2026* — Frontière UI `TRAIL`/`CALC` pour l'affichage du verdict (`REQ-029`) : décision d'ownership UI validée le 26/11/2026 (Option A) = `SPEC-CALC-06` porte le calcul du verdict, la mention et l'alerte prioritaire (`AC-4`, `AC-5`), tandis que `SPEC-TRAIL-07` porte l'`AC` UI dédié d'affichage explicite du verdict à côté du trajet choisi et du trajet conseillé (`AC-15` / `CASE-TRAIL-60`).

### Critères d'acceptation

- [ ] AC-1 — Un sentier du panel pilote désactivé au sens de R-02 (affiché « fermé » ou « désactivé par une règle de sécurité », `SPEC-TRAIL-05`) dans le trajet choisi déclenche l'affichage d'un trajet conseillé à côté du trajet choisi (`CASE-TRAIL-26`).
- [ ] AC-2 — Le trajet conseillé n'emprunte que des sentiers du panel pilote disponibles à leur heure estimée de passage, aller et retour (`CASE-TRAIL-27`).
- [ ] AC-3 — Le trajet conseillé respecte les filtres de `SPEC-TRAIL-01` (type de sortie ; dénivelé accepté et difficulté maximale s'ils sont saisis), même s'il change de secteur (`CASE-TRAIL-28`).
- [ ] AC-4 — *(Décision validée le 26/11/2026 ; libellé indicatif)* Quand le trajet choisi compte au moins un sentier désactivé au sens de R-02 et qu'aucun de ces sentiers désactivés n'appartient au panel pilote, le message indicatif « trajet conseillé non disponible pour ce parcours » s'affiche (REQ-008, cas limite 6) (`CASE-TRAIL-29`).
- [ ] AC-5 — Sans sentier désactivé, aucun trajet conseillé ni message « trajet conseillé non disponible » n'est affiché (`CASE-TRAIL-30`).
- [ ] AC-6 — Sans candidat valide, le message indicatif « aucun trajet conseillé disponible » *(libellé indicatif maintenu)* s'affiche et aucun tracé n'est inventé (`CASE-TRAIL-31`).
- [ ] AC-7 — L'application ne propose jamais d'autre horaire de départ (`CASE-TRAIL-32`).
- [ ] AC-8 — *(Décisions validées des 25–26/11/2026, cas limite 8)* Dans un trajet choisi sans sentier désactivé : (1) un sentier à état inconnu (source indisponible/périmée) ou dont une règle n'est pas évaluable ne déclenche pas de trajet conseillé et affiche son message d'indisponibilité invitant à vérifier l'état avant de partir (`SPEC-TRAIL-05` cas limites 3 et 4) ; (2) distinctement, un sentier sans aucune source rattachée ni donnée d'état jamais reçue (`SPEC-TRAIL-05` cas limite 3 bis, disponible par défaut selon `R-02`) ne déclenche pas non plus de trajet conseillé et affiche son message d'absence d'information d'état (« aucune information d'état — disponible par défaut », sans message d'indisponibilité de source) (`CASE-TRAIL-36`).
- [ ] AC-9 — *(Décisions validées des 25–26/11/2026)* Un candidat au trajet conseillé dont un sentier est à état inconnu (source indisponible/périmée) ou a une règle non évaluable, à l'aller ou au retour, est écarté *(cas distinct : un sentier sans source rattachée ni donnée jamais reçue reste admissible par défaut selon `R-02` et `SPEC-TRAIL-05` cas limite 3 bis)* (`CASE-TRAIL-37`).
- [ ] AC-10 — *(Décisions d'arbitrage des 25–26/11/2026)* Un candidat qui emprunte un sentier sous alerte R-11 en cours est admissible et l'alerte est affichée ; à verdict et conservation départ/arrivée égaux, un candidat sans alerte lui est préféré (`CASE-TRAIL-43`).
- [ ] AC-11 — *(Décisions d'arbitrage des 25–26/11/2026)* En mode `SPEC-TRAIL-04`, la plage de distance ou de durée demandée n'écarte aucun candidat au trajet conseillé ; seuls les filtres de `SPEC-TRAIL-01` s'appliquent (`CASE-TRAIL-44`).
- [ ] AC-12 — La sélection du trajet conseillé est déterministe et reproductible exclusivement par règles fixes sans appel à une IA (à entrées et paramètres identiques, résultat identique, y compris lorsque l'IA est indisponible ou désactivée) (`R-05`, `REQ-107`, `CR-001/§5.2 n° 4`) (`CASE-TRAIL-54`).
- [ ] AC-13 — *(Décision validée le 26/11/2026)* Lorsqu'une vigilance officielle majeure touche le secteur (zones ou communes) traversé par le trajet conseillé, celui-ci reste affiché s'il est déclenché, porte l'alerte prioritaire et n'est jamais présenté comme favorable (le calcul du verdict et de l'alerte relevant de `SPEC-CALC-06` cas limites 5 et 7 et AC-5 / `CASE-CALC-25` dans `tdd/specs/calculs.md`) (`R-19`, cas limite 9) (`CASE-TRAIL-58`).
- [ ] AC-14 — *(Décision validée le 26/11/2026)* Lorsque plusieurs candidats du panel pilote sont disponibles, la sélection fait primer le meilleur verdict `R-19` (`favorable` > `défavorable` > `à risque`, `SPEC-CALC-06`) avant la conservation éventuelle du départ et de l'arrivée, l'absence d'alerte `R-11` en cours et la proximité du point de départ ; s'il n'existe aucun candidat « favorable » ni « défavorable », un candidat disponible jugé « à risque » reste proposé en dernier recours avec avertissement (`R-19`, `REQ-029`, `R-05`, `REQ-107`, cas limite 12) (`CASE-TRAIL-59`).
- [ ] AC-15 — *(Décision d'ownership UI validée le 26/11/2026, `REQ-029`)* Lors de l'affichage côte à côte, le verdict calculé par `SPEC-CALC-06` (`favorable`, `défavorable` ou `à risque`) est explicitement affiché à côté du trajet choisi et, lorsqu'il est déclenché, à côté du trajet conseillé (`CASE-TRAIL-60`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| L'hypothèse de choix « sinon meilleur verdict, sinon le plus proche » rend le troisième critère inapplicable : dès qu'un candidat existe, l'un a le meilleur verdict. | Acceptée | Réécrite : le plus proche départage à verdict égal. |
| AC-3 n'est pas testable tant que les filtres ne sont pas définis. | Acceptée | Hypothèse des filtres reprise de `SPEC-TRAIL-01` ; AC-3 précisé. |
| Le panel pilote est défini comme 3 parcours : la « variante du panel pilote » du scénario 1 suppose des variantes déclarées dans le référentiel. | Acceptée | Hypothèse ajoutée, à porter dans le domaine `REF`. |
| Aucun cas ne traite l'état inconnu sans sentier désactivé, ni la vigilance officielle majeure (R-19). | Acceptée | Cas limites 8 et 9 ajoutés ; R-19 citée dans l'en-tête ; hypothèse sur la vigilance ajoutée. |
| Validation itération 1 (A-06, A-09, A-20, A-21, V-04) : R-03/R-07 non cités, sens de « désactivé », trajet mixte, distance d'un autre secteur, départage par verdict. | Acceptée | En-tête complété ; AC-1 et AC-4 précisés ; scénario « sentier fermé par la source » ajouté ; cas limite 6 et hypothèses datées (à valider à la recette) ; renvoi à `SPEC-CALC-06`. |
| Décision d'arbitrage en attente sur l'état inconnu : appliquer l'hypothèse retenue et rendre testables les cas limites 3 et 8, qui n'avaient pas de critère d'acceptation. | Acceptée (v4) | Cas limites 3 et 8 étendus à la règle non évaluable ; hypothèse datée ajoutée ; scénarios « Sentier à état inconnu dans le trajet choisi » et « Candidat écarté pour un sentier à état inconnu » ajoutés ; AC-8 (`CASE-TRAIL-36`) et AC-9 (`CASE-TRAIL-37`) ajoutés, numéros à la suite ; REQ-103 cité dans l'en-tête. |
| Validation itération 2 (C-02, critique) : AC-4 était vrai sans aucun sentier désactivé et contredisait AC-5. | Acceptée (v5) | AC-4 restreint au cas « au moins un sentier désactivé, aucun dans le panel » ; AC-5 complété. |
| Validation itération 2 (C-06 b-c, C-07, V-03, V-07) : filtres facultatifs, distance du mode 04, aller-retour du scénario « Candidat écarté », deux messages d'absence confondus, candidat portant une alerte R-11. | Acceptée (v5) | AC-3 et hypothèse des filtres précisés ; hypothèses datées (alerte R-11 sur candidat, non-filtrage plage `SPEC-TRAIL-04`) ; scénario déclaré en aller-retour ; portée et AC-6 distinguent les deux messages. |
| Arbitrage humain du 25/11/2026 : état inconnu, candidat sous alerte R-11 et plage `SPEC-TRAIL-04` tranchés ; les hypothèses en place sont validées telles quelles. | Acceptée (v6) | Décisions posées sous la règle ; entrées correspondantes retirées de « Ce qui n'est pas défini » ; critère de choix complété (verdict, puis absence d'alerte R-11, puis proximité) ; cas limites 3 et 8, scénarios « état inconnu », AC-8 et AC-9 renvoient à la décision ; cas limites 10 et 11, AC-10 (`CASE-TRAIL-43`) et AC-11 (`CASE-TRAIL-44`) ajoutés, numéros à la suite. |
| Validation du 25/11/2026, nouvelle session (C-20, A-4) : ordre de départage et verdict minimal non bornés ; sélection par verdict non testée. | En attente (v7) | Soumis à arbitrage client ; aucun AC ajouté avant la décision. |
| Idem (A-7, C-21, A-8, C-4) : explication promise absente de `SPEC-CALC-07` (`tdd/specs/calculs.md`), validation des critères des variantes, définition du panel, décisions non tracées. | Acceptée (v7) | Promesse reformulée (à reprendre à l'audit de `tdd/specs/calculs.md`) ; critères des variantes à valider ; définition du panel alignée ; réserve de traçabilité ajoutée. *(Résolu depuis pour `SPEC-CALC-07` dans `tdd/specs/calculs.md`, cas limite 10 et `AC-2` / `CASE-CALC-29`.)* |
| Audit CDC v1.3 (`C-04`, `M-02`, `M-03`, `M-11`, `V-02`, `V-03`) | Acceptée (v8) | Qualification explicite des « variantes déclarées » en extension hors CDC soumise à arbitrage conjoint avec `SPEC-REF-05` (`tdd/specs/referentiels.md`) ; mise à jour du renvoi vers `SPEC-CALC-07` (`tdd/specs/calculs.md` cas limite 10, `AC-2`) ; en-tête complété (`R-11`, `REQ-023`, et en appui `REQ-009`, `REQ-029`) ; qualification des `AC-4`, `AC-6`, `AC-8`..`AC-11` ; retrait des identifiants `ARB-*`. |
| Audit CDC v1.3 itération 2 (`ANOM-01`, `AJOUT-01`, `ANOM-03`, `AJOUT-02`, `ANOM-08`) | Acceptée (v9) | Scénarios 1, 2, 4 et 7 réécrits sur les seuls 3 parcours uniques du panel pilote (`REQ-023`, `CR-001/§5.3`, `SPEC-REF-05`) en maintenant l'éventuelle extension variantes uniquement en point d'arbitrage ouvert ; `R-05` et `REQ-107` ajoutés en appui dans l'en-tête et en Portée (sélection déterministe sans IA) ; précision `SPEC-GPX-01` AC-4 si ajustabilité retenue ; dette d'AC sélection par verdict maintenue en attente d'arbitrage client. |
| Audit CDC v1.3 itération 3 (`ANOM-01`, `ANOM-02`, `ANOM-06`, `AJOUT-02`) | Acceptée (v10) | Scénario et `AC-12` (`CASE-TRAIL-54`) ajoutés pour la sélection déterministe sans IA (`R-05`, `REQ-107`) ; retrait de l'attribution de `R-05` à `SPEC-REF-05` en Portée ; distinction explicite du `cas limite 3 bis` (`R-02`) vis-à-vis de l'état inconnu dans les décisions d'arbitrage, `cas limites 3 et 8`, `AC-8` et `AC-9` ; harmonisation du libellé « trajet conseillé non disponible pour ce parcours » (`cas limite 6` et « Ce qui n'est pas défini ») ; dette d'AC sélection par verdict (`R-19`) maintenue ouverte en recette. |
| Audit CDC v1.3 itération 4 (`C-02`, `M-05`, `M-06`, `V-02`, `V-06`, `V-07`) | Acceptée (v11) | En-tête complété en appui par `REQ-004` et `REQ-026` (sans `R-20`, écartée comme faux positif) ; portée géographique du `cas limite 9` et des hypothèses de vigilance restreinte au secteur traversé par le trajet conseillé (`R-19`, `SPEC-CALC-06` cas limites 5 et 7) ; ajout d'`AC-13` (`CASE-TRAIL-58`) ; explicitation de la tension Objectif 2 sur l'arbitrage prioritaire de sélection par verdict ; consignation du point frontière UI `TRAIL`/`CALC` sur l'affichage du verdict (`REQ-029`). |
| Audit CDC v1.3 itération 5 (`ANOM-01`, `ANOM-02`, `ANOM-06`, `AJOUT-V-03`) | Acceptée (v12) | Réécriture d'`AC-8` (`CASE-TRAIL-36`) en branches distinctes alignées sur le `cas limite 8` (état inconnu/règle non évaluable avec message d'indisponibilité invitant à vérifier vs `cas limite 3 bis` avec message d'absence d'information d'état sans assimilation lexicale) ; maintien de l'hypothèse d'ordre de départage marquée tension Objectif 2 (`R-19`) et de la frontière UI `REQ-029` en attente d'arbitrage client avant ajout d'`AC`. |
| Décision d'équipe du 26/11/2026 : priorité au meilleur verdict `R-19` avant conservation départ/arrivée + proposition en dernier recours d'un candidat « à risque » (`cas limite 12`, scénario et `AC-14` / `CASE-TRAIL-59`), maintien strict des 3 parcours uniques sans variantes (`SPEC-REF-05`), admissibilité du `cas limite 3 bis` (`R-02`), maintien trajet mixte (`AC-4`), vigilance (`AC-13`) et non-ajustabilité v1 | Acceptée (v13) | Levée de la tension Objectif 2 (`R-19`), clôture de la dette d'`AC` sélection par verdict (`CASE-TRAIL-59`) et alignement strict avec `REQ-023` / `SPEC-REF-05`. |
| Décision d'équipe du 26/11/2026 : ownership UI d'affichage du verdict `REQ-029` attribué à `SPEC-TRAIL-07` (`AC-15` / `CASE-TRAIL-60`, Option A) et confirmation des arbitrages du 25/11/2026 | Acceptée (v14) | Clôture du point frontière `TRAIL`/`CALC` sans toucher `SPEC-CALC-06`, avec alignement complet sur `AC-10`, `AC-11`. |

---

## SPEC-TRAIL-08 — Affichage des alertes en cours sur la page d'un sentier

**Exigence :** REQ-026 (partiel : page d'un sentier ; avec règles R-02, R-11 ; en articulation avec `SPEC-ADMIN-03` et `SPEC-ADMIN-04` de `tdd/specs/administration.md` et `SPEC-TRAIL-05` ; en appui : REQ-022, REQ-032)
**Statut :** revue IA faite
**Version :** v4 (26/11/2026)

### Règle

> Chaque page de sentier du référentiel interne affiche les alertes en cours qui lui sont
> rattachées par l'administrateur. Une alerte est « en cours » tant qu'elle n'a pas été retirée
> par l'administrateur et, si elle a une durée fixée, tant que cette durée n'est pas écoulée à
> l'instant de l'affichage. Une alerte R-11 s'affiche sans désactiver le sentier.

### Portée

- Couvre la réalisation UI de l'affichage des alertes administrateur en cours sur la page de chaque sentier du référentiel interne (`REQ-026`, `R-11`, `REQ-032` ; décision du 25/11/2026 attribuant la réalisation UI page sentier à `TRAIL`).
- Couvre la distinction entre une alerte `R-11` (informative, ne désactive pas le sentier) et une fermeture ou règle de sécurité désactivant le sentier (`R-02` → `SPEC-TRAIL-05`).
- Ne couvre pas l'affichage des alertes en cours sur le trajet choisi et le trajet conseillé → `SPEC-TRAIL-05`.
- Ne couvre pas la création, la modification, le retrait ni la garantie transverse d'affichage des alertes → domaine `ADMIN` (`SPEC-ADMIN-03`, `SPEC-ADMIN-04` dans `tdd/specs/administration.md`, `REQ-022`, `REQ-026`).
- Ne couvre pas les alertes réglementaires du littoral (`REQ-027`, contrainte 10), rattachées aux spots de pêche concernés → domaines `ADMIN` / `PECHE` (`SPEC-ADMIN-04` cas limite 4 dans `tdd/specs/administration.md`, `SPEC-PECHE-01` / `SPEC-PECHE-03` dans `tdd/specs/peche.md`).

### Scénarios nominaux

```gherkin
Scénario : Sentier avec alerte en cours sur sa page
  Étant donné un utilisateur authentifié (R-16)
  Et un sentier « S4 » du référentiel interne (REQ-032)
  Et que l'administrateur a rattaché à « S4 » l'alerte « éboulement signalé », en cours à l'instant de l'affichage
  Quand l'utilisateur consulte la page du sentier « S4 »
  Alors l'alerte « éboulement signalé » est affichée sur la page de « S4 » (REQ-026, R-11)
  Et cette alerte ne désactive pas le sentier « S4 » (R-02)

Scénario : Sentier sans alerte en cours sur sa page
  Étant donné un utilisateur authentifié (R-16)
  Et un sentier « S1 » du référentiel interne sans aucune alerte en cours rattachée
  Quand l'utilisateur consulte la page du sentier « S1 »
  Alors aucune alerte n'est affichée sur la page de « S1 » (REQ-026)
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Alerte expirée (durée fixée écoulée) ou retirée par l'administrateur (`REQ-022`, `R-11`) | L'alerte n'est plus une alerte en cours ; elle n'est pas affichée sur la page du sentier (`SPEC-ADMIN-04` cas limites 2 et 3). |
| 2 | Alerte sans limite de durée (`REQ-022`, `R-11`) | Affichée sur la page du sentier tant qu'elle n'est pas retirée par l'administrateur. |
| 3 | Alerte en cours à l'instant de l'affichage mais expirant dans la journée | Affichée tant que sa durée fixée n'est pas expirée au moment de la consultation (cohérent avec `SPEC-TRAIL-05` cas limite 10, décision d'arbitrage du 25/11/2026). |
| 4 | Alerte `R-11` rattachée à un sentier sans fermeture ni règle de sécurité déclenchée | L'alerte s'affiche sans désactiver le sentier (`R-02`). |
| 5 | Utilisateur non authentifié | Aucun accès à la page du sentier (`R-16`). |

### Ce qui n'est pas défini

- *26/11/2026* — Champs et présentation détaillée d'une alerte affichée sur la page d'un sentier (titre, texte, sévérité éventuelle), au-delà du rattachement au sentier et de l'affichage tant qu'elle est en cours (`REQ-026`, `R-11`, `SPEC-ADMIN-03`).
- *26/11/2026* — Contenu complet d'une « page de sentier » au-delà des alertes en cours (`REQ-026`) : hors périmètre fonctionnel détaillé de `SPEC-TRAIL-08` (l'état et la cotation sur un trajet choisi ou conseillé relèvent respectivement de `SPEC-TRAIL-05` et `SPEC-TRAIL-06` ; la présentation des autres informations éventuelles d'une fiche sentier n'est pas spécifiée par le CDC).

### Critères d'acceptation

- [ ] AC-1 — Sur la page de chaque sentier du référentiel interne, toutes les alertes en cours (non retirées et non expirées à l'instant de l'affichage) rattachées à ce sentier par l'administrateur sont affichées (`REQ-026`, `R-11`) (`CASE-TRAIL-46`).
- [ ] AC-2 — Une alerte retirée par l'administrateur ou dont la durée fixée est expirée n'est plus affichée sur la page du sentier ; une alerte sans limite de durée reste affichée jusqu'à son retrait (`REQ-022`, `REQ-026`, `R-11`) (`CASE-TRAIL-47`).
- [ ] AC-3 — Une alerte `R-11` affichée sur la page d'un sentier ne désactive pas ce sentier (`R-02`) (`CASE-TRAIL-48`).
- [ ] AC-4 — Lorsqu'aucune alerte en cours n'est rattachée au sentier, aucune alerte n'est affichée sur sa page (`REQ-026`) (`CASE-TRAIL-49`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Audit CDC v1.3 (`C-02`, `V-01`) : facette « page de sentier » de `REQ-026` (`R-11`) non spécifiée dans `TRAIL`, bloquante pour la garantie transverse de `SPEC-ADMIN-04` (`tdd/specs/administration.md`), et prérequis `R-16` à étendre à `SPEC-TRAIL-08`. | Acceptée (v1) | Création de `SPEC-TRAIL-08` rattachée à `REQ-026` (page d'un sentier), `R-11` et `R-16`, avec cas limites, critères d'acceptation `CASE-TRAIL-46` à `CASE-TRAIL-49`, et extension de la portée de `R-16` en en-tête du domaine. |
| Audit CDC v1.3 itération 3 (`ANOM-06`, `AJOUT-03`) | Acceptée (v2) | Retrait de `R-16` de l'en-tête conformément à la règle du domaine (ligne 7) ; correction du renvoi abusif à `SPEC-TRAIL-05` / `SPEC-TRAIL-06` pour le contenu complet de la page sentier hors alertes (`REQ-026`) ; passage du statut à `revue IA faite`. |
| Audit CDC v1.3 itération 4 (`M-06`) | Acceptée (v3) | Ajout de `R-02` à l'en-tête `**Exigence :**`, utilisée en `Portée`, `Scénario 1`, `cas limite 4` et `AC-3` (`CASE-TRAIL-48`). |
| Décision d'équipe du 26/11/2026 : confirmation du périmètre limité aux alertes `REQ-026` sur la page sentier (contenu complet hors alertes non spécifié) et attribution UI `SPEC-TRAIL-08` | Acceptée (v4) | Périmètre `REQ-026` validé en cohérence avec `SPEC-ADMIN-04` (déjà synchronisé sur `CASE-TRAIL-46`..`49`). |
