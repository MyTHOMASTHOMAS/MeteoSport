# CASE-ARCH-17 — Refus bloquant d'une configuration invalide (Zod / métier) ou d'un chevauchement de zones météo

**Spécification :** `SPEC-ARCH-05`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-002`, `ADR-003`, `ADR-007`

## Ce que ce cas protège

Une configuration corrompue ou incohérente (variable d'environnement manquante/hors bornes au démarrage, paramètre métier négatif ou paliers VMA non croissants avec trou à l'enregistrement, ou deux zones météo du découpage `REQ-108` dont l'intersection géométrique d'intérieur ou d'altitude est non nulle) doit être rejetée de manière explicite et déterministe, sans laisser tourner une application silencieusement faussée. En revanche, une frontière 2D partagée (aire intérieure commune nulle) ou des tranches altimétriques contiguës (`< 1500 m` et `≥ 1500 m`) sont légitimes et doivent être acceptées (`SPEC-METEO-02`).

## Cas

```gherkin
Étant donné une configuration de démarrage ou une requête d'administration contenant une anomalie :
  - soit une variable d'environnement requise manquante ou invalide au schéma Zod
  - soit un paramètre métier incohérent (âge max <= 0 ou paliers VMA avec recouvrement/trou)
  - soit deux polygones météo partageant une aire intérieure commune non nulle (et même tranche d'altitude)
Quand le démarrage de l'application ou la route d'administration valide la configuration
Alors l'opération échoue avec un refus bloquant et un message explicite précisant la clé ou les zones en conflit
Et en cas de frontière 2D partagée (aire intérieure nulle) ou de tranches d'altitude "< 1500 m" et ">= 1500 m" contiguës, le démarrage réussit sans faux positif
```

## Données

| Élément | Valeur |
|---|---:|
| Cas de rejet | Config Zod invalide au démarrage ; scalaire métier `<= 0` ou palier VMA disjoint ; chevauchement intérieur de 2 polygones GeoJSON |
| Cas d'acceptation (limites) | Frontière 2D partagée (`aire(intersection) === 0`) ; tranches contiguës `[0, 1500[` et `[1500, +∞[` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Cas invalides acceptés | `0` | Erreur Zod explicite ou erreur HTTP `400` (ancienne valeur conservée en base) |
| Chevauchements acceptés au démarrage | `0` | Vérification géométrique/altimétrique au chargement |
| Faux positifs sur frontière contiguë | `0` | Validation tolérant intersection de dimension `<= 1` (ligne/point) |

## Ce que ce cas ne vérifie pas

- Le signalement d'une zone retirée → `CASE-ARCH-18` ;
- L'attribution déterministe d'un point situé exactement sur la frontière 2D (`ordre lexicographique`) → `CASE-METEO-*`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_17_invalid_config_and_zone_overlap_rejection`
**Fichier :** `server/tests/tests-integration/arch/case-arch-17.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie le refus explicite au démarrage d'une config Zod invalide et d'un chevauchement de zones météo.
- [ ] Le test vérifie le refus HTTP d'un paramètre métier invalide/incohérent tout en conservant l'ancienne valeur en base.
- [ ] Le test vérifie l'acceptation d'une frontière 2D partagée et de tranches `[min, max[` contiguës.
- [ ] Le nom du test contient `CASE_ARCH_17`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

