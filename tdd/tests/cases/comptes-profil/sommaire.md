# Sommaire des cas de test — Comptes, profil et RGPD

**Domaine :** `AUTH`
**Spécifications couvertes :**
- [`SPEC-AUTH-01`](../../../specs/comptes-profil.md#spec-auth-01--inscription) — Inscription (`REQ-015`, `REQ-017`, `REQ-018`, `REQ-020`, `R-13`, `R-14`, `R-16`, contrainte 9) : 16 cas, `01` à `08`, `49` à `51`, `63`, `71` à `73` et `77`
- [`SPEC-AUTH-02`](../../../specs/comptes-profil.md#spec-auth-02--connexion-déconnexion-et-accès-authentifié) — Connexion, déconnexion et accès authentifié (`REQ-015`, `R-16`) : 9 cas, `09` à `14`, `52`, `74` et `81`
- [`SPEC-AUTH-03`](../../../specs/comptes-profil.md#spec-auth-03--réinitialisation-du-mot-de-passe) — Réinitialisation du mot de passe (`REQ-015`, `REQ-114`) : 7 cas, `15` à `19`, `64` et `70`
- [`SPEC-AUTH-04`](../../../specs/comptes-profil.md#spec-auth-04--sécurité-des-identifiants) — Sécurité des identifiants (`REQ-114`) : 9 cas, `20` à `26`, `53` et `78`
- [`SPEC-AUTH-05`](../../../specs/comptes-profil.md#spec-auth-05--consentement-et-politique-de-confidentialité) — Consentement et politique de confidentialité (`REQ-018`, `REQ-019`, `R-13`, `R-17`, contrainte 9) : 8 cas, `27` à `32`, `65` et `75`
- [`SPEC-AUTH-06`](../../../specs/comptes-profil.md#spec-auth-06--profil-facultatif-et-valeurs-par-défaut) — Profil facultatif et valeurs par défaut (`REQ-016`, `R-17`) : 6 cas, `33` à `36`, `66` et `80`
- [`SPEC-AUTH-07`](../../../specs/comptes-profil.md#spec-auth-07--classement-des-sports-favoris) — Classement des sports favoris (`REQ-017`) : 2 cas, `37` et `38`
- [`SPEC-AUTH-08`](../../../specs/comptes-profil.md#spec-auth-08--cloisonnement-des-données) — Cloisonnement des données (`REQ-105`, `REQ-023`) : 2 cas, `39` et `40`
- [`SPEC-AUTH-09`](../../../specs/comptes-profil.md#spec-auth-09--export-des-données-personnelles) — Export des données personnelles (`REQ-019`, `REQ-105`, `R-13`, contrainte 9) : 4 cas, `41` à `44`
- [`SPEC-AUTH-10`](../../../specs/comptes-profil.md#spec-auth-10--suppression-du-compte) — Suppression du compte (`REQ-019`, `REQ-105`, contrainte 9) : 10 cas, `45` à `48`, `54`, `60`, `62`, `67`, `76` et `79`
- [`SPEC-AUTH-11`](../../../specs/comptes-profil.md#spec-auth-11--changement-du-mot-de-passe-depuis-le-profil) — Changement du mot de passe depuis le profil (extension d'équipe hors CDC ; appui `REQ-114`) : 8 cas, `55` à `59`, `61`, `68` et `69`

**Total :** 62 critères d'acceptation et 81 cas. Les cas `01` à `62` couvrent chacun un critère, avec la numérotation de la spec. Les cas `63` à `81` ont été ajoutés sans modifier la spec, qui n'évolue plus depuis le 01/12/2026. Chacun s'appuie sur un critère, un scénario, un cas limite ou une décision, indiqué dans le tableau. Les 81 fiches sont rédigées et à relire par l'équipe : 62 tests d'intégration, 15 de composant et 4 de bout en bout (`48`, `52`, `54` et `70`).

---

## Cas de test

« Équipe » signale un comportement que la spec présente comme une décision ou un choix de l'équipe, hors lettre du CDC. Les exigences citées à côté sont alors des appuis. « `P-n` » signale une décision du 01/12/2026, expliquée plus bas.

| numéro | testfile | description rapide | clause / exigence spec liée |
|---|---|---|---|
| 01 | CASE-AUTH-01.md | Inscription complète : compte créé et utilisateur connecté | `SPEC-AUTH-01`, `AC-1`, `REQ-015` |
| 02 | CASE-AUTH-02.md | CGU non acceptées : aucun compte créé | `SPEC-AUTH-01`, `AC-2`, `REQ-020`, `R-14` |
| 03 | CASE-AUTH-03.md | Attestation 15 ans ou plus non cochée : inscription refusée, aucun compte créé | `SPEC-AUTH-01`, `AC-3`, `REQ-015` |
| 04 | CASE-AUTH-04.md | Identifiant déjà utilisé : inscription refusée | `SPEC-AUTH-01`, `AC-4`, `REQ-015` |
| 05 | CASE-AUTH-05.md | Consentement refusé : compte créé, aucune donnée de forme enregistrée | `SPEC-AUTH-01`, `AC-5`, `REQ-018`, `R-13` |
| 06 | CASE-AUTH-06.md | Date d'inscription, date d'acceptation des CGU, attestation d'âge et choix de consentement enregistrés | `SPEC-AUTH-01`, `AC-6`, `REQ-015`, `REQ-018`, `REQ-020` ; équipe pour les deux dates |
| 07 | CASE-AUTH-07.md | Les CGU présentées contiennent l'avertissement et la clause de non-responsabilité | `SPEC-AUTH-01`, `AC-7`, `REQ-020`, `R-14` |
| 08 | CASE-AUTH-08.md | Sports favoris non classés : aucun compte créé | `SPEC-AUTH-01`, `AC-8`, `REQ-017` |
| 09 | CASE-AUTH-09.md | Identifiants corrects : accès à l'application | `SPEC-AUTH-02`, `AC-1`, `REQ-015` |
| 10 | CASE-AUTH-10.md | Même message neutre pour un identifiant inconnu, un mot de passe erroné et un compte bloqué | `SPEC-AUTH-02`, `AC-2`, `REQ-015`, `REQ-114` |
| 11 | CASE-AUTH-11.md | Aucune page fonctionnelle accessible sans session | `SPEC-AUTH-02`, `AC-3`, `R-16` |
| 12 | CASE-AUTH-12.md | Pages internes inaccessibles après déconnexion | `SPEC-AUTH-02`, `AC-4`, `REQ-015`, `R-16` |
| 13 | CASE-AUTH-13.md | Profil et classement modifiés sur un appareil, retrouvés sur un autre | `SPEC-AUTH-02`, `AC-5`, `REQ-015` |
| 14 | CASE-AUTH-14.md | Session expirée : retour à la connexion, aucune donnée d'un autre compte affichée | `SPEC-AUTH-02`, `AC-6`, `R-16` |
| 15 | CASE-AUTH-15.md | Après réinitialisation, seul le nouveau mot de passe est accepté | `SPEC-AUTH-03`, `AC-1`, `REQ-015` |
| 16 | CASE-AUTH-16.md | Demande de réinitialisation : même réponse pour une adresse connue ou inconnue | `SPEC-AUTH-03`, `AC-2`, `REQ-114` ; équipe |
| 17 | CASE-AUTH-17.md | Lien de réinitialisation expiré ou déjà utilisé : refusé | `SPEC-AUTH-03`, `AC-3`, `REQ-114` ; équipe |
| 18 | CASE-AUTH-18.md | Plusieurs demandes : seul le dernier lien émis est valable | `SPEC-AUTH-03`, `AC-4`, `REQ-114` ; équipe |
| 19 | CASE-AUTH-19.md | Une réinitialisation réussie lève le blocage du compte | `SPEC-AUTH-03`, `AC-5`, `REQ-114` ; équipe |
| 20 | CASE-AUTH-20.md | Mots de passe conservés sous forme non réversible | `SPEC-AUTH-04`, `AC-1`, `REQ-114` |
| 21 | CASE-AUTH-21.md | Blocage au seuil, levée après la durée fixée ou par réinitialisation, compteur remis à zéro dans les deux cas | `SPEC-AUTH-04`, `AC-2`, `REQ-114` |
| 22 | CASE-AUTH-22.md | Connexion ou changement de mot de passe réussi avant blocage : compteur remis à zéro | `SPEC-AUTH-04`, `AC-3`, `REQ-114` ; équipe pour le changement |
| 23 | CASE-AUTH-23.md | Seuil ou durée modifiés dans le paramétrage : nouveau comportement sans modifier l'application | `SPEC-AUTH-04`, `AC-4`, `REQ-114` ; équipe (hors `REQ-115`) |
| 24 | CASE-AUTH-24.md | Mot de passe de moins de 8 caractères : refusé | `SPEC-AUTH-04`, `AC-5`, `REQ-114` ; équipe |
| 25 | CASE-AUTH-25.md | Mot de passe absent de tout affichage, export et journal | `SPEC-AUTH-04`, `AC-6`, `REQ-114` |
| 26 | CASE-AUTH-26.md | Message neutre unique pour tout refus de connexion, sans révéler ni l'identifiant ni le blocage | `SPEC-AUTH-04`, `AC-7`, `REQ-114` ; équipe |
| 27 | CASE-AUTH-27.md | Consentement jamais pré-coché, date enregistrée | `SPEC-AUTH-05`, `AC-1`, `REQ-018`, `R-13` ; équipe pour la date |
| 28 | CASE-AUTH-28.md | Sans consentement, aucune donnée de forme enregistrable | `SPEC-AUTH-05`, `AC-2`, `REQ-018`, `R-13` |
| 29 | CASE-AUTH-29.md | Retrait du consentement : 4 données effacées, valeurs par défaut rétablies et signalées | `SPEC-AUTH-05`, `AC-3`, `REQ-019`, `R-13`, `R-17` |
| 30 | CASE-AUTH-30.md | Retrait du consentement : compte, attestation d'âge et classement conservés, date du retrait enregistrée | `SPEC-AUTH-05`, `AC-4`, `REQ-019`, `R-13` ; équipe pour la date |
| 31 | CASE-AUTH-31.md | Politique de confidentialité consultable à l'inscription, sans perte de saisie, et depuis le compte | `SPEC-AUTH-05`, `AC-5`, `REQ-018` ; équipe pour la saisie conservée |
| 32 | CASE-AUTH-32.md | Consentement donné depuis le profil : champs saisissables, date enregistrée | `SPEC-AUTH-05`, `AC-6`, `REQ-018`, `R-13` ; équipe |
| 33 | CASE-AUTH-33.md | Âge, poids, taille et VMA : saisie, modification et effacement de chaque donnée | `SPEC-AUTH-06`, `AC-1`, `REQ-016` ; `R-17` |
| 34 | CASE-AUTH-34.md | Valeur hors plage refusée avec un message, bornes incluses acceptées | `SPEC-AUTH-06`, `AC-2`, `REQ-016` |
| 35 | CASE-AUTH-35.md | Donnée absente : valeur par défaut appliquée et utilisateur averti | `SPEC-AUTH-06`, `AC-3`, `R-17` |
| 36 | CASE-AUTH-36.md | Le profil indique si chaque valeur est saisie ou par défaut | `SPEC-AUTH-06`, `AC-4`, `R-17` |
| 37 | CASE-AUTH-37.md | Classement enregistré à l'inscription, modifiable dans le profil | `SPEC-AUTH-07`, `AC-1`, `REQ-017` |
| 38 | CASE-AUTH-38.md | Même rang pour les deux sports : refusé | `SPEC-AUTH-07`, `AC-2`, `REQ-017` |
| 39 | CASE-AUTH-39.md | Accès croisé entre deux comptes refusé pour consulter, modifier, exporter et supprimer | `SPEC-AUTH-08`, `AC-1`, `REQ-105` |
| 40 | CASE-AUTH-40.md | Un administrateur n'accède à aucune donnée personnelle des utilisateurs | `SPEC-AUTH-08`, `AC-2`, `REQ-105`, `REQ-023` |
| 41 | CASE-AUTH-41.md | Export au format retenu : toutes les données du compte, aucune d'un autre | `SPEC-AUTH-09`, `AC-1`, `REQ-019`, `REQ-105` |
| 42 | CASE-AUTH-42.md | L'export ne contient jamais le mot de passe | `SPEC-AUTH-09`, `AC-2`, `REQ-019`, `REQ-114` |
| 43 | CASE-AUTH-43.md | Export : données non renseignées indiquées comme telles, sans valeur par défaut | `SPEC-AUTH-09`, `AC-3`, `REQ-019` |
| 44 | CASE-AUTH-44.md | Export après retrait : dates d'octroi et de retrait présentes, aucune donnée de forme | `SPEC-AUTH-09`, `AC-4`, `REQ-019`, `R-13` ; équipe pour les dates |
| 45 | CASE-AUTH-45.md | Suppression confirmée : aucune donnée personnelle du compte ne subsiste | `SPEC-AUTH-10`, `AC-1`, `REQ-019` |
| 46 | CASE-AUTH-46.md | Compte supprimé : anciens identifiants refusés | `SPEC-AUTH-10`, `AC-2`, `REQ-019` |
| 47 | CASE-AUTH-47.md | Sans confirmation valide, rien n'est supprimé | `SPEC-AUTH-10`, `AC-3`, `REQ-019` ; équipe pour la ressaisie du mot de passe |
| 48 | CASE-AUTH-48.md | Compte supprimé : sessions des autres appareils fermées dès leur prochaine action | `SPEC-AUTH-10`, `AC-4`, `REQ-019` |
| 49 | CASE-AUTH-49.md | CGU consultables pendant l'inscription, avant acceptation, sans perte de saisie | `SPEC-AUTH-01`, `AC-9`, `REQ-020` ; équipe pour la saisie conservée |
| 50 | CASE-AUTH-50.md | Aucune fonction ne permet de modifier l'identifiant | `SPEC-AUTH-01`, `AC-10` ; équipe |
| 51 | CASE-AUTH-51.md | CGU en vigueur consultables depuis le compte | `SPEC-AUTH-01`, `AC-11` ; équipe |
| 52 | CASE-AUTH-52.md | Déconnexion : plus aucune donnée personnelle dans le navigateur | `SPEC-AUTH-02`, `AC-7`, `REQ-015` ; équipe |
| 53 | CASE-AUTH-53.md | Le blocage refuse les nouvelles connexions sans fermer les sessions ouvertes | `SPEC-AUTH-04`, `AC-8`, `REQ-114` ; équipe |
| 54 | CASE-AUTH-54.md | Compte supprimé : plus aucune donnée personnelle dans le navigateur, sur cet appareil puis sur les autres dès leur prochaine action | `SPEC-AUTH-10`, `AC-5`, `REQ-019` ; équipe |
| 55 | CASE-AUTH-55.md | Changement de mot de passe réussi : seul le nouveau est accepté | `SPEC-AUTH-11`, `AC-1`, `REQ-114` ; équipe |
| 56 | CASE-AUTH-56.md | Mot de passe actuel incorrect : mot de passe inchangé | `SPEC-AUTH-11`, `AC-2`, `REQ-114` ; équipe |
| 57 | CASE-AUTH-57.md | Changement vers un mot de passe non conforme : refusé | `SPEC-AUTH-11`, `AC-3`, `REQ-114` ; équipe |
| 58 | CASE-AUTH-58.md | Lien de réinitialisation émis avant le changement : refusé | `SPEC-AUTH-11`, `AC-4`, `REQ-114` ; équipe |
| 59 | CASE-AUTH-59.md | Changement : chaque mot de passe actuel erroné compte comme un échec de connexion | `SPEC-AUTH-11`, `AC-5`, `REQ-114` ; équipe |
| 60 | CASE-AUTH-60.md | Suppression du compte refusée pendant un blocage, même avec le bon mot de passe, avec le message neutre d'action sensible | `SPEC-AUTH-10`, `AC-6`, `REQ-114` ; équipe |
| 61 | CASE-AUTH-61.md | Changement de mot de passe refusé pendant un blocage, même avec le bon mot de passe, avec le message neutre d'action sensible | `SPEC-AUTH-11`, `AC-6`, `REQ-114` ; équipe |
| 62 | CASE-AUTH-62.md | Suppression : chaque mot de passe de confirmation erroné compte comme un échec de connexion | `SPEC-AUTH-10`, `AC-7`, `REQ-114` ; équipe |
| 63 | CASE-AUTH-63.md | Inscription abandonnée : aucun compte créé, aucune donnée conservée | `SPEC-AUTH-01`, cas limite 3, `REQ-015` |
| 64 | CASE-AUTH-64.md | Nouveau mot de passe refusé à la réinitialisation : le lien reste valable jusqu'à son expiration | `SPEC-AUTH-03`, cas limite 4, `REQ-015`, `REQ-114` ; équipe |
| 65 | CASE-AUTH-65.md | Données effacées par l'utilisateur : consentement actif, champs saisissables et attestation d'âge inchangée | `SPEC-AUTH-05`, cas limites 6 et 8, `REQ-018`, `R-13` |
| 66 | CASE-AUTH-66.md | Valeur non numérique refusée ; décimale acceptée pour le poids, la taille et la VMA, refusée pour l'âge | `SPEC-AUTH-06`, cas limites 2 et 3, `REQ-016` ; équipe pour l'âge entier (à valider à la recette) |
| 67 | CASE-AUTH-67.md | Nouvelle inscription avec l'identifiant d'un compte supprimé : autorisée, sans aucune ancienne donnée | `SPEC-AUTH-10`, cas limite 3, `REQ-019` |
| 68 | CASE-AUTH-68.md | Nouveau mot de passe identique à l'actuel : accepté s'il est conforme | `SPEC-AUTH-11`, cas limite 2, `REQ-114` ; équipe |
| 69 | CASE-AUTH-69.md | Changement de mot de passe réussi : la session de l'appareil et celles des autres appareils restent actives | `SPEC-AUTH-11`, scénario « Changement réussi » et décision du 26/11/2026, `REQ-114` ; équipe |
| 70 | CASE-AUTH-70.md | Réinitialisation complète dans l'interface, avec le courriel reçu et le lien ouvert dans un second navigateur (e2e) | `SPEC-AUTH-03`, scénario « Réinitialisation réussie », `REQ-015` ; équipe pour l'autre appareil |
| 71 | CASE-AUTH-71.md | Profil facultatif proposé après l'inscription, sans obligation de le remplir | `SPEC-AUTH-01`, scénario « Inscription complète avec consentement », `REQ-016` ; `P-10` |
| 72 | CASE-AUTH-72.md | Ordre des sports affiché par défaut envoyé seulement après confirmation | `SPEC-AUTH-01`, `AC-8`, cas limite 4, `REQ-017` ; `P-12` |
| 73 | CASE-AUTH-73.md | Identifiant affiché en lecture seule dans le compte | `SPEC-AUTH-01`, `AC-10`, cas limite 8 ; équipe ; `P-13` |
| 74 | CASE-AUTH-74.md | Sans session valide, l'interface revient à la connexion sans montrer les données d'un autre compte | `SPEC-AUTH-02`, `AC-6`, cas limites 2 et 3, `R-16` ; `P-14` |
| 75 | CASE-AUTH-75.md | Champs du profil indisponibles sans consentement, puis modifiables après l'accord | `SPEC-AUTH-05`, `AC-6`, cas limites 2 et 8, `REQ-018`, `R-13` ; `P-18` |
| 76 | CASE-AUTH-76.md | Suppression annulée à l'étape de confirmation : aucune demande envoyée | `SPEC-AUTH-10`, `AC-3`, scénario « Suppression annulée », `REQ-019` ; `P-22` |
| 77 | CASE-AUTH-77.md | Majuscules ignorées dans l'identifiant à l'inscription, à la connexion, à la réinitialisation et pour le blocage | `SPEC-AUTH-01`, `AC-4`, `REQ-015`, `REQ-114` ; `P-11` |
| 78 | CASE-AUTH-78.md | Mot de passe masqué par défaut ; seul l'utilisateur peut l'afficher avec le bouton 👁 | `SPEC-AUTH-04`, `AC-6`, `REQ-114` ; `P-16` (à valider par le client à la recette) |
| 79 | CASE-AUTH-79.md | Compte administrateur : suppression en libre-service refusée, puis possible après le retrait du rôle | `SPEC-AUTH-10`, cas limite 4, `REQ-019` ; équipe ; `P-6` |
| 80 | CASE-AUTH-80.md | Décimales du poids, de la taille et de la VMA saisies avec une virgule ou un point | `SPEC-AUTH-06`, cas limite 3, `REQ-016` ; `P-19` |
| 81 | CASE-AUTH-81.md | Saisies piégées (mots de passe, adresses) à la connexion et à l'inscription : traitées comme des valeurs, aucune injection SQL | `SPEC-AUTH-01`, `SPEC-AUTH-02` ; équipe ; `ADR-002` |

---

## Contrôle de couverture

Chaque scénario nominal et chaque cas limite de la spec est rattaché ci-dessous. « `P-n` » renvoie aux décisions du 01/12/2026, listées plus bas. Les rattachements que la spec n'écrit pas elle-même sont des propositions à relire.

### Scénarios nominaux (25)

| Spec | Scénario | Couvert par |
|---|---|---|
| `SPEC-AUTH-01` | Inscription complète avec consentement | `01`, `06` ; profil facultatif proposé → `71` |
| `SPEC-AUTH-01` | Inscription sans consentement aux données de forme | `05`, `28`, `35` |
| `SPEC-AUTH-01` | CGU non acceptées | `02` |
| `SPEC-AUTH-02` | Connexion réussie | `09`, `13` |
| `SPEC-AUTH-02` | Même compte sur un second appareil | `13` |
| `SPEC-AUTH-02` | Déconnexion | `12`, `52` ; nouvelle page demandée → `74` |
| `SPEC-AUTH-03` | Réinitialisation réussie | `15` (serveur), `70` (parcours complet) |
| `SPEC-AUTH-03` | Demande pour une adresse inconnue | `16` |
| `SPEC-AUTH-04` | Blocage après échecs consécutifs | `21`, `26` |
| `SPEC-AUTH-04` | Fin du blocage | `21` |
| `SPEC-AUTH-04` | Mot de passe jamais conservé en clair | `20` |
| `SPEC-AUTH-05` | Retrait du consentement | `29`, `30` |
| `SPEC-AUTH-05` | Consentement donné après l'inscription | `32` (serveur) ; champs à l'écran → `75` |
| `SPEC-AUTH-05` | Consultation de la politique de confidentialité | `31` |
| `SPEC-AUTH-06` | Saisie d'une VMA valide | `33`, `36` ; usage dans les calculs → domaine `CALC` |
| `SPEC-AUTH-06` | Saisie hors plage plausible | `34` |
| `SPEC-AUTH-06` | Profil partiellement renseigné | `35` (serveur), `36` (profil affiché) ; usage dans les calculs → `CASE-CALC-03`, `CASE-CALC-07`, `CASE-CALC-12` |
| `SPEC-AUTH-07` | Modification du classement | `37` ; usage dans les comparaisons → `CASE-COMP-03` |
| `SPEC-AUTH-08` | Accès croisé refusé | `39` |
| `SPEC-AUTH-09` | Export complet | `41`, `42` ; données absentes de la liste → `P-21` (liste conservée) |
| `SPEC-AUTH-09` | Export après retrait du consentement | `44` |
| `SPEC-AUTH-10` | Suppression confirmée | `45`, `46` |
| `SPEC-AUTH-10` | Suppression annulée | `47` (serveur, sans confirmation valide) ; annulation dans l'interface → `76` |
| `SPEC-AUTH-11` | Changement réussi | `55` ; maintien de la connexion → `69` |
| `SPEC-AUTH-11` | Mot de passe actuel erroné | `56`, `61` (message) |

### Cas limites (65)

| Spec | Cas limite | Situation | Couvert par |
|---|---|---|---|
| `SPEC-AUTH-01` | 1 | Attestation d'âge non cochée | `03` |
| `SPEC-AUTH-01` | 2 | Identifiant déjà utilisé | `04` ; différence de majuscules → `77` |
| `SPEC-AUTH-01` | 3 | Abandon du parcours | `63` |
| `SPEC-AUTH-01` | 4 | Sports non classés | `08` ; ordre affiché non confirmé → `72` |
| `SPEC-AUTH-01` | 5 | Lecture des documents avant d'accepter | `49` (CGU), `31` (politique) |
| `SPEC-AUTH-01` | 6 | Accès sans compte | `11` (serveur) ; retour à la connexion ou à l'inscription → `74` |
| `SPEC-AUTH-01` | 7 | Mot de passe trop faible | `24` |
| `SPEC-AUTH-01` | 8 | Changement d'identifiant | `50` ; affichage en lecture seule → `73` |
| `SPEC-AUTH-01` | 9 | Relecture des CGU depuis le compte | `51` |
| `SPEC-AUTH-02` | 1 | Identifiant inconnu, mot de passe erroné ou compte bloqué | `10`, `26` |
| `SPEC-AUTH-02` | 2 | Lien direct sans session | `11` (serveur) ; retour à la connexion → `74` ; le retour à la page demandée est volontairement sans critère dans la spec |
| `SPEC-AUTH-02` | 3 | Session expirée | `14` (serveur) ; retour à la connexion → `74` |
| `SPEC-AUTH-02` | 4 | Compte supprimé entre-temps | `46`, `26` (message neutre) |
| `SPEC-AUTH-02` | 5 | Pas de connexion internet | Autre domaine : `CASE-ARCH-21` |
| `SPEC-AUTH-03` | 1 | Lien expiré | `17` |
| `SPEC-AUTH-03` | 2 | Lien déjà utilisé | `17` |
| `SPEC-AUTH-03` | 3 | Plusieurs demandes | `18` |
| `SPEC-AUTH-03` | 4 | Nouveau mot de passe non conforme | `24` (refus) ; lien toujours valable → `64` |
| `SPEC-AUTH-03` | 5 | Compte bloqué | `19` |
| `SPEC-AUTH-04` | 1 | Connexion ou changement réussi après 4 échecs | `22` |
| `SPEC-AUTH-04` | 2 | Échecs sur plusieurs appareils | `21` ; échecs simultanés → `P-15` (aucun CASE) |
| `SPEC-AUTH-04` | 3 | Échecs répétés sur un identifiant inconnu | `26` |
| `SPEC-AUTH-04` | 4 | Mot de passe non conforme | `24` ; changement → `57` |
| `SPEC-AUTH-04` | 5 | Mot de passe dans un message, un export ou un journal | `25`, `42` ; affichage pendant la saisie → `78` |
| `SPEC-AUTH-04` | 6 | Tentative pendant le blocage | `21` (durée fixe), `26` (message) ; temps de réponse → `P-17` (risque accepté) |
| `SPEC-AUTH-04` | 7 | Session déjà ouverte au moment du blocage | `53` ; actions sensibles → `60`, `61` |
| `SPEC-AUTH-04` | 8 | Premier échec après la fin du blocage | `21` |
| `SPEC-AUTH-05` | 1 | Case pré-cochée | `27` |
| `SPEC-AUTH-05` | 2 | Saisie sans consentement | `28` (serveur) ; champs et message à l'écran → `75` |
| `SPEC-AUTH-05` | 3 | Retrait sans donnée saisie | `30` (retrait enregistré), `29` (valeurs par défaut inchangées) |
| `SPEC-AUTH-05` | 4 | Retrait puis nouveau consentement | `29` (les données effacées ne reviennent pas), `32` (nouvelle saisie possible) |
| `SPEC-AUTH-05` | 5 | Calcul affiché au moment du retrait | `29` |
| `SPEC-AUTH-05` | 6 | Âge effacé par retrait ou par l'utilisateur | `30` (retrait) ; par l'utilisateur → `65` |
| `SPEC-AUTH-05` | 7 | Historique du consentement | `30` (conservé), `32` (accords successifs), `44` (exporté), `45` (effacé avec le compte) |
| `SPEC-AUTH-05` | 8 | L'utilisateur efface lui-même ses 4 données | `65` (serveur) ; champs à l'écran → `75` |
| `SPEC-AUTH-06` | 1 | Valeur égale à une borne | `34` |
| `SPEC-AUTH-06` | 2 | Valeur non numérique ou négative | `34` (négative) ; non numérique → `66` |
| `SPEC-AUTH-06` | 3 | Valeur décimale | `66` (serveur) ; virgule ou point à l'écran → `80` |
| `SPEC-AUTH-06` | 4 | Donnée effacée par l'utilisateur | `33`, `35` |
| `SPEC-AUTH-06` | 5 | Quatre données absentes | `35` ; consentement toujours actif → `65` |
| `SPEC-AUTH-06` | 6 | Valeur par défaut modifiée | Autres domaines, selon la spec : `SPEC-ARCH-05`, `SPEC-CALC-01` à `03` |
| `SPEC-AUTH-06` | 7 | Âge saisi sous 15 ans | `34` (refus, compte et attestation inchangés) |
| `SPEC-AUTH-06` | 8 | Âge effacé | `65` |
| `SPEC-AUTH-07` | 1 | Même rang | `38` |
| `SPEC-AUTH-07` | 2 | Aucun classement à l'inscription | `08` |
| `SPEC-AUTH-07` | 3 | Classement après retrait du consentement | `30` |
| `SPEC-AUTH-08` | 1 | Modification, export ou suppression par un autre utilisateur | `39` |
| `SPEC-AUTH-08` | 2 | Retrait du consentement d'un autre utilisateur | `39` |
| `SPEC-AUTH-08` | 3 | Accès par un administrateur | `40`, y compris l'adresse d'un administrateur auteur d'un forçage (`P-20`) |
| `SPEC-AUTH-08` | 4 | Message d'erreur sur le compte d'autrui | `39` |
| `SPEC-AUTH-09` | 1 | Profil vide | `43` |
| `SPEC-AUTH-09` | 2 | Consentement retiré | `44` |
| `SPEC-AUTH-09` | 3 | Demandes répétées | `41` |
| `SPEC-AUTH-09` | 4 | Consentement jamais accordé | `41` |
| `SPEC-AUTH-10` | 1 | Mot de passe de confirmation erroné | `47`, `60` (message), `62` |
| `SPEC-AUTH-10` | 2 | Sessions sur d'autres appareils | `48`, `54` |
| `SPEC-AUTH-10` | 3 | Nouvelle inscription avec le même identifiant | `67` |
| `SPEC-AUTH-10` | 4 | Compte portant le rôle administrateur | `79` |
| `SPEC-AUTH-10` | 5 | Suppression pendant un blocage | `60` |
| `SPEC-AUTH-11` | 1 | Nouveau mot de passe non conforme | `57` |
| `SPEC-AUTH-11` | 2 | Nouveau mot de passe identique à l'actuel | `68` |
| `SPEC-AUTH-11` | 3 | Lien de réinitialisation antérieur | `58` |
| `SPEC-AUTH-11` | 4 | Mots de passe actuels erronés répétés | `59`, `61` |
| `SPEC-AUTH-11` | 5 | Mot de passe dans un message, un export ou un journal | `25`, `42` |
| `SPEC-AUTH-11` | 6 | Changement réussi avant blocage | `22` |

### Décisions du 01/12/2026

Les 15 points relevés pendant la rédaction ont été tranchés le 01/12/2026. **Ces décisions restent à valider par l'équipe.** Les specs et les ADR n'ont pas été modifiés. Les points `P-1` à `P-5`, `P-7` et `P-8` sont couverts par `CASE-AUTH-63` à `69`.

| Point | Sujet | Décision | Suite |
|---|---|---|---|
| `P-6` | Suppression en libre-service d'un compte administrateur | Refus avec un message explicite, comme dans l'`ADR-004`. La suppression redevient possible si l'équipe retire le rôle | `CASE-AUTH-79` |
| `P-9` | Demande de modification avec un en-tête `Origin` étranger | Aucune règle ajoutée aux specs | Pas de CASE. Le test demandé par l'`ADR-011` (point 18) est écrit le 05/12/2026 : `server/tests/tests-integration/auth/securite-csrf-origine.test.ts`. Son traitement par `npm run tracabilite` reste à vérifier : ce script n'existe pas encore dans le dépôt |
| `P-10` | Profil facultatif proposé après l'inscription | Test de l'interface | `CASE-AUTH-71` |
| `P-11` | Adresses qui ne diffèrent que par les majuscules | Même compte : l'adresse est convertie en minuscules avant d'être enregistrée ou comparée | `CASE-AUTH-77` |
| `P-12` | Ordre des sports affiché par défaut | Test de l'interface : l'ordre n'est envoyé qu'après confirmation | `CASE-AUTH-72` |
| `P-13` | Identifiant affiché en lecture seule | Test de l'interface | `CASE-AUTH-73` |
| `P-14` | Retour à la connexion sans session valide | Test de l'interface, qui complète la partie serveur de `SPEC-AUTH-02` `AC-6` vérifiée par `CASE-AUTH-14` | `CASE-AUTH-74` |
| `P-15` | Deux échecs simultanés comptent pour deux | La règle reste dans l'`ADR-004` et sera vérifiée à la relecture du code | Pas de CASE |
| `P-16` | Bouton 👁 des champs de mot de passe | Bouton conservé et champ masqué par défaut. Cette interprétation de `REQ-114` est **à faire valider par le client à la recette** | `CASE-AUTH-78` |
| `P-17` | Réponse plus rapide pour un compte bloqué | Risque accepté, conformément à l'`ADR-004` : une personne qui mesure le temps de réponse peut savoir qu'un compte existe et qu'il est bloqué | Pas de CASE |
| `P-18` | Champs du profil selon le consentement | Test de l'interface | `CASE-AUTH-75` |
| `P-19` | Décimales saisies avec une virgule ou un point | Les deux écritures sont acceptées et donnent le même nombre | `CASE-AUTH-80` |
| `P-20` | Auteur d'un forçage affiché dans l'administration | Libellé « Administrateur », sans adresse électronique. L'auteur réel reste enregistré (`R-08`) | `CASE-AUTH-40` ; maquettes `ECR-ADM-02` et `ECR-ADM-03`, wireframes et maquette React corrigés |
| `P-21` | Données absentes de l'export | La liste de 11 informations de la spec et de l'`ADR-004` est conservée. L'export peut être incomplet pour le RGPD : **à vérifier avec le client à la recette** | `CASE-AUTH-41` et `CASE-AUTH-42` gardent 11 informations |
| `P-22` | Suppression annulée dans l'interface | Test de l'interface | `CASE-AUTH-76` |

### Répartition des cas proches

| Cas | Recouvrement | Répartition proposée |
|---|---|---|
| `10` et `26` | Les deux critères demandent le même message neutre pour les mêmes refus | `10` : comparer les trois causes de refus. `26` : message identique du premier échec jusqu'au blocage, y compris pour un identifiant inconnu essayé plusieurs fois, et hachage factice (`ADR-011`, point 20) |
| `24` et `57` | Refus d'un mot de passe non conforme | `24` : inscription et réinitialisation. `57` : changement, mot de passe actuel inchangé |
| `25` et `42` | Mot de passe absent de l'export | `25` : affichages et journaux, avec renvoi à `42` pour l'export. `42` : contenu de l'export |
| `26` et `46` | Connexion avec un compte supprimé | `26` : même message neutre que les autres refus. `46` : anciens identifiants refusés après la suppression |
| `27` et `30` | Les deux parties de `SPEC-AUTH-05` `AC-1` | `27` : interface, choix jamais pré-coché. `30` : serveur, date de l'accord donné à l'inscription, puis conservée après le retrait |
| `35` et `36` | Origine des valeurs du profil | `35` : serveur, valeur utilisée, origine et liste des valeurs par défaut signalées. `36` : interface, indication affichée pour chaque donnée |
| `39` et `40` | Accès aux données d'un autre compte | `39` : entre deux utilisateurs, avec la même réponse si le compte visé existe ou non. `40` : par un administrateur, y compris avec les fonctions d'administration |
| `41`, `43` et `44` | Contenu de l'export | `41` : 11 informations, mise à jour et consentement jamais accordé. `43` : données non renseignées malgré un consentement en cours. `44` : consentement retiré |
| `45`, `46` et `67` | Suite d'une suppression | `45` : données effacées. `46` : anciens identifiants refusés. `67` : nouveau compte avec le même identifiant, sans donnée ni accès de l'ancien |
| `48` et `54` | Autres appareils après une suppression (e2e) | `48` : perte d'accès. `54` : navigateurs sans donnée personnelle |
| `59` et `62` | Erreurs comptées pour le blocage | `59` : changement de mot de passe. `62` : suppression du compte |
| `60` et `61` | Actions sensibles pendant un blocage, et message neutre | `60` : suppression du compte. `61` : changement de mot de passe |
| `15` et `70` | Réinitialisation réussie | `15` : côté serveur, ancien mot de passe refusé et nouveau accepté. `70` : parcours dans l'interface, courriel reçu par Mailpit et lien ouvert dans un second navigateur |
| `19` et `21` | Levée du blocage par réinitialisation | `19` : connexion de nouveau possible avant la fin des 15 minutes. `21` : remise à zéro du compteur dans les deux modes de levée |
| `52`, `54` et `CASE-ARCH-22` | Purge du navigateur | `52` : aucune donnée du compte après une déconnexion. `54` : même règle après une suppression, sur les deux appareils. `CASE-ARCH-22` : mécanisme commun, en-tête `Clear-Site-Data` et purge quand la session n'est plus valide |
| `14` et `74` | Les deux parties de `SPEC-AUTH-02` `AC-6` | `14` : serveur, session expirée refusée. `74` : interface, retour à la connexion sans donnée d'un autre compte |
| `04` et `77` | Identifiant déjà utilisé | `04` : même écriture. `77` : écriture avec d'autres majuscules, dans tous les parcours |
| `08` et `72` | Classement à l'inscription | `08` : serveur, classement absent ou incomplet. `72` : interface, ordre par défaut non confirmé |
| `50` et `73` | Identifiant non modifiable | `50` : serveur. `73` : interface |
| `28`, `32`, `65` et `75` | Saisie selon le consentement | `28`, `32` et `65` : serveur. `75` : champs à l'écran |
| `47` et `76` | Suppression non confirmée | `47` : serveur, mot de passe non valide. `76` : interface, « Annuler » |
| `25` et `78` | Mot de passe jamais affiché en clair | `25` : réponses, courriels et journaux. `78` : champs de saisie |
| `66` et `80` | Valeurs décimales | `66` : serveur, nombre reçu. `80` : interface, virgule ou point |

### Désaccords entre documents (à régler avant d'écrire les tests)

Relevés pendant la rédaction des fiches. Les ADR, les signatures et les diagrammes n'ont pas été modifiés. Les fiches n'imposent ni route ni code HTTP, sauf `79` : le code `403` vient de l'`ADR-004`.

| Sujet | Premier document | Second document |
|---|---|---|
| Code d'une connexion refusée | `ADR-004` : `401` | `signature-server-controllers.md` : `403` |
| Route de l'état de session | `ADR-004`, `ADR-006` et `ADR-011` : `/api/auth/session` | Signatures : `/api/session` |
| Sonde de disponibilité | `ADR-006` et `ADR-011` : `/api/sante` | Signatures : route absente |
| Route de suppression du compte | `ADR-004` : `DELETE /api/moi/compte` | `signature-server-controllers.md` : `POST /api/moi/suppression` |
| Historique du consentement | `SPEC-AUTH-05` et `ADR-002` : toutes les dates d'accord et de retrait | **Réglé le 02/12/2026** : `uml/domain/comptes-profil.puml` porte désormais `0..*` consentements par compte, au plus un en cours, comme le MCD |
| Nom du rôle | `ADR-004` et signatures : `utilisateur` | `uml/domain/comptes-profil.puml` : `pratiquant` |
| Plages acceptées du profil | `signature-shared.md` : schémas partagés | `uml/domain/comptes-profil.puml` : paramètres métier |
| Dossier des cas | `ADR-011`, point 3 : code du domaine (`auth/`) | Convention retenue le 30/11/2026 : nom de la spec (`comptes-profil/`) ; les tests automatisés restent dans `auth/` |
| Nombre de cas AUTH | Ce sommaire : `CASE-AUTH-01` à `80` | `signature.md` : `CASE-AUTH-01..62` |
| Effacement en base et fermeture des sessions | Ce sommaire : `CASE-AUTH-12`, `45` et `48` | `CASE-ARCH-22`, « Ce que ce cas ne vérifie pas » : renvoie à `CASE-AUTH-52` et `54`, qui ne vérifient que le navigateur |
