# CASE-ARCH-21 — Détection du mode hors connexion (REQ-109) vs panne d'une source externe (R-07 / GET /api/sante)

**Spécification :** `SPEC-ARCH-06`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-006`, `ADR-011`

## Ce que ce cas protège

L'application fonctionne uniquement connectée (`REQ-109`, Contrainte 6) : en perte de réseau côté client (mode avion), elle doit afficher immédiatement son écran dédié invitant à se reconnecter, sans tenter de calcul ni afficher de données périmées cachées. À l'inverse, lorsque le réseau client fonctionne (`GET /api/sante` répond `200`), mais qu'une source météo externe est en panne (`R-07`), l'application ne doit jamais masquer les messages sectoriels `SPEC-METEO-06` par l'écran hors connexion `REQ-109`.

## Cas

```gherkin
Étant donné un utilisateur authentifié naviguant dans l'application MeteoSport sous Playwright
Quand le contexte navigateur passe en mode hors ligne ("context.setOffline(true)") et qu'une navigation ou action est tentée
Alors l'écran dédié hors connexion ("REQ-109") s'affiche en invitant l'utilisateur à se reconnecter, sans aucune donnée métier simulée ou calculée hors ligne
Quand la connexion revient ("context.setOffline(false)") et que la sonde "GET /api/sante" répond 200
Alors l'écran hors connexion disparaît et l'application reste accessible (y compris lorsqu'une source externe serveur est simulée coupée, qui affiche uniquement le message "SPEC-METEO-06")
```

## Données

| Élément | Valeur |
|---|---:|
| Simulation coupure réseau | `context.setOffline(true)` sous Playwright (`ADR-011`) |
| Sonde serveur | `GET /api/sante` (`ADR-006`, statut `200`) |
| Distinction critique | Perte réseau client (`REQ-109`) ≠ erreur `502`/`504` ≠ panne source externe (`SPEC-METEO-06`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Écran `REQ-109` affiché en mode avion | `OUI` | Présence de l'écran hors connexion + zéro calcul hors ligne |
| Écran `REQ-109` affiché en panne source externe seule | `NON` | Affichage du message sectoriel `SPEC-METEO-06` |

## Ce que ce cas ne vérifie pas

- La purge du stockage et des caches lors de la déconnexion ou suppression de compte → `CASE-ARCH-22` ;
- Les libellés détaillés d'indisponibilité de chaque source externe (`R-07`) → `CASE-METEO-*`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_21_offline_screen_vs_external_source_outage`
**Fichier :** `e2e/tests/arch/case-arch-21.spec.ts`

## Revue du test automatisé

- [ ] Le test simule la coupure réseau réelle avec `setOffline(true)` et vérifie l'affichage de l'écran dédié `REQ-109`.
- [ ] Le test vérifie le rétablissement à `setOffline(false)` via `GET /api/sante`.
- [ ] Le test vérifie qu'une source externe coupée côté serveur n'affiche pas l'écran hors connexion `REQ-109`.
- [ ] Le test échoue si le mode avion affiche une page blanche ou une erreur brute du navigateur.
- [ ] Le nom du test contient `CASE_ARCH_21`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

