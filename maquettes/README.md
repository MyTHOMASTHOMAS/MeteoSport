# Maquette interactive

Prototype statique des 24 écrans décrits dans [`tdd/docs/maquette/`](../tdd/docs/maquette/sommaire.md), avec en plus la carte des spots (`ECR-PECHE-04`, facultative). Les couleurs et les composants viennent de la page « Composants » du fichier Figma.

**Toutes les données sont fictives** : états des sentiers, météo, marées, distances et tracés. Les fichiers `.gpx` exportés le rappellent et ne doivent pas être suivis sur le terrain. Ce dossier n'est pas le code de l'application.

## Lancer

Première fois, depuis la racine du dépôt :

```bash
npm install --prefix maquettes
```

Ensuite :

```bash
npm run maquette
```

La maquette s'ouvre sur http://localhost:5173/. Les fonds de carte demandent une connexion internet ; sans elle, les tracés restent affichés sur un fond neutre.

Contrôles, depuis `maquettes/` : `npm test`, `npm run lint`, `npm run build`.

## Barre de démo

La barre sombre en haut de l'écran ne fait pas partie de l'application. Elle change le rôle, le réseau et la vigilance majeure. Elle fait aussi expirer la session, lève le blocage de connexion, ouvre le catalogue des erreurs et réinitialise la démo.

Tout reste en mémoire : recharger la page remet aussi la démo à zéro. La date est celle du jour et l'heure est figée à 07:12, pour obtenir toujours les mêmes heures de passage.

## Scénarios

| Scénario | Étapes | Résultat |
|---|---|---|
| Inscription | « Créer un compte », 4 étapes | Profil facultatif, puis « Aujourd'hui » |
| Blocage | 5 connexions ratées, puis le bon mot de passe | Même message neutre |
| Comparateur (3 h) | Saint-Denis · Saint-Paul · La Possession · Cilaos | Trail · pêche · scores équivalents · aucune sortie |
| Trail à risque | Parcours pilote La Possession → Mafate | Radier déclenché, verdict à risque, Roche Écrite conseillée |
| Trail favorable | Parcours pilote Roche Écrite à 07:12, puis à 11:00 | Favorable, puis défavorable (vent) |
| Sans résultat | La Possession → Mafate avec 1 000 m de dénivelé | Contrainte nommée et parcours proche de 980 m |
| Suggestion | De 40 à 50 km depuis La Possession, aller-retour | Trace de 42 km, « sentier non calibré » |
| Sentier fermé | Dos d'Âne → Cap Noir | Fermeture forcée, trajet conseillé non disponible |
| Export | « Valider ce tracé », puis le téléchargement | Confirmation si besoin, puis fichier `.gpx` |
| Validation annulée | Sur l'écran d'export, « Simuler la fermeture » puis télécharger | Validation annulée, aucun fichier |
| Pêche | Saint-Paul, 1 h | 4 spots classés ; Sainte-Marie est hors des zones météo |
| Administration | Rôle « Administrateur », Compte, Administration | Forçages, historique et alertes, visibles aussitôt côté utilisateur |
| Pannes | Réseau dans la barre de démo | Trois affichages différents |

## Choix propres à la maquette

Les seuils, les scores, les formules d'allure, d'eau et de nourriture et les paliers de VMA sont des **valeurs de démonstration** (`src/constants/index.ts` et `src/lib/`). Elles ne tranchent aucun point ouvert des specs.

- **Houle :** affichée, car l'`ADR-005` retient Open-Meteo Marine. Les fiches pêche la donnent encore « sans source gratuite ».
- **Marée :** seule la tendance estimée est affichée (`ADR-005`).
- **Panne météo :** elle touche les zones Cirques et Littoral Ouest ; les autres restent affichées (`SPEC-METEO-06`).
- **Vigilance :** quand elle est activée, elle couvre toute l'île.
- **Trajet de pêche :** distance à vol d'oiseau, sans temps de trajet, car il n'est pas défini.
- **Altitudes :** absentes du `.gpx`, car le référentiel de démo n'en a pas.
- **Bandeau d'installation :** toujours affiché ; dans l'application, il dépend de `beforeinstallprompt`. La maquette n'est pas une PWA.
