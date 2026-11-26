# Vérification des ADR par rapport aux specs

**Date :** 26/11/2026
**Auteur :** Ivan
**Périmètre :** `tdd/docs/adr/ADR-001` à `ADR-011` confrontés à `tdd/specs/*.md`,
au CDC v1.3 (`tdd/docs/cdc/cahier-des-charges-v1.md`) et au CR-001
(`tdd/docs/cr/cr-001.md`).

---

## Synthèse

| Gravité | Nombre | Objet |
|---|---|---|
| Écart de fond | 1 | Réglage des paramètres par l'administrateur (`ADR-003`, repris par `ADR-008`) |
| Référence invalide | 3 | `SPEC-REF-05` AC-7, `ARB-006`, `SPEC-ARCH-nn` |
| Écart ADR ↔ spec | 6 | Points d'eau, parcours proche, aller-retour, trajet conseillé, confirmation GPX, historique des pluies |
| Incohérence entre ADR | 2 | Découpage par zone (`ADR-002` / `ADR-007`), mention obsolète d'`ADR-011` |
| Renvoi non reporté dans les specs | 5 | Points ouverts par les ADR, specs inchangées |

## Ce qui est conforme

- Les 44 renvois `SPEC-<DOM>-nn AC-n` des ADR existent dans les specs, sauf un
  (voir 2.1).
- Les 48 renvois « cas limite » des ADR existent tous, et leur contenu
  correspond à ce que l'ADR en dit.
