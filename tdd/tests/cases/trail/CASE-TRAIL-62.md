# CASE-TRAIL-62 — Erreurs signalées dans le formulaire départ → arrivée

**Spécification :** `SPEC-TRAIL-01`
**Critère d'acceptation :** `AC-4` (interface) ; cas limites 1 à 4 et 6
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Quand une saisie est incomplète ou invalide, le formulaire montre le champ à
corriger et ne lance pas la recherche (`REQ-001`, `REQ-002`). Si cette règle casse,
l'utilisateur ne sait pas quoi corriger. Si le serveur refuse un lieu hors de La
Réunion (contrainte 4), son message doit aussi s'afficher. Refuser une heure
modifiée déjà passée et exiger un dénivelé positif sont des décisions de l'équipe,
comme refuser un aller-retour vers le point de départ (`P-14`).

## Cas

```gherkin
Étant donné un utilisateur connecté, sur un formulaire ouvert le 15/01/2027 à 07h30
Et tous les champs remplis avec des valeurs valides
Et ce formulaire rétabli avant chaque erreur du tableau

# Erreurs trouvées dans le formulaire
Quand il saisit une seule erreur à la fois et lance la recherche :
  | n° | champ concerné   | saisie                                     |
  | 1  | départ           | vide                                       |
  | 2  | arrivée          | vide                                       |
  | 3  | arrivée          | identique au départ, en aller simple       |
  | 4  | arrivée          | identique au départ, en aller-retour       |
  | 5  | heure de départ  | vidée                                      |
  | 6  | heure de départ  | remplacée par 07h29                        |
  | 7  | dénivelé accepté | vide                                       |
  | 8  | dénivelé accepté | 0                                          |
  | 9  | dénivelé accepté | -100                                       |
  | 10 | dénivelé accepté | « beaucoup »                               |
Alors aucune recherche n'est envoyée
Et le champ concerné est signalé avec un message
Et le message de l'essai 3 invite à choisir l'aller-retour ou une autre arrivée
Et celui de l'essai 4 invite à choisir une autre arrivée ou la suggestion de trace

# Correction après le dernier essai
Quand il remplace « beaucoup » par 500 et relance la recherche
Alors le champ du dénivelé n'est plus signalé
Et une seule recherche est envoyée

# Lieu refusé par le serveur
Étant donné un nouveau formulaire valide
Quand il lance la recherche et que le serveur refuse l'arrivée, hors de La Réunion
Alors le message reçu est affiché
Et toutes ses saisies sont conservées
Et aucun itinéraire n'est affiché
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge simulée | 15/01/2027 à 07h30 (La Réunion, UTC+4) |
| Fuseau du test | UTC |
| Formulaire valide | « La Possession » → « Mafate », aller simple, 08h00 (heure modifiée), dénivelé accepté de 500 m |
| Réponse après la correction | simulée : recherche acceptée |
| Réponse pour le lieu refusé | simulée : refus avec le message « Choisissez une arrivée située à La Réunion » |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Recherches envoyées pendant les essais 1 à 10 | 0 | 10 saisies invalides |
| Champ signalé pendant chaque essai | 1, le champ concerné | une seule erreur par essai |
| Heure 07h29 | refusée | 07h29 < 07h30 |
| Recherches envoyées après la correction | 1 | 500 > 0 et tous les autres champs sont valides |
| Recherches envoyées avec le nouveau formulaire | 1, refusée par le serveur | le formulaire est complet ; seul le serveur refuse le lieu |
| Itinéraires affichés après ce refus | 0 | la réponse n'en contient pas |

## Ce que ce cas ne vérifie pas

- les contrôles faits par le serveur, couverts par `CASE-TRAIL-04` ;
- l'heure non modifiée et remise à jour au lancement, couverte par `CASE-TRAIL-01` ;
- une heure mal écrite, que le champ de saisie peut empêcher ; son refus par le serveur est couvert par `CASE-TRAIL-04` ;
- les erreurs du formulaire de suggestion, couvertes par `CASE-TRAIL-78` ;
- le champ associé au message du serveur : les signatures prévoient une réponse qui contient seulement ce message ;
- les contraintes bloquantes et le parcours proche, couverts par `CASE-TRAIL-65` ;
- la façon de saisir un lieu et la formulation exacte des messages du formulaire.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_62_erreurs_signalees_dans_le_formulaire`
**Fichier :** web/tests/tests-composants/trail/case-trail-62.test.tsx

## Revue du test automatisé

- [ ] Le test s'exécute en UTC, avec l'horloge simulée fixée à 07h30 à La Réunion.
- [ ] Le test rétablit un formulaire valide avant chacun des 10 essais et ne change qu'une saisie à la fois ; à l'essai 4, il choisit aussi l'aller-retour.
- [ ] Le test remplit le formulaire comme le ferait l'utilisateur, sans changer directement son état.
- [ ] Si un champ numérique empêche d'écrire « beaucoup », le test vérifie qu'il reste vide et signalé comme invalide.
- [ ] Le test vérifie que le message est associé au bon champ, y compris pour un lecteur d'écran, et pas seulement qu'un message existe.
- [ ] Le test distingue les messages des essais 3 et 4 et vérifie les deux solutions proposées par chacun.
- [ ] Le test vérifie qu'aucune recherche n'est envoyée pendant les 10 essais.
- [ ] Après la correction, le test vérifie que le champ n'est plus signalé et qu'une seule recherche est envoyée.
- [ ] Après le refus du serveur, le test vérifie que le message reçu est affiché et que toutes les saisies sont conservées.
- [ ] Le test échoue si l'un des contrôles du formulaire est volontairement supprimé.
- [ ] Le test échoue si le refus du serveur est volontairement ignoré ou efface les saisies.
- [ ] Le nom du test contient `CASE_TRAIL_62`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
