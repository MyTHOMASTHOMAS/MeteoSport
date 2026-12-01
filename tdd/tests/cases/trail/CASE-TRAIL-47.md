# CASE-TRAIL-47 — Alerte absente de la page après sa fin ou son retrait

**Spécification :** `SPEC-TRAIL-08`
**Critère d'acceptation :** `AC-2` ; cas limites 1 à 3
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Sur la page d'un sentier, une alerte disparaît à la fin de sa durée ou dès son
retrait (`REQ-022`, `REQ-026`, `R-11`). Sans limite, elle reste jusqu'à son
retrait. Si cette règle casse, un danger en cours peut disparaître trop tôt, ou une
ancienne alerte peut rester affichée sans raison.

## Cas

```gherkin
Étant donné un utilisateur connecté
Et ces alertes de « S4 », créées par l'administrateur le 15/01/2027 à 08h00 :
  | alerte             | fin prévue            |
  | travaux            | le 15/01 à 18h00      |
  | chute de pierres   | sans limite           |
  | éboulement signalé | le 17/01 à 18h00      |

Quand l'administrateur retire « éboulement signalé » le 15/01 à 12h00, et « chute de pierres » le 20/01 à 11h00
Et que l'utilisateur consulte la page de « S4 » à chaque date indiquée
Alors les alertes de la page sont :
  | date et heure    | alertes                                            |
  | 15/01 à 10h00    | travaux, chute de pierres et éboulement signalé    |
  | 15/01 à 12h00    | travaux et chute de pierres                        |
  | 15/01 à 17h59    | travaux et chute de pierres                        |
  | 15/01 à 18h00    | chute de pierres                                   |
  | 20/01 à 10h59    | chute de pierres                                   |
  | 20/01 à 11h00    | aucune                                             |
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | réglée sur chaque date et heure du cas en 2027 (La Réunion, UTC+4) |
| Fuseau du test | UTC |
| Au moment d'un retrait | le retrait a lieu avant la consultation de la page |
| Autres alertes | aucune |
| Utilisateur | `julien@exemple.re`, rôle utilisateur seulement |
| Administrateur | `paul@exemple.re`, rôles utilisateur et administrateur |
| Sessions | une nouvelle connexion si nécessaire avant chaque consultation |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| « travaux » à 17h59 et à 18h00 | présente, puis absente | 17h59 < 18h00 ; à l'heure exacte de fin, l'alerte n'est plus en cours (`ADR-002`) |
| « éboulement signalé » le 15/01 à 12h00 | absente | elle est retirée, même si sa fin est prévue le 17/01 |
| « chute de pierres » le 20/01 à 10h59 et à 11h00 | présente, puis absente | sans limite, elle reste plus de 5 jours après sa création, puis elle est retirée |
| Alertes lors des six consultations | 3, 2, 2, 1, 1 et 0 | 3 au départ, puis 1 retirée, 1 terminée et 1 retirée |
| 15/01 à 18h00 en UTC | 14h00 le 15/01 | 18h00 − 4 h |

## Ce que ce cas ne vérifie pas

- toutes les alertes en cours et leur rattachement au bon sentier, couverts par `CASE-TRAIL-46` ;
- une page qui n'a aucune alerte en cours, couverte en détail par `CASE-TRAIL-49` ;
- la création, la modification et le retrait d'une alerte, couverts par `CASE-ADMIN-03` ;
- les mêmes durées sur un trajet, couvertes par `CASE-TRAIL-34` ;
- la disparition d'une alerte sur une page déjà ouverte, que la spec ne demande pas ;
- l'affichage des alertes à l'écran, couvert par `CASE-TRAIL-74`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_47_alerte_absente_apres_sa_fin_ou_son_retrait`
**Fichier :** server/tests/tests-integration/trail/case-trail-47.test.ts

## Revue du test automatisé

- [ ] Le test s'exécute en UTC et fait avancer l'horloge injectée, sans attente réelle.
- [ ] Les trois alertes sont créées avant la première consultation et les retraits passent par l'action de l'administrateur.
- [ ] Le test vérifie la liste complète des alertes à chacune des six consultations.
- [ ] Le test effectue les consultations dans l'ordre et demande de nouveau la page à chaque fois.
- [ ] Le test fait les consultations avec le compte de Julien, pas avec celui de Paul.
- [ ] Le test échoue si la fin prévue est volontairement ignorée, ou si l'alerte reste présente à 18h00.
- [ ] Le test échoue si une alerte retirée reste volontairement présente jusqu'à sa fin prévue.
- [ ] Le test échoue si une durée maximale est volontairement ajoutée aux alertes sans limite.
- [ ] Le test échoue si l'heure du poste ou de la base remplace volontairement l'horloge injectée.
- [ ] Le test échoue si les heures de fin sont volontairement lues en UTC.
- [ ] Le nom du test contient `CASE_TRAIL_47`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
