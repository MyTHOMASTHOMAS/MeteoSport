# CASE-TRAIL-34 — Alertes de l'administrateur sur les deux trajets

**Spécification :** `SPEC-TRAIL-05`
**Critère d'acceptation :** `AC-6` ; cas limites 8 à 10
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Les alertes en cours sont jointes aux sentiers du trajet choisi et du trajet
conseillé (`REQ-026`, `R-11`). Elles ne désactivent pas ces sentiers (`R-02`). Si
cette règle casse, l'utilisateur peut ignorer un danger signalé, ou un sentier peut
être désactivé à tort. Par décision de l'équipe, une alerte en cours est affichée
même si elle se termine avant le passage.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 10h00, heure de La Réunion
Et un trajet choisi par « S1 », puis « S2 », avec un départ à 12h00
Et « S2 » sur le parcours pilote « La Possession → Mafate »
Et « Roche Écrite », un parcours pilote disponible par « S4 »
Et ces alertes créées par l'administrateur avant 09h00 :
  | sentier | alerte               | fin prévue                   |
  | S1      | travaux              | le 16/01/2027 à 18h00        |
  | S1      | chute de pierres     | sans limite                  |
  | S1      | passage encombré     | le 15/01/2027 à 11h00        |
  | S1      | ancien chantier      | le 15/01/2027 à 09h59        |
  | S1      | balisage en cours    | le 15/01/2027 à 10h00        |
  | S1      | passerelle glissante | retirée le 15/01 à 09h30, alors qu'elle était prévue jusqu'au 16/01 |
  | S4      | éboulement signalé   | le 16/01/2027 à 18h00        |
  | S9      | arbre tombé          | sans limite                  |
Et un utilisateur connecté

# Avec un trajet conseillé
Étant donné « S2 » fermé par sa source
Quand l'utilisateur recherche le trajet choisi
Alors les seules alertes de « S1 » sont « travaux », « chute de pierres » et « passage encombré »
Et « Roche Écrite » est le trajet conseillé
Et la seule alerte de « S4 » est « éboulement signalé »
Et « S1 » et « S4 » sont ouverts et non désactivés

# Sans trajet conseillé
Étant donné les mêmes données, mais avec « S2 » ouvert
Quand l'utilisateur refait sa recherche à 10h00
Alors les trois mêmes alertes de « S1 » sont présentes
Et aucun trajet conseillé n'est ajouté

# Alerte retirée
Quand l'administrateur retire « chute de pierres » à 10h05
Et que l'utilisateur refait sa recherche à 10h05
Alors les seules alertes de « S1 » sont « travaux » et « passage encombré »
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 10h00, puis 10h05 le 15/01/2027 (La Réunion, UTC+4) |
| `S1` et `S2` | 5 km chacun, reliés par une jonction ; `S1` est hors panel pilote |
| `S4` | 6 km, sans lien avec le trajet choisi |
| `S9` | sentier absent des deux trajets |
| « Piton des Neiges » | non disponible dans les trois essais : un sentier est fermé par sa source |
| Dénivelés et cotations | 0 m et « facile » pour tous les sentiers |
| États reçus | le 15/01/2027 à 06h00, à jour ; `S1`, `S4` et `S9` ouverts |
| Règles et forçages | aucune règle déclenchée, aucun forçage |
| Météo et vigilance | prévisions favorables et à jour, aucune vigilance |
| Critères | 12h00 (heure modifiée), aller simple, dénivelé accepté de 500 m, sans difficulté maximale |
| Vitesse de test | 5 km/h (VMA par défaut de 10 km/h × 50 %) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Début du passage sur `S1` | 12h00 | heure de départ |
| « passage encombré » à 10h00 | présente | 10h00 < 11h00, même si 11h00 est avant le passage à 12h00 |
| « ancien chantier » à 10h00 | absente | 09h59 < 10h00 |
| « balisage en cours » à 10h00 | absente | une alerte n'est plus en cours à son heure exacte de fin (`ADR-002`) |
| « passerelle glissante » à 10h00 | absente | retirée à 09h30 |
| Alertes de `S1` pour les trois recherches | 3, 3 et 2 | « chute de pierres » est retirée à 10h05 |
| Alertes de `S4` dans le trajet conseillé | 1 | « éboulement signalé » |
| Trajets conseillés dans les trois recherches | 1, 0 et 0 | seulement quand `S2` est fermé |
| Sentiers désactivés par une alerte | 0 | une alerte ne change pas l'état |

## Ce que ce cas ne vérifie pas

- la création et le retrait d'une alerte, couverts par `CASE-ADMIN-03` ;
- les alertes sur la page d'un sentier, couvertes par `CASE-TRAIL-46` à `CASE-TRAIL-49` ;
- les alertes d'un parcours proche, couvertes par `CASE-TRAIL-50` ;
- les alertes après un ajustement, couvertes par `CASE-TRAIL-09` ;
- l'effet d'une alerte sur le choix entre plusieurs trajets conseillés, couvert par `CASE-TRAIL-43` ;
- l'affichage des alertes sur les deux trajets, couvert par `CASE-TRAIL-75` ;
- les informations détaillées de chaque alerte, que la spec ne définit pas ;
- la vérification commune à toutes les activités, couverte par `CASE-ADMIN-04`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_34_alertes_sur_les_deux_trajets`
**Fichier :** server/tests/tests-integration/trail/case-trail-34.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée, sans attente réelle.
- [ ] Les huit alertes existent dans la base ; seule « passerelle glissante » est retirée avant la première recherche.
- [ ] Le test compare la liste complète des alertes de chaque sentier, et pas seulement leur nombre.
- [ ] Si le trajet conseillé demande un second appel, le test le fait avec les mêmes critères.
- [ ] Entre les deux premières recherches, seul l'état reçu de `S2` change.
- [ ] La deuxième recherche prouve qu'une alerte seule ne déclenche pas de trajet conseillé.
- [ ] Le retrait à 10h05 passe par l'action de l'administrateur.
- [ ] Le test vérifie que l'état de `S1` et `S4` reste « ouvert », sans désactivation.
- [ ] Le test échoue si les alertes sont volontairement ajoutées à un seul des deux trajets.
- [ ] Le test échoue si l'heure de passage remplace volontairement l'heure d'affichage pour filtrer les alertes.
- [ ] Le test échoue si une alerte terminée, retirée ou rattachée à `S9` est volontairement ajoutée.
- [ ] Le test échoue si une alerte désactive volontairement un sentier.
- [ ] Le nom du test contient `CASE_TRAIL_34`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
