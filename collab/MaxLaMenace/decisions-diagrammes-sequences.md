# Décisions à prendre en équipe — diagrammes de séquence

*01/12/2026 · Maxime*

Dix décisions sont à trancher en équipe avant de figer les 5 diagrammes de séquence de
`tdd/docs/uml/sequences/`. Elles viennent de leur rédaction et de leur relecture après le
pull du 01/12/2026. Chaque ligne donne une proposition pour gagner du temps en réunion.

Les « pistes » sont des propositions de ma part, absentes des specs : elles servent de point
de départ à la discussion.

## Décisions issues des diagrammes de séquence

| # | Diagramme | Question | Options | Proposition | Statut |
|---|---|---|---|---|---|
| 1 | Itinéraire trail | Où contrôler la fraîcheur des données (âge maximal par type) ? | Dans le service, à la lecture du cache · dans les moteurs de calcul | Dans le service, comme le dit ADR-005 point 3 : les moteurs reçoivent des données déjà marquées à jour, périmées ou absentes | À discuter |
| 2 | Itinéraire trail | Qui calcule l'état d'un sentier à son heure de passage ? | Moteurs de calcul (fonction pure) · service | Moteurs de calcul : testable en unitaire, sans base (ADR-008, ADR-011) | À discuter |
| 3 | Comparateur | Comment appliquer un verdict à un sentier quand aucun itinéraire n'est construit (heures de passage, secteur R-19) ? Point ouvert de SPEC-COMP-02 | Itinéraire type par sentier pilote · évaluation sur le créneau sans heure de passage · autre | Piste : un itinéraire type par sentier pilote, heures de passage calculées depuis le début du créneau | À discuter |
| 4 | Comparateur | Quand la pêche est-elle « défavorable » ? SPEC-COMP-02 n'a pas de grille pêche | Seuil sur le meilleur score · aucun spot proche favorable · autre | Piste : défavorable si aucun spot proche n'a un statut favorable | À discuter |
| 5 | Recherche pêche | Que faire si le créneau ou le point de départ manque ? SPEC-PECHE-01 ne le dit pas | Refus avec le champ en cause · blocage dans l'interface seulement | Refus `400` avec le champ en cause, comme pour le trail et le comparateur | À discuter |
| 6 | Recherche pêche | Que faire d'un point de départ hors de La Réunion ? Non traité par SPEC-PECHE-01 | Rejet « hors périmètre » · aucun contrôle | Même rejet que le comparateur (contrainte 4) | À discuter |
| 7 | Réinitialisation | Les sessions déjà ouvertes restent-elles actives après une réinitialisation ? Hypothèse d'équipe, réversible selon ADR-004 | Les garder · fermer toutes les sessions sauf la courante | Les garder pour la démo et poser la question au client à la recette | À discuter |
| 8 | Réinitialisation | Valider P-11 : l'adresse est mise en minuscules avant d'être enregistrée ou comparée | Valider · rejeter | Valider, puis ajouter l'étape au diagramme | À discuter |
| 9 | Réinitialisation | Valider P-17 : un compte bloqué répond plus vite, ce qui révèle qu'il existe et qu'il est bloqué | Accepter le risque · calculer quand même un hachage | Accepter le risque comme ADR-004, et corriger la note du diagramme qui dit que rien ne se voit | À discuter |
| 10 | Tous | Comment rendre les SVG ? Le script envoie le contenu à plantuml.com ou kroki.io, et le README des UML dit de ne pas commiter les SVG alors que d'autres le sont | Service public · PlantUML local (Java) ; SVG commités ou non | Fixer une règle commune ; le service public reste acceptable, les diagrammes ne contiennent aucune donnée personnelle | À discuter |

## Désaccords entre documents à régler

Le sommaire des cas AUTH (`tdd/tests/cases/comptes-profil/sommaire.md`) relève dix désaccords
à régler avant d'écrire les tests. Quatre touchent les diagrammes UML : le code de connexion
refusée (diagramme de réinitialisation) et les trois lignes sur `comptes-profil.puml`.

| Sujet | Premier document | Second document | Touche l'UML | Statut |
|---|---|---|---|---|
| Code d'une connexion refusée | ADR-004 : `401` | `signature-server-controllers.md` : `403` | Oui, `reinitialiser-mot-de-passe.puml` (utilise `401`) | À discuter |
| Nom du rôle | ADR-004 et signatures : `utilisateur` | `uml/domain/comptes-profil.puml` : `pratiquant` | Oui, diagramme de classes | À discuter |
| Historique du consentement | SPEC-AUTH-05 et ADR-002 : toutes les dates d'accord et de retrait | `uml/domain/comptes-profil.puml` : un seul accord et un seul retrait par compte | Oui, diagramme de classes | À discuter |
| Plages acceptées du profil | `signature-shared.md` : schémas partagés | `uml/domain/comptes-profil.puml` : paramètres métier | Oui, diagramme de classes | À discuter |
| Route de l'état de session | ADR-004, ADR-006 et ADR-011 : `/api/auth/session` | Signatures : `/api/session` | Non | À discuter |
| Sonde de disponibilité | ADR-006 et ADR-011 : `/api/sante` | Signatures : route absente | Non | À discuter |
| Route de suppression du compte | ADR-004 : `DELETE /api/moi/compte` | Signatures : `POST /api/moi/suppression` | Non | À discuter |
| Dossier des cas | ADR-011 point 3 : `auth/` | Convention du 30/11/2026 : `comptes-profil/` | Non | À discuter |
| Nombre de cas AUTH | Sommaire : `CASE-AUTH-01` à `80` | `signature.md` : `CASE-AUTH-01..62` | Non | À discuter |
| Effacement en base et fermeture des sessions | Sommaire : `CASE-AUTH-12`, `45` et `48` | `CASE-ARCH-22` renvoie à `CASE-AUTH-52` et `54`, qui ne vérifient que le navigateur | Non | À discuter |

Le même sommaire liste aussi 15 décisions du 01/12/2026 (`P-6` à `P-22`) qui restent à
valider par l'équipe. Seules `P-11` et `P-17` touchent les diagrammes de séquence : ce sont
les lignes 8 et 9 du premier tableau.
