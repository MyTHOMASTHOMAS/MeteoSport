# Dictionnaire de données simplifié — MeteoSport

**Version :** v1.1 (02/12/2026), alignée sur le [MPD](mpd.md) — version courte de
[`dictionnaire-donnees.md`](dictionnaire-donnees.md), qui donne les sources,
les contraintes détaillées et les données calculées.

**Types :** `AN` alphanumérique · `N` numérique · `D` date · `DH` date et heure ·
`B` booléen · `E` énuméré (liste de valeurs) · `G` géométrie · `J` JSON ·
`ID` identifiant.
**Obl. :** `O` obligatoire · `F` facultatif.

| N° | Entité | Code | Libellé | Type | Long. | Obl. | Remarques |
|---:|---|---|---|---|---:|:---:|---|
| 1 | Rôle | `code_role` | Code du rôle | AN | 30 | O | Clé primaire : pratiquant, administrateur |
| 2 | Rôle | `libelle_role` | Libellé | AN | 100 | O | |
| 3 | Sport | `code_sport` | Code du sport | AN | 30 | O | Clé primaire : trail, peche |
| 4 | Sport | `libelle_sport` | Libellé | AN | 100 | O | |
| 5 | Compte | `id` | Identifiant du compte | ID | | O | Clé primaire |
| 6 | Compte | `email` | Adresse électronique | AN | 254 | O | Unique (casse ignorée), non modifiable |
| 7 | Compte | `mot_de_passe_empreinte` | Empreinte du mot de passe | AN | 255 | O | Jamais en clair (REQ-114) |
| 8 | Compte | `attestation_15_ans` | Attestation 15 ans ou plus | B | | O | Vrai pour s'inscrire |
| 9 | Compte | `inscrit_le` | Date d'inscription | DH | | O | |
| 10 | Compte | `cgu_version` | Version des CGU acceptées | AN | 20 | O | R-14 |
| 11 | Compte | `cgu_acceptees_le` | Date d'acceptation des CGU | DH | | O | |
| 12 | Compte | `echecs_connexion` | Échecs consécutifs | N | | O | ≥ 0 |
| 13 | Compte | `bloque_jusqu_a` | Fin du blocage | DH | | F | 5 échecs → 15 min |
| 14 | Compte ↔ rôle | `compte_id` | Compte | ID | | O | → Compte, cascade |
| 15 | Compte ↔ rôle | `code_role` | Rôle | AN | 30 | O | → Rôle ; au moins un rôle par compte |
| 16 | Consentement | `id` | Identifiant | ID | | O | |
| 17 | Consentement | `compte_id` | Compte | ID | | O | → Compte, cascade |
| 18 | Consentement | `recueilli_le` | Date d'octroi | DH | | O | R-13 |
| 19 | Consentement | `retire_le` | Date de retrait | DH | | F | Un seul en cours par compte ; le retrait efface le profil |
| 20 | Profil de forme | `compte_id` | Compte | ID | | O | → Compte, cascade |
| 21 | Profil de forme | `age` | Âge (ans) | N | 3 | F | 15 – 100 |
| 22 | Profil de forme | `poids` | Poids (kg) | N | 4,1 | F | 30 – 250 |
| 23 | Profil de forme | `taille` | Taille (cm) | N | 3 | F | 120 – 230 |
| 24 | Profil de forme | `vma` | VMA (km/h) | N | 3,1 | F | 6 – 25 |
| 25 | Profil de forme | `modifie_le` | Dernière modification | DH | | O | |
| 26 | Classement sports | `compte_id` | Compte | ID | | O | → Compte, cascade |
| 27 | Classement sports | `code_sport` | Sport | AN | 30 | O | → Sport ; les deux sports |
| 28 | Classement sports | `rang` | Rang de préférence | N | 1 | O | 1 ou 2, unique par compte |
| 29 | Jeton réinitialisation | `id` | Identifiant | ID | | O | |
| 30 | Jeton réinitialisation | `compte_id` | Compte | ID | | O | → Compte, cascade |
| 31 | Jeton réinitialisation | `empreinte` | Empreinte SHA-256 | AN | 64 | O | Unique |
| 32 | Jeton réinitialisation | `expire_le` | Expiration | DH | | O | + 30 min |
| 33 | Jeton réinitialisation | `utilise_le` | Utilisation | DH | | F | Usage unique |
| 34 | Activité | `id` | Identifiant interne | ID | | O | Clé primaire, partagée avec le sentier ou le spot |
| 35 | Activité | `type_activite` | Type d'activité | E | | O | sentier, spot de pêche |
| 36 | Activité | `nom` | Nom | AN | 200 | O | |
| 37 | Activité | `maj_le` | Dernier import | DH | | O | |
| 38 | Sentier | `id` | Identifiant interne | ID | | O | Clé primaire, → Activité |
| 39 | Sentier | `cotation` | Cotation officielle | E | | O | Difficulté (R-20) |
| 40 | Sentier | `trace` | Tracé avec altitudes | G | | O | Ligne 3D, à La Réunion |
| 41 | Sentier | `longueur` | Longueur (m) | N | 9,1 | O | Calculée |
| 42 | Sentier | `denivele_positif` | Dénivelé positif (m) | N | 7,1 | O | Calculé |
| 43 | Sentier | `denivele_negatif` | Dénivelé négatif (m) | N | 7,1 | O | Calculé |
| 44 | Spot de pêche | `id` | Identifiant interne | ID | | O | Clé primaire, → Activité |
| 45 | Spot de pêche | `position` | Position précise | G | | O | Point 3D |
| 46 | Spot de pêche | `commune` | Commune | AN | 100 | F | |
| 47 | Spot de pêche | `secteur_pluie_zone_id` | Secteur de pluie | AN | 50 | F | → Zone, sans clé étrangère |
| 48 | Point de jonction | `id` | Identifiant | ID | | O | |
| 49 | Point de jonction | `position` | Position | G | | O | Relie ≥ 2 sentiers |
| 50 | Point d'eau | `id` | Identifiant | ID | | O | |
| 51 | Point d'eau | `position` | Position | G | | O | Proche du tracé |
| 52 | Point d'eau | `nom` | Nom | AN | 200 | F | |
| 53 | Point d'eau | `source_maj_le` | Date de la source | D | | F | Toujours indicatif (R-09) |
| 54 | Parcours pilote | `id` | Identifiant | ID | | O | |
| 55 | Parcours pilote | `nom` | Nom | AN | 200 | O | 3 parcours fixes, nom unique |
| 56 | Parcours ↔ sentier | `ordre` | Ordre du sentier | N | 2 | O | Unique par parcours |
| 57 | Critère de sécurité | `id` | Identifiant | ID | | O | |
| 58 | Critère de sécurité | `sentier_id` | Sentier | ID | | O | Panel pilote seulement |
| 59 | Critère de sécurité | `sensibilite` | Sensibilité | AN | 100 | O | Radier, boue, ravine… |
| 60 | Critère de sécurité | `condition` | Condition de déclenchement | J | | O | Désactive le sentier |
| 61 | Critère de sécurité | `zone_id` | Zone dédiée | AN | 50 | F | Sans clé étrangère |
| 62 | Critère de sécurité | `valide_recette` | Validé à la recette | B | | O | Faux = inactif |
| 63 | Alias de source | `source` | Source | AN | 50 | O | → Source |
| 64 | Alias de source | `alias` | Identifiant externe | AN | 100 | O | Unique par source |
| 65 | Alias de source | `activite_id` | Élément interne | ID | | O | → Activité (sentier ou spot) |
| 66 | Forçage d'état | `id` | Identifiant | ID | | O | |
| 67 | Forçage d'état | `sentier_id` | Sentier | ID | | O | → Sentier |
| 68 | Forçage d'état | `etat_force` | État forcé | E | | O | ouvert, fermé |
| 69 | Forçage d'état | `pose_le` | Posé le | DH | | O | |
| 70 | Forçage d'état | `expire_le` | Échéance | DH | | F | Vide = sans limite |
| 71 | Forçage d'état | `retire_le` | Retiré le | DH | | F | |
| 72 | Forçage d'état | `motif` | Motif | AN | 500 | O | Non visible utilisateur |
| 73 | Forçage d'état | `auteur_id` | Auteur | ID | | F | → Compte, mis à vide si supprimé |
| 74 | Alerte | `id` | Identifiant | ID | | O | |
| 75 | Alerte | `debut` | Début | DH | | O | |
| 76 | Alerte | `expire_le` | Échéance | DH | | F | Vide = sans limite |
| 77 | Alerte | `retire_le` | Retirée le | DH | | F | |
| 78 | Alerte | `contenu` | Contenu | AN | | O | Texte libre |
| 79 | Alerte ↔ activité | `activite_id` | Activité concernée | ID | | O | → Activité : sentier ou spot (R-11) |
| 80 | Source | `code_source` | Code de la source | AN | 50 | O | Clé primaire |
| 81 | Source | `producteur` | Producteur | AN | 200 | O | REQ-113 |
| 82 | Source | `donnees_fournies` | Données fournies | AN | | O | |
| 83 | Source | `frequence_maj` | Fréquence de mise à jour | AN | 100 | O | |
| 84 | Source | `quotas` | Quotas | AN | | F | Plafonds réels : paramètres techniques |
| 85 | Source | `conditions_utilisation` | Conditions d'utilisation | AN | | O | |
| 86 | Source | `justification_fiabilite` | Justification de la fiabilité | AN | | O | |
| 87 | Zone météo | `zone_id` | Identifiant | AN | 50 | O | Clé primaire |
| 88 | Zone météo | `nom` | Nom | AN | 200 | O | |
| 89 | Zone météo | `type_zone` | Type | E | | O | commune, secteur d'altitude, station |
| 90 | Zone météo | `emprise` | Emprise | G | | O | Pas de chevauchement |
| 91 | Zone météo | `altitude_min` | Altitude basse (m) | N | 4 | F | |
| 92 | Zone météo | `altitude_max` | Altitude haute (m) | N | 4 | F | > altitude basse |
| 93 | Prévision horaire | `zone_id` | Zone | AN | 50 | O | Sans clé étrangère |
| 94 | Prévision horaire | `creneau` | Heure | DH | | O | Heure pleine |
| 95 | Prévision horaire | `type_donnee` | Type de donnée | E | | O | pluie, vent, température, ensoleillement |
| 96 | Prévision horaire | `valeur` | Valeur | N | 7,2 | O | |
| 97 | Prévision horaire | `source` | Source | AN | 50 | O | → Source |
| 98 | Prévision horaire | `maj_le` | Date de mise à jour | DH | | O | Affichée (REQ-104) |
| 99 | Historique des pluies | `zone_id` | Zone | AN | 50 | O | Sans clé étrangère |
| 100 | Historique des pluies | `creneau` | Heure | DH | | O | Unique par zone |
| 101 | Historique des pluies | `hauteur` | Pluie (mm) | N | 6,2 | O | Jamais affichée |
| 102 | Historique des pluies | `source` | Source | AN | 50 | O | → Source |
| 103 | Historique des pluies | `maj_le` | Date de mise à jour | DH | | O | Purge paramétrée |
| 104 | Vigilance | `id` | Identifiant | ID | | O | |
| 105 | Vigilance | `zone_id` | Zone ou commune | AN | 50 | O | Sans clé étrangère |
| 106 | Vigilance | `niveau` | Niveau | E | | O | |
| 107 | Vigilance | `debut` | Début de validité | DH | | O | |
| 108 | Vigilance | `fin` | Fin de validité | DH | | F | |
| 109 | Vigilance | `source` | Source | AN | 50 | O | → Source |
| 110 | Vigilance | `maj_le` | Date de mise à jour | DH | | O | |
| 111 | Données marines | `spot_id` | Spot | ID | | O | → Spot de pêche |
| 112 | Données marines | `creneau` | Heure | DH | | O | Unique par spot |
| 113 | Données marines | `houle` | Houle (m) | N | 4,2 | F | |
| 114 | Données marines | `vent` | Vent (km/h) | N | 5,1 | F | |
| 115 | Données marines | `hauteur_maree` | Marée (m) | N | 4,2 | F | |
| 116 | Données marines | `source` | Source | AN | 50 | O | → Source |
| 117 | Données marines | `maj_le` | Date de mise à jour | DH | | O | |
| 118 | État sentier reçu | `sentier_id` | Sentier | ID | | O | → Sentier |
| 119 | État sentier reçu | `source` | Source | AN | 50 | O | → Source ; le plus récent par sentier |
| 120 | État sentier reçu | `etat` | État reçu | E | | O | ouvert, fermé |
| 121 | État sentier reçu | `maj_le` | Date de l'information | DH | | O | Gardé même périmé |
| 122 | Info sans correspondance | `source` | Source | AN | 50 | O | → Source |
| 123 | Info sans correspondance | `alias` | Identifiant inconnu | AN | 100 | O | Pour l'équipe |
| 124 | Info sans correspondance | `contenu` | Contenu reçu | J | | O | |
| 125 | Info sans correspondance | `recue_le` | Reçue le | DH | | O | |
| 126 | Compteur d'appels | `source` | Source | AN | 50 | O | → Source |
| 127 | Compteur d'appels | `jour` | Jour | D | | O | |
| 128 | Compteur d'appels | `nombre` | Appels effectués | N | | O | Sous le quota |
| 129 | Paramètre | `cle` | Clé | AN | 100 | O | Clé primaire |
| 130 | Paramètre | `domaine` | Domaine | E | | O | CALC, GPX, METEO, TRAIL, AUTH |
| 131 | Paramètre | `valeur` | Valeur | J | | O | Validée au démarrage |
| 132 | Paramètre | `unite` | Unité | AN | 20 | F | |
| 133 | Paramètre | `libelle` | Libellé | AN | 200 | O | |
| 134 | Historique paramètre | `ancienne_valeur` | Ancienne valeur | J | | O | |
| 135 | Historique paramètre | `nouvelle_valeur` | Nouvelle valeur | J | | O | |
| 136 | Historique paramètre | `motif` | Motif | AN | 500 | O | |
| 137 | Historique paramètre | `modifie_le` | Date | DH | | O | |
| 138 | Historique paramètre | `auteur_id` | Auteur | ID | | F | → Compte, mis à vide si supprimé |

Les codes et longueurs sont ceux du MPD ([`mpd.sql`](mpd.sql)) ; ils seront
confirmés par la première migration (`ADR-002`).
