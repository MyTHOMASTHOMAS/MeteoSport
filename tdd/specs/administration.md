# Spécifications — Administration et alertes

**Domaine :** `ADMIN`

Sources : `tdd/docs/cdc/cahier-des-charges-v1.md` (v1.3) — exigences `REQ-021`, `REQ-022`, `REQ-026`, `REQ-027`, `REQ-106` ; borne espace admin `REQ-023` (phrase 2) ; référentiels `REQ-032` (réf., territoire La Réunion — contrainte 4 via `REF`) ; `REQ-004` (réf. état des sentiers) ; règles `R-08`, `R-11` ; références `R-02` (sentier désactivé : règle de sécurité ou fermeture ; effets trajet → `TRAIL`), `R-16` (précondition compte authentifié → `SPEC-AUTH-02` dans `tdd/specs/comptes-profil.md`) ; appuis transverses `REQ-105` (cloisonnement données personnelles → `SPEC-AUTH-08` dans `tdd/specs/comptes-profil.md`), `REQ-109` / contrainte 6 (fonctionnement uniquement connecté → `SPEC-ARCH-06` dans `tdd/specs/architecture.md`) ; CDC §1 (saisie manuelle d'état sans source automatique) ; contrainte 10 (réglementation du littoral signalée par des alertes).

Pré-requis commun à toutes les spécifications du domaine : l'utilisateur est connecté avec un compte authentifié (`R-16` → `SPEC-AUTH-02` dans `tdd/specs/comptes-profil.md`, aucune consultation sans compte) et dispose d'une connexion internet active (`REQ-109`, contrainte 6 → `SPEC-ARCH-06` dans `tdd/specs/architecture.md` : hors connexion, l'écran général d'absence de connexion s'affiche).

---

## SPEC-ADMIN-01 — Accès à l'espace d'administration

**Exigence :** REQ-106 ; borne d'espace : REQ-023 (phrase 2) (en appui : R-16, REQ-032 [`SPEC-REF-04`], REQ-109, contrainte 6 [`SPEC-ARCH-06`])
**Statut :** validée
**Version :** v2 (26/11/2026)

### Règle

> Seul le rôle administrateur accède à l'espace d'administration

### Portée

- Couvre le contrôle d'accès à l'espace d'administration réservé au rôle administrateur (REQ-106).
- Précondition d'authentification : toute utilisation exige un compte authentifié (`R-16` en référence, domaine primaire `AUTH` → `SPEC-AUTH-02` dans `tdd/specs/comptes-profil.md`).
- L'espace d'administration se limite aux statuts des sentiers et aux alertes (borne REQ-023, phrase 2 — domaine ADMIN). La consignation des critères de sécurité du panel pilote relève du domaine REF (REQ-023, phrase 1).
- Ne couvre pas la création des comptes administrateur → non défini dans les exigences de ce domaine (CDC : comptes créés par l'équipe, parties prenantes).
- Ne couvre pas les opérations de forçage d'état ni la gestion des alertes → `SPEC-ADMIN-02`, `SPEC-ADMIN-03`.
- Ne couvre pas les critères de sécurité du panel pilote → exclus de l'espace d'administration (borne REQ-023, phrase 2 ; consignation → domaine REF, REQ-023, phrase 1).
- Ne couvre pas le cloisonnement et l'absence d'accès de l'administrateur aux données personnelles des utilisateurs (compte, profil, consentement, classement, export) → domaine `AUTH` (`SPEC-AUTH-08` dans `tdd/specs/comptes-profil.md`, `REQ-105`, `REQ-023`).
- Ne couvre pas le chargement technique par import des référentiels, réservé à l'équipe projet sans écran d'import dans l'espace d'administration → domaine `REF` (`SPEC-REF-04` dans `tdd/specs/referentiels.md`, `REQ-032`, `REQ-023`).

### Scénarios nominaux

```gherkin
Scénario : Accès administrateur à l'espace d'administration
  Étant donné un utilisateur authentifié avec le rôle administrateur (R-16)
  Quand il accède à l'espace d'administration
  Alors l'accès est autorisé

Scénario : Périmètre fonctionnel de l'espace d'administration
  Étant donné un utilisateur authentifié avec le rôle administrateur (R-16)
  Quand il ouvre l'espace d'administration
  Alors seules les fonctions relatives aux statuts des sentiers et aux alertes sont proposées (REQ-023, phrase 2)
  Et aucune action portant sur les critères de sécurité du panel pilote n'est proposée (REQ-023, phrase 2)
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Compte utilisateur ordinaire (sans rôle administrateur) | N'accède pas à l'espace d'administration (REQ-106 ; vérification CDC : test d'accès avec un compte utilisateur ordinaire) |
| 2 | Utilisateur non authentifié (`R-16`) | Accès refusé : aucune consultation ni accès à l'espace d'administration sans compte authentifié (`R-16` ; renvoi `SPEC-AUTH-02` `AC-3` dans `tdd/specs/comptes-profil.md`) |

### Ce qui n'est pas défini

- *24/11/2026* — Modalités de création et d'attribution du rôle administrateur (hors texte de REQ-106 ; CDC parties prenantes : comptes créés par l'équipe).

### Critères d'acceptation

- [ ] AC-1 — Un compte avec le rôle administrateur accède à l'espace d'administration (`CASE-ADMIN-01`).
- [ ] AC-2 — Un compte utilisateur ordinaire n'accède pas à l'espace d'administration (`CASE-ADMIN-01`).
- [ ] AC-3 — L'espace d'administration reste limité aux statuts des sentiers et aux alertes (REQ-023, phrase 2) (`CASE-ADMIN-01`).
- [ ] AC-4 — L'espace d'administration ne propose pas d'écran ni d'action portant sur les critères de sécurité du panel pilote (borne REQ-023, phrase 2 ; consignation → domaine REF, REQ-023, phrase 1) (`CASE-ADMIN-01`).
- [ ] AC-5 — Un utilisateur non authentifié ne peut ni consulter ni accéder à l'espace d'administration (`R-16` ; coordination `SPEC-AUTH-02` `AC-3` dans `tdd/specs/comptes-profil.md`) (`CASE-ADMIN-01`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Précondition « utilisateur authentifié » | Acceptée | CDC R-16 : toute utilisation exige un compte authentifié |
| Spécifier le flux de création des comptes admin | Refusée | Non porté par REQ-106 ; noté en « Ce qui n'est pas défini » |
| Point final ajouté à la règle REQ-106 | Refusée / retiré | Alignement littéral sur le CDC |
| Audit CDC v1.3 (`ANOM-ADMIN-03`, `ANOM-ADMIN-05`) | Acceptée (v2, 26/11/2026) | Ajouts en Portée (`SPEC-AUTH-08`, `SPEC-REF-04`), cas limite 2 et `AC-5` (`R-16`), appuis en en-tête |

---

## SPEC-ADMIN-02 — Forçage ou correction de l'état d'un sentier

**Exigence :** REQ-021 (avec R-08 ; en appui : R-16, REQ-032, REQ-106, CDC §1, R-02, REQ-004)
**Statut :** validée
**Version :** v4 (30/11/2026)

### Règle

> Seul un administrateur peut forcer ou corriger l'état d'un sentier, pour une durée fixée ou sans limite. Quand l'administrateur force l'état d'un sentier, cet état remplace l'information reçue automatiquement, pour la durée qu'il fixe ou jusqu'à ce qu'il le retire. Chaque forçage enregistre son auteur, sa date et son motif.

*(Cas d'emploi CDC §1)* : Si aucune source automatique n'est trouvée, l'administrateur saisit l'état à la main (CDC §1) **via le même mécanisme** `REQ-021` / `R-08` : durée fixée ou sans limite ; enregistrement auteur, date et motif. Sans source automatique, l'état forcé s'applique pour la durée fixée ou jusqu'au retrait ; dès qu'une information automatique est reçue, il la remplace jusqu'à échéance ou retrait (`R-08`).

### Portée

- Couvre le forçage ou la correction de l'état d'un sentier par un administrateur (REQ-021).
- Couvre la durée fixée ou sans limite (REQ-021, R-08).
- Couvre le remplacement de l'information reçue automatiquement par l'état forcé (R-08).
- Couvre la cessation du remplacement à l'échéance de la durée fixée ou après retrait du forçage (R-08).
- Couvre la saisie manuelle d'état lorsqu'aucune source automatique n'est trouvée (CDC §1) comme **cas d'emploi** de `REQ-021` / `R-08` (durée fixée ou sans limite ; auteur, date, motif) — pas un mécanisme distinct.
- Couvre l'enregistrement de l'auteur, de la date et du motif de chaque forçage (R-08).
- Couvre, côté administration, la production d'un état de sentier (forçage, correction ou saisie manuelle — REQ-021, R-08, CDC §1) consommable ensuite par `REQ-004` / `R-02` côté `TRAIL` (affichage d'état ; signalement d'état fermé/désactivé sur le trajet choisi — `REQ-004`/`R-02` ; exclusion du trajet conseillé pour tout sentier désactivé au sens de `R-02`, par règle de sécurité ou fermeture) ; les valeurs forçables retenues sont `ouvert` et `fermé` (décision du 30/11/2026) ; les effets d'affichage/routage restent hors `ADMIN` → `TRAIL`.
- L'évaluation des règles de sécurité / désactivation (`R-02`) et l'ordre de priorité forçage / source / règles de sécurité relèvent de `TRAIL` (`REQ-004`, `R-02`, `SPEC-TRAIL-05` dans `tdd/specs/trail.md`, décision du 25/11/2026 : les règles de sécurité continuent de s'appliquer sur un sentier forcé « ouvert », lecture restrictive).
- Ne couvre pas la conservation du forçage lors d'une mise à jour par import des référentiels (ni la fermeture durable sans suppression V1 via un forçage « fermé » sans limite) → domaine `REF` (`SPEC-REF-04` `AC-4`, cas limites 5 et 13 dans `tdd/specs/referentiels.md`), ni la conservation des informations externes sous-jacentes pendant qu'un forçage est actif → domaine `REF` (`SPEC-REF-06` cas limite 4 dans `tdd/specs/referentiels.md`). Par précision d'équipe / protection des données alignée inter-specs sur `SPEC-TRAIL-05` (`AC-2`, `AC-7`), `SPEC-CALC-06` (cas limite 8) et `SPEC-CALC-07` (cas limite 8 dans `tdd/specs/calculs.md`) *(hors lettre explicite de `R-08`)*, l'`auteur` et le `motif` enregistrés au titre de `R-08` restent internes à l'administration et ne sont jamais exposés à l'utilisateur final.
- En l'absence de distinction dans le CDC, les deux verbes de REQ-021 (« forcer ou corriger ») relèvent du même mécanisme de remplacement de R-08, sans créer de second mécanisme non spécifié (→ Revue IA).
- Ne couvre pas l'accès à l'espace d'administration → `SPEC-ADMIN-01`.
- Ne couvre pas les règles de désactivation automatique d'un sentier ni le trajet conseillé → domaine `TRAIL` (R-02, REQ-008, `SPEC-TRAIL-05`).
- Ne couvre pas le comportement d'affichage ni le repli d'état après échéance ou retrait d'un forçage sans source automatique disponible ou à jour → domaines `TRAIL` / `REF` (`SPEC-TRAIL-05` cas limites 1, 1 bis, 3, 3 bis, `AC-4` dans `tdd/specs/trail.md` ; `SPEC-REF-06` cas limites 2, 3 et 9 dans `tdd/specs/referentiels.md`, `R-07`, `REQ-103`, `REQ-104`).
- Ne couvre pas la gestion des alertes → `SPEC-ADMIN-03`.

### Scénarios nominaux

```gherkin
Scénario : Forçage d'état avec durée fixée
  Étant donné un administrateur authentifié (R-16)
  Et un sentier du référentiel interne (REQ-032)
  Quand l'administrateur force ou corrige l'état de ce sentier pour une durée fixée
  Alors l'état forcé remplace l'information reçue automatiquement pendant cette durée (REQ-021, R-08)
  Et le forçage enregistre son auteur, sa date et son motif

Scénario : Forçage d'état sans limite jusqu'au retrait
  Étant donné un administrateur authentifié (R-16)
  Et un sentier du référentiel interne (REQ-032)
  Quand l'administrateur force ou corrige l'état de ce sentier sans limite de durée
  Alors l'état forcé remplace l'information reçue automatiquement jusqu'à ce que l'administrateur le retire (REQ-021, R-08)
  Et le forçage enregistre son auteur, sa date et son motif

Scénario : Retrait d'un forçage d'état
  Étant donné un administrateur authentifié (R-16)
  Et un sentier dont l'état fait l'objet d'un forçage en cours
  Quand l'administrateur retire ce forçage
  Alors l'état forcé cesse de remplacer l'information reçue automatiquement (R-08)

Scénario : Expiration de la durée de forçage
  Étant donné un sentier dont l'état fait l'objet d'un forçage pour une durée fixée
  Quand la durée de forçage fixée par l'administrateur est écoulée
  Alors l'état forcé cesse de remplacer l'information reçue automatiquement (R-08)

Scénario : Saisie manuelle d'état sans source automatique
  Étant donné un administrateur authentifié (R-16)
  Et un sentier du référentiel interne sans source automatique d'état (REQ-032)
  Quand l'administrateur saisit l'état à la main pour une durée fixée ou sans limite (REQ-021, R-08, CDC §1)
  Alors l'état forcé s'applique pour cette durée ou jusqu'au retrait ; dès qu'une information automatique est reçue, il la remplace jusqu'à échéance ou retrait (R-08)
  Et le forçage enregistre son auteur, sa date et son motif (R-08)
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Utilisateur non administrateur | Ne peut pas forcer, corriger ni retirer le forçage d'état d'un sentier (REQ-021, REQ-106) |
| 2 | Durée fixée de forçage écoulée | L'état forcé cesse de remplacer l'information reçue automatiquement (R-08) |
| 3 | Aucune source automatique d'état disponible | L'administrateur force/corrige l'état via `REQ-021` / `R-08` (durée fixée ou sans limite ; auteur, date, motif) — cas d'emploi CDC §1, pas un mécanisme distinct |
| 4 | Sentier absent du référentiel interne | Sentier absent du référentiel interne : hors périmètre (CDC §6 « Sentiers et spots absents des référentiels internes ») ; seuls les sentiers de REQ-032 sont opérables (dépendance domaine REF) |
| 5 | Utilisateur non authentifié (`R-16`) | Aucune opération de forçage, de correction ni de retrait de forçage d'état sans compte authentifié (`R-16` ; renvoi `SPEC-AUTH-02` `AC-3` dans `tdd/specs/comptes-profil.md`) |

### Ce qui n'est pas défini

- *(néant — décisions techniques closes)*  
  - *30/11/2026* — Valeurs d'état forçables : **`ouvert`** et **`fermé`** (cohérence `SPEC-TRAIL-05` ; désactivation par règle de sécurité calculée hors forçage).  
  - *01/12/2026* — « Sans limite » / retrait : colonnes `expire_le TIMESTAMPTZ NULL` et `retire_le TIMESTAMPTZ NULL` (`ADR-002`) ; actif ssi `retire_le IS NULL AND (expire_le IS NULL OR expire_le > maintenant)` avec `Horloge.maintenant()` (`ADR-011`).

### Critères d'acceptation

- [ ] AC-1 — Seul un administrateur authentifié peut forcer, corriger ou retirer le forçage de l'état d'un sentier du référentiel interne (`R-16`, `R-08`, `REQ-021`, `REQ-032`, `REQ-106` ; coordination `SPEC-AUTH-02` `AC-3` dans `tdd/specs/comptes-profil.md`) (`CASE-ADMIN-02`).
- [ ] AC-2 — L'état forcé remplace l'information reçue automatiquement pour la durée fixée ou jusqu'au retrait par l'administrateur ; à l'échéance de la durée fixée ou après retrait, l'état forcé cesse de remplacer l'information reçue automatiquement (R-08) (`CASE-ADMIN-02`).
- [ ] AC-3 — Chaque forçage enregistre son auteur, sa date et son motif (R-08) (`CASE-ADMIN-02`).
- [ ] AC-4 — En l'absence de source automatique d'état, l'administrateur saisit l'état via `REQ-021` / `R-08` (durée fixée ou sans limite ; auteur, date, motif — CDC §1) ; si une source apparaît ensuite, l'état forcé continue de la remplacer jusqu'à échéance ou retrait (`CASE-ADMIN-02`).
- [ ] AC-5 — *(Précision d'équipe / protection des données hors lettre explicite de `R-08` — alignée sur `SPEC-TRAIL-05` `AC-2`/`AC-7`, `SPEC-CALC-06` et `SPEC-CALC-07`)* L'`auteur` et le `motif` enregistrés au titre de `R-08` restent internes à l'administration et ne sont pas exposés à l'utilisateur final (`CASE-ADMIN-02`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Imposer les libellés ouvert / fermé / désactivé comme seules valeurs de forçage | Refusée | REQ-021 ne les énumère pas pour le forçage ; placé en « Ce qui n'est pas défini » |
| Distinction « forcer » vs « corriger » | Traitement conjoint | Traitement conjoint sous le mécanisme unique R-08 en l'absence de règle distincte dans le CDC |
| Saisie manuelle sans source (CDC §1) vs R-08 | Unifiée sous R-08 | CDC §1 = cas d'emploi de `REQ-021` / `R-08` (durée, retrait, journalisation) ; pas de mécanisme « saisie simple » parallèle |
| Audit CDC v1.3 (`ANOM-ADMIN-02`, `ANOM-ADMIN-05`, `AJOUT-V-ADMIN-01`, `04`, `05`) | Acceptée (v2, 26/11/2026) | Portée alignée sur `SPEC-TRAIL-05` (lecture restrictive), renvois `SPEC-REF-04`/`06` et non-exposition `auteur`/`motif`, bascule item post-forçage en « Ne couvre pas », tags `REQ-032`, cas limite 5 (`R-16`) et appuis en en-tête |
| Audit CDC v1.3 itération 2 (`P1`, `P3`, `AJOUT-V-ADMIN-02`) | Acceptée (v3, 26/11/2026) | Renvoi resserré vers `SPEC-REF-06` cas limite 4, ajout explicite du retrait de forçage (`cas limites 1 et 5`, `AC-1`), alignement `REQ-032`/`SPEC-AUTH-02` `AC-3` en `AC-1` et ajout d'`AC-5` (non-exposition `auteur`/`motif`) |
| Décision d'équipe du 30/11/2026 : valeurs forçables arrêtées à `ouvert` et `fermé` (cohérence `SPEC-TRAIL-05`) et confirmation des arbitrages d'espace admin / non-exposition `auteur`/`motif` (`AC-5`) | Acceptée (v4) | Resserrement minimal cohérent avec `SPEC-TRAIL-05` (`cas limite 7`, `v16`), `SPEC-AUTH-08` et `SPEC-REF-04` ; représentation technique « sans limite » tranchée dans `ADR-002` (`expire_le` / `retire_le`). |
| Alignement sommaire CASE / `ADR-002` (`expire_le`, `retire_le`) | Acceptée (01/12/2026) | Ferme le point ouvert « sans limite » pour `CASE-ADMIN-02` / `03`. |

---

## SPEC-ADMIN-03 — Création, modification et retrait des alertes

**Exigence :** REQ-022 (avec R-11 ; en appui : R-16, REQ-032, REQ-106, REQ-026, REQ-027)
**Statut :** validée
**Version :** v3 (26/11/2026)

### Règle

> L'administrateur crée, modifie et retire les alertes, les rattache à une ou plusieurs activités et fixe leur durée. L'administrateur rattache chaque alerte à une ou plusieurs activités précises (sentier ou spot de pêche), choisies une par une, pour une durée fixée ou sans limite.

### Portée

- Couvre la création, la modification et le retrait des alertes par l'administrateur (REQ-022).
- Couvre le rattachement obligatoire de chaque alerte à une ou plusieurs activités précises (sentier ou spot de pêche), choisies une par une (REQ-022, R-11).
- Couvre la durée des alertes (REQ-022 : l'administrateur fixe leur durée ; R-11 : durée fixée ou sans limite).
- Couvre la cessation du caractère « en cours » après retrait par l'administrateur (REQ-022) ou à l'échéance d'une durée fixée (R-11) ; après retrait ou à l'échéance, l'alerte n'est plus une alerte en cours (`R-11`). L'effet d'affichage / non-affichage relève de `SPEC-ADMIN-04` / `REQ-026`.
- Les alertes de cette spécification sont celles gérées par l'administrateur (REQ-022, R-11) ; elles sont distinctes du signalement d'état fermé ou désactivé sur un trajet (REQ-004, R-02 → domaine `TRAIL`) et de l'alerte prioritaire liée aux vigilances officielles (R-19 → domaine `CALC`).
- Ne couvre pas l'affichage des alertes sur les pages et recommandations → `SPEC-ADMIN-04` / `REQ-026`.
- Ne couvre pas les obligations spécifiques aux alertes réglementaires du littoral (présence de la Réserve naturelle marine, risque requin : création sur les spots concernés et invitation obligatoire à vérifier la réglementation locale sur place, REQ-027, R-11, contrainte 10) → `SPEC-ADMIN-04`.
- Ne couvre pas la conservation des alertes lors d'une mise à jour par import des référentiels → domaine `REF` (`SPEC-REF-04` `AC-4` et cas limite 5 dans `tdd/specs/referentiels.md`).
- Ne couvre pas une carte précise des zones réglementées en mer → hors périmètre (CDC §6).

### Scénarios nominaux

```gherkin
Scénario : Création d'une alerte rattachée à des activités
  Étant donné un administrateur authentifié (R-16)
  Et au moins un sentier ou un spot de pêche du référentiel interne (REQ-032)
  Quand l'administrateur crée une alerte
  Et la rattache à une ou plusieurs activités précises (sentier ou spot de pêche), choisies une par une
  Et fixe une durée fixée ou sans limite
  Alors l'alerte est créée avec ces rattachements et cette durée (REQ-022, R-11)

Scénario : Modification d'une alerte existante
  Étant donné un administrateur authentifié (R-16)
  Et une alerte existante rattachée à une activité précise (sentier ou spot de pêche)
  Quand l'administrateur modifie l'alerte (rattachement d'activité et/ou durée ; tout autre attribut de contenu demeure hors CDC — → Ce qui n'est pas défini)
  Alors les modifications sont enregistrées et l'alerte est mise à jour (REQ-022, R-11)

Scénario : Retrait d'une alerte
  Étant donné un administrateur authentifié (R-16)
  Et une alerte existante
  Quand l'administrateur retire l'alerte
  Alors l'alerte est retirée (REQ-022) et n'est plus une alerte en cours (R-11)
  Et l'effet d'affichage / non-affichage relève de SPEC-ADMIN-04 / REQ-026

Scénario : Fin d'une alerte à l'échéance de sa durée fixée
  Étant donné une alerte rattachée à une activité précise (sentier ou spot de pêche) pour une durée fixée
  Quand la durée fixée est écoulée
  Alors l'alerte n'est plus une alerte en cours (R-11)
  Et l'effet d'affichage / non-affichage relève de SPEC-ADMIN-04 / REQ-026
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Utilisateur non administrateur | Ne peut pas créer, modifier ni retirer d'alerte (REQ-022, REQ-106 ; SPEC-ADMIN-01) |
| 2 | Durée fixée de l'alerte écoulée | À l'échéance de la durée fixée, l'alerte n'est plus une alerte en cours (`R-11`) ; effet d'affichage / non-affichage → `SPEC-ADMIN-04` / `REQ-026` |
| 3 | Activité absente des référentiels internes | Activité absente des référentiels internes : hors périmètre (CDC §6 « Sentiers et spots absents des référentiels internes ») ; seuls les sentiers et spots de REQ-032 sont opérables (dépendance domaine REF) |
| 4 | Tentative de rattacher une alerte à un secteur géographique global | Impossible : R-11 impose des activités précises (sentier ou spot de pêche) choisies une par une (pas de secteur géographique à part ; hors périmètre carte CDC §6) |
| 5 | Création d'une alerte sans activité rattachée ou modification retirant le dernier rattachement d'activité | Impossible : R-11 impose qu'une alerte soit rattachée dès sa création, et reste rattachée, à une ou plusieurs activités précises (sentier ou spot de pêche ; pas de brouillon sans activité) |
| 6 | Utilisateur non authentifié (`R-16`) | Aucune opération de création, modification ni retrait d'alerte sans compte authentifié (`R-16` ; renvoi `SPEC-AUTH-02` `AC-3` dans `tdd/specs/comptes-profil.md`) |

### Ce qui n'est pas défini

- *24/11/2026* — Champs de contenu d'une alerte générique (titre, texte, sévérité, etc.) au-delà de l'existence de l'alerte, de son rattachement (REQ-022, R-11) et, pour les alertes réglementaires du littoral, de l'invitation obligatoire à vérifier la réglementation locale sur place (REQ-027 → SPEC-ADMIN-04).
- *25/11/2026* — Statut d'alerte sans rattachement : exclu conformément à R-11 qui impose le rattachement direct de chaque alerte à des activités précises dès sa création.
- *(clos 01/12/2026)* — Représentation technique de « sans limite » pour une alerte : `expire_le TIMESTAMPTZ NULL` + `retire_le TIMESTAMPTZ NULL` (`ADR-002`), même règle d'activité que les forçages.

### Critères d'acceptation

- [ ] AC-1 — L'administrateur peut créer, modifier et retirer des alertes (`CASE-ADMIN-03`).
- [ ] AC-2 — Chaque alerte est rattachée à une ou plusieurs activités précises du référentiel interne (sentier ou spot de pêche, REQ-032), choisies une par une, dès sa création et y compris après modification (sans rattachement par secteur géographique global ni alerte sans activité) (REQ-022, REQ-032, R-11) (`CASE-ADMIN-03`).
- [ ] AC-3 — L'administrateur fixe une durée fixée ou sans limite lors de la création ou modification d'une alerte (REQ-022, R-11) (`CASE-ADMIN-03`).
- [ ] AC-4 — Après retrait par l'administrateur (REQ-022) ou à l'échéance d'une durée fixée, l'alerte n'est plus une alerte en cours (`R-11`) ; le non-affichage est vérifié via `CASE-ADMIN-04` / domaines UI (`SPEC-ADMIN-04`, `REQ-026`) (`CASE-ADMIN-03`).
- [ ] AC-5 — Un utilisateur non authentifié ou non administrateur ne peut ni créer, ni modifier, ni retirer d'alerte (`R-16`, `REQ-022`, `REQ-106` ; coordination `SPEC-AUTH-02` `AC-3`) (`CASE-ADMIN-03`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Modèle de données alerte (sévérité, zone géographique) | Refusée | CDC : rattachement à des activités précises, sans secteur géographique à part (R-11) ; pas de schéma de champs imposé |
| Cas limite pour alerte sans activité | Refusée | Non conforme à R-11 qui impose le rattachement de chaque alerte à une ou plusieurs activités précises (pas de brouillon sans activité) |
| Types d'activité et attribution | Refusée | Non sourcée dans le CDC : R-11 rattache directement chaque alerte aux activités précises (sentier ou spot de pêche) sans couche intermédiaire de « types d'activité » ; la contrainte littoral → spots concernés relève de REQ-027 et CDC §1 (SPEC-ADMIN-04) |
| Fin automatique à l'échéance d'une durée fixée | Acceptée (reformulée) | À l'échéance de la durée fixée, l'alerte n'est plus une alerte en cours (`R-11`) ; effet d'affichage / non-affichage → `SPEC-ADMIN-04` / `REQ-026` ; le terme « retirer » reste réservé à l'action de l'administrateur (REQ-022) |
| Audit CDC v1.3 (`ANOM-ADMIN-04`, `ANOM-ADMIN-05`, `AJOUT-V-ADMIN-01`) | Acceptée (v2, 26/11/2026) | Renvoi `SPEC-REF-04` (conservation des alertes à l'import), précision `AC-2` (`cas limites 4–5`), cas limite 6 (`R-16`) et appuis en en-tête |
| Audit CDC v1.3 itération 2 (`P2`, `P4`) | Acceptée (v3, 26/11/2026) | Reformulation de la frontière littoral `REQ-027` → `SPEC-ADMIN-04` en Portée, extension du `cas limite 5` à la création sans activité et ajout `REQ-032` en `AC-2` |

---

## SPEC-ADMIN-04 — Affichage des alertes et alertes réglementaires du littoral

**Exigence :** REQ-026 (garantie transverse ; réalisation UI hors `ADMIN` : `SPEC-PECHE-01`, `SPEC-PECHE-03`, `SPEC-TRAIL-05`, `SPEC-TRAIL-08`, clause conditionnelle `SPEC-COMP-01`), REQ-027 (avec R-11, contrainte 10 ; en appui : R-16, REQ-022, REQ-032, CDC §1)
**Statut :** validée
**Version :** v3 (26/11/2026)

### Règle

> Chaque page de sentier ou de spot de pêche, et toute recommandation qui le propose, affiche les alertes en cours qui lui sont rattachées. *(REQ-026)*
> Les alertes réglementaires du littoral (présence de la Réserve naturelle marine, risque requin) sont créées par l'administrateur sur les spots concernés et invitent à vérifier la réglementation locale sur place. *(REQ-027, contrainte 10)*
> La présence de la Réserve naturelle marine et le risque requin sont des alertes de ce type, sans traitement particulier. *(R-11)*

### Portée

- Couvre la **garantie transverse** d'obligation d'affichage des alertes en cours (REQ-026, R-11) ; la réalisation UI est hors `ADMIN` : page spot → `SPEC-PECHE-03` et recommandation spot → `SPEC-PECHE-01` (`tdd/specs/peche.md`) ; trajet choisi et trajet conseillé → `SPEC-TRAIL-05` (`tdd/specs/trail.md` ; y compris un parcours proche présenté comme trajet choisi par délégation transitive `SPEC-TRAIL-03` `AC-7` / `SPEC-TRAIL-05` `AC-6` ; la construction du trajet conseillé relève de `SPEC-TRAIL-07` et la trace suggérée de `SPEC-TRAIL-04`, hors facette d'affichage `SPEC-ADMIN-04`) ; page sentier → `SPEC-TRAIL-08` (`tdd/specs/trail.md`, `CASE-TRAIL-46` à `CASE-TRAIL-49`) ; comparateur → `SPEC-COMP-01` (`tdd/specs/comparateur.md`) uniquement si une évolution affiche un sentier ou un spot nommé (y compris dans un message `R-07` s'il nomme un sentier ou un spot ; sinon hors facette `REQ-026`).
- Les alertes visées par cette garantie d'affichage sont celles gérées par l'administrateur (REQ-022, R-11) ; cette obligation ne préjuge pas du signalement d'état fermé ou désactivé sur un trajet (REQ-004, R-02 → domaine `TRAIL`) ni de l'alerte prioritaire de vigilance officielle (R-19 → domaine `CALC`).
- Une alerte est « en cours » tant qu'elle n'a pas été retirée par l'administrateur et, si elle a une durée fixée, tant que cette durée n'est pas écoulée (à l'échéance, elle n'est plus une alerte en cours — `SPEC-ADMIN-03`, R-11, REQ-026).
- Couvre les alertes réglementaires du littoral (Réserve naturelle marine, risque requin) créées par l'administrateur sur les spots de pêche concernés (REQ-027, CDC §1, contrainte 10), conformément à R-11 (« sans traitement particulier » : même mécanisme d'alerte que les autres).
- Couvre l'invitation à vérifier la réglementation locale sur place (REQ-027).
- Couvre le fait que Réserve naturelle marine et risque requin sont des alertes de ce type, sans traitement particulier (R-11).
- Ne couvre pas la mécanique générale de création, modification et retrait des alertes qui relève de `SPEC-ADMIN-03` ; `SPEC-ADMIN-04` couvre la garantie d'affichage (REQ-026) et les obligations spécifiques aux alertes réglementaires du littoral (REQ-027, invitation à vérifier la réglementation locale, R-11).
- Ne couvre pas une carte précise des zones réglementées en mer → hors périmètre (CDC §6).

### Scénarios nominaux

```gherkin
Scénario : Affichage des alertes en cours sur un spot ou une recommandation spot
  Étant donné un utilisateur authentifié (R-16)
  Et un spot de pêche du référentiel interne (REQ-032)
  Et une ou plusieurs alertes en cours qui lui sont rattachées
  Quand l'utilisateur consulte la page de ce spot
  Ou qu'une recommandation propose ce spot
  Alors les alertes en cours rattachées sont affichées (REQ-026, R-11)
  Et la vérification UI relève de SPEC-PECHE-03 (page spot) et SPEC-PECHE-01 (recommandation) sous garantie SPEC-ADMIN-04 (CASE-ADMIN-04 = intégration transverse)

Scénario : Affichage des alertes en cours sur le trajet choisi ou conseillé
  Étant donné un utilisateur authentifié (R-16)
  Et un trajet choisi ou conseillé proposant un sentier
  Et une ou plusieurs alertes en cours rattachées à ce sentier
  Quand l'utilisateur consulte ce trajet
  Alors les alertes en cours rattachées sont affichées (REQ-026, R-11)
  Et la vérification UI relève de SPEC-TRAIL-05

Scénario : Affichage des alertes en cours sur la page d'un sentier
  Étant donné un utilisateur authentifié (R-16)
  Et un sentier du référentiel interne (REQ-032)
  Et une ou plusieurs alertes en cours qui lui sont rattachées
  Quand l'utilisateur consulte la page de ce sentier
  Alors les alertes en cours rattachées sont affichées sans désactiver le sentier (REQ-026, R-11, R-02)
  Et la vérification UI relève de SPEC-TRAIL-08 (CASE-TRAIL-46 à CASE-TRAIL-49 ; CASE-ADMIN-04 = intégration transverse)

Scénario : Alerte réglementaire du littoral sur des spots concernés
  Étant donné un administrateur authentifié (R-16)
  Et des spots de pêche concernés du référentiel interne (REQ-032)
  Quand l'administrateur crée une alerte Réserve naturelle marine ou risque requin rattachée à ces spots selon SPEC-ADMIN-03
  Alors l'alerte invite à vérifier la réglementation locale sur place (REQ-027)
  Et la Réserve naturelle marine et le risque requin sont des alertes de ce type au sens de R-11, sans traitement particulier

Scénario : Affichage de l'invitation réglementaire du littoral sur un spot
  Étant donné un utilisateur authentifié (R-16)
  Et un spot de pêche avec une alerte en cours signalant la présence de la Réserve naturelle marine ou le risque requin (REQ-027, R-11)
  Quand l'utilisateur consulte la page de ce spot
  Ou qu'une recommandation propose ce spot (ou que le comparateur affiche ce spot nommé selon la clause conditionnelle SPEC-COMP-01)
  Alors l'alerte affichée invite à vérifier la réglementation locale sur place (REQ-027, REQ-026, R-11)
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Aucune alerte en cours rattachée à l'activité | Pas d'alerte affichée pour cette activité (REQ-026 : affiche les alertes en cours rattachées) |
| 2 | Alerte retirée par l'administrateur | N'est plus une alerte en cours ; non affichée (REQ-022, R-11, REQ-026) |
| 3 | Durée fixée de l'alerte écoulée | À l'échéance de la durée fixée, l'alerte n'est plus une alerte en cours ; non affichée (R-11, REQ-026 ; `SPEC-ADMIN-03`) |
| 4 | Alerte Réserve naturelle marine / risque requin rattachée à un sentier | La **création attendue** des alertes réglementaires du littoral porte sur les **spots concernés** (`REQ-027`, CDC §1, contrainte 10). Le CDC n'ouvre pas de parcours normatif distinct « alerte littoral → sentier ». Un sentier peut recevoir une alerte générique `R-11`, mais ce n'est **pas** le cas `REQ-027`. |

### Ce qui n'est pas défini

- *24/11/2026* — Libellé exact du message d'invitation à vérifier la réglementation locale (REQ-027 impose l'invitation obligatoire, pas son texte exact).
- *24/11/2026* — Liste nominative des spots de pêche « concernés » par la Réserve naturelle marine ou le risque requin (CDC §1 situe la Réserve sur la côte ouest et REQ-027 cite les spots concernés, sans fournir la liste exhaustive dans le CDC ; aucun périmètre géographique arbitraire n'est inventé).

### Critères d'acceptation

- [ ] AC-1a — Sur la page d'un spot de pêche (`SPEC-PECHE-03`) et dans toute recommandation qui le propose (`SPEC-PECHE-01`), les alertes en cours rattachées sont affichées (`REQ-026`, `R-11`) ; vérification UI via `SPEC-PECHE-01` / `SPEC-PECHE-03` (`tdd/specs/peche.md`) sous garantie `SPEC-ADMIN-04` ; `CASE-ADMIN-04` = contrôle d'intégration transverse, sans re-spécifier l'UI spot.
- [ ] AC-1b — Sur le trajet choisi ou conseillé (`SPEC-TRAIL-05` dans `tdd/specs/trail.md`), les alertes en cours rattachées au sentier sont affichées (`REQ-026`, `R-11`) (`CASE-ADMIN-04` / `SPEC-TRAIL-05`).
- [ ] AC-1c — Sur la page d'un sentier (`SPEC-TRAIL-08` dans `tdd/specs/trail.md`), les alertes en cours rattachées au sentier sont affichées sans désactiver le sentier (`REQ-026`, `R-11`, `R-02`) ; vérification UI via `CASE-TRAIL-46` à `CASE-TRAIL-49` sous garantie `SPEC-ADMIN-04` (`CASE-ADMIN-04`).
- [ ] AC-2 — Toute recommandation qui propose un spot (`SPEC-PECHE-01` dans `tdd/specs/peche.md`) ou un sentier via trajet choisi ou conseillé (`SPEC-TRAIL-05` dans `tdd/specs/trail.md`), ainsi que le comparateur s'il affiche un sentier ou un spot nommé (clause conditionnelle `SPEC-COMP-01` dans `tdd/specs/comparateur.md`), affiche ces alertes en cours (`REQ-026`, `R-11`) (`CASE-ADMIN-04`).
- [ ] AC-3 — Les alertes réglementaires du littoral (présence de la Réserve naturelle marine, risque requin) sont créées par l'administrateur sur les spots de pêche concernés et invitent à vérifier la réglementation locale sur place lors de leur affichage sur la page du spot (`SPEC-PECHE-03`), dans une recommandation spot (`SPEC-PECHE-01`) ou dans le comparateur s'il affiche un spot nommé (clause conditionnelle `SPEC-COMP-01` dans `tdd/specs/comparateur.md`) (`REQ-027`, `REQ-026`, contrainte 10) ; vérification UI via `SPEC-PECHE-01` / `SPEC-PECHE-03` (et `SPEC-COMP-01` le cas échéant) sous garantie `SPEC-ADMIN-04` (`CASE-ADMIN-04`).
- [ ] AC-4 — Réserve naturelle marine et risque requin sont des alertes de ce type, sans traitement particulier (R-11) (`CASE-ADMIN-04`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Hardcoder Réserve naturelle marine / requin hors modèle d'alertes | Refusée | R-11 : sans traitement particulier dans le CDC v1.3 (aucune règle spécifique requin) |
| Délimiter la « côte ouest » en polygone | Refusée | Hors périmètre carte ; rattachement aux spots (CDC §6, R-11) |
| Rejet alerte littoral sur sentier | Nuancée | Création normative `REQ-027` / CDC §1 / contrainte 10 = spots concernés ; pas de parcours « alerte littoral → sentier ». Une alerte générique `R-11` sur sentier ≠ cas réglementaire littoral `REQ-027`. |
| Audit CDC v1.3 (`ANOM-ADMIN-01`, `ANOM-ADMIN-05`, `ANOM-ADMIN-06`, `AJOUT-V-ADMIN-02`, `03`, `06`) | Acceptée (v2, 26/11/2026) | Synchronisation avec `SPEC-TRAIL-08` (`CASE-TRAIL-46` à `CASE-TRAIL-49`), retrait de l'identifiant non sourcé d'arbitrage interne et de la dette obsolète page sentier, ajout du scénario et d'`AC-1c`, cibles explicites `SPEC-PECHE-01`/`03`, `SPEC-TRAIL-05` (affichage hors construction `SPEC-TRAIL-07`) et clause conditionnelle `SPEC-COMP-01`, purge en Revue IA de la règle supprimée en CDC v1.2, passage du statut à `validée`. |
| Audit CDC v1.3 itération 2 (`P5`, `AJOUT-V-ADMIN-01`) | Acceptée (v3, 26/11/2026) | Mention en Portée de la délégation transitive `SPEC-TRAIL-03` `AC-7` / `SPEC-TRAIL-05` `AC-6` et ajout de la clause conditionnelle `SPEC-COMP-01` pour `REQ-027` dans le scénario littoral et `AC-3`. |
