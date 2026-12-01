# Sommaire des cas de test — Comptes, profil et RGPD

**Domaine :** `AUTH`
**Spécifications couvertes :**
- [`SPEC-AUTH-01`](../../../specs/comptes-profil.md#spec-auth-01--inscription) — Inscription (`REQ-015`, `REQ-017`, `REQ-018`, `REQ-020`, `R-13`, `R-14`, `R-16`, contrainte 9) : 12 cas, `01` à `08`, `49` à `51` et `63`
- [`SPEC-AUTH-02`](../../../specs/comptes-profil.md#spec-auth-02--connexion-déconnexion-et-accès-authentifié) — Connexion, déconnexion et accès authentifié (`REQ-015`, `R-16`) : 7 cas, `09` à `14` et `52`
- [`SPEC-AUTH-03`](../../../specs/comptes-profil.md#spec-auth-03--réinitialisation-du-mot-de-passe) — Réinitialisation du mot de passe (`REQ-015`, `REQ-114`) : 7 cas, `15` à `19`, `64` et `70`
- [`SPEC-AUTH-04`](../../../specs/comptes-profil.md#spec-auth-04--sécurité-des-identifiants) — Sécurité des identifiants (`REQ-114`) : 8 cas, `20` à `26` et `53`
- [`SPEC-AUTH-05`](../../../specs/comptes-profil.md#spec-auth-05--consentement-et-politique-de-confidentialité) — Consentement et politique de confidentialité (`REQ-018`, `REQ-019`, `R-13`, `R-17`, contrainte 9) : 7 cas, `27` à `32` et `65`
- [`SPEC-AUTH-06`](../../../specs/comptes-profil.md#spec-auth-06--profil-facultatif-et-valeurs-par-défaut) — Profil facultatif et valeurs par défaut (`REQ-016`, `R-17`) : 5 cas, `33` à `36` et `66`
- [`SPEC-AUTH-07`](../../../specs/comptes-profil.md#spec-auth-07--classement-des-sports-favoris) — Classement des sports favoris (`REQ-017`) : 2 cas, `37` et `38`
- [`SPEC-AUTH-08`](../../../specs/comptes-profil.md#spec-auth-08--cloisonnement-des-données) — Cloisonnement des données (`REQ-105`, `REQ-023`) : 2 cas, `39` et `40`
- [`SPEC-AUTH-09`](../../../specs/comptes-profil.md#spec-auth-09--export-des-données-personnelles) — Export des données personnelles (`REQ-019`, `REQ-105`, `R-13`, contrainte 9) : 4 cas, `41` à `44`
- [`SPEC-AUTH-10`](../../../specs/comptes-profil.md#spec-auth-10--suppression-du-compte) — Suppression du compte (`REQ-019`, `REQ-105`, contrainte 9) : 8 cas, `45` à `48`, `54`, `60`, `62` et `67`
- [`SPEC-AUTH-11`](../../../specs/comptes-profil.md#spec-auth-11--changement-du-mot-de-passe-depuis-le-profil) — Changement du mot de passe depuis le profil (extension d'équipe hors CDC ; appui `REQ-114`) : 8 cas, `55` à `59`, `61`, `68` et `69`

**Total :** 70 critères d'acceptation, 70 cas (un cas par critère). La numérotation est celle de la spec. Fiches rédigées, à relire : les 41 cas de `SPEC-AUTH-01` à `SPEC-AUTH-05`. Les 29 autres restent à rédiger.

---

## Cas de test

« Équipe » signale un comportement que la spec présente comme une décision ou un choix de l'équipe, hors lettre du CDC. Les exigences citées à côté sont alors des appuis.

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
| 63 | CASE-AUTH-63.md | Inscription abandonnée : aucun compte créé, aucune donnée conservée | `SPEC-AUTH-01`, `AC-12`, `REQ-015` |
| 64 | CASE-AUTH-64.md | Nouveau mot de passe refusé à la réinitialisation : le lien reste valable jusqu'à son expiration | `SPEC-AUTH-03`, `AC-6`, `REQ-015`, `REQ-114` ; équipe |
| 65 | CASE-AUTH-65.md | Données effacées par l'utilisateur : consentement actif, champs saisissables et attestation d'âge inchangée | `SPEC-AUTH-05`, `AC-7`, `REQ-018`, `R-13` |
| 66 | CASE-AUTH-66.md | Valeur non numérique refusée ; décimale acceptée pour le poids, la taille et la VMA, refusée pour l'âge | `SPEC-AUTH-06`, `AC-5`, `REQ-016` ; équipe pour l'âge entier (à valider à la recette) |
| 67 | CASE-AUTH-67.md | Nouvelle inscription avec l'identifiant d'un compte supprimé : autorisée, sans aucune ancienne donnée | `SPEC-AUTH-10`, `AC-8`, `REQ-019` |
| 68 | CASE-AUTH-68.md | Nouveau mot de passe identique à l'actuel : accepté s'il est conforme | `SPEC-AUTH-11`, `AC-7`, `REQ-114` ; équipe |
| 69 | CASE-AUTH-69.md | Changement de mot de passe réussi : la session de l'appareil et celles des autres appareils restent actives | `SPEC-AUTH-11`, `AC-8`, `REQ-114` ; équipe |
| 70 | CASE-AUTH-70.md | Réinitialisation complète dans l'interface, avec le courriel reçu et le lien ouvert dans un second navigateur (e2e) | `SPEC-AUTH-03`, `AC-7`, `REQ-015` ; équipe pour l'autre appareil |

---

## Contrôle de couverture

Chaque scénario nominal et chaque cas limite de la spec est rattaché ci-dessous. « `P-n` » renvoie aux points sans critère d'acceptation, listés plus bas. Les rattachements que la spec n'écrit pas elle-même sont des propositions à relire.

### Scénarios nominaux (25)

| Spec | Scénario | Couvert par |
|---|---|---|
| `SPEC-AUTH-01` | Inscription complète avec consentement | `01`, `06` ; profil facultatif proposé → **`P-10`** |
| `SPEC-AUTH-01` | Inscription sans consentement aux données de forme | `05`, `28`, `35` |
| `SPEC-AUTH-01` | CGU non acceptées | `02` |
| `SPEC-AUTH-02` | Connexion réussie | `09`, `13` |
| `SPEC-AUTH-02` | Même compte sur un second appareil | `13` |
| `SPEC-AUTH-02` | Déconnexion | `12`, `52` ; nouvelle page demandée → **`P-14`** |
| `SPEC-AUTH-03` | Réinitialisation réussie | `15` (serveur), `70` (parcours complet) |
| `SPEC-AUTH-03` | Demande pour une adresse inconnue | `16` |
| `SPEC-AUTH-04` | Blocage après échecs consécutifs | `21`, `26` |
| `SPEC-AUTH-04` | Fin du blocage | `21` |
| `SPEC-AUTH-04` | Mot de passe jamais conservé en clair | `20` |
| `SPEC-AUTH-05` | Retrait du consentement | `29`, `30` |
| `SPEC-AUTH-05` | Consentement donné après l'inscription | `32` (serveur) ; champs à l'écran → **`P-18`** |
| `SPEC-AUTH-05` | Consultation de la politique de confidentialité | `31` |
| `SPEC-AUTH-06` | Saisie d'une VMA valide | `33`, `36` ; usage dans les calculs → domaine `CALC` |
| `SPEC-AUTH-06` | Saisie hors plage plausible | `34` |
| `SPEC-AUTH-06` | Profil partiellement renseigné | `35` ; usage dans les calculs → `CASE-CALC-03`, `CASE-CALC-07`, `CASE-CALC-12` |
| `SPEC-AUTH-07` | Modification du classement | `37` ; usage dans les comparaisons → `CASE-COMP-03` |
| `SPEC-AUTH-08` | Accès croisé refusé | `39` |
| `SPEC-AUTH-09` | Export complet | `41`, `42` |
| `SPEC-AUTH-09` | Export après retrait du consentement | `44` |
| `SPEC-AUTH-10` | Suppression confirmée | `45`, `46` |
| `SPEC-AUTH-10` | Suppression annulée | `47` |
| `SPEC-AUTH-11` | Changement réussi | `55` ; maintien de la connexion → `69` |
| `SPEC-AUTH-11` | Mot de passe actuel erroné | `56` |

### Cas limites (65)

| Spec | Cas limite | Situation | Couvert par |
|---|---|---|---|
| `SPEC-AUTH-01` | 1 | Attestation d'âge non cochée | `03` |
| `SPEC-AUTH-01` | 2 | Identifiant déjà utilisé | `04` ; différence de majuscules → **`P-11`** |
| `SPEC-AUTH-01` | 3 | Abandon du parcours | `63` |
| `SPEC-AUTH-01` | 4 | Sports non classés | `08` ; ordre affiché non confirmé → **`P-12`** |
| `SPEC-AUTH-01` | 5 | Lecture des documents avant d'accepter | `49` (CGU), `31` (politique) |
| `SPEC-AUTH-01` | 6 | Accès sans compte | `11` (serveur) ; retour à la connexion ou à l'inscription → **`P-14`** |
| `SPEC-AUTH-01` | 7 | Mot de passe trop faible | `24` |
| `SPEC-AUTH-01` | 8 | Changement d'identifiant | `50` ; affichage en lecture seule → **`P-13`** |
| `SPEC-AUTH-01` | 9 | Relecture des CGU depuis le compte | `51` |
| `SPEC-AUTH-02` | 1 | Identifiant inconnu, mot de passe erroné ou compte bloqué | `10`, `26` |
| `SPEC-AUTH-02` | 2 | Lien direct sans session | `11` (serveur) ; retour à la connexion → **`P-14`** ; le retour à la page demandée est volontairement sans critère dans la spec |
| `SPEC-AUTH-02` | 3 | Session expirée | `14` (serveur) ; retour à la connexion → **`P-14`** |
| `SPEC-AUTH-02` | 4 | Compte supprimé entre-temps | `46`, `26` (message neutre) |
| `SPEC-AUTH-02` | 5 | Pas de connexion internet | Autre domaine : `CASE-ARCH-21` |
| `SPEC-AUTH-03` | 1 | Lien expiré | `17` |
| `SPEC-AUTH-03` | 2 | Lien déjà utilisé | `17` |
| `SPEC-AUTH-03` | 3 | Plusieurs demandes | `18` |
| `SPEC-AUTH-03` | 4 | Nouveau mot de passe non conforme | `24` (refus) ; lien toujours valable → `64` |
| `SPEC-AUTH-03` | 5 | Compte bloqué | `19` |
| `SPEC-AUTH-04` | 1 | Connexion ou changement réussi après 4 échecs | `22` |
| `SPEC-AUTH-04` | 2 | Échecs sur plusieurs appareils | `21` ; échecs simultanés → **`P-15`** |
| `SPEC-AUTH-04` | 3 | Échecs répétés sur un identifiant inconnu | `26` |
| `SPEC-AUTH-04` | 4 | Mot de passe non conforme | `24` ; changement → `57` |
| `SPEC-AUTH-04` | 5 | Mot de passe dans un message, un export ou un journal | `25`, `42` ; affichage pendant la saisie → **`P-16`** |
| `SPEC-AUTH-04` | 6 | Tentative pendant le blocage | `21` (durée fixe), `26` (message) ; temps de réponse → **`P-17`** |
| `SPEC-AUTH-04` | 7 | Session déjà ouverte au moment du blocage | `53` ; actions sensibles → `60`, `61` |
| `SPEC-AUTH-04` | 8 | Premier échec après la fin du blocage | `21` |
| `SPEC-AUTH-05` | 1 | Case pré-cochée | `27` |
| `SPEC-AUTH-05` | 2 | Saisie sans consentement | `28` (serveur) ; champs et message à l'écran → **`P-18`** |
| `SPEC-AUTH-05` | 3 | Retrait sans donnée saisie | `30` (retrait enregistré), `29` (valeurs par défaut inchangées) |
| `SPEC-AUTH-05` | 4 | Retrait puis nouveau consentement | `29` (les données effacées ne reviennent pas), `32` (nouvelle saisie possible) |
| `SPEC-AUTH-05` | 5 | Calcul affiché au moment du retrait | `29` |
| `SPEC-AUTH-05` | 6 | Âge effacé par retrait ou par l'utilisateur | `30` (retrait) ; par l'utilisateur → `65` |
| `SPEC-AUTH-05` | 7 | Historique du consentement | `30` (conservé), `32` (accords successifs), `44` (exporté), `45` (effacé avec le compte) |
| `SPEC-AUTH-05` | 8 | L'utilisateur efface lui-même ses 4 données | `65` (serveur) ; champs à l'écran → **`P-18`** |
| `SPEC-AUTH-06` | 1 | Valeur égale à une borne | `34` |
| `SPEC-AUTH-06` | 2 | Valeur non numérique ou négative | `34` (négative) ; non numérique → `66` |
| `SPEC-AUTH-06` | 3 | Valeur décimale | `66` |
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
| `SPEC-AUTH-08` | 3 | Accès par un administrateur | `40` |
| `SPEC-AUTH-08` | 4 | Message d'erreur sur le compte d'autrui | `39` |
| `SPEC-AUTH-09` | 1 | Profil vide | `43` |
| `SPEC-AUTH-09` | 2 | Consentement retiré | `44` |
| `SPEC-AUTH-09` | 3 | Demandes répétées | `41` |
| `SPEC-AUTH-09` | 4 | Consentement jamais accordé | `41` |
| `SPEC-AUTH-10` | 1 | Mot de passe de confirmation erroné | `47`, `62` |
| `SPEC-AUTH-10` | 2 | Sessions sur d'autres appareils | `48`, `54` |
| `SPEC-AUTH-10` | 3 | Nouvelle inscription avec le même identifiant | `67` |
| `SPEC-AUTH-10` | 4 | Compte portant le rôle administrateur | **`P-6`** |
| `SPEC-AUTH-10` | 5 | Suppression pendant un blocage | `60` |
| `SPEC-AUTH-11` | 1 | Nouveau mot de passe non conforme | `57` |
| `SPEC-AUTH-11` | 2 | Nouveau mot de passe identique à l'actuel | `68` |
| `SPEC-AUTH-11` | 3 | Lien de réinitialisation antérieur | `58` |
| `SPEC-AUTH-11` | 4 | Mots de passe actuels erronés répétés | `59`, `61` |
| `SPEC-AUTH-11` | 5 | Mot de passe dans un message, un export ou un journal | `25`, `42` |
| `SPEC-AUTH-11` | 6 | Changement réussi avant blocage | `22` |

### Points à trancher

`P-6` et `P-9` touchent au périmètre de la spec : les couvrir demande d'abord d'ajouter un critère à une spec. `P-10` à `P-13` ont été relevés en rédigeant les fiches de `SPEC-AUTH-01`. `P-10` n'a pas de critère, `P-11` n'est pas défini dans la spec, et `P-12` et `P-13` se jouent dans le navigateur alors que `CASE-AUTH-08` et `CASE-AUTH-50` sont testés côté serveur. `P-14` a été relevé en rédigeant les fiches de `SPEC-AUTH-02` : `CASE-AUTH-14` ne couvre que la partie serveur de `SPEC-AUTH-02` `AC-6`. Comme `P-12` et `P-13`, il demande un test dans l'interface, alors que l'`ADR-011` (point 3) prévoit un seul fichier de test par CASE. `P-15` à `P-17` ont été relevés en rédigeant les fiches de `SPEC-AUTH-04`. `P-15` n'a pas de critère, `P-16` oppose `REQ-114` aux maquettes, et `P-17` concerne un choix de l'`ADR-004` qui affaiblit la neutralité des refus. `P-18` a été relevé en rédigeant les fiches de `SPEC-AUTH-05` : comme `P-12` à `P-14`, il demande un test dans l'interface. Aucun numéro de cas n'est attribué à ces onze points à ce stade. Les points `P-1` à `P-5`, `P-7` et `P-8` ont reçu un critère d'acceptation le 30/11/2026 (`CASE-AUTH-63` à `69`).

| Point | Comportement à couvrir | Source |
|---|---|---|
| `P-6` | Suppression en libre-service d'un compte administrateur : la spec la place hors périmètre, l'ADR impose un refus `403` avec un message explicite | `SPEC-AUTH-10`, cas limite 4 ; `ADR-004`, « Rôles » |
| `P-9` | Requête modifiant des données avec un en-tête `Origin` étranger : refusée. L'ADR demande ce test, mais aucune spec `AUTH` ne le décrit | `ADR-004`, « Sessions » ; `ADR-011`, point 18 |
| `P-10` | Après l'inscription, le formulaire de profil facultatif est proposé | `SPEC-AUTH-01`, scénario « Inscription complète avec consentement » ; `ECR-CPT-01` |
| `P-11` | Deux identifiants qui ne diffèrent que par les majuscules : même compte ou comptes distincts ? | Non défini dans `SPEC-AUTH-01` |
| `P-12` | L'ordre des sports affiché par défaut n'est pas envoyé tant que l'utilisateur ne l'a pas confirmé | `SPEC-AUTH-01`, cas limite 4 ; `ECR-CPT-01`, « Notes de maquette » |
| `P-13` | L'identifiant affiché dans le compte n'est pas éditable | `SPEC-AUTH-01`, cas limite 8 |
| `P-14` | Sans session valide (jamais ouverte, fermée ou expirée), l'interface renvoie vers la connexion, ou l'inscription pour un visiteur sans compte. Après une expiration, elle n'affiche aucune donnée d'un autre compte | `SPEC-AUTH-01`, cas limite 6 ; `SPEC-AUTH-02`, `AC-6`, scénario « Déconnexion » et cas limites 2 et 3 |
| `P-15` | Deux échecs simultanés depuis deux appareils comptent pour deux. L'ADR le prévoit, mais aucun critère ne le vérifie | `ADR-004`, « Vérification du mot de passe : un seul point d'entrée » ; `SPEC-AUTH-04`, cas limite 2 |
| `P-16` | Le bouton 👁 affiche le mot de passe pendant sa saisie, alors que l'exigence interdit de l'afficher en clair : retirer ce bouton, ou préciser que la règle ne vise pas la saisie ? Le masquage par défaut du champ n'a pas non plus de test | `REQ-114` ; `SPEC-AUTH-04`, `AC-6` et cas limite 5 ; `ECR-CPT-01`, `02`, `03` et `05` |
| `P-17` | Pour un compte bloqué, l'essai est refusé avant le calcul du hachage : la réponse, plus rapide, peut révéler le blocage malgré le message neutre. Faut-il aussi calculer un hachage dans ce cas ? | `ADR-004`, « Vérification du mot de passe : un seul point d'entrée » ; `SPEC-AUTH-02`, cas limite 1 ; `SPEC-AUTH-04`, `AC-7` |
| `P-18` | Dans le profil, les champs de forme sont indisponibles sans consentement, avec un message qui invite à le donner. Ils deviennent modifiables après l'accord et le restent si l'utilisateur efface lui-même ses données | `SPEC-AUTH-05`, `AC-6`, `AC-7`, cas limites 2 et 8 |

### Recouvrements à délimiter à la rédaction

| Cas | Recouvrement | Répartition proposée |
|---|---|---|
| `10` et `26` | Les deux critères demandent le même message neutre pour les mêmes refus | `10` : comparer les trois causes de refus. `26` : message identique du premier échec jusqu'au blocage, y compris pour un identifiant inconnu essayé plusieurs fois, et hachage factice (`ADR-011`, point 20) |
| `24` et `57` | Refus d'un mot de passe non conforme | `24` : inscription et réinitialisation. `57` : changement, mot de passe actuel inchangé |
| `25` et `42` | Mot de passe absent de l'export | `25` : affichages et journaux, avec renvoi à `42` pour l'export. `42` : contenu de l'export |
| `26` et `46` | Connexion avec un compte supprimé | `26` : même message neutre que les autres refus. `46` : anciens identifiants refusés après la suppression |
| `27` et `30` | Les deux parties de `SPEC-AUTH-05` `AC-1` | `27` : interface, choix jamais pré-coché. `30` : serveur, date de l'accord donné à l'inscription, puis conservée après le retrait |
| `15` et `70` | Réinitialisation réussie | `15` : côté serveur, ancien mot de passe refusé et nouveau accepté. `70` : parcours dans l'interface, courriel reçu par Mailpit et lien ouvert dans un second navigateur |
| `19` et `21` | Levée du blocage par réinitialisation | `19` : connexion de nouveau possible avant la fin des 15 minutes. `21` : remise à zéro du compteur dans les deux modes de levée |
| `52`, `54` et `CASE-ARCH-22` | Purge du navigateur | `52` : déconnexion. `54` : suppression, sur les deux appareils. La limite avec `CASE-ARCH-22` est à fixer avec le domaine `ARCH` |
