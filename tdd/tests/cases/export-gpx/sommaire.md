# Sommaire des cas de test — Domaine GPX (Export GPX)

**Domaine :** `GPX`  
**Document maître des spécifications :** [`tdd/specs/export-gpx.md`](../../../specs/export-gpx.md) (`SPEC-GPX-01` et `SPEC-GPX-03` en v6 du 01/12/2026, `SPEC-GPX-02` en v5 du 30/11/2026)  
**ADR d'ancrage :** [`ADR-010`](../../../docs/adr/ADR-010-generation-validation-gpx.md) (production backend, `xmlbuilder2`, Douglas-Peucker par morceaux, `xmllint-wasm`, tracé validé en session), [`ADR-011`](../../../docs/adr/ADR-011-strategie-tests-tdd.md) (niveaux de test, horloge injectée, fichiers GPX points 16 et 17, accès croisé point 19), [`ADR-004`](../../../docs/adr/ADR-004-securite-auth-rgpd.md) (sessions serveur, cloisonnement), [`ADR-003`](../../../docs/adr/ADR-003-parametrage-externalise.md) (plafond de points et tolérances), [`ADR-007`](../../../docs/adr/ADR-007-graphe-sentiers-import-routage.md) (graphe et jonctions), [`ADR-008`](../../../docs/adr/ADR-008-moteurs-calcul-deterministes.md) (état des sentiers, verdict, points d'eau)  
**Signatures de référence :** [`tdd/docs/signature/signature.md`](../../../docs/signature/signature.md) (`server/src/domain/gpx/`, `services/gpx/`, `libs/gpx/`, `controllers/gpx.controller.ts` → `CASE-GPX-01..21`)  
**Maquette :** [`ECR-TRAIL-05`](../../../docs/maquette/ECR-TRAIL-05-export-gpx.md) (validation du tracé et export GPX)  
**Référentiel CDC :** [`tdd/docs/cdc/cahier-des-charges-v1.md`](../../../docs/cdc/cahier-des-charges-v1.md) (v1.3 du 24/11/2026)

---

## 1. Spécifications couvertes

