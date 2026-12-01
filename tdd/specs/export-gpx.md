# Spécifications — Export GPX

**Domaine :** `GPX`
**Source :** `tdd/docs/cdc/cahier-des-charges-v1.md` (v1.3 du 24/11/2026), `tdd/docs/cr/cr-001.md` (Q19, Q27 ; §5.3 arbitrage `AMB-08`)

Pré-requis commun à toutes les spécifications du domaine : l'utilisateur est connecté avec un compte authentifié (R-16) et un itinéraire est affiché (trajet choisi et, le cas échéant, trajet conseillé).

Principe commun : sur le terrain, en zone sans réseau, le fichier `.gpx` est le seul support disponible (contrainte 6, CR-001/Q27). L'application ne fait que produire ce fichier à télécharger : aucune synchronisation directe avec une montre ou un GPS (CR-001/Q19).

Domaines voisins auxquels ce domaine renvoie :

- `TRAIL` : trajet choisi, trajet conseillé, ajustement, parcours proche, aller-retour, état des sentiers et alertes (REQ-002, REQ-003, REQ-004, REQ-008, REQ-010, REQ-026, R-02, R-11 ; `SPEC-TRAIL-01`, `SPEC-TRAIL-02`, `SPEC-TRAIL-03`, `SPEC-TRAIL-04`, `SPEC-TRAIL-05`, `SPEC-TRAIL-07`, `SPEC-TRAIL-08`).
- `REF` : géométrie des sentiers, jonctions et altitudes (`SPEC-REF-01`, refus à l'import `SPEC-REF-04` AC-7 ; filet défensif `SPEC-CALC-01` cas limite 5) ; points d'eau importés dans le référentiel des sentiers (`SPEC-REF-03`, `SPEC-CALC-05` : hypothèse d'équipe, REQ-032 ne cite ni les points d'eau ni les altitudes).
- `CALC` : points d'eau et avertissement de la règle R-09 (`SPEC-CALC-05`), verdict (`SPEC-CALC-06`), tronçon sans altitude (`SPEC-CALC-01`).
- `ARCH` : fonctionnement uniquement connecté (REQ-109, `SPEC-ARCH-06`), paramètres (REQ-115, `SPEC-ARCH-05`). Ce domaine introduit trois paramètres absents de la liste littérale de REQ-115 (nombre maximal de points d'une trace, tolérance d'écart de la simplification, tolérance de distance, `SPEC-GPX-03`), déjà inventoriés comme extensions d'équipe dans `SPEC-ARCH-05` du domaine `ARCH` validé *(valeurs à confirmer à la recette selon `CR-001/§6`)*.
- `AUTH` : session authentifiée (R-16, `SPEC-AUTH-02`), identifiant de compte (`SPEC-AUTH-01`), cloisonnement des données (REQ-105, `SPEC-AUTH-08`), export RGPD distinct de l'export GPX (REQ-019, `SPEC-AUTH-09`).

---

## SPEC-GPX-01 — Validation du tracé retenu

**Exigence :** REQ-011 (avec règles R-01, R-02, R-04, R-16, R-19 ; arbitrage `AMB-08`, CR-001/§5.3 ; en appui : REQ-002, REQ-003, REQ-004, REQ-008, REQ-026, REQ-029, REQ-103, R-07, R-08, R-11, Contrainte 6)
**Statut :** revue IA faite
**Version :** v6 (01/12/2026)

### Règle

> L'utilisateur valide un seul tracé parmi ceux affichés par la dernière recherche : le trajet
> choisi ou, s'il est affiché, le trajet conseillé. Seul un tracé validé peut être téléchargé.
> Toute modification du trajet choisi, du trajet conseillé ou des critères de la recherche après
> validation, comme toute nouvelle recherche, annule cette validation, quel que soit le tracé
> validé.

### Portée

- Couvre le choix du tracé à valider entre le trajet choisi et le trajet conseillé.
- Couvre la validation d'un trajet choisi qui contient un sentier fermé ou désactivé (REQ-004, R-02).
- Couvre la validation d'un tracé, trajet choisi ou trajet conseillé, dont le verdict n'est pas favorable (REQ-029, R-19) ou dont le secteur est sous vigilance officielle majeure (R-19) *(avec rappel éventuel des alertes administrateur R-11 / REQ-026 en cours sur le tracé, sans qu'une alerte R-11 seule déclenche de confirmation sur un sentier ouvert à verdict favorable — hypothèse d'équipe)*.
- Couvre la relecture de l'état des sentiers, du verdict et des vigilances R-19 au moment de la validation *(hypothèse d'équipe, avec traitement asymétrique de l'`état inconnu` entre trajet choisi et trajet conseillé aligné sur `SPEC-TRAIL-07` AC-8 et AC-9)*.
- Couvre la validation d'un parcours proche proposé faute d'itinéraire valide (`SPEC-TRAIL-03`).
- Couvre l'annulation de la validation quand un tracé ou les critères changent, ou quand une nouvelle recherche est lancée, même aux mêmes critères *(décision d'équipe du 01/12/2026)*.
- Couvre le refus de valider un tracé qui ne figure pas parmi ceux de la dernière recherche (tracé d'une recherche précédente ou construit hors de l'application) *(décision d'équipe du 01/12/2026)*.
- Couvre le refus de validation si la session a expiré (R-16, `SPEC-AUTH-02`, cas limite 3).
- Ne couvre pas la construction du trajet choisi et la suggestion de trace → `SPEC-TRAIL-02`, `SPEC-TRAIL-04`.
- Ne couvre pas le calcul du trajet conseillé → `SPEC-TRAIL-07`.
- Ne couvre pas la production du fichier → `SPEC-GPX-02`.
- Ne couvre pas un historique des tracés validés ni leur reprise sur un autre appareil → non demandé (seuls le profil et le classement des sports suivent l'utilisateur, CR-001/§5.2 n° 17).

### Scénarios nominaux

```gherkin
Scénario : Validation du trajet choisi
  Étant donné un trajet choisi « La Possession → Mafate » affiché, sans trajet conseillé
  Quand l'utilisateur valide le trajet choisi
  Alors le trajet choisi devient le tracé validé
  Et le téléchargement du fichier .gpx devient possible

Scénario : Validation du trajet conseillé
  Étant donné un trajet choisi dont le sentier « S2 » est désactivé
  Et un trajet conseillé affiché à côté
  Quand l'utilisateur valide le trajet conseillé
  Alors le trajet conseillé devient le tracé validé
  Et le fichier .gpx téléchargé correspond au trajet conseillé

Scénario : Validation d'un trajet choisi qui contient un sentier désactivé
  Étant donné un trajet choisi dont le sentier « S2 » est désactivé par sa règle « radier submersible »
  Et un trajet conseillé affiché à côté
  Quand l'utilisateur valide le trajet choisi
  Alors l'application lui rappelle l'alerte de « S2 » et le verdict du trajet choisi
  Et elle lui demande de confirmer son choix
  Quand il confirme
  Alors le trajet choisi devient le tracé validé

Scénario : Modification après validation
  Étant donné un tracé validé
  Quand l'utilisateur ajuste le trajet choisi
  Alors la validation est annulée
  Et le téléchargement n'est plus possible tant qu'un tracé n'est pas de nouveau validé
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Téléchargement demandé sans tracé validé | Aucun fichier ; un message invite à valider un tracé. |
| 2 | L'utilisateur valide le trajet choisi, puis le trajet conseillé | Un seul tracé validé à la fois : le dernier validé remplace le précédent. |
| 3 | Aucun itinéraire valide, parcours proche proposé (`SPEC-TRAIL-03`) | Le parcours proche se valide comme un trajet choisi. |
| 4 | Aucun itinéraire valide et aucun parcours proche | Aucun tracé affiché, donc aucune validation possible. |
| 5 | Sortie en aller-retour | La validation porte sur la sortie entière, aller et retour. |
| 6 | Changement de l'heure de départ ou d'un autre critère après validation | La validation est annulée ; les calculs sont refaits (`SPEC-TRAIL-07`, cas limite 5). |
| 7 | État d'un sentier du tracé modifié entre l'affichage et la validation (forçage par l'administrateur, nouvelle donnée ou indisponibilité) | L'état et le verdict sont relus au moment de la validation *(hypothèse d'équipe)*. Sentier devenu fermé ou désactivé (R-02) : sur un trajet choisi, l'utilisateur est averti du nouvel état avant de confirmer ; sur un trajet conseillé, la validation est refusée (R-02) et le trajet conseillé est recalculé (`SPEC-TRAIL-07`). Sentier passé à `état inconnu` (`SPEC-TRAIL-05`, cas limites 3–4) : sur un trajet choisi, le sentier n'est pas désactivé (`SPEC-TRAIL-07` AC-8, R-02) et l'utilisateur est averti avec invitation à vérifier avant de confirmer *(hypothèse)* ; sur un trajet conseillé, le candidat est écarté (`SPEC-TRAIL-07` AC-9), la validation est refusée et le trajet conseillé est recalculé *(choix de prudence d'équipe)*. |
| 7 bis | Dégradation du verdict (`SPEC-CALC-06`) ou apparition d'une vigilance officielle majeure (R-19) entre l'affichage et la validation | L'état, le verdict et les vigilances sont relus au moment de la validation ; si le verdict devient « défavorable » ou « à risque » ou qu'une vigilance officielle majeure survient sur le secteur, le nouveau verdict et, le cas échéant, l'alerte prioritaire sont rappelés avant confirmation (cas limite 8) *(hypothèse d'équipe)*. |
| 8 | Verdict « défavorable » ou « à risque », ou vigilance officielle majeure sur le secteur, que le tracé soit le trajet choisi ou le trajet conseillé | La validation reste possible après confirmation ; le verdict et, le cas échéant, l'alerte prioritaire sont rappelés (hypothèse). |
| 9 | Session expirée au moment de valider | Aucune validation (R-16) ; l'utilisateur est invité à se reconnecter. |
| 10 | Trajet conseillé validé, puis ajustement du trajet choisi | La validation est annulée, même si le tracé validé n'a pas été ajusté : le trajet conseillé dépend du trajet choisi et peut être recalculé (`SPEC-TRAIL-07`). |
| 11 | Nouvelle recherche lancée après validation, avec les mêmes critères | La validation est annulée *(décision d'équipe du 01/12/2026)* : la nouvelle recherche relit les états, le verdict et les vigilances, et l'utilisateur valide de nouveau à partir de ce qu'elle affiche. |
| 12 | Demande de validation d'un tracé absent de la dernière recherche (tracé d'une recherche précédente, ou construit hors de l'application) | Refusée ; aucun tracé n'est validé *(décision d'équipe du 01/12/2026)*. Sans itinéraire ni parcours proche (cas limite 4), aucune validation n'est donc possible. |

### Ce qui n'est pas défini

- *24/11/2026* — Validation d'un trajet choisi qui contient un sentier fermé ou désactivé : le CDC garde ce sentier dans le trajet choisi avec une alerte (R-02) et permet de valider le trajet choisi (REQ-011), sans dire si une confirmation est exigée. Hypothèse retenue : validation autorisée après confirmation explicite ; l'utilisateur garde la main sur son trajet choisi (cohérent avec `SPEC-TRAIL-02`).
- *24/11/2026* — Validation quand le verdict est « défavorable » ou « à risque », ou en cas de vigilance officielle majeure (R-19). Hypothèse retenue : autorisée, avec le même rappel et la même confirmation que ci-dessus, pour le trajet choisi comme pour le trajet conseillé : le trajet conseillé n'est pas forcément favorable, et sous vigilance majeure aucune sortie ne l'est (R-19).
- *30/11/2026* — Portée des alertes administrateur `R-11` (`REQ-026`) lors de la confirmation (`AC-3`). Décision validée le 30/11/2026 : la confirmation est déclenchée par une fermeture/désactivation (`REQ-004`, `R-02`), un verdict non favorable (`REQ-029`, `R-19`) ou une vigilance majeure (`R-19`) ; si des alertes administrateur `R-11` (`REQ-026`) sont en cours sur le tracé, elles sont rappelées avec les autres alertes lors de cette confirmation, mais une alerte `R-11` seule sur un sentier ouvert à verdict favorable ne déclenche pas de confirmation (cohérent avec `SPEC-TRAIL-05` `AC-6`, `SPEC-TRAIL-07` `AC-10` et `SPEC-TRAIL-08` `AC-3`, où `R-11` ne désactive pas le sentier).
- *30/11/2026* — Changement d'état d'un sentier, du verdict ou des vigilances `R-19` entre l'affichage et la validation (`AC-6`, `cas limites 7 et 7 bis`). Décision validée le 30/11/2026 : l'état, le verdict et les vigilances sont relus au moment de la validation. Si un sentier du trajet choisi est devenu fermé ou désactivé, ou si le verdict se dégrade / qu'une vigilance majeure survient, l'utilisateur en est averti avant de confirmer. Si un sentier du trajet conseillé est devenu désactivé, ce trajet ne respecte plus `R-02` : sa validation est refusée et il est recalculé. Pour un sentier basculé à `état inconnu` (`SPEC-TRAIL-05`, cas limites 3–4) : sur un trajet choisi, il n'est pas désactivé (`SPEC-TRAIL-07` `AC-8`, `R-02`) et déclenche un avertissement avant confirmation ; sur un trajet conseillé, il est écarté (`SPEC-TRAIL-07` `AC-9`, choix de prudence d'équipe) et recalculé.
- *30/11/2026* — Ajustement du trajet conseillé : non ajustable directement en v1 (`SPEC-TRAIL-07` v13, décision validée le 26/11/2026 ; aucun impact requis sur `AC-4`).
- *30/11/2026* — Conservation du tracé validé (retéléchargement plus tard dans la journée, après déconnexion). Décision validée le 30/11/2026 : le tracé validé n'est pas conservé au-delà de la session de préparation (`R-16`).
- *01/12/2026* — Nouvelle recherche aux mêmes critères après validation (`AC-4`, `cas limite 11`). Le CDC et la v5 ne parlaient que de « modification ». Décision d'équipe du 01/12/2026 : toute nouvelle recherche annule la validation, comme le prévoyait déjà la signature du contrôleur `TRAIL` (`SRV-CTL-004`) ; une recherche relance la relecture des états, du verdict et des vigilances, et ne doit pas laisser en place un tracé validé sur la foi de l'affichage précédent.
- *01/12/2026* — Validation d'un tracé absent de la dernière recherche (`AC-5`, `cas limite 12`). Décision d'équipe du 01/12/2026 : refusée. Le serveur ne valide que les tracés proposés par la dernière recherche de la session, ce qui exclut un tracé ancien ou construit côté client (`ADR-010`, options T1 et T3).

### Critères d'acceptation

- [ ] AC-1 — L'utilisateur peut valider le trajet choisi ou, s'il est affiché, le trajet conseillé ; un seul tracé est validé à la fois (`CASE-GPX-01`).
- [ ] AC-2 — Sans tracé validé, aucun fichier ne peut être téléchargé (`CASE-GPX-02`).
- [ ] AC-3 — *(Décision d'équipe validée le 30/11/2026 hors lettre stricte de `REQ-011`)* Valider un trajet choisi qui contient un sentier fermé ou désactivé (`REQ-004`, `R-02`), ou un tracé (trajet choisi ou trajet conseillé) dont le verdict n'est pas favorable (`REQ-029`, `R-19`) ou dont le secteur est sous vigilance officielle majeure (`R-19`), exige une confirmation après rappel des alertes (y compris les alertes `R-11` / `REQ-026` en cours, sans qu'une alerte `R-11` seule déclenche de confirmation sur un sentier ouvert à verdict favorable) et du verdict (`CASE-GPX-03`).
- [ ] AC-4 — Toute modification du trajet choisi, du trajet conseillé ou des critères après validation annule la validation, quel que soit le tracé validé ; *(décision d'équipe du 01/12/2026)* toute nouvelle recherche, même aux mêmes critères, l'annule aussi (`CASE-GPX-04`).
- [ ] AC-5 — Un parcours proche (`SPEC-TRAIL-03`) se valide comme un trajet choisi ; *(décision d'équipe du 01/12/2026)* seul un tracé proposé par la dernière recherche peut être validé, si bien que sans itinéraire ni parcours proche aucune validation n'est possible (`CASE-GPX-05`).
- [ ] AC-6 — *(Relecture à la validation : décision d'équipe validée le 30/11/2026 hors lettre stricte de `REQ-011`)* L'état des sentiers, le verdict et les vigilances `R-19` sont relus au moment de la validation : un trajet conseillé qui emprunte désormais un sentier désactivé ne peut pas être validé (exigence `R-02`) et est recalculé ; un trajet conseillé dont un sentier bascule à `état inconnu` est également refusé et recalculé (`SPEC-TRAIL-07` `AC-9`), tandis qu'un trajet choisi passé à `état inconnu` n'est pas bloqué automatiquement (`SPEC-TRAIL-07` `AC-8`, `R-02`) mais avertit l'utilisateur avant confirmation ; toute dégradation vers un verdict non favorable ou une vigilance majeure `R-19` déclenche le rappel et la confirmation (`CASE-GPX-06`).

> *Délégation inter-domaine (`R-16`) :* le cas limite 9 (session expirée au moment de valider) est couvert par `SPEC-AUTH-02` AC-6 (`CASE-AUTH-14`, cas limite 3) pour le mécanisme d'expiration, et par le test du registre des routes (`ADR-011`, point 18) pour le refus de la route de validation sans session valide, sans création d'un cas `CASE-GPX-*` redondant.

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| La portée et AC-3 limitaient la confirmation au trajet choisi, alors que le cas limite 8 vaut pour tout tracé et que, sous vigilance majeure, le trajet conseillé n'est jamais favorable non plus (R-19). | Acceptée | Portée, cas limite 8, hypothèse et AC-3 étendus au trajet conseillé. |
| Le cas limite 7 renvoyait « à fixer » alors qu'une hypothèse était retenue ; celle-ci ne traitait pas le trajet conseillé, qu'un sentier désactivé rend contraire à R-02. | Acceptée | Cas limite 7 et hypothèse réécrits ; AC-6 ajouté. |
| Le scénario « Modification après validation » ne vise que le trajet choisi ; l'effet sur un trajet conseillé validé n'était pas dit, et `SPEC-TRAIL-07` laisse ouvert l'ajustement du trajet conseillé. | Acceptée | Règle et AC-4 explicités ; cas limite 10 et hypothèse ajoutés. |
| La validation d'un parcours proche figure dans la portée sans critère d'acceptation. | Acceptée | AC-5 ajouté. |
| Audit CDC v1.3 itération 1 (`ANOM-GPX-04`, `ANOM-GPX-05`, `ANOM-GPX-06`, `ANOM-GPX-07`, `AJOUT-V-GPX-02`) : qualification des hypothèses d'AC, frontière R-11/REQ-026, asymétrie `état inconnu` (`SPEC-TRAIL-07` AC-8 vs AC-9), dégradation verdict/R-19 et appuis CDC. | Acceptée (v3) | En-tête complété en appui ; Portée, cas limites 7 et 7 bis, hypothèses, AC-3 et AC-6 mis à jour avec ancrage R-02 pour le trajet conseillé désactivé. |
| Audit CDC v1.3 itération 2 (`ANOM-GPX-V2-01`, `ANOM-GPX-V2-02`, `ANOM-GPX-V2-03`) : appui `R-07`/`REQ-103` en en-tête, Portée et délégation explicite `R-16` vers `SPEC-AUTH-02` AC-6 (`CASE-AUTH-14`), et renvois `TRAIL` (`SPEC-TRAIL-05` AC-6, `SPEC-TRAIL-07` AC-10, `SPEC-TRAIL-08` AC-3). | Acceptée (v4) | En-tête domaine/spec, Portée, « Ce qui n'est pas défini » et note de délégation sous les AC mis à jour. |
| Décision d'équipe du 30/11/2026 : confirmation (`AC-3`, portée `R-11`), relecture à la validation avec asymétrie `état inconnu` (`AC-6`), non-ajustabilité du trajet conseillé en v1 (`SPEC-TRAIL-07`) et non-conservation hors session | Acceptée (v5) | Alignement complet avec `SPEC-TRAIL-07` (`v13`) et `SPEC-AUTH-02` (`v1.3`). |
| Analyse de cohérence spec ↔ fiches `CASE-GPX` du 01/12/2026 : `CASE-GPX-04` (nouvelle recherche aux mêmes critères) et `CASE-GPX-05` (tracé absent de la dernière recherche) testaient des règles venues de `SRV-CTL-004` et d'`ADR-010`, absentes de la spec ; la note de délégation du cas limite 9 citait `CASE-AUTH-14`, qui n'essaie pas la route de validation. | Acceptée (v6) | Décision d'équipe du 01/12/2026 de garder les deux règles : Règle, Portée, cas limites 11 et 12, « Ce qui n'est pas défini », `AC-4` et `AC-5` mis à jour ; note de délégation complétée par le test du registre des routes. |

---

## SPEC-GPX-02 — Production et téléchargement du fichier `.gpx`

**Exigence :** REQ-011 (avec règles R-01, R-02, R-07, R-09, R-16, R-19 ; R-14 par extension ; exigences REQ-103, REQ-105, REQ-109 ; en appui : REQ-002, REQ-004, REQ-008, REQ-010, REQ-014, REQ-015, REQ-016, REQ-017, REQ-020, REQ-026, REQ-029, R-08, R-11, Contraintes 6 et 9)
**Statut :** revue IA faite
**Version :** v5 (30/11/2026)

### Règle

> À partir du tracé validé, l'application produit un fichier `.gpx` que l'utilisateur
> télécharge. Le fichier reproduit fidèlement le tracé validé, dans l'ordre du parcours, aller
> et retour compris, avec l'altitude de chaque point quand le référentiel la fournit ; seule la
> simplification de `SPEC-GPX-03` peut s'en écarter, dans la tolérance paramétrée. Il rappelle
> qu'il s'agit d'une aide indicative, préparée à une date et une heure données. Il ne contient
> aucune donnée personnelle.

### Portée

- Couvre le contenu du fichier : la trace, l'altitude de ses points, le nom du parcours et la date de préparation.
- Couvre le nommage du fichier produit (`meteosport_<départ>_<arrivée>_<AAAA-MM-JJ>.gpx`, hypothèse d'équipe, voir « Ce qui n'est pas défini »).
- Couvre l'enchaînement de l'aller et du retour dans une sortie en aller-retour.
- Couvre les points d'eau du parcours, l'avertissement de la règle R-09 et l'indisponibilité ou la péremption de leur source (hypothèse, voir « Ce qui n'est pas défini »).
- Couvre la mention d'aide indicative et le rappel de vérifier l'état des sentiers et la météo avant le départ (déduit de R-14, voir « Ce qui n'est pas défini »).
- Couvre la relecture de l'état des sentiers, du verdict et des vigilances R-19 au moment du téléchargement *(hypothèse d'équipe, avec traitement asymétrique de l'`état inconnu` aligné sur `SPEC-TRAIL-07` AC-8/AC-9)*, ainsi que le contrôle de session active (R-16, `SPEC-AUTH-02`).
- Couvre l'absence de données personnelles dans le fichier et dans son nom.
- Couvre l'échec du téléchargement sans connexion (REQ-109).
- Couvre le refus de télécharger le tracé validé d'un autre utilisateur (REQ-105).
- Ne couvre pas la conformité au format standard, la simplification d'une trace trop longue et l'import sur les appareils → `SPEC-GPX-03`.
- Ne couvre pas la géométrie et les altitudes des sentiers → domaine `REF` (REQ-032).
- Ne couvre pas la synchronisation directe avec une montre → hors périmètre (CR-001/Q19).
- Ne couvre pas la consultation de l'application hors connexion → hors périmètre (CR-001/Q27).
- Ne couvre pas l'export des données du compte → domaine `AUTH` (REQ-019).

### Scénarios nominaux

```gherkin
Scénario : Téléchargement d'un tracé en aller simple
  Étant donné un tracé validé « La Possession → Mafate » en aller simple
  Quand l'utilisateur télécharge le fichier .gpx
  Alors un fichier .gpx est téléchargé
  Et il contient une trace unique qui suit les sentiers du tracé validé, dans l'ordre, du départ à l'arrivée
  Et chaque point de la trace porte sa position et son altitude

Scénario : Téléchargement d'un tracé en aller-retour
  Étant donné un tracé validé « Roche Écrite » en aller-retour
  Quand l'utilisateur télécharge le fichier .gpx
  Alors la trace contient l'aller puis le retour
  Et elle se termine au point de départ

Scénario : Informations portées par le fichier
  Étant donné un tracé validé « La Possession → Mafate »
  Quand l'utilisateur télécharge le fichier .gpx le 24/11/2026 à 07h20
  Alors le fichier porte le nom du parcours, formé du départ et de l'arrivée du tracé validé
  Et la date et l'heure de préparation « 24/11/2026 07h20 »
  Et la mention que le tracé est une aide indicative, qu'il ne remplace pas les bulletins officiels (extension de R-14), qu'il ne contient pas les prévisions météo ni un état complet et actualisé des sentiers (hormis, le cas échéant, le rappel des sentiers signalés fermés ou désactivés au moment de l'export), et qu'ils doivent être vérifiés avant le départ

Scénario : Points d'eau sur le parcours
  Étant donné un tracé validé pour lequel l'application affiche deux points d'eau (SPEC-CALC-05)
  Quand l'utilisateur télécharge le fichier .gpx
  Alors le fichier contient deux points de passage, un par point d'eau affiché, à leur position
  Et chacun porte l'avertissement : disponibilité variable, emporter toute sa réserve d'eau

Scénario : Aucune donnée personnelle
  Étant donné un utilisateur dont l'âge, le poids, la taille, la VMA et le classement des sports favoris sont renseignés
  Quand il télécharge le fichier .gpx de son tracé validé
  Alors ni le fichier ni son nom ne contiennent son identifiant de compte (par exemple son adresse électronique selon `SPEC-AUTH-01`), son âge, son poids, sa taille, sa VMA, son classement des sports favoris ni aucun identifiant technique de son compte
  Et le fichier ne contient aucun temps de parcours ni aucune heure de passage estimés
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Connexion perdue au moment du téléchargement | Aucun fichier, même partiel ; le message de REQ-109 invite à se reconnecter. |
| 2 | Tracé validé qui contient un sentier fermé ou désactivé (validé après confirmation) | Le fichier est produit ; sa mention d'aide indicative nomme en plus les sentiers signalés fermés ou désactivés à la date de préparation (hypothèse). |
| 3 | Lieu de départ saisi à distance du premier sentier (ex. « La Possession ») | La trace ne contient que des tronçons du référentiel ; aucun segment n'est inventé pour rejoindre le lieu saisi (R-01). |
| 4 | Deux téléchargements successifs du même tracé validé | À état des sentiers, verdict, vigilances et disponibilité des points d'eau inchangés (cas limites 8 et 9), fichiers identiques, hormis la date et l'heure de préparation. |
| 5 | Tracé validé sans point d'eau connu | Aucun point de passage « point d'eau » ; la mention d'aide indicative rappelle d'emporter toute sa réserve d'eau. |
| 6 | Point de la géométrie sans altitude dans le référentiel | Exception à AC-3 : le point est exporté sans altitude ; aucune altitude n'est supposée *(filet de résilience défensif hors CDC, aligné sur `SPEC-CALC-01` cas limite 5 et complémentaire au refus à l'import `SPEC-REF-04` AC-7)*. |
| 7 | Tentative de télécharger le tracé validé d'un autre utilisateur (lien recopié) | Refusée (REQ-105). |
| 8 | Source des points d'eau indisponible ou périmée (`SPEC-CALC-05`, cas limite 4) | Aucun point de passage « point d'eau » ; la mention indique que les points d'eau ne sont pas disponibles et reprend l'avertissement de la règle R-09 ; aucun point d'eau n'est supposé (R-07). |
| 9 | État d'un sentier, verdict ou vigilance R-19 modifié entre la validation et le téléchargement | L'état, le verdict et les vigilances sont relus au téléchargement *(hypothèse d'équipe)*. Sentier devenu fermé ou désactivé (R-02) : validation annulée, aucun fichier produit, nouvelle validation (ou recalcul du trajet conseillé) requise (`SPEC-GPX-01`, cas limite 7). Sentier basculé à `état inconnu` (`SPEC-TRAIL-05`, cas limites 3–4) : sur un trajet conseillé, validation annulée et recalcul (`SPEC-TRAIL-07` AC-9, choix de prudence d'équipe) ; sur un trajet choisi, pas d'annulation automatique (`SPEC-TRAIL-07` AC-8, R-02), avertissement et nouvelle confirmation demandés avant production *(hypothèse)*. Verdict dégradé en non favorable ou vigilance majeure R-19 apparue : nouvelle confirmation demandée après rappel avant production (`SPEC-GPX-01`, cas limites 7 bis et 8) *(hypothèse)*. |
| 10 | Tracé issu de la suggestion par distance ou par niveau (`SPEC-TRAIL-04`), sans arrivée saisie, ou trajet conseillé situé dans un autre secteur | Le nom du parcours et le nom du fichier reprennent le départ et l'arrivée du tracé validé, pas les lieux saisis. |
| 11 | Session expirée entre la validation et le téléchargement (ou au moment du téléchargement) | Aucun fichier n'est produit (R-16, `SPEC-AUTH-02` cas limite 3) ; l'utilisateur est invité à se reconnecter (et le tracé validé n'est pas conservé au-delà de la session, `SPEC-GPX-01`). |

### Ce qui n'est pas défini

- *30/11/2026* — Présence des points d'eau dans le fichier (question renvoyée par `SPEC-CALC-05`). Décision retenue le 30/11/2026 : oui, les mêmes points d'eau que ceux affichés par `SPEC-CALC-05`, y compris ceux proches du tracé, en points de passage dont le nom contient « indicatif » et dont la description reprend l'avertissement de la règle R-09 *(risque de troncature sur certaines montres n'affichant que le nom court à vérifier lors des tests sur appareils réels de `SPEC-GPX-03`)*.
- *30/11/2026* — Forme de l'aller-retour dans le fichier : une trace continue, une trace en deux segments, ou deux traces. Décision validée le 30/11/2026 : une trace continue, la forme la plus largement reconnue par les montres.
- *30/11/2026* — Heures estimées de passage dans le fichier. Décision validée le 30/11/2026 : non ; elles dépendent du profil et deviennent fausses si le départ est décalé.
- *30/11/2026* — Non-inclusion de données personnelles dans le fichier `.gpx` et dans son nom (`AC-6`, `Scénario : Aucune donnée personnelle`) : décision de conformité validée le 30/11/2026 (hors lettre stricte de `REQ-011`, en appui de la Contrainte 9 RGPD et de `REQ-015`–`REQ-017`).
- *30/11/2026* — État des sentiers, météo et alertes administrateur (`R-11`, `REQ-026`) dans le fichier. Décision validée le 30/11/2026 : non, car ces informations seraient figées à l'heure de préparation (les alertes `R-11` restent sur les pages et recommandations en ligne) ; seule la mention d'aide indicative et la liste des sentiers signalés fermés ou désactivés (`cas limite 2`) y figurent.
- *30/11/2026* — Date de préparation portée par le fichier et relecture au téléchargement (`cas limite 9`, `AC-8`). Décision validée le 30/11/2026 : date et heure de production du fichier au téléchargement ; l'état des sentiers, le verdict et les vigilances `R-19` sont relus à ce moment selon le traitement asymétrique de l'`état inconnu` (`SPEC-TRAIL-07` `AC-8` et `AC-9`), si bien que la liste des sentiers signalés correspond à cette date.
- *30/11/2026* — Mention d'aide indicative dans le fichier (`AC-4`) : principe validé le 30/11/2026 par extension de `R-14`, parce que le fichier est seul sur le terrain (`contrainte 6`) ; texte exact à aligner sur le modèle de CGU (`REQ-020`, `R-14` ; validation juridique à la recette selon `CR-001/§6`, `SPEC-AUTH-01`).
- *30/11/2026* — Nom du fichier. Décision validée le 30/11/2026 : `meteosport_<départ>_<arrivée>_<AAAA-MM-JJ>.gpx`, sans accent ni espace, sans donnée personnelle. Le départ et l'arrivée sont ceux du tracé validé (`cas limite 10`) : en suggestion par distance ou par niveau (`SPEC-TRAIL-04`), l'arrivée est l'extrémité de la trace ; en aller-retour, le point de demi-tour.

### Critères d'acceptation

- [ ] AC-1 — Le fichier suit le tracé validé sentier par sentier, dans l'ordre du parcours, sans aucun tronçon hors référentiel ; seule la simplification de `SPEC-GPX-03` peut s'en écarter, dans la tolérance paramétrée (`CASE-GPX-07`).
- [ ] AC-2 — En aller-retour, la trace contient l'aller puis le retour et se termine au point de départ (`CASE-GPX-08`).
- [ ] AC-3 — Chaque point de la trace porte l'altitude du référentiel ; un point sans altitude dans le référentiel est exporté sans altitude, jamais avec une altitude supposée (`CASE-GPX-09`).
- [ ] AC-4 — *(Décision d'équipe validée le 30/11/2026 hors lettre stricte de `REQ-011` ; modèle de texte aligné CGU à la recette)* Le fichier porte le nom du parcours, formé du départ et de l'arrivée du tracé validé, la date et l'heure de préparation et la mention d'aide indicative par extension de `R-14` (`CASE-GPX-10`).
- [ ] AC-5 — *(Décision d'équipe validée le 30/11/2026 hors lettre stricte de `REQ-011` et `REQ-014` ; formulation exacte `R-09` arrêtée à la recette)* Le fichier contient les points d'eau affichés par `SPEC-CALC-05`, chacun avec l'avertissement de la règle `R-09` ; si leur source est indisponible ou périmée, la mention le dit, reprend l'avertissement de `R-09` et aucun point d'eau n'est supposé (`R-07`, `REQ-103`) (`CASE-GPX-11`).
- [ ] AC-6 — *(Décision d'équipe validée le 30/11/2026 hors lettre stricte de `REQ-011`, en appui de la Contrainte 9 RGPD)* Ni le fichier ni son nom ne contiennent de donnée personnelle ni de temps estimé (`CASE-GPX-12`).
- [ ] AC-7 — Sans connexion, aucun fichier n'est produit et un message invite à se reconnecter (`CASE-GPX-13`).
- [ ] AC-8 — *(Décision d'équipe validée le 30/11/2026 hors lettre stricte de `REQ-011` ; refus sur trajet conseillé désactivé ancré sur `R-02`)* La mention d'aide indicative nomme les sentiers du tracé signalés fermés ou désactivés à la date de préparation ; à la relecture au téléchargement, un sentier devenu fermé ou désactivé depuis la validation annule celle-ci et aucun fichier n'est produit ; un trajet conseillé dont un sentier bascule à `état inconnu` est également annulé et recalculé (`SPEC-TRAIL-07` `AC-9`), tandis qu'un trajet choisi passé à `état inconnu` n'est pas annulé automatiquement (`SPEC-TRAIL-07` `AC-8`) mais déclenche un avertissement et une confirmation, tout comme une dégradation du verdict ou l'apparition d'une vigilance majeure `R-19` (`CASE-GPX-14`).
- [ ] AC-9 — Le téléchargement du tracé validé d'un autre utilisateur est refusé (`CASE-GPX-15`).
- [ ] AC-10 — Si la session a expiré au moment du téléchargement, aucun fichier n'est produit et l'utilisateur est invité à se reconnecter (R-16, `SPEC-AUTH-02`) (`CASE-GPX-21`, numéroté en fin de chaîne pour ne pas décaler les cas existants).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Le cas limite 6 renvoyait à `SPEC-CALC-01` cas limite 3 (profil partiel) au lieu du cas limite 5 (tronçon sans altitude). | Acceptée | Renvoi corrigé. |
| La règle et AC-3 imposaient une altitude à chaque point, ce que contredisent le cas limite 6 et `SPEC-GPX-03` cas limite 5. | Acceptée | Exception ajoutée à la règle, au cas limite 6 et à AC-3. |
| R-07 vise les sources de données, pas le référentiel interne ; elle n'apporte rien au cas limite 3. | Acceptée | Cas limite 3 limité à R-01 ; cas limite 6 formulé comme `SPEC-CALC-01`. |
| La mention d'aide indicative était présentée comme exigée par R-14, qui ne vise que les conditions d'utilisation. | Acceptée | Présentée comme une extension de R-14 ; hypothèse ajoutée. |
| La date portée par le fichier était tantôt celle de la validation (scénario), tantôt celle de la production (cas limite 4) ; l'état des sentiers n'était pas relu au téléchargement. | Acceptée | Date de production retenue ; cas limite 9, hypothèse et AC-8 ajoutés. |
| La fidélité « sentier par sentier » (AC-1) contredit la simplification de `SPEC-GPX-03`, dont les segments s'écartent du référentiel dans la tolérance. | Acceptée | Règle et AC-1 renvoient à la tolérance de `SPEC-GPX-03`. |
| Les points d'eau du fichier n'étaient pas alignés sur `SPEC-CALC-05` : points proches du tracé, source indisponible. | Acceptée | Scénario, hypothèse et AC-5 alignés ; cas limite 8 ajouté. |
| Le nom du parcours suppose une arrivée saisie, absente en suggestion par distance et différente des lieux saisis pour un trajet conseillé dans un autre secteur. | Acceptée | Cas limite 10 ajouté ; nom tiré du tracé validé. |
| Le scénario sur les données personnelles cite un nom que le compte ne contient pas (REQ-015, REQ-016) et oublie le classement des sports. | Acceptée | Liste alignée sur le CDC. |
| Les cas limites 2 et 7 (REQ-105, citée dans l'en-tête) n'avaient aucun critère d'acceptation. | Acceptée | AC-8 et AC-9 ajoutés. |
| Audit CDC v1.3 itération 1 (`ANOM-GPX-01`, `ANOM-GPX-04`, `ANOM-GPX-05`, `ANOM-GPX-06`, `ANOM-GPX-07`, `AJOUT-V-GPX-01`, `02`, `03`) : suppression de la zone ouverte obsolète (remplacée par `REQ-020`/`R-14`), clause R-14, contradiction « état des sentiers » au scénario 3, filet défensif altitudes (tout en conservant R-07 pour le cas limite 8), asymétrie `état inconnu` et dégradation verdict/R-19 au téléchargement, suggestion par niveau, session expirée (`AC-10` / `CASE-GPX-21`) et qualification des hypothèses. | Acceptée (v3) | En-tête, Portée, Scénarios 3 et 5, cas limites 6, 9, 10 et 11, « Ce qui n'est pas défini », AC-4, AC-6, AC-8 et AC-10 mis à jour. |
| Audit CDC v1.3 itération 2 (`ANOM-GPX-V2-04`, `ANOM-GPX-V2-05`, `ANOM-GPX-V2-06`, `AJOUT-V-GPX-V2-01`) : compléments d'en-tête en appui, nommage du fichier en Portée, mention « ou périmée » en Portée et AC-5 (avec qualification d'hypothèse et reprise de R-09), et condition d'état inchangé au cas limite 4. | Acceptée (v4) | En-tête, Portée, cas limite 4 et AC-5 mis à jour. |
| Décision d'équipe du 30/11/2026 : mention d'aide indicative (`R-14`, `AC-4`), contenu (nommage, trace continue, points d'eau `AC-5`, exclusion données personnelles/temps `AC-6`), horodatage et relecture au téléchargement (`AC-8`) | Acceptée (v5) | Choix de contenu et de relecture figés ; textes juridiques/avertissement (`CGU`/`R-09`) et vérification de troncature `R-09` sur montres renvoyés à la recette. |

---

## SPEC-GPX-03 — Conformité au format standard et import sur les appareils de test

**Exigence :** REQ-110 (objectif 4 du CDC ; avec règle R-01 ; en appui : REQ-002, REQ-011, REQ-014, R-09, REQ-023, REQ-115 pour les paramètres de simplification inventoriés dans `SPEC-ARCH-05`)
**Statut :** revue IA faite
**Version :** v6 (01/12/2026)

### Règle

> Le fichier `.gpx` produit respecte le format GPX standard et s'importe sans erreur sur chacun
> des appareils de test de l'équipe : le tracé s'y affiche, fidèle au tracé validé, et peut
> être suivi. Une trace trop longue pour les appareils est simplifiée sous le nombre maximal de
> points paramétré, dans les tolérances d'écart et de distance fixées ; à la production, le
> respect du nombre maximal de points prime pour garantir l'import sur les appareils de test.
> Tout dépassement des tolérances d'écart ou de distance constaté après la simplification,
> qu'il soit imposé par ce plafond ou dû aux lacets d'un sentier, ne fait pas échouer la
> production : il est signalé et, constaté sur le panel pilote, déclenche l'ajustement des
> paramètres de simplification à la recette (`CR-001/§6`).

### Portée

- Couvre le contrôle de conformité de chaque fichier au schéma public du format.
- Couvre le refus de remettre un fichier non conforme.
- Couvre la restitution des noms accentués (« Roche Écrite », « Piton des Neiges »…) et des caractères spéciaux.
- Couvre la simplification d'une trace dont le nombre de points dépasse ce que les appareils acceptent.
- Couvre l'import, par l'équipe, des fichiers du panel pilote sur chaque appareil de test.
- Ne couvre pas le contenu du fichier → `SPEC-GPX-02`.
- Ne couvre pas le transfert du fichier sur la montre (câble, application du fabricant) → hors application.
- Ne couvre pas la compatibilité avec des appareils autres que ceux de test → non demandé (aucune marque imposée, CR-001/Q19).

### Scénarios nominaux

```gherkin
Scénario : Conformité au schéma du format
  Étant donné les fichiers produits pour les trois parcours du panel pilote, en aller simple et en aller-retour
  Quand chaque fichier est contrôlé contre le schéma public du format GPX 1.1
  Alors aucun écart n'est relevé

Scénario : Noms accentués
  Étant donné un tracé validé « Roche Écrite »
  Quand son fichier .gpx est importé sur un appareil de test
  Alors le nom du parcours s'affiche « Roche Écrite », sans caractère altéré

Scénario : Import sur un appareil de test
  Étant donné le fichier .gpx du parcours « La Possession → Mafate »
  Quand l'équipe l'importe sur chaque appareil de test
  Alors l'import se termine sans erreur sur chaque appareil
  Et le tracé affiché suit les sentiers du parcours
  Et la distance affichée par l'appareil est égale à celle que l'application affiche pour le tracé validé, à la tolérance de distance près

Scénario : Simplification d'une trace longue
  Étant donné un tracé validé d'environ 50 km dont la géométrie dépasse le nombre maximal de points paramétré
  Quand le fichier .gpx est produit
  Alors la trace compte au plus le nombre maximal de points (prioritaire pour garantir l'import sur les appareils de test)
  Et l'écart entre la trace simplifiée et le tracé du référentiel respecte la tolérance d'écart paramétrée (hors dépassement imposé par le plafond ou dû aux lacets d'un sentier, signalé et traité par ajustement des paramètres à la recette)
  Et l'écart de distance entre la trace simplifiée et le tracé du référentiel respecte la tolérance de distance paramétrée (hors dépassement imposé par le plafond ou dû aux lacets d'un sentier, signalé et traité par ajustement des paramètres à la recette)
  Et le départ, l'arrivée, le point de demi-tour d'un aller-retour et les jonctions entre sentiers restent des points de la trace
  Et les points de passage des points d'eau ne sont pas modifiés
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Fichier produit non conforme au schéma | Le fichier n'est pas proposé au téléchargement ; un message signale l'erreur ; aucune version non conforme n'est remise (hypothèse). |
| 2 | Import refusé par un appareil de test | La recette échoue pour cet appareil ; l'anomalie est corrigée avant la démonstration au client. |
| 3 | Trace sous le nombre maximal de points | Aucune simplification : tous les points du référentiel sont exportés. |
| 4 | Caractères spéciaux dans un nom (`&`, `<`, `>`, apostrophe, guillemet) | Échappés là où le format l'exige (`&` et `<` dans tout texte ; apostrophe et guillemet seulement dans une valeur d'attribut) ; le nom s'affiche sans altération à l'import. |
| 5 | Point sans altitude (`SPEC-GPX-02`, cas limite 6) | Le fichier reste conforme : l'altitude est facultative dans le format. |
| 6 | Dépassement des tolérances après simplification : plafond qui oblige à relever la tolérance d'écart, ou sentier en lacets dont la distance raccourcit au-delà de la tolérance de distance même à la tolérance d'écart nominale | À la production, le plafond maximal de points prime pour garantir l'import sur les appareils de test ; le dépassement ne fait pas échouer la production, il est signalé (`ADR-010`, point 11) et, constaté sur le panel pilote, déclenche l'ajustement des paramètres de simplification à la recette (`CR-001/§6`). |

### Ce qui n'est pas défini

- *24/11/2026* — Liste des appareils de test de l'équipe (marques, modèles, application ou logiciel d'import). L'objectif 4 du CDC s'y réfère sans la fixer, et le client n'a imposé aucune marque (CR-001/Q19).
- *30/11/2026* — Version du format. Décision technique validée le 30/11/2026 : GPX 1.1, version publiée la plus largement reconnue (`AC-1`).
- *24/11/2026* (synchronisé le *26/11/2026*) — Nombre maximal de points et tolérance d'écart de la simplification. Hypothèse retenue : deux paramètres ; le nombre maximal est fixé au plus petit plafond constaté sur les appareils de test, la tolérance d'écart à 10 m. *(Extensions d'équipe hors liste littérale de REQ-115, déjà inventoriées dans `SPEC-ARCH-05` du domaine `ARCH` validé ; valeurs cibles à confirmer à la recette selon `CR-001/§6`.)*
- *24/11/2026* (synchronisé le *26/11/2026*) — Tolérance de distance entre la trace exportée, la distance affichée par l'appareil et celle de l'application. Hypothèse retenue : 2 %, paramétrable. *(Extension d'équipe hors liste littérale de REQ-115, déjà inventoriée dans `SPEC-ARCH-05` du domaine `ARCH` validé ; valeur cible à confirmer à la recette selon `CR-001/§6`.)*
- *30/11/2026* — Conflit entre le nombre maximal de points et les tolérances : sur un sentier en lacets, une simplification à 10 m peut raccourcir la distance de plus de 2 %. Décision validée le 30/11/2026 : à la production, le nombre maximal de points prime pour garantir l'import (`AC-3`, `AC-4`) ; tout dépassement constaté sur les jeux de référence du panel pilote déclenche l'ajustement des deux tolérances à la recette (`CR-001/§6`).
- *01/12/2026* — Portée de la tolérance au dépassement (`Règle`, `cas limite 6`, `AC-3`, `AC-4`). La v5 ne tolérait que le dépassement « imposé par ce plafond », alors qu'à la tolérance d'écart nominale de 10 m, un sentier en lacets peut déjà raccourcir la distance de plus de 2 % (décision du 30/11/2026 ci-dessus, `CASE-GPX-19` cas 6). Alignement du 01/12/2026 sur cette décision et sur `ADR-010` point 11 : tout dépassement constaté après simplification est signalé sans faire échouer la production.
- *30/11/2026* — Contrôle de conformité à chaque production de fichier (`AC-5`), ou seulement par les tests automatisés. Décision validée le 30/11/2026 : les deux ; le contrôle bloquant à la production protège l'utilisateur d'un fichier inutilisable en zone sans réseau.

### Critères d'acceptation

- [ ] AC-1 — *(Choix technique validé le 30/11/2026 hors lettre stricte de `REQ-110`)* Chaque fichier produit sur les jeux de référence est conforme au schéma public du format GPX 1.1 (`CASE-GPX-16`).
- [ ] AC-2 — Les noms accentués et les caractères spéciaux sont restitués sans altération à l'import (`CASE-GPX-17`).
- [ ] AC-3 — Le fichier de chaque parcours du panel pilote, en aller simple et en aller-retour, s'importe sans erreur sur chaque appareil de test, avec une distance égale à celle de l'application à la tolérance de distance près *(paramètre hors liste littérale de `REQ-115`, inventorié dans `SPEC-ARCH-05`, valeur finale à confirmer à la recette ; un dépassement constaté après simplification, imposé par le plafond de points ou dû aux lacets d'un sentier, ne fait pas échouer l'AC de production mais déclenche l'ajustement des paramètres de simplification à la recette selon `CR-001/§6`)* (`CASE-GPX-18`).
- [ ] AC-4 — *(Décision d'équipe validée le 30/11/2026 ; valeurs finales des paramètres `SPEC-ARCH-05` arrêtées à la recette)* Une trace trop longue est simplifiée sous le nombre maximal de points (prioritaire à la production pour garantir l'import), dans la tolérance d'écart et la tolérance de distance (tout dépassement de ces tolérances constaté après simplification, imposé par ce plafond ou dû aux lacets d'un sentier, est signalé sans faire échouer l'AC de production et, constaté sur le panel pilote, déclenche l'ajustement des paramètres de simplification à la recette selon `CR-001/§6`) ; le départ, l'arrivée, le point de demi-tour et les jonctions restent des points de la trace, et les points d'eau ne sont pas modifiés (`CASE-GPX-19`).
- [ ] AC-5 — *(Contrôle bloquant à la production : décision d'équipe validée le 30/11/2026 hors lettre stricte de `REQ-110`)* Un fichier non conforme au schéma n'est jamais remis ; un message signale l'erreur (`CASE-GPX-20`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Sur les sentiers en lacets, la simplification à 10 m (AC-4) peut raccourcir la distance au-delà des 2 % exigés par AC-3. | Acceptée | Tolérance de distance ajoutée à la règle, au scénario de simplification et à AC-4 ; hypothèse sur le conflit ajoutée. |
| Les points d'eau sont des points de passage, pas des points de la trace : la simplification ne peut pas les « conserver ». Le point de demi-tour d'un aller-retour n'était pas protégé. | Acceptée | Scénario et AC-4 reformulés. |
| L'apostrophe n'est pas un caractère réservé dans le texte d'un élément. | Acceptée | Cas limite 4 précisé. |
| R-07 ne concerne pas la conformité ; la simplification relève de R-01. | Acceptée | En-tête corrigé. |
| Le refus d'un fichier non conforme (cas limite 1) n'avait aucun critère d'acceptation. | Acceptée | Portée complétée ; AC-5 ajouté. |
| Les nouveaux paramètres (nombre maximal de points, tolérances) ne figurent pas dans REQ-115. | Acceptée | Listés dans l'en-tête du domaine pour `ARCH`. |
| Audit CDC v1.3 itération 1 (`ANOM-GPX-02`, `ANOM-GPX-03`, `ANOM-GPX-07`) : levée de la contradiction plafond de points vs tolérance de distance (Règle, Scénario 4, cas limite 6, « Ce qui n'est pas défini », AC-3, AC-4), synchronisation avec `SPEC-ARCH-05` et qualification des extensions `REQ-110`/`REQ-115`. | Acceptée (v3) | En-tête, Règle, Scénario 4, cas limite 6 ajouté, « Ce qui n'est pas défini », AC-1, AC-3, AC-4 et AC-5 mis à jour. |
| Audit CDC v1.3 itération 2 (`ANOM-GPX-V2-07`, `AJOUT-V-GPX-V2-02`) : alignement de la priorité du plafond de points sur *les deux* tolérances (écart et distance) dans la Règle, le Scénario 4, le cas limite 6 et AC-4. | Acceptée (v4) | Règle, Scénario 4, cas limite 6 et AC-4 harmonisés avec « Ce qui n'est pas défini ». |
| Décision d'équipe du 30/11/2026 : choix `GPX 1.1` (`AC-1`), contrôle XSD bloquant à la production (`AC-5`), simplification avec préservation des jonctions et priorité au plafond de points (`AC-4`) | Acceptée (v5) | Socle technique validé ; liste des appareils de test (`Objectif 4`) et seuils finaux (`SPEC-ARCH-05`) restent à arrêter en recette / `ADR-007`. |
| Analyse de cohérence spec ↔ fiches `CASE-GPX` du 01/12/2026 : la Règle, le Scénario 4, le cas limite 6, `AC-3` et `AC-4` ne toléraient que le dépassement « imposé par ce plafond », ce qui laissait sans règle un sentier en lacets raccourci de plus de 2 % à la tolérance d'écart nominale (`CASE-GPX-19` cas 6). | Acceptée (v6) | Formulation alignée sur la décision du 30/11/2026 et sur `ADR-010` point 11 : tout dépassement constaté après simplification est signalé sans faire échouer la production. |
