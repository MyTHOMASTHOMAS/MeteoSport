# CASE-GPX-02 — Aucun fichier sans tracé validé

**Spécification :** `SPEC-GPX-01`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Seul un tracé validé peut être téléchargé (`REQ-011`). La validation est le moment où
l'utilisateur prend connaissance des alertes et du verdict. Si cette règle casse, un
fichier peut partir sur la montre sans que l'utilisateur ait vu qu'un sentier est
désactivé ou que le verdict est défavorable.

## Cas

```gherkin
Étant donné Julien connecté
Et une recherche « La Possession → Mafate » affichée, trajet choisi sur S1 puis S2
Et aucun tracé validé dans la session
Quand Julien demande le fichier .gpx
Alors aucun fichier n'est remis
Et un message l'invite à valider un tracé

Étant donné S2 désactivé par sa règle « radier submersible »
Et Julien qui demande la validation du trajet choisi sans confirmer
Et la réponse « confirmation requise »
Quand Julien demande le fichier .gpx
Alors aucun fichier n'est remis
Et un message l'invite à valider un tracé
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re` |
| Trajet choisi | S1 puis S2 |
| État de S2 dans la seconde situation | désactivé (règle « radier submersible ») |
| Demande de validation de la seconde situation | sans confirmation |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Fichiers remis | 0 sur 2 | aucun tracé validé dans les deux situations |
| Réponses avec un en-tête de pièce jointe | 0 sur 2 | aucun fichier, même vide |
| Réponses avec un message non vide | 2 sur 2 | le message invite à valider un tracé |
| Tracé validé après une demande non confirmée | aucun | « confirmation requise » ne valide rien |

## Ce que ce cas ne vérifie pas

- l'annulation d'une validation après une modification, couverte par `CASE-GPX-04` ;
- la confirmation et le rappel des alertes, couverts par `CASE-GPX-03` ;
- l'accès sans session, couvert par le test du registre des routes (`ADR-011`, point 18) et `CASE-AUTH-11` ;
- l'absence du bouton de téléchargement dans l'interface (maquette `ECR-TRAIL-05`), sans critère dans la spec ;
- le texte exact du message et le code de réponse.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_02_aucun_fichier_sans_trace_valide`
**Fichier :** server/tests/tests-integration/gpx/case-gpx-02.test.ts

## Revue du test automatisé

- [ ] Le test affiche bien une recherche dans la session avant chaque demande de fichier.
- [ ] Le test vérifie que la réponse n'a ni en-tête `Content-Disposition: attachment` ni contenu GPX.
- [ ] Le test vérifie que la réponse porte un message non vide.
- [ ] Le test vérifie qu'après la réponse « confirmation requise », la session ne contient aucun tracé validé.
- [ ] Le test échoue si le téléchargement exporte volontairement le trajet choisi de la dernière recherche faute de tracé validé.
- [ ] Le nom du test contient `CASE_GPX_02`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
