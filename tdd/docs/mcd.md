# Modèle conceptuel de données (MCD) — MeteoSport

**Version :** v1 (02/12/2026)
**Statut :** proposé, à relire par l'équipe
**Diagramme :** [`mcd.puml`](mcd.puml) → [`mcd.svg`](mcd.svg)
**Sources :** [`dictionnaire-donnees.md`](dictionnaire-donnees.md),
`tdd/docs/uml/domain/*.puml`, `ADR-002`.

> Le MCD reprend les données **persistées** du dictionnaire, en notation
> Merise 2. Il ne montre ni clé étrangère ni table technique : ces éléments
> relèvent du MLD.

![MCD](mcd.svg)

---

## 1. Conventions

- **Entité** : rectangle bleu, identifiant **souligné**.
- **Association** : cartouche jaune, avec ses attributs portés s'il y en a.
- **Cardinalités** `(min,max)` écrites côté entité. Elles se lisent ainsi :
  « une occurrence de l'entité participe à l'association au minimum *min* fois
  et au maximum *max* fois ».
- **Spécialisation** (flèche creuse) : héritage Merise 2. Les sous-types
  héritent de l'identifiant et des attributs du sur-type.
- **Identification relative** : cardinalité `(1,1)` entre parenthèses.
  L'entité est identifiée par son identifiant propre **et** par l'entité
  reliée.

---

## 2. Entités (26)

