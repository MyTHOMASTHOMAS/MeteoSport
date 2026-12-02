# Dictionnaire de données simplifié — MeteoSport

**Version :** v1 (02/12/2026) — version courte de
[`dictionnaire-donnees.md`](dictionnaire-donnees.md), qui donne les sources,
les contraintes détaillées et les données calculées.

**Types :** `AN` alphanumérique · `N` numérique · `D` date · `DH` date et heure ·
`B` booléen · `E` énuméré (liste de valeurs) · `G` géométrie · `J` JSON ·
`ID` identifiant.
**Obl. :** `O` obligatoire · `F` facultatif.

| N° | Entité | Code | Libellé | Type | Long. | Obl. | Remarques |
|---:|---|---|---|---|---:|:---:|---|
| 1 | Compte | `id` | Identifiant du compte | ID | | O | Clé primaire |
| 2 | Compte | `email` | Adresse électronique | AN | 254 | O | Unique, non modifiable |
| 3 | Compte | `mot_de_passe_empreinte` | Empreinte du mot de passe | AN | 255 | O | Jamais en clair (REQ-114) |
| 4 | Compte | `roles` | Rôles | E | | O | pratiquant, administrateur |
| 5 | Compte | `attestation_15_ans` | Attestation 15 ans ou plus | B | | O | Vrai pour s'inscrire |
| 6 | Compte | `inscrit_le` | Date d'inscription | DH | | O | |
| 7 | Compte | `cgu_version` | Version des CGU acceptées | AN | 20 | O | R-14 |
| 8 | Compte | `cgu_acceptees_le` | Date d'acceptation des CGU | DH | | O | |
| 9 | Compte | `echecs_connexion` | Échecs consécutifs | N | | O | ≥ 0 |
| 10 | Compte | `bloque_jusqu_a` | Fin du blocage | DH | | F | 5 échecs → 15 min |
| 11 | Consentement | `id` | Identifiant | ID | | O | |
| 12 | Consentement | `compte_id` | Compte | ID | | O | → Compte, cascade |
| 13 | Consentement | `recueilli_le` | Date d'octroi | DH | | O | R-13 |
| 14 | Consentement | `retire_le` | Date de retrait | DH | | F | Efface le profil |
| 15 | Profil de forme | `compte_id` | Compte | ID | | O | → Compte, cascade |
| 16 | Profil de forme | `age` | Âge (ans) | N | 3 | F | 15 – 100 |
| 17 | Profil de forme | `poids` | Poids (kg) | N | 4,1 | F | 30 – 250 |
| 18 | Profil de forme | `taille` | Taille (cm) | N | 3 | F | 120 – 230 |
| 19 | Profil de forme | `vma` | VMA (km/h) | N | 3,1 | F | 6 – 25 |
| 20 | Profil de forme | `modifie_le` | Dernière modification | DH | | O | |
| 21 | Classement sports | `compte_id` | Compte | ID | | O | → Compte, cascade |
| 22 | Classement sports | `sport` | Sport | E | | O | trail, pêche |
| 23 | Classement sports | `rang` | Rang de préférence | N | 1 | O | 1 ou 2 |
| 24 | Jeton réinitialisation | `id` | Identifiant | ID | | O | |
| 25 | Jeton réinitialisation | `compte_id` | Compte | ID | | O | → Compte, cascade |
| 26 | Jeton réinitialisation | `empreinte` | Empreinte SHA-256 | AN | 64 | O | Unique |
| 27 | Jeton réinitialisation | `expire_le` | Expiration | DH | | O | + 30 min |
| 28 | Jeton réinitialisation | `utilise_le` | Utilisation | DH | | F | Usage unique |
| 29 | Sentier | `id` | Identifiant interne | ID | | O | Clé primaire |
| 30 | Sentier | `nom` | Nom | AN | 200 | O | |
| 31 | Sentier | `cotation` | Cotation officielle | E | | O | Difficulté (R-20) |
| 32 | Sentier | `trace` | Tracé avec altitudes | G | | O | Ligne 3D, à La Réunion |
| 33 | Sentier | `longueur` | Longueur (m) | N | 9,1 | O | Calculée |
| 34 | Sentier | `denivele_positif` | Dénivelé positif (m) | N | 7,1 | O | Calculé |
| 35 | Sentier | `denivele_negatif` | Dénivelé négatif (m) | N | 7,1 | O | Calculé |
| 36 | Sentier | `maj_le` | Dernier import | DH | | O | |
| 37 | Spot de pêche | `id` | Identifiant interne | ID | | O | Clé primaire |
| 38 | Spot de pêche | `nom` | Nom | AN | 200 | O | |
| 39 | Spot de pêche | `position` | Position précise | G | | O | Point 3D |
| 40 | Spot de pêche | `commune` | Commune | AN | 100 | F | |
| 41 | Spot de pêche | `secteur_pluie_zone_id` | Secteur de pluie | AN | 50 | F | → Zone, sans clé étrangère |
| 42 | Spot de pêche | `maj_le` | Dernier import | DH | | O | |
| 43 | Point de jonction | `id` | Identifiant | ID | | O | |
| 44 | Point de jonction | `position` | Position | G | | O | Relie ≥ 2 sentiers |
| 45 | Point d'eau | `id` | Identifiant | ID | | O | |
| 46 | Point d'eau | `position` | Position | G | | O | Proche du tracé |
| 47 | Point d'eau | `nom` | Nom | AN | 200 | F | |
| 48 | Point d'eau | `source_maj_le` | Date de la source | D | | F | Toujours indicatif (R-09) |
| 49 | Parcours pilote | `id` | Identifiant | ID | | O | |
| 50 | Parcours pilote | `nom` | Nom | AN | 200 | O | 3 parcours fixes |
| 51 | Parcours ↔ sentier | `ordre` | Ordre du sentier | N | 2 | O | Unique par parcours |
| 52 | Critère de sécurité | `id` | Identifiant | ID | | O | |
| 53 | Critère de sécurité | `sentier_id` | Sentier | ID | | O | Panel pilote seulement |
| 54 | Critère de sécurité | `sensibilite` | Sensibilité | AN | 100 | O | Radier, boue, ravine… |
| 55 | Critère de sécurité | `condition` | Condition de déclenchement | J | | O | Désactive le sentier |
| 56 | Critère de sécurité | `zone_id` | Zone dédiée | AN | 50 | F | Sans clé étrangère |
| 57 | Critère de sécurité | `valide_recette` | Validé à la recette | B | | O | Faux = inactif |
| 58 | Alias de source | `source` | Source | AN | 50 | O | |
| 59 | Alias de source | `alias` | Identifiant externe | AN | 100 | O | Unique par source |
| 60 | Alias de source | `element_id` | Élément interne | ID | | O | Sentier ou spot |
| 61 | Forçage d'état | `id` | Identifiant | ID | | O | |
| 62 | Forçage d'état | `sentier_id` | Sentier | ID | | O | → Sentier |
| 63 | Forçage d'état | `etat_force` | État forcé | E | | O | ouvert, fermé |
| 64 | Forçage d'état | `pose_le` | Posé le | DH | | O | |
| 65 | Forçage d'état | `expire_le` | Échéance | DH | | F | Vide = sans limite |
| 66 | Forçage d'état | `retire_le` | Retiré le | DH | | F | |
| 67 | Forçage d'état | `motif` | Motif | AN | 500 | O | Non visible utilisateur |
| 68 | Forçage d'état | `auteur_id` | Auteur | ID | | F | → Compte, mis à vide si supprimé |
| 69 | Alerte | `id` | Identifiant | ID | | O | |
| 70 | Alerte | `debut` | Début | DH | | O | |
| 71 | Alerte | `expire_le` | Échéance | DH | | F | Vide = sans limite |
| 72 | Alerte | `retire_le` | Retirée le | DH | | F | |
| 73 | Alerte | `contenu` | Contenu | AN | | O | Texte libre |
| 74 | Alerte ↔ activité | `activite_id` | Activité concernée | ID | | O | Sentier ou spot (R-11) |
| 75 | Zone météo | `zone_id` | Identifiant | AN | 50 | O | Clé primaire |
| 76 | Zone météo | `nom` | Nom | AN | 200 | O | |
| 77 | Zone météo | `type_zone` | Type | E | | O | commune, secteur d'altitude, station |
| 78 | Zone météo | `emprise` | Emprise | G | | O | Pas de chevauchement |
| 79 | Zone météo | `altitude_min` | Altitude basse (m) | N | 4 | F | |
| 80 | Zone météo | `altitude_max` | Altitude haute (m) | N | 4 | F | > altitude basse |
| 81 | Prévision horaire | `zone_id` | Zone | AN | 50 | O | |
| 82 | Prévision horaire | `creneau` | Heure | DH | | O | |
| 83 | Prévision horaire | `type_donnee` | Type de donnée | E | | O | pluie, vent, température, ensoleillement |
| 84 | Prévision horaire | `valeur` | Valeur | N | 7,2 | O | |
| 85 | Prévision horaire | `source` | Source | AN | 50 | O | |
| 86 | Prévision horaire | `maj_le` | Date de mise à jour | DH | | O | Affichée (REQ-104) |
| 87 | Historique des pluies | `zone_id` | Zone | AN | 50 | O | |
| 88 | Historique des pluies | `creneau` | Heure | DH | | O | Unique par zone |
| 89 | Historique des pluies | `hauteur` | Pluie (mm) | N | 6,2 | O | Jamais affichée |
| 90 | Historique des pluies | `maj_le` | Date de mise à jour | DH | | O | Purge paramétrée |
| 91 | Vigilance | `zone_id` | Zone ou commune | AN | 50 | O | |
| 92 | Vigilance | `niveau` | Niveau | E | | O | |
| 93 | Vigilance | `debut` | Début de validité | DH | | O | |
| 94 | Vigilance | `fin` | Fin de validité | DH | | F | |
| 95 | Vigilance | `maj_le` | Date de mise à jour | DH | | O | |
| 96 | Données marines | `spot_id` | Spot | ID | | O | → Spot de pêche |
| 97 | Données marines | `creneau` | Heure | DH | | O | |
| 98 | Données marines | `houle` | Houle (m) | N | 4,2 | F | |
| 99 | Données marines | `vent` | Vent (km/h) | N | 5,1 | F | |
| 100 | Données marines | `hauteur_maree` | Marée (m) | N | 4,2 | F | |
| 101 | Données marines | `maj_le` | Date de mise à jour | DH | | O | |
| 102 | État sentier reçu | `sentier_id` | Sentier | ID | | O | |
| 103 | État sentier reçu | `source` | Source | AN | 50 | O | |
| 104 | État sentier reçu | `etat` | État reçu | E | | O | ouvert, fermé |
| 105 | État sentier reçu | `origine` | Origine | E | | O | source, saisie manuelle |
| 106 | État sentier reçu | `maj_le` | Date de l'information | DH | | O | Gardé même périmé |
| 107 | Info sans correspondance | `alias` | Identifiant inconnu | AN | 100 | O | Pour l'équipe |
| 108 | Info sans correspondance | `contenu` | Contenu reçu | J | | O | |
| 109 | Info sans correspondance | `recue_le` | Reçue le | DH | | O | |
| 110 | Compteur d'appels | `source` | Source | AN | 50 | O | |
| 111 | Compteur d'appels | `jour` | Jour | D | | O | |
| 112 | Compteur d'appels | `nombre` | Appels effectués | N | | O | Sous le quota |
| 113 | Paramètre | `cle` | Clé | AN | 100 | O | Clé primaire |
| 114 | Paramètre | `domaine` | Domaine | E | | O | CALC, GPX, METEO, TRAIL, AUTH |
| 115 | Paramètre | `valeur` | Valeur | J | | O | Validée au démarrage |
| 116 | Paramètre | `unite` | Unité | AN | 20 | F | |
| 117 | Paramètre | `libelle` | Libellé | AN | 200 | O | |
| 118 | Historique paramètre | `ancienne_valeur` | Ancienne valeur | J | | O | |
| 119 | Historique paramètre | `nouvelle_valeur` | Nouvelle valeur | J | | O | |
| 120 | Historique paramètre | `motif` | Motif | AN | 500 | O | |
| 121 | Historique paramètre | `modifie_le` | Date | DH | | O | |
| 122 | Historique paramètre | `auteur_id` | Auteur | ID | | F | → Compte |

Les codes et longueurs sont proposés ; ils seront confirmés par la première
migration (`ADR-002`).
