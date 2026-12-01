# CASE-REF-36 — Priorité du forçage administrateur R-08 et bascule vers la source à son échéance ou retrait

**Spécification :** `SPEC-REF-06`
**Critère d'acceptation :** `AC-6`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-002`, `ADR-004`, `ADR-008`, `ADR-011`

## Ce que ce cas protège

Afin que les décisions manuelles de l'administrateur (`R-08`, `REQ-021`, y compris la saisie manuelle faute de source automatique `CDC §1`, `cas limite 8`) priment toujours sur les flux automatiques sans détruire l'historique externe (`cas limite 4`), un forçage actif en base `db-test` doit remplacer l'état issu de la source avec la date du forçage tout en conservant la donnée externe sous-jacente, et son expiration ou son retrait (`cas limite 9`) doit immédiatement restaurer l'évaluation de la source selon ses règles de fraîcheur.

## Cas

```gherkin
Étant donné la base "db-test" contenant le sentier S1 avec une source externe fraîche indiquant "ouvert" (MAJ 2026-06-15T06:00+04:00)
Et un forçage administrateur "fermé" posé sur S1 à 2026-06-15T08:00+04:00 avec expiration expire_le = 2026-06-15T18:00+04:00 (cas limites 4 et 8)
Quand l'état de S1 est résolu à Horloge = 2026-06-15T10:00+04:00 (forçage actif, TZ=UTC)
Alors S1 affiche l'état forcé "fermé" avec la date du forçage ("2026-06-15T08:00+04:00") tout en conservant la donnée source "ouvert" en base
Quand Horloge.maintenant() avance à 2026-06-15T19:00+04:00 (> expire_le, cas limite 9), ou que le forçage est retiré (retire_le renseigné)
Alors le forçage n'est plus actif et l'état de S1 redevient celui de la source externe selon sa fraîcheur ("ouvert" si fraîche, ou "inconnu — source indisponible" si source absente/périmée)
```

## Données

| Étape temporelle (`Horloge.maintenant()`, `TZ=UTC`) | Donnée externe `S1` (âge max `24 h`) | Forçage `R-08` (`expire_le = 18:00`) | Attendu sur `S1` |
|---|---|---|---|
| `10:00+04:00` (actif) | `"ouvert"` (`06:00`) conservé en base | Actif (`fermé` posé à `08:00`) | `"fermé"`, `estForcage = true`, date `08:00` |
| `19:00+04:00` (expiré `cas limite 9`) | `"ouvert"` (`06:00`, âge `13 h <= 24 h`) | Expiré (`19:00 > 18:00`) | Retour à `"ouvert"` source (`06:00`) |
| `19:00+04:00` sans source (saisie manuelle `CDC §1` retirée) | Aucune source externe | Expiré / retiré | Retour à `« aucune information d'état — disponible par défaut »` (ou `inconnu — source indisponible` si source antérieure périmée) |

## Résultat attendu, calculé à la main

| Phase | État effectif `S1` | Conservation donnée externe en base | Date affichée |
|---|---|---|---:|
| Pendant forçage actif | `"fermé"` (`estDesactive = true`) | Donnée `"ouvert"` intacte en table états | Date du forçage (`08:00`) |
| Après échéance ou retrait (avec source fraîche) | `"ouvert"` (`estDesactive = false`) | Donnée source lue à nouveau | Date source (`06:00`) |
| Après échéance ou retrait (sans source fraîche) | Pas d'état inventé (`R-07` / `R-02`) | — | Date dernière connue ou `null` |

## Ce que ce cas ne vérifie pas

- Les endpoints HTTP `PUT`/`DELETE /api/admin/sentiers/:id/forcage` et le masquage d'`auteur`/`motif` → `CASE-ADMIN-02` ;
- L'arbitrage quand deux sources automatiques se contredisent sans forçage → `CASE-REF-37`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_36_priorite_forcage_r08_conservation_source_et_retour_echeance`
**Fichier :** `server/tests/tests-integration/ref/case-ref-36.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie la priorité du forçage `R-08` (avec conservation en base de la donnée externe sous-jacente, `cas limite 4`).
- [ ] Le test vérifie le retour à la source externe (et à ses règles de fraîcheur si absente/périmée) à l'échéance ou après retrait (`cas limite 9`, `Horloge.maintenant()` sous `TZ=UTC`).
- [ ] Le nom du test contient `CASE_REF_36`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

