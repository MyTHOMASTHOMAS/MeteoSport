# CASE-ADMIN-01 — Contrôle d'accès administrateur (R-16, REQ-106) et borne fonctionnelle de l'espace d'administration (REQ-023)

**Spécification :** `SPEC-ADMIN-01`
**Critère d'acceptation :** `AC-1`, `AC-2`, `AC-3`, `AC-4`, `AC-5`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-003`, `ADR-004`, `ADR-011`

## Ce que ce cas protège

L'espace et les routes d'administration (`/api/admin/...`) doivent être strictement réservés aux comptes disposant du rôle `administrateur` (`REQ-106`, `R-16`). Un utilisateur anonyme (`401`), un utilisateur authentifié ordinaire ou un ancien administrateur dont le rôle vient d'être retiré (`403` dès la requête suivante) ne doit ni consulter ni déclencher aucune action d'administration. En outre, conformément à la borne `REQ-023` (phrase 2), l'espace d'administration CDC se limite aux statuts des sentiers et aux alertes, sans exposer de gestion des critères de sécurité du panel pilote ni d'écran d'import des référentiels (`REQ-032`).

## Cas

```gherkin
Étant donné l'application Express démarrée sur "db-test" avec le registre unique des routes
Et trois profils : un visiteur non authentifié, un utilisateur ordinaire et un administrateur authentifié
Quand chacun sollicite les routes d'administration du registre ("/api/admin/sentiers/:id/forcage", "/api/admin/alertes", "/api/admin/alertes/:id")
Alors le visiteur non authentifié reçoit HTTP 401 avec "{ message }" et "Clear-Site-Data: \"cache\"" (AC-5)
Et l'utilisateur ordinaire reçoit HTTP 403 avec "{ message }" (AC-2)
Et lorsque le rôle "administrateur" est retiré en base à l'administrateur, sa requête suivante reçoit immédiatement HTTP 403 sans déconnexion préalable (ADR-004)
Et l'administrateur authentifié accède aux opérations autorisées (AC-1)
Et le registre des routes "/api/admin/..." ne propose aucune route CDC portant sur la modification des critères du panel pilote (REQ-023) ni sur l'import des référentiels (REQ-032) (AC-3, AC-4)
```

## Données

| Élément | Valeur |
|---|---:|
| Routes d'administration CDC vérifiées | `PUT`/`DELETE /api/admin/sentiers/:id/forcage`, `GET`/`POST /api/admin/alertes`, `PUT`/`DELETE /api/admin/alertes/:id` |
| Comptes de test (`db-test`) | Anonyme (sans cookie) ; ordinaire (`role = 'utilisateur'`) ; admin (`role = 'administrateur'`) |
| Transition de rôle testée | `UPDATE comptes SET role = 'utilisateur'` entre deux requêtes consécutives de la même session |
| Actions hors périmètre CDC | Critères sécurité panel pilote (`REF`, `REQ-023` p.1) ; import CLI référentiels (`REF`, `REQ-032`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Statut HTTP visiteur non authentifié (`AC-5`) | `401` (`{ message }` + `Clear-Site-Data: "cache"`) | Contrôle sur 100 % des routes `administrateur` du registre |
| Statut HTTP compte ordinaire (`AC-2`) | `403` (`{ message }`) | Vérification systématique via le registre unique (`ADR-011` pt 18) |
| Statut HTTP après retrait immédiat du rôle admin | `403` dès requête `N+1` | Relecture du compte en base à chaque requête (`ADR-004`) |
| Routes admin CDC sur critères panel pilote / import `REF` | `0` | Inspection du registre des routes |

## Ce que ce cas ne vérifie pas

- Le cloisonnement RGPD empêchant l'administrateur d'accéder aux données personnelles des utilisateurs → `CASE-AUTH-40` (`SPEC-AUTH-08`) ;
- L'extension technique assumée `/api/admin/parametres` (`ADR-003` Option C hors `REQ-023`) → `CASE-ARCH-16`, `CASE-ARCH-17` ;
- Les règles métier du forçage d'état et des alertes → `CASE-ADMIN-02`, `CASE-ADMIN-03`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ADMIN_01_acces_espace_et_perimetre_administrateur`
**Fichier :** `server/tests/tests-integration/admin/case-admin-01.test.ts`

## Revue du test automatisé

- [ ] Le test parcourt toutes les routes `administrateur` du registre unique avec anonyme (`401`), utilisateur ordinaire (`403`) et administrateur (`AC-1`, `AC-2`, `AC-5`).
- [ ] Le test vérifie la prise d'effet immédiate du retrait du rôle administrateur dès la requête suivante.
- [ ] Le test vérifie l'absence de route d'administration pour les critères de sécurité du panel pilote et l'import de référentiels (`AC-3`, `AC-4`).
- [ ] Le test échoue si une route `/api/admin/...` devient accessible sans le rôle `administrateur` ou avec session anonyme.
- [ ] Le nom du test contient `CASE_ADMIN_01`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

