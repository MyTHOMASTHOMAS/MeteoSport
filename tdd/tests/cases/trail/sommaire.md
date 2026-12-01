# Sommaire des cas de test — Trail : recherche, routage et trajet conseillé

**Domaine :** `TRAIL`
**Spécifications couvertes :**
- [`SPEC-TRAIL-01`](../../../specs/trail.md#spec-trail-01--saisie-des-critères-dune-recherche-départ--arrivée) — Saisie des critères d'une recherche départ → arrivée (`REQ-001`, `REQ-002`, `R-18`, contrainte 4 ; appui `REQ-008`) : 8 cas, `01` à `05`, `61`, `62` et `77`
- [`SPEC-TRAIL-02`](../../../specs/trail.md#spec-trail-02--construction-du-trajet-choisi-sur-sentiers-officiels-balisés) — Construction du trajet choisi (`REQ-003`, `R-01`, `R-02` ; appui `REQ-032`, `REQ-008`) : 8 cas, `06` à `10`, `56`, `57` et `63`
- [`SPEC-TRAIL-03`](../../../specs/trail.md#spec-trail-03--aucun-itinéraire-valide--contrainte-bloquante-et-parcours-proche) — Contrainte bloquante et parcours proche (`REQ-003`, `REQ-010`, `R-01` ; appui `REQ-004`, `REQ-008`, `REQ-026`, `R-02`, `R-11`) : 9 cas, `11` à `13`, `38` à `40`, `50`, `64` et `65`
- [`SPEC-TRAIL-04`](../../../specs/trail.md#spec-trail-04--suggestion-de-trace-par-distance-ou-par-niveau) — Suggestion de trace par distance ou par niveau (`REQ-010`, `REQ-001`, `REQ-002`, `REQ-005`, `R-01`, `R-02`, `R-03`, `R-17`, `R-18`, `R-20`, contrainte 4 ; appui `REQ-008`, `REQ-115`) : 13 cas, `14` à `17`, `33`, `41`, `42`, `51`, `52`, `66`, `67`, `78` et `79`
- [`SPEC-TRAIL-05`](../../../specs/trail.md#spec-trail-05--état-de-chaque-sentier-emprunté) — État de chaque sentier emprunté (`REQ-004`, `REQ-026` en partie, `REQ-103`, `REQ-104`, `R-02`, `R-03`, `R-06`, `R-07`, `R-08`, `R-11` ; appui `REQ-021`, `REQ-022`, `REQ-023`, `REQ-107`, `R-05`, `R-19`) : 13 cas, `18` à `22`, `34`, `35`, `45`, `53`, `55`, `68`, `69` et `75`
- [`SPEC-TRAIL-06`](../../../specs/trail.md#spec-trail-06--difficulté-du-parcours) — Difficulté du parcours (`REQ-006`, `R-20` ; appui `REQ-032`) : 4 cas, `23` à `25` et `70`
- [`SPEC-TRAIL-07`](../../../specs/trail.md#spec-trail-07--trajet-conseillé) — Trajet conseillé (`REQ-008`, `REQ-023`, `REQ-103`, `R-01`, `R-02`, `R-03`, `R-04`, `R-06`, `R-07`, `R-11`, `R-19` ; appui `REQ-004`, `REQ-009`, `REQ-026`, `REQ-029`, `REQ-107`, `R-05`) : 19 cas, `26` à `32`, `36`, `37`, `43`, `44`, `54`, `58` à `60`, `71` à `73` et `76`
- [`SPEC-TRAIL-08`](../../../specs/trail.md#spec-trail-08--affichage-des-alertes-en-cours-sur-la-page-dun-sentier) — Alertes en cours sur la page d'un sentier (`REQ-026` en partie, `R-02`, `R-11` ; appui `REQ-022`, `REQ-032`) : 5 cas, `46` à `49` et `74`

**Total :** 60 critères d'acceptation et 79 cas. Les cas `01` à `60` couvrent chacun un critère, avec la numérotation de la spec. Les cas `61` à `79` ont été ajoutés le 01/12/2026 (`P-13` et `P-18`) : ils couvrent des comportements sans critère ou la partie affichée à l'écran d'un critère vérifié côté serveur. La spec n'est pas modifiée (elle n'évolue plus depuis le 01/12/2026) ; chaque cas ajouté cite un critère, un cas limite ou une décision de la spec.

**Avancement :** 79 fiches rédigées sur 79, à relire par l'équipe.

---

## Cas de test

« Équipe » signale un comportement que la spec présente comme une décision ou un choix de l'équipe, hors lettre du CDC. Les exigences citées à côté sont alors des appuis. « `P-n` » signale une décision du 01/12/2026, expliquée plus bas.

| numéro | testfile | description rapide | clause / exigence spec liée |
|---|---|---|---|
| 01 | CASE-TRAIL-01.md | Heure pré-remplie avec l'heure courante et remise à jour au lancement si elle n'a pas été modifiée ; date du jour non modifiable | `SPEC-TRAIL-01`, `AC-1`, `REQ-001`, `R-18` ; équipe pour la remise à jour ; `P-2` |
| 02 | CASE-TRAIL-02.md | Type de sortie, dénivelé accepté et difficulté maximale facultative envoyés avec la recherche | `SPEC-TRAIL-01`, `AC-2`, `REQ-002`, `REQ-008` ; équipe pour la difficulté |
| 03 | CASE-TRAIL-03.md | Autre date demandée : recherche faite pour le jour même, sans refus | `SPEC-TRAIL-01`, `AC-3`, `REQ-001`, `R-18` |
| 04 | CASE-TRAIL-04.md | Saisie incomplète ou invalide : recherche refusée avec un message, pour chaque champ concerné | `SPEC-TRAIL-01`, `AC-4`, `REQ-001`, `REQ-002`, contrainte 4 ; équipe pour l'heure passée et le dénivelé obligatoire ; `P-2`, `P-14` |
| 05 | CASE-TRAIL-05.md | Aller-retour : deux passages distincts sur chaque sentier emprunté | `SPEC-TRAIL-01`, `AC-5`, `REQ-002` |
| 06 | CASE-TRAIL-06.md | Trajet choisi construit seulement sur des sentiers du référentiel, dans l'ordre du parcours, même hors panel pilote | `SPEC-TRAIL-02`, `AC-1`, `REQ-003`, `R-01` |
| 07 | CASE-TRAIL-07.md | Trajet construit dans la limite du dénivelé accepté sur toute la sortie et de la difficulté maximale saisie | `SPEC-TRAIL-02`, `AC-2`, `REQ-003`, `REQ-008` ; équipe pour la difficulté et le calcul sur toute la sortie |
| 08 | CASE-TRAIL-08.md | Sentier fermé ou désactivé conservé avec une alerte, même s'il existe un autre itinéraire ouvert mais plus long | `SPEC-TRAIL-02`, `AC-3`, cas limite 6, `REQ-003`, `REQ-004`, `R-02` ; équipe pour l'état ignoré à la construction |
| 09 | CASE-TRAIL-09.md | Ajustement valide : trajet mis à jour et tous les résultats recalculés | `SPEC-TRAIL-02`, `AC-4`, `REQ-003`, `REQ-026`, `R-11` ; `P-6` |
| 10 | CASE-TRAIL-10.md | Ajustement hors référentiel ou discontinu : refusé, trajet inchangé | `SPEC-TRAIL-02`, `AC-5`, `REQ-003`, `R-01` |
| 11 | CASE-TRAIL-11.md | Dénivelé accepté insuffisant : contrainte nommée, dénivelé minimal indiqué et parcours proche proposé | `SPEC-TRAIL-03`, `AC-1`, `REQ-003` ; équipe pour le dénivelé minimal |
| 12 | CASE-TRAIL-12.md | Départ et arrivée non reliés : contrainte nommée et parcours proche depuis le départ | `SPEC-TRAIL-03`, `AC-2`, `REQ-003`, `R-01` |
| 13 | CASE-TRAIL-13.md | Aucun parcours proche : contrainte et message, sans tracé inventé | `SPEC-TRAIL-03`, `AC-3`, cas limite 2, `R-01` |
| 14 | CASE-TRAIL-14.md | Suggestion par distance : longueur de toute la sortie dans la plage, sur des sentiers du référentiel | `SPEC-TRAIL-04`, `AC-1`, `REQ-010`, `R-01` |
| 15 | CASE-TRAIL-15.md | Suggestion par niveau : durée de toute la sortie dans la plage du niveau choisi, sans effet du niveau sur la cotation | `SPEC-TRAIL-04`, `AC-2`, `REQ-010`, `REQ-005`, `R-20` ; équipe pour la plage de durée |
| 16 | CASE-TRAIL-16.md | Sans VMA : niveau par défaut pré-rempli et signalé, conservé ou remplacé par l'utilisateur | `SPEC-TRAIL-04`, `AC-3`, `REQ-010`, `R-17` ; équipe ; `P-1` |
| 17 | CASE-TRAIL-17.md | Aucune trace dans la plage de distance ou de durée : contrainte nommée et trace la plus proche proposée | `SPEC-TRAIL-04`, `AC-4`, `SPEC-TRAIL-03` (cas limite 5), `REQ-010` ; `P-9`, `P-15` |
| 18 | CASE-TRAIL-18.md | État, date de l'information et alerte de fermeture déterminés pour chaque sentier ; date des données utilisées pour une règle | `SPEC-TRAIL-05`, `AC-1`, `REQ-004`, `REQ-104`, `R-02` ; équipe pour la date d'une règle |
| 19 | CASE-TRAIL-19.md | Le forçage remplace l'état reçu jusqu'à son échéance ou son retrait, sans communiquer son auteur ni son motif | `SPEC-TRAIL-05`, `AC-2`, `REQ-021`, `R-08` ; équipe pour l'auteur et le motif |
| 20 | CASE-TRAIL-20.md | Règle déclenchée à l'aller ou au retour : sentier désactivé et règle nommée, même si une autre information manque | `SPEC-TRAIL-05`, `AC-3`, `R-02`, `R-03`, `R-06` |
| 21 | CASE-TRAIL-21.md | Source indisponible ou périmée, donnée jamais reçue ou règle non évaluable : messages distincts, aucune valeur inventée | `SPEC-TRAIL-05`, `AC-4`, `REQ-103`, `REQ-104`, `R-02`, `R-07`, `R-08` ; équipe ; `P-16`, `P-17` |
| 22 | CASE-TRAIL-22.md | Hors panel pilote : aucune désactivation par une règle de sécurité | `SPEC-TRAIL-05`, `AC-5`, `REQ-023`, `R-06`, `R-19` |
| 23 | CASE-TRAIL-23.md | Cotation de chaque sentier et difficulté globale égale à la cotation la plus élevée, avec la mention « difficulté déduite » | `SPEC-TRAIL-06`, `AC-1`, `REQ-006`, `REQ-032` ; équipe pour la difficulté globale |
| 24 | CASE-TRAIL-24.md | Même difficulté pour des profils différents, y compris un profil vide | `SPEC-TRAIL-06`, `AC-2`, `REQ-006`, `R-20` |
| 25 | CASE-TRAIL-25.md | Cotation absente : jamais déduite ; difficulté globale partielle signalée, ou « non renseignée » si aucun sentier n'est coté | `SPEC-TRAIL-06`, `AC-3`, `REQ-006` ; équipe pour la difficulté globale |
| 26 | CASE-TRAIL-26.md | Sentier du panel fermé ou désactivé par une règle : le trajet conseillé s'ajoute au trajet choisi, y compris sur un trajet mixte | `SPEC-TRAIL-07`, `AC-1`, cas limite 6, `REQ-008`, `R-02` ; équipe pour le trajet mixte |
| 27 | CASE-TRAIL-27.md | Trajet conseillé seulement sur des sentiers du panel disponibles à leur heure de passage, à l'aller et au retour | `SPEC-TRAIL-07`, `AC-2`, `REQ-008`, `R-01`, `R-02`, `R-03` |
| 28 | CASE-TRAIL-28.md | Trajet conseillé conforme aux filtres saisis, même dans un autre secteur | `SPEC-TRAIL-07`, `AC-3`, `REQ-008` ; équipe pour la liste des filtres |
| 29 | CASE-TRAIL-29.md | Seuls des sentiers hors panel sont désactivés : message « trajet conseillé non disponible pour ce parcours » | `SPEC-TRAIL-07`, `AC-4`, cas limite 6, `REQ-008` ; équipe |
| 30 | CASE-TRAIL-30.md | Aucun sentier désactivé : ni trajet conseillé ni message, même avec un verdict « à risque » | `SPEC-TRAIL-07`, `AC-5`, cas limites 7 et 9, `REQ-008` |
| 31 | CASE-TRAIL-31.md | Aucun candidat valide : message « aucun trajet conseillé disponible », sans tracé inventé | `SPEC-TRAIL-07`, `AC-6`, cas limite 1, `REQ-008`, `R-01` |
| 32 | CASE-TRAIL-32.md | Aucun autre horaire proposé, même si un départ plus tôt rendrait le trajet praticable | `SPEC-TRAIL-07`, `AC-7`, cas limite 4, `R-04` |
| 33 | CASE-TRAIL-33.md | Suggestion : départ, date, heure, type de sortie et filtres traités comme dans la recherche départ → arrivée | `SPEC-TRAIL-04`, `AC-5`, `REQ-001`, `REQ-002`, `REQ-008`, `REQ-010`, `R-18`, contrainte 4 ; équipe ; `P-2` |
| 34 | CASE-TRAIL-34.md | Alertes en cours jointes aux sentiers du trajet choisi et du trajet conseillé, sans les désactiver | `SPEC-TRAIL-05`, `AC-6`, `REQ-026`, `R-02`, `R-11` ; équipe pour l'alerte qui expire avant le passage |
| 35 | CASE-TRAIL-35.md | Sentier forcé « ouvert » mais règle déclenchée : désactivé, avec la règle, le forçage et sa date, sans l'auteur ni le motif | `SPEC-TRAIL-05`, `AC-7`, cas limite 7, `R-02`, `R-08` ; équipe |
| 36 | CASE-TRAIL-36.md | État inconnu, règle non évaluable ou donnée jamais reçue, sans sentier désactivé : aucun trajet conseillé, message propre à chaque situation | `SPEC-TRAIL-07`, `AC-8`, `REQ-103`, `R-02`, `R-07` ; équipe ; `P-16`, `P-17` |
| 37 | CASE-TRAIL-37.md | Candidat écarté si l'un de ses sentiers est à état inconnu ou a une règle non évaluable ; gardé si l'état n'a jamais été reçu et qu'aucune source n'est en panne | `SPEC-TRAIL-07`, `AC-9`, `REQ-008`, `R-02`, `R-07` ; équipe ; `P-7`, `P-16`, `P-17` |
| 38 | CASE-TRAIL-38.md | Plusieurs contraintes bloquantes : toutes sont indiquées | `SPEC-TRAIL-03`, `AC-4`, cas limite 1, `REQ-003` ; `P-3`, `P-4`, `P-5` |
| 39 | CASE-TRAIL-39.md | Départ ou arrivée trop éloigné des sentiers : contrainte « hors référentiel » nommée | `SPEC-TRAIL-03`, `AC-5`, cas limite 3, `REQ-003`, `R-01` ; `P-5` |
| 40 | CASE-TRAIL-40.md | Difficulté maximale trop basse : contrainte nommée et parcours proche proposé | `SPEC-TRAIL-03`, `AC-6`, `REQ-003`, `REQ-008` ; équipe pour la difficulté |
| 41 | CASE-TRAIL-41.md | Plage de distance incomplète ou invalide : refusée avec un message | `SPEC-TRAIL-04`, `AC-6`, cas limites 2 et 3, `REQ-010` |
| 42 | CASE-TRAIL-42.md | Plusieurs traces conviennent par distance : la plus proche du milieu de la plage est choisie | `SPEC-TRAIL-04`, `AC-7`, cas limite 5, `REQ-010` ; équipe ; `P-9` |
| 43 | CASE-TRAIL-43.md | Candidat sous alerte admissible ; à verdict et conservation du départ et de l'arrivée égaux, celui sans alerte est préféré | `SPEC-TRAIL-07`, `AC-10`, cas limite 10, `REQ-026`, `R-02`, `R-11` ; équipe |
| 44 | CASE-TRAIL-44.md | Après une suggestion par distance ou niveau, un trajet conseillé hors de la plage demandée reste possible | `SPEC-TRAIL-07`, `AC-11`, cas limite 11, `REQ-008`, `REQ-010` ; équipe |
| 45 | CASE-TRAIL-45.md | Règle évaluée avec la prévision de la zone et de l'heure de passage ; non évaluable si la zone ou la prévision manque | `SPEC-TRAIL-05`, `AC-8`, cas limite 4, `R-03`, `R-07` |
| 46 | CASE-TRAIL-46.md | Page d'un sentier : toutes ses alertes en cours, et aucune alerte d'un autre sentier | `SPEC-TRAIL-08`, `AC-1`, `REQ-026`, `R-11` |
| 47 | CASE-TRAIL-47.md | Page d'un sentier : alerte expirée ou retirée absente, alerte sans limite présente jusqu'à son retrait | `SPEC-TRAIL-08`, `AC-2`, cas limites 1 à 3, `REQ-022`, `REQ-026`, `R-11` |
| 48 | CASE-TRAIL-48.md | Une alerte sur la page d'un sentier ne désactive pas ce sentier | `SPEC-TRAIL-08`, `AC-3`, cas limite 4, `R-02`, `R-11` |
| 49 | CASE-TRAIL-49.md | Page d'un sentier sans alerte en cours : aucune alerte renvoyée | `SPEC-TRAIL-08`, `AC-4`, `REQ-026` |
| 50 | CASE-TRAIL-50.md | Parcours proche : alertes de fermeture ou de désactivation et alertes de l'administrateur jointes | `SPEC-TRAIL-03`, `AC-7`, cas limite 4, `REQ-004`, `REQ-026`, `R-02`, `R-11` |
| 51 | CASE-TRAIL-51.md | Plusieurs traces conviennent par niveau : la durée la plus proche du milieu de la plage est choisie | `SPEC-TRAIL-04`, `AC-8`, cas limite 5, `REQ-010` ; équipe ; `P-9` |
| 52 | CASE-TRAIL-52.md | Distance et niveau envoyés ensemble : demande refusée avec un message | `SPEC-TRAIL-04`, `AC-9`, cas limite 4, `REQ-010` ; équipe |
| 53 | CASE-TRAIL-53.md | Règles de sécurité : même résultat à entrées identiques, sans IA (jeu de référence) | `SPEC-TRAIL-05`, `AC-9`, `REQ-107`, `R-05` |
| 54 | CASE-TRAIL-54.md | Sélection du trajet conseillé : même résultat à entrées identiques, sans IA (jeu de référence) | `SPEC-TRAIL-07`, `AC-12`, `REQ-107`, `R-05` ; `P-9` |
| 55 | CASE-TRAIL-55.md | Chaque règle de sécurité du panel cite sa référence publique et atteste sa validation par le client | `SPEC-TRAIL-05`, `AC-10`, `REQ-023`, `R-05` ; `P-12` |
| 56 | CASE-TRAIL-56.md | Ajustement au-delà du dénivelé ou de la difficulté : trajet mis à jour, avec un avertissement non bloquant | `SPEC-TRAIL-02`, `AC-6`, cas limite 2, `REQ-003`, `REQ-008` ; équipe |
| 57 | CASE-TRAIL-57.md | Plusieurs itinéraires respectent les critères : le plus court en distance est choisi | `SPEC-TRAIL-02`, `AC-7`, cas limite 3, `REQ-003` ; équipe ; `P-9` |
| 58 | CASE-TRAIL-58.md | Vigilance majeure sur le secteur du trajet conseillé : trajet gardé, alerte prioritaire, jamais favorable ; aucun effet si elle concerne un autre secteur | `SPEC-TRAIL-07`, `AC-13`, cas limite 9, `R-19` ; équipe |
| 59 | CASE-TRAIL-59.md | Candidats classés par verdict, conservation du départ et de l'arrivée, absence d'alerte puis proximité ; candidat « à risque » en dernier recours, avec avertissement | `SPEC-TRAIL-07`, `AC-14`, cas limite 12, `REQ-029`, `R-19` ; équipe ; `P-8`, `P-9` |
| 60 | CASE-TRAIL-60.md | Verdict affiché à côté du trajet choisi et, s'il existe, du trajet conseillé | `SPEC-TRAIL-07`, `AC-15`, `REQ-008`, `REQ-029` ; équipe ; `P-10` |
| 61 | CASE-TRAIL-61.md | Arrivée estimée après le coucher du soleil ou après minuit : signalée, sans refuser la recherche | `SPEC-TRAIL-01`, cas limite 8, `SPEC-CALC-01` (cas limite 6), `REQ-002`, `R-18` ; équipe |
| 62 | CASE-TRAIL-62.md | Formulaire départ → arrivée : erreur de saisie signalée sans lancer la recherche ; refus du serveur affiché | `SPEC-TRAIL-01`, `AC-4`, cas limites 1 à 4 et 6, `REQ-001`, `REQ-002` ; équipe pour l'heure passée et le dénivelé obligatoire ; `P-14` |
| 63 | CASE-TRAIL-63.md | Ajustement à l'écran : trajet conservé après un refus ; après un dépassement, trajet mis à jour avec un avertissement | `SPEC-TRAIL-02`, `AC-5`, `AC-6`, cas limites 1, 2 et 5, `REQ-003` ; équipe pour le dépassement |
| 64 | CASE-TRAIL-64.md | Parcours proche avec un sentier du panel désactivé : un trajet conseillé s'ajoute | `SPEC-TRAIL-03`, cas limite 4, `SPEC-TRAIL-07` (`AC-1`), `REQ-003`, `REQ-008` |
| 65 | CASE-TRAIL-65.md | Écran sans itinéraire : toutes les contraintes affichées, avec le parcours proche ou un message sans tracé | `SPEC-TRAIL-03`, `AC-3`, `AC-4`, cas limites 1 et 2, `REQ-003`, `R-01` ; `P-19` |
| 66 | CASE-TRAIL-66.md | Avec une VMA : niveau pré-rempli d'après son palier, puis remplacé par l'utilisateur | `SPEC-TRAIL-04`, `AC-2`, scénario « Suggestion par niveau, VMA renseignée », `REQ-010`, `R-20` ; équipe ; `P-1` |
| 67 | CASE-TRAIL-67.md | Formulaire de suggestion : heure pré-remplie, type de sortie et filtres envoyés avec la distance ou le niveau, jamais les deux | `SPEC-TRAIL-04`, `AC-5`, `AC-9`, cas limites 4 et 6, `REQ-001`, `REQ-002`, `REQ-010` ; équipe |
| 68 | CASE-TRAIL-68.md | Affichage de chaque état de sentier, avec sa date si elle existe et ses messages | `SPEC-TRAIL-05`, `AC-1`, `AC-4`, `REQ-004`, `REQ-103`, `REQ-104` ; équipe |
| 69 | CASE-TRAIL-69.md | Heure de passage non estimable : règle non évaluable, sentier non désactivé pour ce seul motif | `SPEC-TRAIL-05`, cas limite 13, `SPEC-CALC-01` (cas limite 5), `R-07` ; équipe |
| 70 | CASE-TRAIL-70.md | Affichage des cotations, de la mention « difficulté déduite » et des cotations manquantes | `SPEC-TRAIL-06`, `AC-1`, `AC-3`, cas limites 1 et 2, `REQ-006` ; équipe pour la difficulté globale |
| 71 | CASE-TRAIL-71.md | Heure de départ modifiée par l'utilisateur : tous les résultats sont recalculés, y compris le trajet conseillé | `SPEC-TRAIL-07`, cas limite 5, `REQ-008`, `R-03`, `R-04` |
| 72 | CASE-TRAIL-72.md | L'action d'ajustement existe pour le trajet choisi, mais pas pour le trajet conseillé | `SPEC-TRAIL-07`, décision du 26/11/2026 sur l'ajustement, `REQ-008` ; équipe |
| 73 | CASE-TRAIL-73.md | Écran sans trajet conseillé : message propre à chaque situation, ou aucun message si aucun sentier n'est désactivé | `SPEC-TRAIL-07`, `AC-4` à `AC-6`, `REQ-008` ; équipe |
| 74 | CASE-TRAIL-74.md | Écran d'un sentier : alertes reçues affichées ; aucune alerte si la liste est vide | `SPEC-TRAIL-08`, `AC-1`, `AC-4`, `REQ-026` ; `P-11` |
| 75 | CASE-TRAIL-75.md | Alertes de l'administrateur affichées avec le bon sentier, dans les trajets choisi et conseillé et le parcours proche | `SPEC-TRAIL-05`, `AC-6`, `SPEC-TRAIL-03` (`AC-7`), `REQ-026`, `R-02`, `R-11` ; `P-18` |
| 76 | CASE-TRAIL-76.md | Avertissement affiché avec un trajet conseillé « à risque », sans bloquer sa validation | `SPEC-TRAIL-07`, `AC-14`, cas limite 12, `REQ-029`, `R-19` ; équipe ; `P-18` |
| 77 | CASE-TRAIL-77.md | Arrivée après le coucher du soleil ou après minuit affichée, sans bloquer l'utilisateur | `SPEC-TRAIL-01`, cas limite 8, `REQ-002`, `R-18` ; équipe pour le coucher du soleil ; `P-18` |
| 78 | CASE-TRAIL-78.md | Formulaire de suggestion : erreur de saisie signalée sans lancer la recherche ; refus du serveur affiché | `SPEC-TRAIL-04`, `AC-5`, `AC-6`, cas limites 2, 3, 6, 8 et 9, `REQ-001`, `REQ-010`, contrainte 4 ; équipe ; `P-18` |
| 79 | CASE-TRAIL-79.md | Suggestion sans résultat : toutes les contraintes affichées, avec la trace proche ou un message sans tracé | `SPEC-TRAIL-04`, `AC-4`, cas limites 1 et 7, `REQ-010` ; `P-15`, `P-18`, `P-19` |

---

## Niveaux de test prévus

Chaque cas est testé au niveau le plus bas qui peut le faire échouer (`ADR-011`, point 1).

| Niveau | Nombre | Cas | Emplacement |
|---|---:|---|---|
| Unitaire | 36 | `05` à `07`, `10` à `15`, `17`, `18`, `20`, `22`, `23`, `25`, `27` à `31`, `36` à `40`, `42`, `43`, `45`, `51`, `53` à `57`, `59`, `69` | `server/tests/tests-unitaires/trail/` |
| Intégration | 24 | `03`, `04`, `08`, `09`, `19`, `21`, `24`, `26`, `32` à `35`, `41`, `44`, `46` à `50`, `52`, `58`, `61`, `64`, `71` | `server/tests/tests-integration/trail/` |
| Composant | 19 | `01`, `02`, `16`, `60`, `62`, `63`, `65` à `68`, `70`, `72` à `79` | `web/tests/tests-composants/trail/` |
| Bout en bout | 0 | Parcours « La Possession → Mafate », de la recherche au fichier GPX : déjà couvert par `CASE-ARCH-35` | `e2e/tests/arch/` |

---

## Contrôle de couverture

Chaque scénario nominal et chaque cas limite de la spec est rattaché ci-dessous. Les rattachements que la spec n'écrit pas elle-même sont des propositions à relire. L'accès refusé sans compte (`R-16`), commun à tout le domaine, est couvert par `CASE-AUTH-11` (serveur) et `CASE-AUTH-74` (interface).

### Scénarios nominaux (37)

| Spec | Scénario | Couvert par |
|---|---|---|
| `SPEC-TRAIL-01` | Ouverture du formulaire de recherche | `01` |
| `SPEC-TRAIL-01` | Heure pré-remplie non modifiée | `01` (écran), `04` (serveur, `P-2`) |
| `SPEC-TRAIL-01` | Recherche en aller simple | `02` ; date du jour → `03` |
| `SPEC-TRAIL-01` | Recherche en aller-retour | `02` (type envoyé), `05` (deux passages) |
| `SPEC-TRAIL-02` | Construction d'un trajet choisi sur le référentiel | `06` (sentiers et ordre), `07` (dénivelé) |
| `SPEC-TRAIL-02` | Sentier fermé conservé dans le trajet choisi | `08` |
| `SPEC-TRAIL-02` | Ajustement du trajet par l'utilisateur | `09` ; validation GPX annulée → `CASE-GPX-04` |
| `SPEC-TRAIL-03` | Dénivelé accepté insuffisant | `11` |
| `SPEC-TRAIL-03` | Départ et arrivée non reliés par le référentiel | `12` |
| `SPEC-TRAIL-03` | Aucune trace dans la plage de distance | `17` ; écran → `79` |
| `SPEC-TRAIL-04` | Suggestion par distance | `14` ; la trace devient le trajet choisi → `44` |
| `SPEC-TRAIL-04` | Suggestion par niveau, VMA renseignée | `15` (trace), `66` (niveau à l'écran) ; palier → `CASE-CALC-06` |
| `SPEC-TRAIL-04` | Suggestion par niveau, VMA absente | `16` ; niveau par défaut → `CASE-CALC-07` |
| `SPEC-TRAIL-05` | Sentier ouvert sans règle déclenchée | `18` ; affichage → `68` |
| `SPEC-TRAIL-05` | Sentier désactivé par une règle de sécurité | `20` (désactivation et alerte), `18` (date) ; affichage → `68` |
| `SPEC-TRAIL-05` | État forcé par l'administrateur | `19` (état et date), `18` (alerte) |
| `SPEC-TRAIL-05` | Alerte administrateur sur un sentier emprunté | `34` ; écran → `75` |
| `SPEC-TRAIL-05` | Alerte administrateur sur un sentier du trajet conseillé | `34` ; écran → `75` |
| `SPEC-TRAIL-05` | Forçage « ouvert » et règle de sécurité déclenchée | `35` |
| `SPEC-TRAIL-05` | Forçage « fermé » et source d'état indisponible | `21` |
| `SPEC-TRAIL-05` | Règle déclenchée et source d'état indisponible | `20` (désactivation), `21` (message) |
| `SPEC-TRAIL-05` | Règle déclenchée et autre règle non évaluable | `20` (désactivation), `21` (mention) |
| `SPEC-TRAIL-05` | Évaluation déterministe des règles de sécurité sans IA | `53` |
| `SPEC-TRAIL-05` | Référence publique et validation client des règles de sécurité des sentiers | `55` |
| `SPEC-TRAIL-06` | Difficulté d'un parcours de plusieurs sentiers | `23` ; affichage → `70` |
| `SPEC-TRAIL-06` | Difficulté indépendante du profil | `24` |
| `SPEC-TRAIL-07` | Trajet conseillé lors d'une règle de sécurité déclenchée | `26` (déclenchement), `27` (sentiers disponibles) |
| `SPEC-TRAIL-07` | Trajet conseillé dans un autre secteur lorsque les autres parcours sont filtrés ou indisponibles | `28` |
| `SPEC-TRAIL-07` | Aucun sentier désactivé | `30` ; écran → `73` |
| `SPEC-TRAIL-07` | Sentier fermé par la source dans le panel pilote | `26` |
| `SPEC-TRAIL-07` | Trajet choisi hors panel pilote | `29` ; écran → `73` |
| `SPEC-TRAIL-07` | Sentier à état inconnu dans le trajet choisi | `36` ; affichage → `68` |
| `SPEC-TRAIL-07` | Candidat écarté pour un sentier à état inconnu | `37` (la grille générale n'écarte pas le candidat, `P-7`) |
| `SPEC-TRAIL-07` | Sélection déterministe du trajet conseillé sans IA | `54` |
| `SPEC-TRAIL-07` | Sélection prioritaire par meilleur verdict | `59` |
| `SPEC-TRAIL-08` | Sentier avec alerte en cours sur sa page | `46`, `48` ; écran → `74` |
| `SPEC-TRAIL-08` | Sentier sans alerte en cours sur sa page | `49` ; écran → `74` |

### Cas limites (64)

| Spec | Cas limite | Situation | Couvert par |
|---|---|---|---|
| `SPEC-TRAIL-01` | 1 | Départ ou arrivée non renseigné | `04` (serveur), `62` (écran) |
| `SPEC-TRAIL-01` | 2 | Départ identique à l'arrivée en aller simple | `04` (serveur), `62` (écran), y compris en aller-retour (`P-14`) |
| `SPEC-TRAIL-01` | 3 | Heure modifiée déjà passée, ou heure pré-remplie non modifiée | `04` et `62` (heure modifiée), `01` et `04` (heure non modifiée, `P-2`) |
| `SPEC-TRAIL-01` | 3 bis | Heure absente ou invalide | `04` (serveur), `62` (écran) |
| `SPEC-TRAIL-01` | 4 | Dénivelé accepté absent, nul, négatif ou non numérique | `04` (serveur), `62` (écran) |
| `SPEC-TRAIL-01` | 5 | Autre date demandée | `03` |
| `SPEC-TRAIL-01` | 6 | Départ ou arrivée hors de La Réunion | `04` (serveur), `62` (message à l'écran) |
| `SPEC-TRAIL-01` | 7 | Utilisateur non connecté | Autre domaine : `CASE-AUTH-11`, `CASE-AUTH-74` |
| `SPEC-TRAIL-01` | 8 | Arrivée après le coucher du soleil ou après minuit | `61` (serveur), `77` (écran) (aucun critère ne le vérifie dans `SPEC-TRAIL-01` ni dans `SPEC-CALC-01`) |
| `SPEC-TRAIL-02` | 1 | Ajustement hors référentiel | `10` (serveur), `63` (écran) |
| `SPEC-TRAIL-02` | 2 | Ajustement au-delà du dénivelé ou de la difficulté | `56` (serveur), `63` (écran) |
| `SPEC-TRAIL-02` | 3 | Plusieurs itinéraires possibles | `57` ; égalité → `P-9` |
| `SPEC-TRAIL-02` | 4 | Trajet entièrement hors panel pilote | `06` (construction), `29` et `30` (messages) |
| `SPEC-TRAIL-02` | 5 | Ajustement discontinu | `10` (serveur), `63` (écran) |
| `SPEC-TRAIL-02` | 6 | Sentier fermé alors qu'un autre itinéraire est ouvert | `08` ; trajet conseillé ou message → `26`, `29` |
| `SPEC-TRAIL-03` | 1 | Plusieurs contraintes bloquantes | `38` (y compris `P-3` à `P-5`), `65` (écran) |
| `SPEC-TRAIL-03` | 2 | Aucun parcours proche | `13`, `65` (écran) |
| `SPEC-TRAIL-03` | 3 | Départ ou arrivée hors référentiel | `39` (un point), `38` (les deux points) ; parcours proche selon `P-5` |
| `SPEC-TRAIL-03` | 4 | Parcours proche avec un sentier désactivé ou une alerte | `50` (alertes), `75` (alertes à l'écran), `64` (trajet conseillé) |
| `SPEC-TRAIL-03` | 5 | Aucune trace dans la plage de distance ou de durée | `17` (calcul), `79` (écran) |
| `SPEC-TRAIL-04` | 1 | Aucune trace dans la plage de distance | `17`, y compris une trace écartée par un filtre (`P-15`) ; écran → `79` |
| `SPEC-TRAIL-04` | 2 | Distance minimale supérieure à la distance maximale | `41` (serveur), `78` (écran) |
| `SPEC-TRAIL-04` | 3 | Distance absente, nulle, négative ou non numérique | `41` (serveur), `78` (écran) |
| `SPEC-TRAIL-04` | 4 | Distance et niveau saisis ensemble | `52` (serveur), `67` (écran) |
| `SPEC-TRAIL-04` | 5 | Plusieurs traces conviennent | `42` (distance), `51` (niveau) ; égalité → `P-9` |
| `SPEC-TRAIL-04` | 6 | Heure absente, invalide ou modifiée et déjà passée | `33` (serveur), `78` (écran) ; heure pré-remplie à l'écran → `67` |
| `SPEC-TRAIL-04` | 7 | Aucune trace dans la plage de durée du niveau | `17`, y compris une trace écartée par un filtre (`P-15`) ; écran → `79` |
| `SPEC-TRAIL-04` | 8 | Départ absent ou hors de La Réunion, autre date | `33` (serveur), `78` (écran, pour le départ) |
| `SPEC-TRAIL-04` | 9 | Dénivelé facultatif nul, négatif ou non numérique | `33` (serveur), `78` (écran) |
| `SPEC-TRAIL-05` | 1 | Forçage arrivé à expiration | `19` (source à jour), `21` (sans source à jour ou sans donnée) |
| `SPEC-TRAIL-05` | 1 bis | Forçage sans limite, puis retiré | `19` (source à jour), `21` (sans source à jour ou sans donnée) |
| `SPEC-TRAIL-05` | 2 | Règle déclenchée seulement au retour | `20` |
| `SPEC-TRAIL-05` | 3 | Source d'état indisponible ou périmée | `21` ; affichage → `68` ; trajet conseillé → `36`, `37` ; `21` vérifie aussi une panne sans donnée reçue (`P-16`) ou avec une donnée à jour (`P-17`) |
| `SPEC-TRAIL-05` | 3 bis | Aucune source ni donnée d'état jamais reçue | `21` ; affichage → `68` ; trajet conseillé → `36`, `37` |
| `SPEC-TRAIL-05` | 4 | Donnée d'une règle indisponible ou périmée, horizon dépassé | `21` (message), `45` (prévision manquante) |
| `SPEC-TRAIL-05` | 5 | Sentier hors panel pilote | `22` |
| `SPEC-TRAIL-05` | 6 | Sentier fermé et règle déclenchée | `20` (règle dans l'alerte), `18` (état « fermé ») |
| `SPEC-TRAIL-05` | 7 | Sentier forcé « ouvert », avec ou sans règle déclenchée | `35` (avec), `19` (sans) |
| `SPEC-TRAIL-05` | 8 | Alerte expirée ou retirée | `34` |
| `SPEC-TRAIL-05` | 9 | Alerte sans limite de durée | `34` |
| `SPEC-TRAIL-05` | 10 | Alerte qui expire avant l'heure de passage | `34` |
| `SPEC-TRAIL-05` | 11 | Source indisponible, et sentier forcé « fermé » ou règle déclenchée | `21` (forçage et message), `20` (règle) |
| `SPEC-TRAIL-05` | 12 | Sentier fermé ou règle déclenchée, et autre règle non évaluable | `20` (règle déclenchée), `21` (sentier fermé et mention) |
| `SPEC-TRAIL-05` | 13 | Heure de passage non estimable | `69` ; aussi dans le jeu de référence de `53` (`ADR-011`, point 15) |
| `SPEC-TRAIL-06` | 1 | Sentier sans cotation | `25`, `70` (écran) |
| `SPEC-TRAIL-06` | 2 | Un, plusieurs ou tous les sentiers sans cotation | `25`, `70` (écran) |
| `SPEC-TRAIL-06` | 3 | Profil vide | `24` |
| `SPEC-TRAIL-07` | 1 | Aucun candidat valide | `31`, `73` (écran) ; trajet choisi et alertes conservés → `08` |
| `SPEC-TRAIL-07` | 2 | Candidat désactivé seulement au retour | `27` |
| `SPEC-TRAIL-07` | 3 | Candidat à état inconnu ou avec une règle non évaluable | `37`, y compris `P-7`, `P-16` et `P-17` |
| `SPEC-TRAIL-07` | 4 | Un départ plus tôt rendrait le trajet praticable | `32` |
| `SPEC-TRAIL-07` | 5 | Heure de départ modifiée par l'utilisateur | `71` |
| `SPEC-TRAIL-07` | 6 | Trajet choisi partiellement dans le panel | `26` (sentier du panel désactivé), `29` (seulement hors panel) |
| `SPEC-TRAIL-07` | 7 | Verdict « à risque » sans sentier désactivé | `30` ; calcul du verdict → `CASE-CALC-21` |
| `SPEC-TRAIL-07` | 8 | État inconnu, règle non évaluable ou donnée jamais reçue, sans sentier désactivé | `36` ; affichage → `68` |
| `SPEC-TRAIL-07` | 9 | Vigilance officielle majeure | `58` (même secteur et autre secteur), `30` (sans sentier désactivé) ; calcul de l'alerte → `CASE-CALC-25` |
| `SPEC-TRAIL-07` | 10 | Candidat sous alerte, seul ou à égalité | `43` (choix), `34` (alerte jointe) |
| `SPEC-TRAIL-07` | 11 | Candidat hors de la plage demandée | `44` ; explication → `CASE-CALC-29` |
| `SPEC-TRAIL-07` | 12 | Tous les candidats sont « à risque » | `59` (choix), `76` (avertissement à l'écran) |
| `SPEC-TRAIL-08` | 1 | Alerte expirée ou retirée | `47` |
| `SPEC-TRAIL-08` | 2 | Alerte sans limite de durée | `47` |
| `SPEC-TRAIL-08` | 3 | Alerte qui expire dans la journée | `47` |
| `SPEC-TRAIL-08` | 4 | Alerte sans fermeture ni règle déclenchée | `48` |
| `SPEC-TRAIL-08` | 5 | Utilisateur non authentifié | Autre domaine : `CASE-AUTH-11`, `CASE-AUTH-74` |

### Décisions du 01/12/2026

Les points `P-1` à `P-19` ont été tranchés le 01/12/2026. **Ces décisions restent à valider par l'équipe.** Les specs et les ADR n'ont pas été modifiés. Les numéros sont propres à ce sommaire et ne correspondent pas à ceux du domaine `AUTH`.

| Point | Sujet | Décision | Cas concernés |
|---|---|---|---|
| `P-1` | Le niveau souhaité est modifiable dans la spec (décision du 26/11/2026), mais ne l'était pas dans `ECR-TRAIL-07`, ses wireframes et la maquette React | Suivre la spec. Ces maquettes sont corrigées, ainsi qu'une note de `ECR-CPT-04` | `16`, `66` |
| `P-2` | L'heure non modifiée est remise à jour au lancement. Si la minute change avant le contrôle du serveur, celui-ci peut la prendre pour une heure passée et refuser la recherche | La demande indique si l'heure a été modifiée. Si elle ne l'a pas été, le serveur utilise sa propre heure. Une heure modifiée égale à la minute en cours est acceptée | `01`, `04`, `33` |
| `P-3` | Aucun itinéraire ne respecte à la fois le dénivelé et la difficulté, mais assouplir **l'un ou l'autre** suffirait. La spec ne dit pas laquelle des deux contraintes nommer | Nommer les deux. Si un seul changement suffit, nommer seulement cette contrainte ; si les deux changements sont nécessaires, nommer aussi les deux | `38` |
| `P-4` | Le dénivelé minimal nécessaire n'est pas défini quand la difficulté bloque aussi | Le calculer avec la difficulté saisie si elle permet un itinéraire, sinon sans ce filtre | `38` |
| `P-5` | La règle demande un parcours proche, mais il faut partir du point saisi. C'est impossible si ce départ est hors référentiel | Départ hors référentiel : contrainte et message, sans parcours proche. Arrivée seule hors référentiel : parcours proche depuis le départ. Les deux hors référentiel : deux contraintes, sans parcours proche | `38`, `39` |
| `P-6` | Aller-retour : l'ajustement d'un sentier s'applique-t-il aux deux passages ou à un seul ? La spec laisse ce point ouvert jusqu'à la recette | Aux deux passages, car le retour suit le même tracé inversé. **À confirmer à la recette** | `09` |
| `P-7` | Un candidat est écarté si une « règle » n'est pas évaluable. La spec ne précise pas si la grille générale du verdict (vent, chaleur…) est aussi concernée | Seules les règles de sécurité des sentiers écartent un candidat. Si une donnée manque dans la grille générale, le candidat reste possible, avec un verdict au moins « défavorable » et « incomplet » (`CASE-CALC-27`) | `37` |
| `P-8` | Classement des candidats : « conservation du départ et de l'arrivée » et « plus proche du point de départ » ne sont pas définis précisément | Les deux extrémités doivent être conservées. La proximité est la distance à vol d'oiseau entre le départ saisi et celui du candidat | `59` |
| `P-9` | La spec ne départage pas deux résultats encore à égalité après tous ses critères. L'`ADR-007` (point 7) le fait seulement pour le trajet choisi, par identifiant | Utiliser partout l'ordre des identifiants et tester une égalité dans chaque cas concerné | `17`, `42`, `51`, `54`, `57`, `59` |
| `P-10` | Le trajet conseillé doit s'afficher « à côté » du trajet choisi, mais la maquette mobile utilise deux onglets | Garder les onglets, avec un bloc « Trajet conseillé » et son verdict sur l'écran du trajet choisi. Les deux verdicts sont ainsi visibles sur le même écran, ce que le test vérifie. La maquette React le faisait déjà ; le verdict a été ajouté au bloc dans `ECR-TRAIL-03` et ses wireframes | `60` |
| `P-11` | Chaque sentier du référentiel doit avoir une page, mais la maquette ne l'ouvre que depuis un itinéraire. Les signatures prévoient une page séparée (`WEB-PG-010`) | Tester la page séparée des signatures. Le panneau de la maquette reste un accès possible ; `ECR-TRAIL-03` signale déjà ce manque | `74` |
| `P-12` | `CASE-TRAIL-55` dépend de `tdd/docs/regles-calcul.md`, qui n'existe pas encore, et d'une validation du client à la recette. D'ici là, son test échouerait et bloquerait les fusions (`ADR-011`, point 22) | Marquer le test `todo` jusqu'à la recette : `npm run tracabilite` le signale sans échouer. Il devra être actif et réussi pour clore `AC-10` | `55` |
| `P-13` | 14 cas s'ajoutent aux 60 prévus par la spec | Les garder tous : 10 pour l'affichage (`62`, `63`, `65` à `68`, `70`, `72` à `74`) et 4 pour des règles sans critère propre (`61`, `64`, `69`, `71`) | `61` à `74` |
| `P-14` | Départ et arrivée identiques en aller-retour : le retour suit le même tracé, donc la sortie ferait 0 km | Refuser aussi l'aller-retour, avec un message qui invite à choisir une autre arrivée ou la suggestion de trace. En aller simple, garder le message prévu par la spec | `04`, `62` |
| `P-15` | Suggestion : une trace est dans la plage demandée, mais le dénivelé ou la difficulté saisis l'écartent. La spec ne dit pas quelles contraintes nommer | Appliquer la règle de `P-3` : nommer chaque critère (distance ou niveau, dénivelé, difficulté) dont le seul changement suffit. Si aucun ne suffit seul, nommer tous ceux du plus petit ensemble de changements qui suffit ; s'il y a plusieurs ensembles de cette taille, nommer tous leurs critères. Proposer la trace la plus proche qui respecte les filtres, si elle existe | `17`, `79` |
| `P-16` | Une source d'état est rattachée à un sentier, mais elle est indisponible et n'a jamais envoyé de donnée. `SPEC-TRAIL-05` (cas limite 3) et `SPEC-METEO-06` (cas limite 10) demandent un message d'indisponibilité sans date. `SPEC-TRAIL-05` (`AC-4`, « jamais reçu aucune donnée »), `SPEC-REF-06` (`AC-4`) et l'`ADR-011` (point 11) donnent « disponible par défaut » | Afficher « inconnu — source indisponible », sans date. Ce sentier écarte alors un candidat au trajet conseillé. « Disponible par défaut » reste réservé à un sentier sans source, ou dont la source fonctionne mais n'a envoyé aucune donnée à son sujet | `21`, `36`, `37` |
| `P-17` | La source d'état est en panne, mais sa dernière donnée n'a pas encore dépassé l'âge maximal. `SPEC-TRAIL-05` (cas limite 3) et l'`ADR-011` (point 11) donnent « inconnu » dès la panne. Selon l'`ADR-005` (point 5), la donnée est encore utilisable. Avec « inconnu », un sentier déclaré fermé peu avant la panne n'est plus désactivé | Par prudence, garder un état « fermé » jusqu'à l'âge maximal, avec sa date et un message sur la panne. Un état « ouvert » devient « inconnu » dès la panne. Pour « fermé », cette décision s'écarte du cas limite 3 : **à valider par l'équipe et le client** | `21`, `36`, `37` |
| `P-18` | Cinq affichages n'étaient testés par aucune fiche, alors que le calcul ou la réponse du serveur l'était | Ajouter 5 tests de composant : alertes de l'administrateur avec un trajet (`75`), avertissement d'un trajet conseillé « à risque » (`76`), arrivée tardive (`77`), erreurs du formulaire de suggestion (`78`) et suggestion sans résultat (`79`). `CASE-ADMIN-04`, sur `origin/main`, renvoie à `TRAIL` pour l'affichage des alertes sur les trajets | `75` à `79` |
| `P-19` | Le diagramme `obtenir-itineraire-trail.puml`, sur `origin/main`, transforme automatiquement le parcours proche en trajet choisi. Dans `ECR-TRAIL-02`, l'utilisateur l'ouvre avec « Voir ce parcours ». La spec dit qu'il est « proposé » et « affiché comme un trajet choisi », sans préciser quand | Garder l'action de l'utilisateur, comme dans la maquette et `CASE-TRAIL-65`, y compris pour la trace proche d'une suggestion. **Maxime doit encore corriger le diagramme** | `65`, `79` |

`P-16` et `P-17` ne concernent qu'une source automatique d'état des sentiers. L'`ADR-005` n'en retient aucune : seule la saisie par l'administrateur est prévue. Ces décisions s'appliqueront si une source est ajoutée.

### Conventions pour les fiches

| Sujet | Convention |
|---|---|
| Données de test | Petits réseaux de sentiers fictifs, calculables à la main. Les noms des 3 parcours pilotes sont repris, mais leurs longueurs, dénivelés, cotations et règles sont des données de test, pas des données réelles |
| Candidats au trajet conseillé | Le sentier désactivé qui déclenche le trajet conseillé écarte son parcours pilote. Il reste donc au plus 2 candidats sur 3 dans chaque essai |
| Échelle de cotation | Échelle de test ordonnée : « facile », « moyen », « difficile ». L'échelle officielle reste à fixer avec `REF` |
| Durées | Les tests utilisent une table de règles et des paramètres fixes. Les cas qui utilisent une durée ont des sentiers plats ou une règle de test sans effet du dénivelé, car la formule réelle reste à valider à la recette (`SPEC-CALC-01`) |
| Seuils et âges maximaux | Valeurs de test lues dans les règles ou les paramètres, jamais écrites en dur dans le code. Une règle utilisée par un test est marquée comme validée, sauf si le cas porte sur sa validation (`SPEC-REF-05`, `AC-6`) |
| Source d'état des sentiers | Source simulée, car l'`ADR-005` ne retient aucune source automatique. `21`, `36` et `37` vérifient `P-16` et `P-17`. Dans les autres fiches, pendant une panne, le dernier état reçu est périmé |
| Âge maximal | Une donnée dont l'âge est exactement égal au maximum est encore à jour (`SPEC-METEO-06`, cas limite 1) |
| Échéances | Un forçage ou une alerte n'est plus en cours à l'instant exact de son échéance (`ADR-002` : actif si `expire_le > maintenant`) |
| Parcours proche | Départ conservé, puis dénivelé le plus proche sous la limite acceptée, puis proximité de l'arrivée (`SPEC-TRAIL-03`, `ADR-007`, point 8) |
| Libellés | Les libellés que la spec dit indicatifs ne sont pas comparés au mot près ; le test vérifie leur type et les informations qu'ils contiennent. « Inconnu — source indisponible » et « non évaluable » sont repris tels quels |
| Horloge | Horloge injectée en intégration, heure passée en entrée des tests unitaires, horloge simulée pour les composants ; heures de La Réunion (UTC+4), avec des tests exécutés en UTC |

### Répartition des cas proches

| Cas | Recouvrement | Répartition |
|---|---|---|
| `01`, `02` et `03` | Date, heure et critères de la recherche | `01` : heure et date dans le formulaire. `02` : critères envoyés. `03` : date contrôlée par le serveur |
| `04`, `33`, `41`, `62`, `67` et `78` | Contrôle des saisies | `04` : serveur, départ → arrivée. `33` : serveur, critères communs de la suggestion. `41` : serveur, plage de distance. `62` et `78` : erreurs des deux formulaires. `67` : critères d'une suggestion valide |
| `07`, `56` et `57` | Dénivelé, difficulté et longueur | `07` : limites à la construction. `56` : dépassement après un ajustement. `57` : choix du plus court |
| `08`, `18` et `26` | Sentier fermé ou désactivé | `08` : sentier gardé dans le trajet choisi. `18` : état, date et alerte. `26` : déclenchement du trajet conseillé |
| `10`, `56` et `63` | Ajustement du trajet | `10` : refus côté serveur. `56` : dépassement accepté avec un avertissement. `63` : réactions de l'écran |
| `11`, `38` et `40` | Dénivelé ou difficulté bloquants | `11` : dénivelé seul. `40` : difficulté seule. `38` : plusieurs contraintes |
| `12`, `13`, `39` et `65` | Aucun itinéraire | `12` : points non reliés. `13` : aucun parcours proche. `39` : point hors référentiel. `65` : affichage |
| `14`, `42` et `17` | Suggestion par distance | `14` : longueur dans la plage. `42` : choix entre plusieurs traces. `17` : aucune trace dans la plage |
| `15`, `51` et `17` | Suggestion par niveau | `15` : durée dans la plage et cotation sans effet. `51` : choix entre plusieurs traces. `17` : aucune trace dans la plage |
| `16` et `66` | Niveau pré-rempli | `16` : sans VMA, avec un avertissement. `66` : avec une VMA |
| `52` et `67` | Distance ou niveau | `52` : refus du serveur. `67` : choix dans le formulaire |
| `18`, `21` et `68` | Présentation de l'état | `18` : état, date et alerte calculés. `21` : données manquantes, avec l'horloge et les sources simulées. `68` : affichage |
| `19` et `35` | Forçage | `19` : priorité sur la source, échéance et retrait. `35` : forçage « ouvert » avec une règle déclenchée |
| `20`, `45`, `53` et `69` | Évaluation des règles | `20` : règle déclenchée. `45` : zone et heure de la prévision. `53` : résultats reproductibles. `69` : heure non estimable |
| `23`, `25` et `70` | Difficulté | `23` et `25` : calcul. `70` : affichage |
| `26` à `31` et `73` | Trajet conseillé ou message | `26` : déclenchement. `27` et `28` : disponibilité et filtres. `29` à `31` : absence de trajet conseillé. `73` : affichage de cette absence |
| `36` et `37` | État inconnu | `36` : dans le trajet choisi. `37` : dans un candidat |
| `32` et `71` | Heure de départ | `32` : aucune autre heure proposée. `71` : nouvelle heure saisie par l'utilisateur |
| `34`, `43` et `50` | Alertes de l'administrateur | `34` : trajets choisi et conseillé. `43` : classement des candidats. `50` : parcours proche |
| `50` et `64` | Parcours proche désactivé | `50` : alertes. `64` : trajet conseillé |
| `43`, `54` et `59` | Sélection du trajet conseillé | `43` : effet d'une alerte. `54` : résultats reproductibles. `59` : ordre complet du classement |
| `61`, `77` et `CASE-CALC-04` | Arrivée tardive signalée | `77` : écran. `61` : recherche complète acceptée, avec les signalements dans la réponse. `CASE-CALC-04` : heures de passage et signalements dans le moteur |
| `17`, `65` et `79` | Aucun résultat | `17` : calcul pour une suggestion. `65` : écran d'une recherche départ → arrivée. `79` : écran d'une suggestion |
| `59`, `60` et `76` | Trajet conseillé « à risque » | `59` : choix et avertissement dans le résultat. `60` : verdicts affichés. `76` : avertissement affiché |
| `58` et `CASE-CALC-25` | Vigilance majeure | `58` : effet sur le trajet conseillé. `CASE-CALC-25` : calcul du verdict et de l'alerte prioritaire |
| `34`, `46` à `49`, `50`, `74`, `75` et `CASE-ADMIN-04` | Affichage des alertes | `34` et `50` : données des trajets. `46` à `49` : données de la page du sentier. `74` : écran de cette page. `75` : écrans des trajets. `CASE-ADMIN-04` : vérification commune à toute l'application |
| `09` et `CASE-GPX-04` | Ajustement après une validation GPX | `09` : nouveaux résultats. `CASE-GPX-04` : validation annulée |
| `15`, `16`, `66` et `CASE-CALC-06` à `08` | Niveau et VMA | `15`, `16` et `66` : utilisation du niveau dans la suggestion. `CASE-CALC-06` à `08` : calcul du niveau |
| `21` et `CASE-REF-34` | État absent ou périmé | `21` : état du sentier sur un trajet. `CASE-REF-34` : état rattaché au référentiel |

### Désaccords entre documents (à régler avant d'écrire les tests)

Relevés pendant la préparation du sommaire. Les documents cités ci-dessous n'ont pas été modifiés. Les écarts des maquettes sur le niveau souhaité et sur les décisions présentées comme ouvertes ont été corrigés le 01/12/2026 (`P-1`, `P-10`).

| Sujet | Premier document | Second document |
|---|---|---|
| Résultats d'une suggestion | `SPEC-TRAIL-04` : la trace devient le trajet choisi, avec les mêmes règles | Signatures : la réponse de `/api/trail/suggestion` n'est pas précisée ; `SRV-SVC-025`, qui évalue un itinéraire, est appelé par `SRV-SVC-027` et `029`, mais pas par `SRV-SVC-028` |
| Secteur nommé quand l'état d'un sentier manque | `SPEC-TRAIL-05` `AC-4` : le sentier **et** son secteur | `SPEC-METEO-06` : pour l'état d'un sentier, le secteur **est** le sentier. `21` et `68` vérifient le nom du sentier, ainsi que la zone météo quand une prévision manque |
| Source en panne qui n'a jamais envoyé de donnée | `SPEC-TRAIL-05` (cas limite 3) et `SPEC-METEO-06` (cas limite 10) : message d'indisponibilité, sans date | `SPEC-TRAIL-05` (`AC-4`, pour un sentier sans donnée), `SPEC-REF-06` (`AC-4`) et l'`ADR-011` (point 11) : « disponible par défaut ». `P-16` retient « inconnu ». **Risque de résultat contraire dans `CASE-REF-34`** |
| Source en panne avec une dernière donnée à jour | `SPEC-TRAIL-05` (cas limite 3) et `ADR-011` (point 11) : « inconnu » | `ADR-005` (point 5) : donnée encore utilisable. `P-17` garde seulement « fermé » et s'écarte alors de la spec : **à valider par l'équipe et le client**, avec `CASE-REF-34` et les cas `METEO` |
| Départ et arrivée identiques en aller-retour | Décision `P-14` : refusés | `obtenir-itineraire-trail.puml`, sur `origin/main` : refus indiqué seulement en aller simple |
| Contenu d'un refus | `signature-server-controllers.md` : seulement un message | `obtenir-itineraire-trail.puml`, sur `origin/main` : le champ en cause |
| Fraîcheur des états pour `P-17` | Le moteur doit savoir si la source est en panne **et** si la dernière donnée est à jour | `obtenir-itineraire-trail.puml`, sur `origin/main` : seulement « à jour, périmée ou absente », ce qui ne suffit pas pour `P-17` |
| Trace proche d'une suggestion | `SPEC-TRAIL-03` et `SPEC-TRAIL-04` : la plus proche de la plage, au-dessous ou au-dessus (exemple : 32 km pour une demande de 40 à 50 km) | `ADR-007`, point 9 : seulement la plus proche au-dessus du maximum. `17` suit la spec |
| Règle citée pour les contraintes bloquantes | `SPEC-TRAIL-03` : `R-01` | `signature-server-domain.md` (`SRV-DOM-043`) : `R-04`, qui concerne l'adaptation à la météo |
| Dénivelé accepté | `SPEC-TRAIL-04` : facultatif pour une suggestion | `uml/domain/trail-recherche.puml` : toujours présent dans « Recherche trail » |
| Sentier sans donnée d'état jamais reçue | `SPEC-TRAIL-05` : « aucune information d'état — disponible par défaut », différent de « ouvert » et d'« inconnu » | `uml/domain/trail-recherche.puml` : situation absente de « État du sentier au passage » |
| Départ et arrivée identiques | `SPEC-TRAIL-01`, cas limite 2 : le message invite à choisir l'aller-retour | Décision `P-14` : cet aller-retour est ensuite refusé. Le message de la spec est conservé, car elle n'évolue plus ; **formulation à revoir à la recette** |
| Variantes d'un parcours | `SPEC-TRAIL-07` : 3 parcours pilotes, sans variantes | `SPEC-CALC-07`, cas limite 9 : l'explication parle d'une « variante du secteur » non disponible |
| Cas rattachés aux signatures | Spec : `CASE-TRAIL-01` à `60` ; ce sommaire ajoute `61` à `79` | `signature.md`, `signature-web-etat.md` et `signature-web-src.md` : `01..60`. `signature-server-controllers.md` : `01..45` pour la recherche et `46..49` pour la page, sans `50` à `60` |