1. [`SPEC-GPX-01`](../../../specs/export-gpx.md#spec-gpx-01--validation-du-tracé-retenu) *(v6)* — Validation du tracé retenu (`REQ-011`, `R-01`, `R-02`, `R-04`, `R-16`, `R-19`, `AMB-08`) : 6 cas, `01` à `06`
2. [`SPEC-GPX-02`](../../../specs/export-gpx.md#spec-gpx-02--production-et-téléchargement-du-fichier-gpx) *(v5)* — Production et téléchargement du fichier `.gpx` (`REQ-011`, `REQ-103`, `REQ-105`, `REQ-109`, `R-01`, `R-02`, `R-07`, `R-09`, `R-16`, `R-19`, `R-14` par extension, Contraintes 6 et 9) : 10 cas, `07` à `15` et `21`
3. [`SPEC-GPX-03`](../../../specs/export-gpx.md#spec-gpx-03--conformité-au-format-standard-et-import-sur-les-appareils-de-test) *(v6)* — Conformité au format standard et import sur les appareils de test (`REQ-110`, objectif 4, `R-01`, appui `REQ-115` via `SPEC-ARCH-05`) : 5 cas, `16` à `20`

**Total :** 21 critères d'acceptation et 21 cas, un cas par critère, dans la numérotation de la spec. `CASE-GPX-21` (`SPEC-GPX-02` `AC-10`) est numéroté en fin de chaîne par la spec pour ne pas décaler les cas existants. Le cas limite 9 de `SPEC-GPX-01` (session expirée au moment de valider) est délégué à `CASE-AUTH-14` : pas de `CASE-GPX` redondant. Les 21 fiches sont rédigées (01/12/2026) et à relire par l'équipe. Le 01/12/2026, l'équipe a décidé de ne pas ajouter de cas d'interface : la maquette `ECR-TRAIL-05` (bouton absent, fenêtre de confirmation, écran « Validation annulée », message d'erreur) reste couverte par les cas serveur `02`, `03`, `14` et `20`.

Répartition des niveaux (`ADR-011` point 1, niveau le plus bas qui peut faire échouer le cas) : 12 tests d'intégration, 7 unitaires, 1 de bout en bout (`13`) et 1 fiche manuelle de recette (`18`).

---

## 2. Tableau d'indexation des Cas de Test (21 Cas)

« Équipe » signale un critère que la spec présente comme une décision d'équipe validée le 30/11/2026, hors lettre stricte du CDC ; les exigences citées sont alors des appuis.

| numéro | testfile | description rapide | clause / exigence spec liée | niveau & fichier de test cible (`ADR-011`) |
|---|---|---|---|---|
| 01 | `CASE-GPX-01.md` | Validation du trajet choisi ou du trajet conseillé affiché, aller-retour compris (sortie entière) ; un seul tracé validé à la fois, le dernier remplace le précédent ; le fichier téléchargé correspond au tracé validé | `SPEC-GPX-01`, `AC-1`, `REQ-011` | Intégration API — `server/tests/tests-integration/gpx/case-gpx-01.test.ts` |
| 02 | `CASE-GPX-02.md` | Téléchargement demandé sans tracé validé : aucun fichier, message invitant à valider un tracé | `SPEC-GPX-01`, `AC-2`, `REQ-011` | Intégration API — `server/tests/tests-integration/gpx/case-gpx-02.test.ts` |
| 03 | `CASE-GPX-03.md` | Confirmation exigée après rappel des alertes (`R-11` comprises) et du verdict : sentier fermé/désactivé sur trajet choisi, verdict non favorable ou vigilance majeure sur tout tracé ; alerte `R-11` seule sur sentier ouvert à verdict favorable → pas de confirmation | `SPEC-GPX-01`, `AC-3`, `REQ-004`, `REQ-026`, `REQ-029`, `R-02`, `R-11`, `R-19` ; équipe | Intégration API — `server/tests/tests-integration/gpx/case-gpx-03.test.ts` |
| 04 | `CASE-GPX-04.md` | Modification du trajet choisi, du trajet conseillé ou d'un critère (heure de départ…), ou nouvelle recherche même aux mêmes critères, après validation, par les routes `TRAIL` : validation retirée de la session, quel que soit le tracé validé | `SPEC-GPX-01`, `AC-4`, `REQ-011` | Intégration API — `server/tests/tests-integration/gpx/case-gpx-04.test.ts` |
| 05 | `CASE-GPX-05.md` | Parcours proche proposé faute d'itinéraire valide : validé comme un trajet choisi ; tracé absent de la dernière recherche refusé, donc aucune validation sans itinéraire ni parcours proche | `SPEC-GPX-01`, `AC-5`, `REQ-011`, `SPEC-TRAIL-03` | Intégration API — `server/tests/tests-integration/gpx/case-gpx-05.test.ts` |
| 06 | `CASE-GPX-06.md` | Relecture à la validation : trajet conseillé avec sentier devenu désactivé ou `état inconnu` refusé et recalculé ; trajet choisi en `état inconnu` averti puis confirmable ; dégradation du verdict ou vigilance `R-19` → rappel et confirmation | `SPEC-GPX-01`, `AC-6`, `R-02`, `R-19`, `SPEC-TRAIL-07` `AC-8`/`AC-9` ; équipe | Intégration API — `server/tests/tests-integration/gpx/case-gpx-06.test.ts` |
| 07 | `CASE-GPX-07.md` | Trace unique et continue qui suit le tracé validé sentier par sentier, dans l'ordre, sans tronçon hors référentiel ni segment vers un lieu saisi à distance ; départ projeté sur une arête ; sous le plafond, tous les points du référentiel | `SPEC-GPX-02`, `AC-1`, `REQ-011`, `R-01` | Unitaire (jeux de référence) — `server/tests/tests-unitaires/gpx/case-gpx-07.test.ts` |
| 08 | `CASE-GPX-08.md` | Aller-retour : l'aller puis le retour dans un seul segment continu, qui se termine au point de départ | `SPEC-GPX-02`, `AC-2`, `REQ-011` | Unitaire (jeux de référence) — `server/tests/tests-unitaires/gpx/case-gpx-08.test.ts` |
| 09 | `CASE-GPX-09.md` | Altitude du référentiel sur chaque point ; point sans altitude exporté sans `ele`, jamais avec une altitude supposée | `SPEC-GPX-02`, `AC-3`, `REQ-011`, `SPEC-CALC-01` cas limite 5 | Unitaire (jeux de référence) — `server/tests/tests-unitaires/gpx/case-gpx-09.test.ts` |
| 10 | `CASE-GPX-10.md` | Nom du parcours (départ et arrivée du tracé validé, y compris suggestion sans arrivée saisie et trajet conseillé dans un autre secteur), date et heure de préparation `UTC+4` issues de l'horloge injectée, mention d'aide indicative (ni météo, ni état des sentiers, ni alerte `R-11`), nom de fichier `meteosport_<départ>_<arrivée>_<AAAA-MM-JJ>.gpx` ; deux productions identiques hormis la date | `SPEC-GPX-02`, `AC-4`, `REQ-011`, `R-14` par extension ; équipe | Unitaire (document + nommage) — `server/tests/tests-unitaires/gpx/case-gpx-10.test.ts` |
| 11 | `CASE-GPX-11.md` | Un point de passage par point d'eau affiché (`SPEC-CALC-05`, proches du tracé compris, après dédoublonnage), nom contenant « indicatif », avertissement `R-09` ; source réévaluée au téléchargement : indisponible ou périmée → mention et aucun point d'eau supposé ; sans point d'eau → rappel d'emporter sa réserve | `SPEC-GPX-02`, `AC-5`, `REQ-014`, `REQ-103`, `R-07`, `R-09` ; équipe | Intégration service/API (`SourceSimulee`, péremption par l'horloge, `ADR-011` points 9 et 10) — `server/tests/tests-integration/gpx/case-gpx-11.test.ts` |
| 12 | `CASE-GPX-12.md` | Ni le fichier ni son nom ne contiennent l'identifiant, l'âge, le poids, la taille, la VMA, le classement des sports ou un identifiant technique du compte ; aucun temps estimé ni heure de passage (`time` absent des points) | `SPEC-GPX-02`, `AC-6`, `REQ-015`–`REQ-017`, Contrainte 9 ; équipe | Intégration API (valeurs marqueurs) — `server/tests/tests-integration/gpx/case-gpx-12.test.ts` |
| 13 | `CASE-GPX-13.md` | Connexion perdue au téléchargement : aucun fichier, même partiel, et message `REQ-109` invitant à se reconnecter | `SPEC-GPX-02`, `AC-7`, `REQ-109`, Contrainte 6 | E2E Playwright (`setOffline`) — `e2e/tests/gpx/case-gpx-13.spec.ts` |
| 14 | `CASE-GPX-14.md` | Mention listant les sentiers signalés fermés/désactivés à la date de préparation, sans auteur ni motif de forçage `R-08` ; relecture au téléchargement : sentier devenu fermé/désactivé → validation annulée, aucun fichier ; asymétrie `état inconnu` ; dégradation du verdict ou vigilance `R-19` → nouvelle confirmation | `SPEC-GPX-02`, `AC-8`, `R-02`, `R-08`, `R-19`, `SPEC-TRAIL-07` `AC-8`/`AC-9` ; équipe | Intégration API — `server/tests/tests-integration/gpx/case-gpx-14.test.ts` |
| 15 | `CASE-GPX-15.md` | Téléchargement du tracé validé d'un autre utilisateur refusé (route sans identifiant, tracé lu dans la session courante) | `SPEC-GPX-02`, `AC-9`, `REQ-105` | Intégration API (accès croisé, `ADR-011` point 19) — `server/tests/tests-integration/gpx/case-gpx-15.test.ts` |
| 16 | `CASE-GPX-16.md` | Chaque fichier produit sur les jeux de référence (panel pilote en aller simple et aller-retour, trace longue, noms accentués, points sans altitude, sans point d'eau, points d'eau indisponibles) est conforme au XSD GPX 1.1 embarqué | `SPEC-GPX-03`, `AC-1`, `REQ-110` ; équipe (choix de GPX 1.1) | Unitaire (`xmllint-wasm`) — `server/tests/tests-unitaires/gpx/case-gpx-16.test.ts` |
| 17 | `CASE-GPX-17.md` | Noms accentués (« Roche Écrite ») et caractères spéciaux (`&`, `<`, `>`, apostrophe, guillemet) échappés et restitués sans altération ; jamais translittérés dans le contenu (seulement dans le nom du fichier) | `SPEC-GPX-03`, `AC-2`, `REQ-110` | Unitaire (écriture XML + XSD) — `server/tests/tests-unitaires/gpx/case-gpx-17.test.ts` ; affichage sur appareil vérifié dans les fiches de `18` |
| 18 | `CASE-GPX-18.md` | Import sans erreur sur chaque appareil de test des fichiers du panel pilote (aller simple et aller-retour), tracé fidèle, distance égale à celle de l'application à la tolérance près | `SPEC-GPX-03`, `AC-3`, `REQ-110`, objectif 4, `SPEC-ARCH-05` | Fiche manuelle de recette par appareil sous `tdd/docs/` (`ADR-011` point 17) — voir § 4 |
| 19 | `CASE-GPX-19.md` | Trace longue simplifiée sous le plafond de points (prioritaire, `2k - 1` points en aller-retour), dans les tolérances d'écart et de distance ; départ, arrivée, demi-tour et jonctions conservés (repli si les points protégés dépassent le plafond) ; points d'eau inchangés ; dépassement des tolérances, dont la distance sur un sentier en lacets, signalé sans bloquer | `SPEC-GPX-03`, `AC-4`, `REQ-110`, `REQ-115`, `R-01` ; équipe | Unitaire (jeux de référence) — `server/tests/tests-unitaires/gpx/case-gpx-19.test.ts` |
| 20 | `CASE-GPX-20.md` | Fichier non conforme au schéma jamais remis (même partiellement) ; message d'erreur à l'utilisateur et écart journalisé ; un fichier volontairement invalide est bien refusé par le validateur | `SPEC-GPX-03`, `AC-5`, `REQ-110` ; équipe | Intégration service/API — `server/tests/tests-integration/gpx/case-gpx-20.test.ts` |
| 21 | `CASE-GPX-21.md` | Session expirée entre la validation et le téléchargement : aucun fichier, invitation à se reconnecter ; après reconnexion, le tracé validé n'existe plus | `SPEC-GPX-02`, `AC-10`, `R-16`, `SPEC-AUTH-02` | Intégration API (expiration via `db-test`, `ADR-011` point 6) — `server/tests/tests-integration/gpx/case-gpx-21.test.ts` |

---

## 3. Contrôle de couverture

Chaque scénario nominal, chaque cas limite et chaque décision de la spec est rattaché ci-dessous. Les rattachements que la spec n'écrit pas elle-même sont des propositions à relire.

### Scénarios nominaux (13)

| Spec | Scénario | Couvert par |
|---|---|---|
| `SPEC-GPX-01` | Validation du trajet choisi | `01` |
| `SPEC-GPX-01` | Validation du trajet conseillé | `01` (fichier correspondant au trajet conseillé compris) |
| `SPEC-GPX-01` | Validation d'un trajet choisi qui contient un sentier désactivé | `03` |
| `SPEC-GPX-01` | Modification après validation | `04`, `02` (téléchargement refusé ensuite) |
| `SPEC-GPX-02` | Téléchargement d'un tracé en aller simple | `07`, `09` ; parcours complet dans l'interface → `CASE-ARCH-35` (smoke CI) |
| `SPEC-GPX-02` | Téléchargement d'un tracé en aller-retour | `08` |
| `SPEC-GPX-02` | Informations portées par le fichier | `10` |
| `SPEC-GPX-02` | Points d'eau sur le parcours | `11` |
| `SPEC-GPX-02` | Aucune donnée personnelle | `12` |
| `SPEC-GPX-03` | Conformité au schéma du format | `16` |
| `SPEC-GPX-03` | Noms accentués | `17` (fichier), `18` (affichage sur appareil) |
| `SPEC-GPX-03` | Import sur un appareil de test | `18` |
| `SPEC-GPX-03` | Simplification d'une trace longue | `19` |

`SPEC-GPX-03` `AC-5` n'a pas de scénario dans la spec : il est couvert par `20` à partir du cas limite 1.

### Cas limites (30)

| Spec | Cas limite | Situation | Couvert par |
|---|---|---|---|
| `SPEC-GPX-01` | 1 | Téléchargement sans tracé validé | `02` |
| `SPEC-GPX-01` | 2 | Trajet choisi puis trajet conseillé validés | `01` |
| `SPEC-GPX-01` | 3 | Parcours proche proposé | `05` |
| `SPEC-GPX-01` | 4 | Aucun itinéraire valide ni parcours proche | `05` (aucune validation possible) ; absence d'affichage → domaine `TRAIL` (`SPEC-TRAIL-03`) |
| `SPEC-GPX-01` | 5 | Sortie en aller-retour | `01` (validation de la sortie entière), `08` (fichier) |
| `SPEC-GPX-01` | 6 | Changement d'un critère après validation | `04` |
| `SPEC-GPX-01` | 7 | État d'un sentier modifié entre affichage et validation | `06` |
| `SPEC-GPX-01` | 7 bis | Dégradation du verdict ou vigilance majeure avant validation | `06` |
| `SPEC-GPX-01` | 8 | Verdict non favorable ou vigilance majeure, sur tout tracé | `03` |
| `SPEC-GPX-01` | 9 | Session expirée au moment de valider | Autre domaine, selon la spec : `CASE-AUTH-14` |
| `SPEC-GPX-01` | 10 | Trajet conseillé validé puis trajet choisi ajusté | `04` |
| `SPEC-GPX-01` | 11 | Nouvelle recherche aux mêmes critères après validation (v6) | `04` (situation 6) |
| `SPEC-GPX-01` | 12 | Tracé absent de la dernière recherche (v6) | `05` (situation 3) |
| `SPEC-GPX-02` | 1 | Connexion perdue au téléchargement | `13` ; pas de fichier partiel côté serveur → `20` |
| `SPEC-GPX-02` | 2 | Tracé validé avec sentier fermé ou désactivé | `14` (liste des sentiers dans la mention, sans `auteur` ni `motif` `R-08`) |
| `SPEC-GPX-02` | 3 | Départ saisi à distance du premier sentier | `07` |
| `SPEC-GPX-02` | 4 | Deux téléchargements successifs | `10` (seules la date et l'heure diffèrent, horloge injectée) ; déterminisme de la simplification → `19` |
| `SPEC-GPX-02` | 5 | Tracé sans point d'eau connu | `11` |
| `SPEC-GPX-02` | 6 | Point sans altitude | `09` ; conformité du fichier → `16` |
| `SPEC-GPX-02` | 7 | Tracé validé d'un autre utilisateur | `15` |
| `SPEC-GPX-02` | 8 | Source des points d'eau indisponible ou périmée | `11` |
| `SPEC-GPX-02` | 9 | État, verdict ou vigilance modifié entre validation et téléchargement | `14` |
| `SPEC-GPX-02` | 10 | Suggestion sans arrivée saisie, trajet conseillé dans un autre secteur | `10` |
| `SPEC-GPX-02` | 11 | Session expirée avant ou pendant le téléchargement | `21` |
| `SPEC-GPX-03` | 1 | Fichier non conforme au schéma | `20` (y compris le fichier volontairement invalide, `ADR-010` point 14, `ADR-011` point 16) |
| `SPEC-GPX-03` | 2 | Import refusé par un appareil de test | `18` |
| `SPEC-GPX-03` | 3 | Trace sous le plafond de points | `07` (tous les points exportés), `19` (aucune simplification déclenchée) |
| `SPEC-GPX-03` | 4 | Caractères spéciaux dans un nom | `17` |
| `SPEC-GPX-03` | 5 | Point sans altitude | `16` (jeu de référence sans altitude), `09` |
| `SPEC-GPX-03` | 6 | Dépassement des tolérances après simplification (plafond ou lacets, v6) | `19` (cas 2 et 4 : plafond ; cas 6 : lacets ; dépassement signalé, trace remise) ; ajustement des paramètres → recette (`CR-001/§6`) |

### Décisions de « Ce qui n'est pas défini » (20)

| Spec | Décision | Couvert par |
|---|---|---|
| `SPEC-GPX-01` | Confirmation pour sentier fermé/désactivé du trajet choisi | `03` |
| `SPEC-GPX-01` | Confirmation pour verdict non favorable ou vigilance majeure, sur tout tracé | `03` |
| `SPEC-GPX-01` | Portée des alertes `R-11` dans la confirmation | `03` |
| `SPEC-GPX-01` | Relecture à la validation, asymétrie `état inconnu` | `06` |
| `SPEC-GPX-01` | Trajet conseillé non ajustable en v1 | Aucun CASE GPX : domaine `TRAIL` (`SPEC-TRAIL-07`) |
| `SPEC-GPX-01` | Tracé validé non conservé au-delà de la session | `21` (après expiration et reconnexion) |
| `SPEC-GPX-01` | Nouvelle recherche aux mêmes critères : validation annulée (01/12/2026) | `04` |
| `SPEC-GPX-01` | Tracé absent de la dernière recherche : validation refusée (01/12/2026) | `05` |
| `SPEC-GPX-02` | Points d'eau dans le fichier, nom « indicatif », avertissement `R-09` | `11` |
| `SPEC-GPX-02` | Aller-retour en une trace continue | `08` |
| `SPEC-GPX-02` | Aucune heure de passage estimée | `12` |
| `SPEC-GPX-02` | Aucune donnée personnelle dans le fichier ni dans son nom | `12` |
| `SPEC-GPX-02` | Ni état des sentiers, ni météo, ni alerte `R-11` dans le fichier | `10` (mention), `14` (seule la liste des sentiers fermés/désactivés) |
| `SPEC-GPX-02` | Date de préparation = production au téléchargement, relecture à ce moment | `10`, `14` |
| `SPEC-GPX-02` | Mention d'aide indicative (texte exact à la recette) | `10` |
| `SPEC-GPX-02` | Nom du fichier `meteosport_<départ>_<arrivée>_<AAAA-MM-JJ>.gpx` | `10` ; sans donnée personnelle → `12` |
| `SPEC-GPX-03` | GPX 1.1 | `16` |
| `SPEC-GPX-03` | Plafond prioritaire sur les tolérances | `19` |
| `SPEC-GPX-03` | Tout dépassement constaté après simplification signalé sans bloquer (01/12/2026) | `19` (cas 6) |
| `SPEC-GPX-03` | Contrôle de conformité à chaque production et dans les tests | `20` (production), `16` (tests) |

Les trois décisions encore ouvertes (liste des appareils de test, valeurs du plafond, tolérances de 10 m et de 2 %) attendent la recette : voir § 4.

### Exigences communes couvertes hors de ce domaine

| Exigence | Couverture |
|---|---|
| Accès anonyme aux routes GPX refusé (`R-16`, prérequis commun de la spec) | Test du registre des routes (`ADR-011` point 18), `CASE-AUTH-11` |
| En-têtes `Content-Disposition: attachment` et `Cache-Control: no-store`, protection CSRF de la validation (`ADR-010`, `ADR-004`) | Choix d'ADR sans critère dans la spec : aucun CASE ; CSRF vérifié par le test du registre (`ADR-011` point 18) |

### Répartition des cas proches

| Cas | Recouvrement | Répartition proposée |
|---|---|---|
| `01` et `07` | Le fichier correspond au tracé validé | `01` : c'est bien le tracé validé (choisi ou conseillé) que le serveur exporte. `07` : la trace suit ce tracé sentier par sentier |
| `03` et `06` | Confirmation après rappel des alertes | `03` : situation connue dès l'affichage. `06` : changement survenu entre l'affichage et la validation (relecture) |
| `06` et `14` | Relecture de l'état, du verdict et des vigilances | `06` : à la validation. `14` : au téléchargement, avec annulation et liste des sentiers signalés dans la mention |
| `02` et `04` | Téléchargement impossible après modification | `04` : annulation de la validation. `02` : refus du téléchargement sans tracé validé, quelle qu'en soit la cause |
| `10` et `12` | Nom du fichier | `10` : forme du nom (départ, arrivée, date, translittération). `12` : aucune donnée personnelle |
| `13` et `20` | Aucun fichier partiel | `13` : perte de réseau côté navigateur (`REQ-109`). `20` : fichier produit mais non conforme, bloqué côté serveur |
| `16`, `17` et `18` | Conformité et restitution des noms | `16` : schéma XSD. `17` : échappement et encodage dans le fichier. `18` : affichage réel sur les appareils |
| `07` et `19` | Fidélité au référentiel | `07` : trace sous le plafond, tous les points. `19` : trace simplifiée, tolérances et points protégés |
| `21` et `CASE-AUTH-14` | Session expirée | `21` : au téléchargement GPX. `CASE-AUTH-14` : mécanisme commun et cas limite 9 de `SPEC-GPX-01` (validation) |

---

## 4. Désaccords entre documents (à régler avant d'écrire les tests)

Relevés pendant la rédaction de ce sommaire. Les specs, les ADR, les signatures et les maquettes n'ont pas été modifiés.

| Sujet | Premier document | Second document |
|---|---|---|
| Fichier de test de `CASE-GPX-18` | `ADR-011` point 5 : `npm run tracabilite` **échoue** si un CASE n'a pas de fichier de test | `ADR-011` points 1 et 17, `ADR-010` point 14 : `CASE-GPX-18` est une fiche manuelle de recette sous `tdd/docs/`, sans test automatisé. Chemin de la fiche non fixé ; à trancher : exception dans le script ou fichier `case-gpx-18` marqué `todo` |
| Liste des appareils de test | `SPEC-GPX-03` `AC-3` et objectif 4 : import vérifié sur chaque appareil de test | `SPEC-GPX-03`, « Ce qui n'est pas défini » : liste non fixée (`ARB-GPX-01`/`02`) ; `CASE-GPX-18` ne peut pas être exécuté avant |
| Nouvelle confirmation au téléchargement (`14`) | `ADR-010` point 4 et `SPEC-GPX-02` `AC-8` : le téléchargement exige une nouvelle confirmation après avertissement | `signature-server-controllers.md` : seulement `POST /api/gpx/validation` et `GET /api/gpx/telechargement` ; aucun moyen décrit de transmettre cette confirmation au téléchargement (nouvelle validation ? paramètre ?) |
| Codes HTTP du téléchargement | `signature-server-controllers.md` : `401`, `400`, `404` | Aucun code prévu pour un fichier non conforme (`20`) ni pour une confirmation requise au téléchargement (`14`) |
| Écriture du XML | `ADR-010` (répartition Double DAG) : sérialisation XML dans `server/src/domain/` via `xmlbuilder2` | `signature-server-domain.md` : le domaine produit un modèle d'objet ; écriture XML dans `server/src/libs/gpx/gpx-xml-writer.lib.ts` (`SRV-LIB-026`). Sans effet sur le niveau de `17`, mais le test vise l'un ou l'autre module |
| Emplacement du schéma XSD | `ADR-010` point 12 et `ADR-011` point 16 : `server/assets/gpx/gpx-1.1.xsd` | `signature.md` : `server/data/` (hors inventaire) |
| Rattachements des signatures | Ce sommaire | `SRV-DOM-027` (simplification) cite `CASE-GPX-16..19`, dont `16` et `17` qui ne portent pas sur la simplification ; `SRV-DOM-028` (document GPX) cite `13`, `15` et `21` (réseau, accès croisé, session) ; aucune signature `web/` ne cite `20` ni `21` alors que l'interface affiche leurs messages |
| Nombre de cas GPX | Ce sommaire et `signature.md` : `CASE-GPX-01` à `21` | `ECR-TRAIL-05-export-gpx.md` : `CASE-GPX-01` à `CASE-GPX-20` (sans `21`) |
| Dossier des cas | `ADR-011` point 3 : code du domaine (`gpx/`) | Convention retenue le 30/11/2026 : nom de la spec (`export-gpx/`) ; les tests automatisés restent dans `gpx/` |
| Valeurs des paramètres de `19` | `ADR-010` et `SPEC-GPX-03` : tolérance d'écart 10 m, tolérance de distance 2 %, plafond = plus petit plafond constaté | Valeurs à confirmer à la recette (`SPEC-ARCH-05`, `ARB-ADR-003-03`) : le test doit lire les paramètres, jamais les écrire en dur |

---

## 5. Cohérence entre la spec et les fiches (analyse du 01/12/2026)

Chaque fiche a été relue face à son critère, aux scénarios, aux cas limites et aux décisions de `tdd/specs/export-gpx.md`, ainsi qu'aux specs voisines qu'elle cite. La numérotation `AC-n` ↔ `CASE-GPX-nn` de la spec correspond aux 21 fiches.

### Corrections apportées aux fiches

| Fiche | Écart relevé | Correction |
|---|---|---|
| `03` | Sentier fermé donné avec un verdict « défavorable » ; `SPEC-CALC-06` cas limite 8 fixe « à risque » | Verdict « à risque » |
| `07` | Départ projeté au milieu d'une arête (`ADR-010` point 1) non couvert, alors que la fiche exigeait que tout point soit un point du référentiel | Situation ajoutée : premier point sur le segment, pas sur un sommet |
| `10` | Cas limite 10 couvert à moitié : le trajet conseillé dans un autre secteur manquait ; suggestion et aller-retour étaient mélangés | Trois situations distinctes : aller simple, suggestion (extrémité de la trace), trajet conseillé d'un autre secteur en aller-retour (point de demi-tour) |
| `11` | Dédoublonnage d'un point d'eau croisé à l'aller et au retour (`SPEC-CALC-05` cas limite 5) non couvert | Situation aller-retour ajoutée |
| `19` | Cas limite 6 (sentier en lacets) non couvert : aucun dépassement de la tolérance de distance n'était testé | Cas 6 ajouté : écart ≤ 10 m, distance raccourcie de 25,67 %, trace remise et dépassement signalé |

### Comportements testés qui viennent d'un ADR ou d'une signature, pas de la spec

| Fiche | Comportement | Source |
|---|---|---|
| `07` situation 2 | Départ projeté sur l'arête | `ADR-010`, point 1 |
| `03`, `14` | Auteur et motif d'un forçage jamais montrés | `SPEC-TRAIL-05`, `SPEC-CALC-06`, `ADR-010` point 5 |
| `18` | Troncature du nom des points d'eau, plafond relevé par appareil | `ADR-010`, conséquences acceptées |

### Mises à jour de la spec (v6 du 01/12/2026)

| Spec | Changement | Origine |
|---|---|---|
| `SPEC-GPX-01` | Toute nouvelle recherche, même aux mêmes critères, annule la validation (Règle, Portée, cas limite 11, `AC-4`) | Règle testée par `04` (situation 6), venue de `SRV-CTL-004` ; gardée par décision d'équipe du 01/12/2026 |
| `SPEC-GPX-01` | Seul un tracé de la dernière recherche peut être validé (Règle, Portée, cas limite 12, `AC-5`) | Règle testée par `05` (situation 3), venue d'`ADR-010` (options T1 et T3) ; gardée par décision d'équipe du 01/12/2026 |
| `SPEC-GPX-01` | Note de délégation du cas limite 9 complétée par le test du registre des routes (`ADR-011` point 18) | `CASE-AUTH-14` n'essaie pas la route de validation GPX |
| `SPEC-GPX-03` | Tout dépassement des tolérances constaté après simplification, imposé par le plafond ou dû aux lacets, est signalé sans faire échouer la production (Règle, Scénario 4, cas limite 6, `AC-3`, `AC-4`) | La v5 ne visait que le dépassement « imposé par ce plafond » ; alignement sur la décision du 30/11/2026 et `ADR-010` point 11 (`19`, cas 6) |

`ADR-010` cite encore `SPEC-GPX-01` en v5 ; son contenu reste compatible avec la v6 (il prévoit déjà l'effacement du tracé validé par les services de recherche et le refus d'un tracé construit côté client).

### Point encore ouvert dans la spec

| Point | Constat | Proposition |
|---|---|---|
| Sentier à `état inconnu` dans le fichier | Un trajet choisi validé après confirmation avec un sentier à `état inconnu` produit un fichier qui n'en dit rien : la mention ne nomme que les sentiers fermés ou désactivés (`SPEC-GPX-02` `AC-8`). Sur le terrain, le fichier est seul | Décider si la mention nomme aussi les sentiers à `état inconnu` à la date de préparation |