- Les points suivants concordent avec les specs :
  - sessions et blocage (`ADR-004` ↔ `SPEC-AUTH-03`, `04` AC-7/AC-8, `10`
    AC-4/AC-5/AC-6, `11` AC-4/AC-5) ;
  - verdict (`ADR-008` ↔ `SPEC-CALC-06` : valeur la plus grave, « défavorable »
    au minimum avec mention « verdict incomplet », « à risque » sous vigilance
    majeure) ;
  - tolérances GPX (`ADR-010` ↔ `SPEC-GPX-03` : 10 m, 2 %, le nombre maximal de
    points l'emporte) ;
  - sources, quotas et fraîcheur (`ADR-005` ↔ `SPEC-METEO-01`, `SPEC-METEO-06`) ;
  - purge locale et écran hors connexion (`ADR-006` ↔ `SPEC-AUTH-02` AC-7,
    `SPEC-AUTH-10` AC-5, `SPEC-METEO-06` AC-7).
- Les ZO citées par les ADR sont seulement `ZO-26` et `ZO-33`, présentes au §11
  du CDC.
- Toutes les questions `CR-001/Qnn` citées existent dans le CR-001.

## 1. Écart de fond — décision d'équipe à prendre

### 1.1 Réglage des paramètres par l'administrateur

- **ADR concernés :** `ADR-003` (décision, option C), repris par `ADR-008`
  (point 8 et « Conséquences acceptées »).
- **Ce que dit l'ADR :** les paramètres scalaires sont en base et modifiés par
  l'administrateur dans l'espace d'administration.
- **Ce que disent le CDC et les specs :**
  - `REQ-023`, 2ᵉ phrase : « L'espace d'administration reste limité aux statuts
    des sentiers et aux alertes » ;
  - `SPEC-ADMIN-01` AC-3 : même limite, reprise comme critère d'acceptation.
- **Constat :**
  - `ADR-003` reconnaît l'écart (« Écart assumé avec le CDC »), mais ne cite que
    `REQ-021`, `REQ-022` et `CR-001/Q42`. Il omet `REQ-023` et `SPEC-ADMIN-01`
    AC-3, qui l'interdisent explicitement.
  - La décision repose sur une confirmation orale du client, consignée dans
    aucun document de `tdd/`.
  - Elle contredit `ADR-004`, pour qui l'espace d'administration ne contient
    que sentiers, forçages et alertes (« Raisons », rôle administrateur).
- **Conséquence dans `ADR-008` :** les paliers de VMA et les valeurs par défaut
  deviennent modifiables sans nouvelle validation du client. Cela contredit
  `SPEC-CALC-08` AC-4 (chaque règle du domaine porte sa date de validation par
  le client) et `R-05` (règles validées par le client).
- **Issues possibles :**
  - revenir à l'option B d'`ADR-003` (fichier versionné, modifié par l'équipe) ;
  - ou consigner la demande du client : compte rendu, fiche d'impact, mise à
    jour de `REQ-023` et de `SPEC-ADMIN-01`, nouvelle spec pour l'écran des
    paramètres.

## 2. Références invalides

### 2.1 `SPEC-REF-05` AC-7 (ADR-011)

- `ADR-011`, point 11, cite `SPEC-REF-05` AC-7 pour l'état « non vérifié ».
- `SPEC-REF-05` s'arrête à AC-5.
- L'état « non vérifié » est défini dans `SPEC-REF-06`, cas limite 3.

### 2.2 `ARB-006` (ADR-009)

- `ADR-009` (« Conséquences acceptées ») cite `ARB-006`.
- Cet identifiant n'existe ni dans le CDC ni dans le CR-001. `trail.md` indique
  lui-même que `ARB-001` à `ARB-006` ne sont tracés nulle part.
- Correction proposée : citer `SPEC-TRAIL-07` cas limite 11 et `REQ-009` seuls.

### 2.3 `SPEC-ARCH-nn` (ADR-006)

- `ADR-006` (contexte, point 3) renvoie à `SPEC-ARCH-nn`, comme `SPEC-AUTH-02`
  cas 5 et `SPEC-METEO-06` cas 7.
- `specs/architecture.md`, listé dans `specs/sommaire.md`, n'existe pas.
- Le domaine `ARCH` (`REQ-101`, `REQ-102`, `REQ-108`, `REQ-109`, `REQ-111`,
  `REQ-115`) n'a donc aucune spec : `ADR-001`, `ADR-003` et `ADR-006`
  s'ancrent directement au CDC.

## 3. Écarts entre ADR et specs

### 3.1 Rattachement des points d'eau (ADR-007)

- `ADR-007`, point 1 : `points-eau` porte « sentier de rattachement », au
  singulier.
- `SPEC-REF-03` (portée, cas limite 2, AC-1) : un point d'eau est rattaché à
  **un ou plusieurs** sentiers (point d'eau à la jonction de deux sentiers).
- `ADR-002` dit bien « un ou plusieurs ».

### 3.2 Parcours proche (ADR-007)

- `ADR-007`, point 8 : le parcours proche garde le départ et vise le nœud
  atteignable le plus proche de l'arrivée, rien de plus.
- `SPEC-TRAIL-03`, « Ce qui n'est pas défini » :
  - mode départ → arrivée : relâcher d'abord l'arrivée, **puis** chercher le
    parcours au dénivelé le plus proche sous la limite acceptée ;
  - mode par distance : proposer la trace la plus proche de la plage saisie.
- Les contraintes « distance » et « niveau » (`SPEC-TRAIL-03` portée,
  `SPEC-TRAIL-04` cas limites 1 et 7) manquent dans la liste des contraintes
  levées une à une (connexité, dénivelé, difficulté).

### 3.3 Distance en aller-retour (ADR-007)

- `ADR-007`, point 9 : énumération de chemins simples, élaguée sur la longueur.
- `SPEC-TRAIL-04` : la distance saisie porte sur toute la sortie ; en
  aller-retour, le retour suit le même tracé inversé.
- L'ADR ne précise pas que la longueur comparée à la plage est doublée en
  aller-retour.

### 3.4 Choix du trajet conseillé (ADR-007)

- `ADR-007`, contexte : départage par verdict, alertes, puis proximité du
  départ.
- `SPEC-TRAIL-07`, « Ce qui n'est pas défini » : on considère **d'abord** les
  candidats qui gardent le départ et l'arrivée, sinon tous les candidats ; puis
  verdict, absence d'alerte, proximité. Cet ordre reste soumis à `ARB-013`.

### 3.5 Confirmation avant validation du tracé (ADR-010)

- `ADR-010`, point 1 : la confirmation n'est demandée que pour un **trajet
  choisi** avec un sentier fermé ou désactivé, ou un verdict non favorable.
- `SPEC-GPX-01` AC-3 : la confirmation est aussi exigée pour un **trajet
  conseillé** dont le verdict n'est pas favorable ou dont le secteur est sous
  vigilance officielle majeure.

### 3.6 Nature des pluies de l'historique (ADR-005, ADR-002)

- `ADR-005`, point 4, présente « dernière prévision reçue pour l'heure écoulée »
  comme tiré de `SPEC-METEO-05`.
- `SPEC-METEO-05` laisse ce choix ouvert : pluie observée si une source gratuite
  la fournit, sinon dernière prévision reçue, « à décider avec le catalogue des
  sources ». C'est donc `ADR-005` qui tranche.
- `ADR-002` dit encore que ce point n'est « pas encore tranché ».
- À faire : retirer le point de « Ce qui n'est pas défini » dans
  `SPEC-METEO-05` en renvoyant à `ADR-005`, et mettre `ADR-002` à jour.

## 4. Incohérences entre ADR

### 4.1 Découpage des tracés par zone météo (ADR-002 / ADR-007)

| | `ADR-002` | `ADR-007` (point 12) |
|---|---|---|
| Lieu du calcul | à l'import ou au démarrage, **stocké** en base puis lu par les moteurs | au démarrage, **gardé en mémoire** jusqu'au prochain démarrage |
| Coupure à une limite d'altitude | **fournie par PostGIS**, « au lieu d'une interpolation maison » | **interpolée** entre deux sommets du tracé, en TypeScript |

- `ADR-007` dit aussi que son choix « laisse `ADR-002` libre de son choix de
  base », et que l'option R2 « impose PostgreSQL / PostGIS » : mentions
  dépassées, `ADR-002` ayant retenu PostgreSQL / PostGIS.

### 4.2 Mention obsolète dans ADR-011

- `ADR-011` (« Conséquences acceptées ») parle d'une « dépendance à `ADR-010`,
  non encore rédigé ».
- `ADR-010` est rédigé depuis le 26/11/2026 et confirme le validateur proposé
  (xmllint en WebAssembly).

## 5. Points renvoyés aux specs mais pas encore reportés

| Spec | Point ouvert | Soulevé par |
|---|---|---|
| `SPEC-ADMIN-02` | Que devient l'auteur d'un forçage quand son compte est supprimé (`R-08` exige l'auteur, `SPEC-AUTH-10` efface le compte, conservation au-delà : `ZO-26`) ? | `ADR-002` |
| `SPEC-REF-04` | Que faire d'un alias déjà en base qu'un nouveau fichier attribue à un autre élément ? | `ADR-002` |
| `SPEC-METEO-02` | À quelle zone appartient un point situé exactement sur la frontière entre deux emprises ? Bloque AC-1 et le choix du test spatial. | `ADR-002` |
| `SPEC-AUTH-10` cas limite 4 | Reformuler en « compte portant le rôle administrateur » (un compte peut porter les deux rôles). | `ADR-004` |
| Catalogue de paramètres | Paramètres ajoutés par les ADR, absents de `REQ-115` et des specs : adresse, attribution et zoom des fonds de carte (`ADR-006`) ; distance maximale d'un point saisi au référentiel, tolérance de position d'une jonction, nombre maximal de chemins explorés (`ADR-007`) ; `ia.active` (`ADR-009`). | `ADR-006`, `ADR-007`, `ADR-009` |

## Actions proposées

1. Trancher l'écart de fond (1.1) en équipe avant toute implémentation de
   l'espace d'administration.
2. Corriger les références invalides (2.1, 2.2) et les incohérences entre ADR
   (4.1, 4.2).
3. Aligner `ADR-007` et `ADR-010` sur les specs (3.1 à 3.5).
4. Mettre à jour `SPEC-METEO-05` et `ADR-002` (3.6).
5. Reporter les points ouverts dans les specs concernées (section 5) et décider
   si le domaine `ARCH` reçoit sa spec (2.3).
