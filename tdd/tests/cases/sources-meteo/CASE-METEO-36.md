# CASE-METEO-36 — Mentions exigées par les sources affichées dans l'application

**Spécification :** `SPEC-METEO-01`
**Critère d'acceptation :** aucun AC dédié ; cas limite 4
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Certaines sources gratuites exigent une mention. Par exemple, Open-Meteo demande
d'être citée (licence CC BY 4.0). L'application affiche chaque mention exigée, à
part de celles des cartes (`REQ-113`, `ADR-006`). Si cette règle casse,
l'application ne respecte plus les conditions de la source et peut perdre le droit
de l'utiliser gratuitement.

## Cas

```gherkin
Étant donné un utilisateur connecté
Et ces mentions de sources de données, reçues du serveur dans trois situations séparées :
  | n° | mentions reçues                                            |
  | 1  | « Météo : Open-Meteo (CC BY 4.0) »                         |
  | 2  | « Météo : Open-Meteo (CC BY 4.0) » et « Données : Témoin » |
  | 3  | aucune                                                     |
Et la mention de carte « © Carte témoin », reçue dans les trois situations

Quand il ouvre le détail d'un itinéraire, puis la page d'un spot
Alors les mentions affichées en bas de chacun des deux écrans sont :
  | n° | mentions affichées                                         |
  | 1  | « Météo : Open-Meteo (CC BY 4.0) »                         |
  | 2  | « Météo : Open-Meteo (CC BY 4.0) » et « Données : Témoin » |
  | 3  | aucune                                                     |
Et chaque mention affichée est complète et visible sans ouvrir de menu
Et la mention de carte n'est jamais ajoutée à cette liste
Et la situation 3 n'affiche ni liste vide ni ancienne mention
```

## Données

| Élément | Valeur |
|---|---:|
| Mentions | réponses simulées du serveur ; l'application est affichée de nouveau pour chaque situation |
| Données de l'itinéraire et du spot | réponses simulées, complètes et à jour |
| Emplacement des mentions | pied de page de l'application connectée (`WEB-LAY-003`) |
| « Données : Témoin » et « © Carte témoin » | textes inventés pour le test |
| Taille de l'écran | mobile, 360 px de large |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Mentions sur chaque écran | 1, 2 et 0 | autant que de mentions de données reçues |
| Écrans vérifiés | 6 | 2 écrans × 3 situations |
| Mentions affichées sur les 6 écrans | 6 | (1 + 2 + 0) × 2 |
| Mentions de carte ajoutées à la liste | 0 | elles sont affichées à part |
| Listes vides ou anciennes mentions dans la situation 3 | 0 | aucune mention reçue |

## Ce que ce cas ne vérifie pas

- la même mention dans le catalogue et dans la configuration de l'application, couverte par `CASE-METEO-01` ;
- les autres conditions d'utilisation, vérifiées pendant la revue du catalogue avec le client ;
- l'affichage des mentions des cartes ;
- un échec du chargement des mentions : le comportement attendu n'est défini dans aucun document ;
- la mention d'Open-Meteo dans un vrai navigateur, demandée par l'`ADR-006` et l'`ADR-011` : cet écart est noté dans le sommaire ;
- les couleurs, la taille du texte et les liens.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_36_mentions_des_sources_affichees`
**Fichier :** web/tests/tests-composants/meteo/case-meteo-36.test.tsx

## Revue du test automatisé

- [ ] Le test affiche les vrais écrans dans la structure commune de l'application, avec son pied de page.
- [ ] Le test passe de l'itinéraire au spot dans l'application, sans la recharger.
- [ ] Le test vérifie le texte complet, le nombre de mentions et leur présence sur les deux écrans.
- [ ] Les mentions sont accessibles comme du texte, sans ouvrir de menu.
- [ ] Les mentions de données et de cartes sont deux listes distinctes dans les réponses simulées.
- [ ] Entre deux situations, aucune mention n'est gardée en mémoire par le test.
- [ ] Le test échoue si une mention est volontairement écrite dans le code au lieu de venir du serveur.
- [ ] Le test échoue si seule la première mention est volontairement affichée.
- [ ] Le test échoue si les mentions sont volontairement absentes de l'un des deux écrans.
- [ ] Le test échoue si la mention de carte est volontairement ajoutée à la liste des sources de données.
- [ ] Le nom du test contient `CASE_METEO_36`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