| Entité | Identifiant | Attributs | Domaine |
|---|---|---|---|
| COMPTE | id_compte | email, mot_de_passe_empreinte, attestation_15_ans, inscrit_le, cgu_version, cgu_acceptees_le, echecs_connexion, bloque_jusqu_a | Comptes |
| ROLE | code_role | libelle_role | Comptes |
| SPORT | code_sport | libelle_sport | Comptes |
| CONSENTEMENT | id_consentement | recueilli_le, retire_le | Comptes |
| PROFIL_FORME | id_profil | age, poids, taille, vma, modifie_le | Comptes |
| JETON_REINITIALISATION | id_jeton | empreinte, expire_le | Comptes |
| ACTIVITE | id_activite | nom, maj_le | Référentiels |
| SENTIER *(sous-type d'ACTIVITE)* | id_activite | cotation, trace, longueur, denivele_positif, denivele_negatif | Référentiels |
| SPOT_PECHE *(sous-type d'ACTIVITE)* | id_activite | position, commune | Référentiels |
| POINT_JONCTION | id_jonction | position | Référentiels |
| POINT_EAU | id_point_eau | position, nom, source_maj_le | Référentiels |
| PARCOURS_PILOTE | id_parcours | nom | Référentiels |
| CRITERE_SECURITE | id_critere | sensibilite, condition, valide_recette | Référentiels |
| ALIAS_SOURCE | alias + SOURCE *(identification relative par ATTRIBUER)* | — | Référentiels |
| FORCAGE_ETAT | id_forcage | etat_force, pose_le, expire_le, retire_le, motif | Administration |
| ALERTE | id_alerte | debut, expire_le, retire_le, contenu | Administration |
| SOURCE | code_source | producteur, donnees_fournies, frequence_maj, quotas, conditions_utilisation, justification_fiabilite | Météo |
| ZONE_METEO | id_zone | nom, type_zone, emprise, altitude_min, altitude_max | Météo |
| DONNEE_DATEE | id_donnee | maj_le | Météo |
| PREVISION_HORAIRE *(sous-type)* | id_donnee | creneau, type_donnee, valeur | Météo |
| RELEVE_PLUIE *(sous-type)* | id_donnee | creneau, hauteur | Météo |
| VIGILANCE *(sous-type)* | id_donnee | niveau, debut, fin | Météo |
| DONNEE_MARINE *(sous-type)* | id_donnee | creneau, houle, vent, hauteur_maree | Météo |
| ETAT_SENTIER_RECU *(sous-type)* | id_donnee | etat | Météo |
| PARAMETRE | cle | domaine, valeur, unite, borne_min, borne_max, libelle | Paramétrage |
| MODIFICATION_PARAMETRE | id_modification | ancienne_valeur, nouvelle_valeur, motif, modifie_le | Paramétrage |

*(26 entités, dont les deux sous-types d'ACTIVITE et les cinq sous-types de
DONNEE_DATEE.)*

---

## 3. Associations (24)

| Association | Entité A | Card. A | Entité B | Card. B | Attribut porté | Lecture | Source |
|---|---|:---:|---|:---:|---|---|---|
| AVOIR | COMPTE | 1,n | ROLE | 0,n | | Un compte a au moins un rôle | `comptes-profil.puml` (rôles `[1..*]`), `REQ-106` |
| CLASSER | COMPTE | 2,2 | SPORT | 0,n | rang | Un compte classe toujours les deux sports | `REQ-017`, `SPEC-AUTH-01` AC-8, `SPEC-AUTH-07` |
| CONSENTIR | COMPTE | 0,n | CONSENTEMENT | 1,1 | | Un compte donne zéro ou plusieurs consentements (historique) | `R-13`, `SPEC-AUTH-05` |
| RENSEIGNER | COMPTE | 0,1 | PROFIL_FORME | 1,1 | | Un compte a au plus un profil de forme | `R-13`, `R-17` |
| DEMANDER | COMPTE | 0,1 | JETON_REINITIALISATION | 1,1 | | Un compte a au plus un jeton en cours : une nouvelle demande remplace l'ancien jeton et son utilisation le supprime | `SPEC-AUTH-03` (AC-3, AC-4), `ADR-004` |
| RELIER | POINT_JONCTION | 2,n | SENTIER | 0,n | | Une jonction relie au moins deux sentiers | `referentiels-admin.puml` |
| JALONNER | POINT_EAU | 1,n | SENTIER | 0,n | | Un point d'eau est situé sur au moins un sentier | `SPEC-REF-03` |
| COMPOSER | PARCOURS_PILOTE | 1,n | SENTIER | 0,n | ordre | Un parcours pilote est une suite ordonnée de sentiers | `REQ-023`, `SPEC-REF-05` AC-1 |
| PROTÉGER | CRITERE_SECURITE | 1,1 | SENTIER | 0,n | | Un critère appartient à un seul sentier | `R-06`, `SPEC-REF-05` |
| SURVEILLER | CRITERE_SECURITE | 0,1 | ZONE_METEO | 0,n | | Un critère peut porter sur une zone dédiée | Hypothèse d'équipe, `ADR-002` |
| DÉSIGNER | ALIAS_SOURCE | 1,1 | ACTIVITE | 0,n | | Un alias désigne un seul sentier ou spot | `SPEC-REF-04` AC-9 |
| ATTRIBUER | ALIAS_SOURCE | (1,1) | SOURCE | 0,n | | Un alias est donné par une seule source, qui participe à son identification | `SPEC-REF-04` AC-9 |
| FORCER | FORCAGE_ETAT | 1,1 | SENTIER | 0,n | | Un forçage porte sur un seul sentier | `R-08`, `REQ-021` |
| POSER | FORCAGE_ETAT | 0,1 | COMPTE | 0,n | | Un forçage a un auteur, sauf si son compte a été supprimé | `R-08`, `REQ-021`, `ADR-002` |
| RATTACHER | ALERTE | 1,n | ACTIVITE | 0,n | | Une alerte concerne au moins une activité | `R-11`, `REQ-022` |
| ARROSER | SPOT_PECHE | 0,1 | ZONE_METEO | 0,n | | Un spot a au plus un secteur de pluie | `R-10`, `SPEC-REF-02` cas 3 et AC-4 |
| FOURNIR | DONNEE_DATEE | 1,1 | SOURCE | 0,n | | Une donnée datée vient toujours d'une source | `REQ-113`, `meteo.puml` |
| PRÉVOIR | PREVISION_HORAIRE | 1,1 | ZONE_METEO | 0,n | | Une prévision porte sur une seule zone | `R-03`, `meteo.puml`, `ADR-002` |
| MESURER | RELEVE_PLUIE | 1,1 | ZONE_METEO | 0,n | | Un relevé de pluie porte sur une seule zone | `R-10`, `SPEC-METEO-05` |
| EXPOSER | VIGILANCE | 1,1 | ZONE_METEO | 0,n | | Une vigilance porte sur une seule zone ou commune *(hypothèse, voir § 7)* | `R-19`, `meteo.puml` |
| DÉCRIRE | DONNEE_MARINE | 1,1 | SPOT_PECHE | 0,n | | Une donnée marine porte sur un seul spot | `SPEC-REF-06` AC-5 |
| SIGNALER | ETAT_SENTIER_RECU | 1,1 | SENTIER | 0,n | | Un état reçu porte sur un seul sentier | `SPEC-REF-06` |
| HISTORISER | MODIFICATION_PARAMETRE | 1,1 | PARAMETRE | 0,n | | Une modification porte sur un seul paramètre | `ADR-003` |
| EFFECTUER | MODIFICATION_PARAMETRE | 0,1 | COMPTE | 0,n | | Une modification a un auteur, sauf si son compte a été supprimé | `ADR-003`, `ADR-002` |

---

## 4. Spécialisations

| Sur-type | Sous-types | Contrainte | Source |
|---|---|---|---|
| ACTIVITE | SENTIER, SPOT_PECHE | **XT** (exclusion + totalité) : une activité est soit un sentier, soit un spot | `R-11` |
| DONNEE_DATEE | PREVISION_HORAIRE, RELEVE_PLUIE, VIGILANCE, DONNEE_MARINE, ETAT_SENTIER_RECU | **XT** | `meteo.puml`, `REQ-104` |

Le sur-type ACTIVITE permet de rattacher une alerte ou un alias à un sentier
**ou** à un spot avec une seule association. Le sur-type DONNEE_DATEE porte la
date de mise à jour, affichée partout (`REQ-104`), et le lien vers la source.

---

## 5. Règles de gestion que le diagramme ne montre pas

| N° | Règle | Source |
|---|---|---|
| RG-01 | Un PROFIL_FORME n'existe que si le compte a un CONSENTEMENT en cours (`retire_le` vide). Le retrait du consentement efface le profil. | `R-13` |
| RG-02 | Un compte a au plus un CONSENTEMENT en cours à la fois. | `SPEC-AUTH-05` |
| RG-03 | CLASSER : le rang (1 ou 2) est unique pour un même compte. | `REQ-017`, `SPEC-AUTH-07` |
| RG-04 | `email` est unique. | `SPEC-AUTH-01` |
| RG-05 | COMPOSER : `ordre` est unique dans un même parcours. Le panel compte exactement 3 parcours. | `REQ-023` |
| RG-06 | PROTÉGER : seuls les sentiers d'un parcours pilote portent des critères de sécurité. | `R-06`, `REQ-023` |
| RG-07 | Deux ZONE_METEO ne se chevauchent pas (emprise **et** plage d'altitude). | `SPEC-METEO-02` AC-3 |
| RG-08 | PREVISION_HORAIRE : un seul exemplaire par `(zone, creneau, type_donnee)` ; une réception plus récente remplace l'ancienne. Même règle pour RELEVE_PLUIE par `(zone, creneau)` et DONNEE_MARINE par `(spot, creneau)`. | `ADR-002` ; `SPEC-METEO-05` AC-5 pour l'historique des pluies |
| RG-09 | ETAT_SENTIER_RECU : on garde le plus récent par sentier et par source ; entre sources, « fermé » l'emporte. Faute de source, l'état est saisi par un FORCAGE_ETAT, jamais par un état reçu. | `SPEC-REF-06`, `SPEC-ADMIN-02` AC-4 |
| RG-10 | Un forçage ou une alerte est en cours si `retire_le` est vide et si `expire_le` est vide ou dans le futur ; pour une alerte, il faut en plus `debut ≤ maintenant`. | `ADR-002`, `dictionnaire-donnees.md` |
| RG-11 | La suppression d'un COMPTE supprime ses consentements, son profil, son classement, ses rôles et ses jetons. Ses forçages et ses modifications de paramètres restent, sans auteur. | `SPEC-AUTH-10`, `ADR-002` |
| RG-12 | Les liens vers ZONE_METEO (SURVEILLER, ARROSER, PRÉVOIR, MESURER, EXPOSER) peuvent viser une zone retirée du paramétrage. Le démarrage n'est pas bloqué et la référence est signalée. Au MLD, ces liens ne seront donc **pas** des clés étrangères. | `SPEC-METEO-02` AC-5 (spot et critère) ; `ADR-002` (séries par zone) |
| RG-13 | RELEVE_PLUIE n'est jamais affiché ; il est purgé au-delà de la durée de conservation paramétrée. | `R-10`, `SPEC-METEO-05` |
| RG-14 | Le COMPTE relié par POSER ou par EFFECTUER a le rôle `administrateur`. | `REQ-021`, `REQ-106` |
| RG-15 | ALIAS_SOURCE : pour une source donnée, un alias ne désigne qu'un seul élément (garanti par l'identification relative). Un doublon est refusé à l'import. | `SPEC-REF-04` AC-9, cas 12 |

---

## 6. Choix de modélisation

- **ROLE et SPORT deviennent des entités.** Dans le dictionnaire, ce sont des
  listes de valeurs. Les rôles d'un compte sont multiples, et le rang se porte
  sur l'association CLASSER : un attribut multivalué n'est pas admis en Merise.
- **SOURCE est une entité.** Dans le dictionnaire, c'est un catalogue
  documentaire. Ici, elle relie les alias et les données datées.
- **ETAT_SENTIER_RECU porte sur un seul sentier** (1,1), comme dans
  `ADR-002` (« dernier état reçu pour chaque sentier »). Le diagramme
  `meteo.puml` autorise qu'une information concerne plusieurs sentiers
  (`1..*`) : on la découpe en un état par sentier à la réception.
- **CONSENTIR est 0,n**, alors que `comptes-profil.puml` donne `0..1` : la
  spec impose de garder l'historique des dates d'octroi et de retrait
  (`SPEC-AUTH-05` cas 7), et elle prime sur l'UML.
- **Attributs calculés stockés** : `longueur`, `denivele_positif` et
  `denivele_negatif` de SENTIER se déduisent de `trace`. Ils sont calculés une
  seule fois à l'import, en projection `EPSG:2975`, au lieu d'être recalculés à
  chaque recherche (`ADR-002`). De même, `bloque_jusqu_a` (COMPTE) et
  `expire_le` (JETON_REINITIALISATION) figent un instant au moment de
  l'événement : les recalculer après un changement de paramètre donnerait un
  autre résultat.
- **ALIAS_SOURCE est identifiée relativement à SOURCE** : sa clé naturelle est
  le couple (source, alias) ; un identifiant artificiel serait inutile.
- **Liens calculés non représentés** : la zone d'un spot selon sa position
  (`/zone de sa position` dans `meteo.puml`) et le découpage des sentiers par
  zone sont recalculés au démarrage (`ADR-002`, `ADR-007`). Ils ne sont pas
  stockés, donc absents du MCD.
- **Pas de MCD pour les données calculées** (trajet, verdict, évaluation d'un
  spot, comparaison…) : elles ne sont pas stockées (dictionnaire, § 4).

### Données du dictionnaire non reprises

| Donnée | Raison |
|---|---|
| Session (`connect-pg-simple`) | Table technique gérée par la bibliothèque, sans lien avec le compte (`ADR-004`) |
| Compteur d'appels par source | Donnée technique d'exploitation (`ADR-005`) |
| Information sans correspondance | Journal technique pour l'équipe (`SPEC-REF-06` AC-2) |
| Grilles de règles | Règles fixes (`R-05`, `REQ-107`) ; le dictionnaire les place hors base, versionnées dans le dépôt |

---

## 7. Points ouverts

| Point | Effet sur le MCD |
|---|---|
| `ZO-26` — conservation après suppression d'un compte | Une entité de preuve du consentement, détachée du compte, pourrait remplacer la suppression de l'historique (RG-11) |
| `ADR-003` décrit l'option C alors que l'équipe a choisi l'option B | PARAMETRE et MODIFICATION_PARAMETRE suivent le texte d'`ADR-003` ; MODIFICATION_PARAMETRE et EFFECTUER disparaîtraient avec l'option B |
| Granularité des vigilances (commune, zone côtière, île entière) non définie (`SPEC-METEO-06`) | EXPOSER garde 1,1 par hypothèse ; si une vigilance couvre plusieurs zones, EXPOSER passe à 1,n côté VIGILANCE |
| Structure de `condition` dans CRITERE_SECURITE | Attribut composé, à détailler quand les critères seront validés à la recette |
| Identifiants | Les codes `id_*` sont conceptuels ; leur type (UUID) se décide au MLD |
