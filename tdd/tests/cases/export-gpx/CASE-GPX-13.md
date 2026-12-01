# CASE-GPX-13 — Sans connexion, aucun fichier et invitation à se reconnecter

**Spécification :** `SPEC-GPX-02`
**Critère d'acceptation :** `AC-7`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'application ne fonctionne que connectée (`REQ-109`). Le fichier se prépare donc avant
de partir, avec du réseau. Si la connexion manque au moment du téléchargement, aucun
fichier n'est remis, même partiel, et un message invite à se reconnecter. Si cette règle
casse, l'utilisateur part avec un fichier tronqué, ou un ancien fichier, en croyant
avoir la trace complète.

## Cas

```gherkin
Étant donné Julien connecté dans le navigateur
Et un tracé validé « La Possession → Mafate »
Et aucun fichier dans le dossier de téléchargement du navigateur
Quand le navigateur passe hors connexion
Et que Julien appuie sur « Télécharger le fichier .gpx »
Alors aucun téléchargement ne démarre pendant 5 secondes
Et le dossier de téléchargement reste vide
Et le message de REQ-109 invite Julien à se reconnecter
Quand le navigateur retrouve la connexion
Et que Julien appuie de nouveau sur « Télécharger le fichier .gpx »
Alors le fichier « meteosport_la-possession_mafate_2027-01-15.gpx » est téléchargé
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re` |
| Tracé validé | « La Possession → Mafate », aller simple |
| Date du test (horloge du serveur) | 15/01/2027 (La Réunion) |
| Passage hors connexion | `setOffline(true)` du contexte Playwright, après la validation |
| Attente d'un téléchargement | 5 secondes |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Téléchargements hors connexion | 0 | aucune réponse du serveur |
| Fichiers dans le dossier de téléchargement hors connexion | 0 | ni complet ni partiel |
| Message de `REQ-109` affiché | 1 | invitation à se reconnecter |
| Téléchargements après retour de la connexion | 1 | témoin : le tracé validé est toujours dans la session |

## Ce que ce cas ne vérifie pas

- l'écran général hors connexion de l'application et sa détection, couverts par `CASE-ARCH-21` ;
- une coupure au milieu de la réponse : le serveur n'envoie le fichier qu'une fois produit et validé (`ADR-010`, point 15), ce qui est couvert côté serveur par `CASE-GPX-20` ;
- la session expirée pendant la coupure, couverte par `CASE-GPX-21` ;
- le texte exact du message de `REQ-109`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_13_sans_connexion_aucun_fichier`
**Fichier :** e2e/tests/gpx/case-gpx-13.spec.ts

## Revue du test automatisé

- [ ] Le test passe par l'interface, sur les images lancées par Docker Compose.
- [ ] Le test coupe la connexion après la validation et juste avant l'appui sur le bouton.
- [ ] Le test écoute l'événement de téléchargement de Playwright et vérifie le dossier de téléchargement.
- [ ] Le test garde le second téléchargement, après retour de la connexion, comme témoin.
- [ ] Le test échoue si l'interface volontairement remet un fichier conservé d'un téléchargement précédent.
- [ ] Le nom du test contient `CASE_GPX_13`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
