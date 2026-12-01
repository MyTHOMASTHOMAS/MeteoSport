# CASE-GPX-12 — Aucune donnée personnelle ni temps estimé dans le fichier ou son nom

**Spécification :** `SPEC-GPX-02`
**Critère d'acceptation :** `AC-6`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Le fichier `.gpx` quitte l'application : il est copié sur une montre, partagé, parfois
publié. Il ne doit contenir aucune donnée du compte ni du profil (contrainte 9,
`REQ-015` à `REQ-017`, décision de conformité du 30/11/2026). Il ne contient pas non
plus de temps de parcours ni d'heure de passage, qui dépendent du profil et deviennent
faux si le départ est décalé. Si cette règle casse, un fichier partagé révèle l'adresse,
l'âge ou le poids de son auteur.

## Cas

```gherkin
Étant donné Julien connecté, avec le consentement accordé et son profil rempli de valeurs marqueurs
Et Sarah connectée, sans aucune donnée de profil
Et le même tracé validé par chacun, « La Possession → Mafate », départ à 06h00
Et l'horloge du test au 15/01/2027 à 05h00 (La Réunion) pour les deux téléchargements
Quand Julien puis Sarah téléchargent le fichier
Alors le fichier de Julien ne contient aucune de ses valeurs marqueurs ni son identifiant interne
Et le nom de son fichier non plus
Et aucun point de la trace ni point de passage ne porte d'heure
Et le fichier ne contient ni durée de parcours ni heure de passage estimée
Et le fichier de Julien est identique octet pour octet à celui de Sarah
Et les deux noms de fichier sont identiques
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, 31 ans, 61,3 kg, 161,4 cm, VMA 13,1 km/h, 1. pêche, 2. trail |
| Compte de Sarah | `sarah@exemple.re`, profil vide, 1. trail, 2. pêche |
| Identifiant interne de Julien | lu en base par le test |
| Tracé validé | « La Possession → Mafate », aller simple, départ à 06h00 |
| État des sentiers et verdict | tous ouverts, aucune règle déclenchée quelle que soit l'heure de passage, verdict favorable pour les deux comptes |
| Temps de parcours affiché à Julien par l'application | 5 h 40 (calculé avec sa VMA) |
| Heure des téléchargements | 15/01/2027 à 05h00 (La Réunion) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Valeurs marqueurs trouvées dans le fichier ou son nom | 0 | `julien`, `exemple.re`, identifiant interne, 61,3 / 61.3, 161,4 / 161.4, 13,1 / 13.1 ; l'âge (31) et le classement, trop courts pour une recherche de texte, sont couverts par l'égalité avec le fichier de Sarah |
| Points de trace ou de passage avec un élément `time` | 0 | aucune heure estimée (décision du 30/11/2026) |
| « 5 h 40 », « 11h40 » ou toute durée dans le fichier | 0 | 06h00 + 5 h 40 = 11h40, heure d'arrivée qui ne doit pas apparaître |
| Différences entre le fichier de Julien et celui de Sarah | 0 octet | le générateur ne reçoit aucune donnée de profil (`ADR-010`, point 6) |
| Différence entre les deux noms de fichier | 0 | même tracé, même date |

## Ce que ce cas ne vérifie pas

- l'accès au tracé validé d'un autre utilisateur, couvert par `CASE-GPX-15` ;
- l'export RGPD des données du compte, couvert par le domaine `AUTH` (`CASE-AUTH-41`) ;
- l'auteur et le motif d'un forçage, couverts par `CASE-GPX-14` ;
- l'élément `time` des métadonnées, qui porte la date de préparation et non une donnée personnelle (`CASE-GPX-10`).

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_12_aucune_donnee_personnelle_ni_temps_estime`
**Fichier :** server/tests/tests-integration/gpx/case-gpx-12.test.ts

## Revue du test automatisé

- [ ] Le test utilise des valeurs marqueurs qui n'apparaissent pas dans les géométries du référentiel de test (contrôle fait sur le fichier de Sarah).
- [ ] Le test cherche chaque valeur sous ses écritures avec virgule et avec point.
- [ ] Le test cherche les valeurs dans le contenu, dans le nom du fichier et dans l'en-tête de téléchargement.
- [ ] Le test compare les deux fichiers octet pour octet, avec la même horloge.
- [ ] Le test échoue si le nom du compte est volontairement ajouté au champ `author` du document.
- [ ] Le test échoue si une heure de passage estimée est volontairement ajoutée aux points.
- [ ] Le nom du test contient `CASE_GPX_12`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
