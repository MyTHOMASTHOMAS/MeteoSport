# CASE-GPX-18 — Import sur chaque appareil de test (fiche de recette manuelle)

**Spécification :** `SPEC-GPX-03`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation (recette manuelle)
**Niveau de risque :** critique

## Ce que ce cas protège

Un fichier conforme au schéma n'est utile que si les montres et GPS l'acceptent et
l'affichent correctement (`REQ-110`, objectif 4). L'équipe importe donc les fichiers
du panel pilote sur chacun de ses appareils de test et vérifie que le tracé s'affiche,
qu'il suit les sentiers et que la distance correspond à celle de l'application. Cet
import ne s'automatise pas (`ADR-011`, point 17). Si cette règle casse, le fichier est
valide sur le papier mais inutilisable au départ du sentier.

## Cas

```gherkin
Étant donné la liste des appareils de test de l'équipe
Et les 6 fichiers du panel pilote : La Possession → Mafate, Roche Écrite et Piton des Neiges, chacun en aller simple et en aller-retour
Et la tolérance de distance lue dans les paramètres de l'application
Quand l'équipe importe chaque fichier sur chaque appareil
Alors l'import se termine sans erreur
Et le tracé affiché suit les sentiers du parcours
Et le nom du parcours s'affiche avec ses accents
Et les points d'eau s'affichent avec « indicatif » dans leur nom
Et l'écart entre la distance de l'appareil et celle de l'application ne dépasse pas la tolérance de distance
```

## Données

| Élément | Valeur |
|---|---:|
| Appareils de test | liste non fixée (`SPEC-GPX-03`, « Ce qui n'est pas défini » ; `ARB-GPX-01`/`02`) |
| Fichiers par appareil | 6 |
| Tolérance de distance | 2 % (hypothèse, valeur finale à la recette, `SPEC-ARCH-05`) |
| Plafond de points | plus petit plafond constaté sur les appareils (à relever pendant cette recette) |
| Fiche à remplir pour chaque appareil | modèle, version du logiciel, date, fichier importé, résultat, distance affichée, remarques (`ADR-011`, point 17) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Imports par appareil | 6 sans erreur | 3 parcours × 2 formes |
| Écart de distance relatif | ≤ 2 % | \|distance appareil − distance application\| ÷ distance application |
| Exemple : distance application de 12,40 km | appareil entre 12,152 et 12,648 km | 12,40 × 0,98 et 12,40 × 1,02 |
| Nombre maximal de points accepté | relevé par appareil | sert à fixer le plafond (`ADR-010`) |

## Ce que ce cas ne vérifie pas

- la conformité au schéma, couverte par `CASE-GPX-16` ;
- l'échappement et l'encodage dans le fichier, couverts par `CASE-GPX-17` ;
- les appareils autres que ceux de test, non demandés (`CR-001/Q19`) ;
- le transfert du fichier vers la montre (câble, application du fabricant), hors application ;
- un dépassement de tolérance imposé par le plafond sur un sentier en lacets : il ne fait pas échouer la production, mais déclenche l'ajustement des paramètres de simplification à la recette (`SPEC-GPX-03` cas limite 6).

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_18_import_appareils_de_test` (seulement si l'équipe retient un fichier de test marqué `todo`)
**Fichier :** aucun test automatisé ; fiche de recette par appareil sous `tdd/docs/` (chemin et prise en compte par `npm run tracabilite` à fixer, sommaire § 4)

## Revue du test automatisé

- [ ] Une fiche existe pour chaque appareil de la liste arrêtée par l'équipe.
- [ ] Chaque fiche couvre les 6 fichiers du panel pilote.
- [ ] Chaque fiche indique la distance de l'application, la distance de l'appareil et l'écart calculé.
- [ ] Chaque fiche signale si le nom d'un point d'eau est tronqué au point de perdre « indicatif » (`ADR-010`).
- [ ] Chaque fiche relève le nombre maximal de points accepté par l'appareil.
- [ ] Les fichiers importés sont ceux de la version livrée, produits avec les paramètres de la recette.
- [ ] Toute anomalie est corrigée avant la démonstration au client (cas limite 2).

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
