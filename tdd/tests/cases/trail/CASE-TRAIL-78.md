# CASE-TRAIL-78 — Erreurs signalées dans le formulaire de suggestion

**Spécification :** `SPEC-TRAIL-04`
**Critère d'acceptation :** `AC-5` et `AC-6` (interface) ; cas limites 2, 3, 6, 8 et 9
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Si une saisie de la suggestion est invalide, le formulaire montre quoi corriger et
n'envoie pas la recherche (`REQ-001`, `REQ-010`). Si cette règle casse,
l'utilisateur ne comprend pas pourquoi il ne reçoit aucune trace. Un refus du
serveur doit aussi être affiché (contrainte 4). Contrôler l'heure et les filtres
comme dans la recherche départ → arrivée est une décision de l'équipe.

## Cas

```gherkin
Étant donné un utilisateur connecté, sur un formulaire de suggestion ouvert le 15/01/2027 à 07h30
Et un formulaire valide, rétabli avant chaque erreur

# Erreurs communes, en mode distance
Quand il saisit une seule erreur à la fois et lance la recherche :
  | n° | champ concerné   | saisie               |
  | 1  | départ           | vide                 |
  | 2  | heure de départ  | vidée                |
  | 3  | heure de départ  | remplacée par 07h29  |
  | 4  | dénivelé accepté | 0                    |
  | 5  | dénivelé accepté | -100                 |
  | 6  | dénivelé accepté | « beaucoup »         |
Alors aucune recherche n'est envoyée, et le champ concerné est visible et signalé avec un message

# Plage de distance
Quand il saisit séparément chaque plage et lance la recherche :
  | n° | minimum  | maximum  |
  | 7  | vide     | 50       |
  | 8  | 40       | vide     |
  | 9  | 0        | 50       |
  | 10 | 40       | 0        |
  | 11 | -1       | 50       |
  | 12 | 40       | -1       |
  | 13 | « long » | 50       |
  | 14 | 40       | « long » |
  | 15 | 50       | 40       |
Alors aucune recherche n'est envoyée, et la plage de distance est signalée avec un message

# Erreurs communes, en mode niveau
Quand il refait les essais 1, 3 et 4 dans le mode par niveau
Alors aucune recherche n'est envoyée, et le champ concerné est visible et signalé avec un message

# Distance invalide masquée
Quand il saisit une distance de 50 à 40 km, passe au mode par niveau et lance la recherche
Alors une seule recherche est envoyée, avec le niveau et sans distance
Et aucune erreur de distance n'est affichée

# Refus du serveur, puis correction
Étant donné un nouveau formulaire valide en mode distance
Quand il lance la recherche et que le serveur refuse le départ, hors de La Réunion
Alors le message reçu est affiché et toutes ses saisies sont conservées
Et aucune trace n'est affichée
Quand il choisit un autre départ et relance la recherche, qui est acceptée
Alors le message de refus n'est plus affiché
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge simulée | 15/01/2027 à 07h30 (La Réunion, UTC+4) ; test exécuté en UTC |
| Formulaire valide en mode distance | « La Possession », 08h00 (heure modifiée), aller simple, de 40 à 50 km, dénivelé accepté de 500 m |
| Formulaire valide en mode niveau | mêmes critères, avec « intermédiaire » au lieu de la distance |
| Options au départ | repliées si l'écran les présente ainsi |
| Refus simulé | « Choisissez un départ situé à La Réunion » |
| Nouveau départ | « Cilaos » |
| Autres réponses du serveur | simulées : recherche acceptée |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Saisies invalides essayées | 18 | 6 communes + 9 plages + 3 en mode niveau |
| Recherches envoyées pour ces 18 saisies | 0 | chaque erreur bloque l'envoi |
| Plage de l'essai 15 | refusée | 50 > 40 |
| Recherches envoyées avec la distance masquée | 1 | seul le mode par niveau est contrôlé et envoyé |
| Recherches envoyées dans la dernière partie | 2 | 1 refusée, puis 1 acceptée |
| Traces affichées après le refus | 0 | la réponse n'en contient pas |

## Ce que ce cas ne vérifie pas

- les mêmes contrôles par le serveur, couverts par `CASE-TRAIL-33` et `CASE-TRAIL-41` ;
- une demande qui contient la distance et le niveau, refusée par le serveur selon `CASE-TRAIL-52` ;
- les critères envoyés par un formulaire valide, couverts par `CASE-TRAIL-67` ;
- les erreurs du formulaire départ → arrivée, couvertes par `CASE-TRAIL-62` ;
- une heure mal écrite, que le champ de saisie peut empêcher ; son refus par le serveur est couvert par `CASE-TRAIL-33` ;
- l'absence de trace pour une demande valide, couverte par `CASE-TRAIL-79` ;
- le champ associé au message du serveur et la formulation exacte des messages du formulaire.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_78_erreurs_du_formulaire_de_suggestion`
**Fichier :** web/tests/tests-composants/trail/case-trail-78.test.tsx

## Revue du test automatisé

- [ ] Le test s'exécute en UTC, avec l'horloge simulée fixée à 07h30 à La Réunion.
- [ ] Le test rétablit un formulaire valide avant chaque essai et le remplit comme le ferait l'utilisateur.
- [ ] Chaque formulaire valide peut être envoyé : les erreurs ne viennent donc pas d'un autre champ.
- [ ] Si un champ numérique empêche d'écrire du texte, le test vérifie qu'il est signalé comme invalide, même si le champ est facultatif.
- [ ] Le test vérifie que chaque message est associé au bon champ ou à la plage, y compris pour un lecteur d'écran.
- [ ] Les erreurs du dénivelé sont visibles, même si les options étaient repliées.
- [ ] Le test remplit vraiment la distance invalide avant de changer de mode.
- [ ] Après le refus, le test vérifie le message et chaque saisie conservée. Après la correction, il vérifie la nouvelle recherche et l'absence du message.
- [ ] Le test échoue si l'un des contrôles du formulaire est volontairement supprimé, sauf celui d'un maximum nul ou négatif quand le contrôle de l'ordre le refuse déjà.
- [ ] Le test échoue si un contrôle commun est volontairement absent du mode par niveau.
- [ ] Le test échoue si une distance masquée bloque volontairement le mode par niveau ou est envoyée.
- [ ] Le test échoue si le refus du serveur est volontairement ignoré ou efface les saisies.
- [ ] Le nom du test contient `CASE_TRAIL_78`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
