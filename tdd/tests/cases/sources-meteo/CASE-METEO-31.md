# CASE-METEO-31 — Source en panne ou absence de connexion

**Spécification :** `SPEC-METEO-06`
**Critère d'acceptation :** `AC-7` ; cas limites 7 et 8
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Une source en panne et une absence de connexion sont deux situations différentes
(`REQ-103`, `REQ-109`). Si une source est en panne, la page reste affichée avec un
message sur la donnée concernée. Sans connexion, un écran général invite à se
reconnecter. Si cette règle casse, l'utilisateur peut chercher un problème de réseau
qui n'existe pas, ou voir d'anciennes données alors qu'il est hors connexion.

## Cas

```gherkin
Étant donné un utilisateur connecté qui ouvre la page du « Spot Témoin »
Et ces réponses du serveur, reçues dans cet ordre :
  | étape | réponse du serveur                                                         |
  | 1     | prévisions de 24 °C ; données marines en panne, sans donnée antérieure     |
  | 2     | aucune réponse : l'appareil n'a pas de connexion                           |
  | 3     | prévisions de 26 °C ; données marines en panne, sans donnée antérieure     |
  | 4     | prévisions, vigilances et données marines en panne, sans donnée antérieure |

Quand la page est chargée à l'étape 1, puis rechargée depuis l'application à chaque étape suivante
Alors l'affichage est :
  | étape | page du spot | température | message de panne                      | écran d'absence de connexion |
  | 1     | oui          | 24 °C       | données marines du « Spot Témoin »    | non                          |
  | 2     | non          | aucune      | aucun                                 | oui                          |
  | 3     | oui          | 26 °C       | données marines du « Spot Témoin »    | non                          |
  | 4     | oui          | aucune      | trois messages, un par type de donnée | non                          |
Et à l'étape 2, l'écran invite l'utilisateur à se reconnecter
Et à l'étape 2, aucune donnée ni aucun message des étapes précédentes n'est affiché
Et à l'étape 3, l'écran d'absence de connexion a disparu
```

## Données

| Élément | Valeur |
|---|---:|
| Réponses des étapes 1, 3 et 4 | réponses normales du serveur (code `200`), avec les pannes dans leur contenu |
| Étape 2 | appel interrompu sans réponse du serveur, avec le réseau simulé |
| Vérification du serveur (`GET /api/sante`) | réussie aux étapes 1, 3 et 4 ; sans réponse à l'étape 2 |
| Noms des messages de panne | zone « Côte Ouest » et « Spot Témoin » pour les prévisions et les vigilances ; « Spot Témoin » pour les données marines |
| Autres données des étapes 1 et 3 | disponibles et à jour |
| Nom et position du spot | présents aux étapes 1, 3 et 4 |
| Session | valide pendant tout le test |
| Taille de l'écran | mobile, 360 px de large |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Étapes avec la page du spot | 3 sur 4 | 1, 3 et 4 |
| Étapes avec l'écran d'absence de connexion | 1 sur 4 | seulement l'étape 2 |
| Messages de panne | 1, 0, 1 et 3 | un par type de donnée en panne, seulement si le serveur répond |
| Températures affichées | 24 °C, aucune, 26 °C et aucune | l'étape 2 cache les données ; l'étape 3 contient une nouvelle valeur |
| Étapes avec les deux types d'affichage | 0 sur 4 | un message de panne et l'écran d'absence de connexion ne sont jamais affichés ensemble |

## Ce que ce cas ne vérifie pas

- la même différence dans un vrai navigateur, couverte par `CASE-ARCH-21` ;
- un serveur arrêté ou inaccessible (`502` ou `504`), qui demande un troisième affichage (`ADR-006`) ;
- une session expirée, couverte par `CASE-AUTH-74` ;
- le contenu des réponses pendant une panne, couvert par `CASE-METEO-27`, et le nom des éléments, couvert par `CASE-METEO-30` ;
- l'affichage des dates, des valeurs gardées et des autres messages, couvert par `CASE-METEO-43` ;
- la formulation exacte des textes, les couleurs et les icônes.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_31_source_en_panne_ou_absence_de_connexion`
**Fichier :** web/tests/tests-composants/meteo/case-meteo-31.test.tsx

## Revue du test automatisé

- [ ] Le test utilise le vrai client HTTP de l'application ; seul le réseau est simulé.
- [ ] Les quatre étapes utilisent la même application, sans la recréer.
- [ ] L'étape 2 simule une absence de réponse, et non un code d'erreur du serveur.
- [ ] Après l'étape 2, le test utilise l'action de l'écran pour réessayer ou le retour de connexion.
- [ ] Le test vérifie la présence et l'absence des deux affichages à chaque étape.
- [ ] À l'étape 2, le test vérifie que les données ne restent pas visibles ou lisibles derrière l'écran.
- [ ] Les textes permettent de comprendre les deux situations sans les couleurs ni les icônes.
- [ ] Le test échoue si une panne affiche volontairement l'écran d'absence de connexion, même à l'étape 4.
- [ ] Le test échoue si l'absence de connexion est volontairement affichée comme une panne de source.
- [ ] Le test échoue si les 24 °C restent volontairement affichés à l'étape 2 ou 3.
- [ ] Le test échoue si l'écran d'absence de connexion reste volontairement affiché à l'étape 3.
- [ ] Le nom du test contient `CASE_METEO_31`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
