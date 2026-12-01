import assert from 'node:assert/strict'
import { test } from 'node:test'
import { comparer } from '../src/lib/comparateur.ts'
import { longueur } from '../src/lib/geo.ts'
import { genererGpx, nomFichierGpx } from '../src/lib/gpx.ts'
import { classerSpots } from '../src/lib/peche.ts'
import { enHeure, maintenant } from '../src/lib/temps.ts'
import {
  calculerTrajet, confirmationRequise, conseiller, etatEffectif, etatsDuTrajet, rechercher, sentiersDegrades,
  suggerer, type Contexte,
} from '../src/lib/trail.ts'
import { ALERTES, FORCAGES } from '../src/mocks/compte.ts'
import { itineraire, sentier, SENTIERS } from '../src/mocks/trail.ts'
import type { CriteresTrail, Forcage } from '../src/types/index.ts'

const ctx: Contexte = { forcages: FORCAGES, alertes: ALERTES, vigilance: false, panne: false }
const profil = { vma: null, poids: null }
const criteres: CriteresTrail = {
  itineraireId: 'mafate', heureDepart: '07:12', type: 'aller-retour', denivele: 2500, cotationMax: null, remplacements: {},
}
const calcul = (id: string, c: Partial<CriteresTrail> = {}, x: Partial<Contexte> = {}) =>
  calculerTrajet(itineraire(id), { ...criteres, ...c }, profil, { ...ctx, ...x })
const forcer = (sentierId: string, etat: 'ouvert' | 'ferme'): Forcage => ({
  id: 'T', type: 'forcage', sentierId, etat, jusquau: null, motif: 'test', auteur: 'a', date: maintenant(),
})

test('Mafate : chiffres de la fiche ECR-TRAIL-03 (24,6 km, 1 950 m, arrivée vers 13:52)', () => {
  const t = calcul('mafate')
  assert.equal(t.km.toFixed(1), '24.6')
  assert.equal(t.dplus, 1950)
  assert.match(enHeure(t.arrivee), /^13:5\d$/)
  assert.equal(t.verdict, 'a-risque')
  assert.equal(t.incomplet, true)
})

test('une VMA renseignée raccourcit la sortie', () => {
  const rapide = calculerTrajet(itineraire('mafate'), criteres, { vma: 14, poids: null }, ctx)
  assert.ok(rapide.duree < calcul('mafate').duree)
})

test('Mafate : le radier déclenche le trajet conseillé Roche Écrite, favorable', () => {
  const conseil = conseiller(calcul('mafate'), criteres, profil, ctx)
  assert.equal(conseil.statut, 'trouve')
  if (conseil.statut !== 'trouve') return
  assert.equal(conseil.trajet.itineraire.id, 'roche-ecrite')
  assert.equal(conseil.trajet.verdict, 'favorable')
  assert.deepEqual(conseil.evites.map((s) => s.id), ['S2'])
})

test('sans meilleur candidat, un trajet à risque reste conseillé en dernier recours (SPEC-TRAIL-07 AC-14)', () => {
  const x = { ...ctx, forcages: [...FORCAGES, forcer('S4', 'ferme')] }
  const rapide = { vma: 14, poids: null }
  const conseil = conseiller(calculerTrajet(itineraire('mafate'), criteres, rapide, x), criteres, rapide, x)
  assert.ok(conseil.statut === 'trouve' && conseil.trajet.itineraire.id === 'piton-des-neiges')
  assert.equal(conseil.trajet.verdict, 'a-risque')
})

test('le trajet conseillé respecte le dénivelé accepté', () => {
  assert.equal(conseiller(calcul('mafate'), { ...criteres, denivele: 500 }, profil, ctx).statut, 'aucun')
})

test('sentier fermé hors panel : trajet conseillé non disponible ; sans sentier désactivé : sans objet', () => {
  assert.equal(conseiller(calcul('cap-noir'), criteres, profil, ctx).statut, 'non-disponible')
  assert.equal(conseiller(calcul('roche-ecrite'), criteres, profil, ctx).statut, 'sans-objet')
})

test('un forçage « ouvert » ne lève pas une règle de sécurité ; « fermé » remplace la source', () => {
  assert.equal(etatEffectif(sentier('S2'), { ...ctx, forcages: [forcer('S2', 'ouvert')] }).etat, 'desactive')
  assert.equal(etatEffectif(sentier('S1'), { ...ctx, forcages: [forcer('S1', 'ferme')] }).etat, 'ferme')
})

test('un forçage échu ou retiré laisse revenir l’état de la source', () => {
  const echu = { ...forcer('S1', 'ferme'), jusquau: new Date(maintenant().getTime() - 1) }
  const retire = { ...forcer('S1', 'ferme'), retireLe: maintenant() }
  assert.equal(etatEffectif(sentier('S1'), { ...ctx, forcages: [echu] }).etat, 'ouvert')
  assert.equal(etatEffectif(sentier('S1'), { ...ctx, forcages: [retire] }).etat, 'ouvert')
})

test('vigilance majeure : jamais favorable ; vent plus tard dans la journée : défavorable', () => {
  assert.equal(calcul('roche-ecrite').verdict, 'favorable')
  assert.equal(calcul('roche-ecrite', {}, { vigilance: true }).verdict, 'a-risque')
  assert.equal(calcul('roche-ecrite', { heureDepart: '11:00' }).verdict, 'defavorable')
})

test('panne météo : aucune valeur, verdict incomplet, règle non évaluable', () => {
  const t = calcul('mafate', {}, { panne: true })
  assert.ok(t.passages.every((p) => p.previsions === null))
  assert.equal(t.eau, null)
  assert.equal(t.incomplet, true)
  assert.equal(t.verdict, 'defavorable')
  assert.equal(conseiller(t, criteres, profil, { ...ctx, panne: true }).statut, 'sans-objet')
})

test('recherche : contraintes nommées et parcours proche ; points non reliés', () => {
  const r = rechercher('La Possession', 'Mafate', { ...criteres, denivele: 1000 }, profil, ctx)
  assert.equal(r.statut, 'bloque')
  if (r.statut === 'bloque') {
    assert.match(r.contraintes[0], /1.950 m nécessaires \(1.000 m saisis\)/)
    assert.equal(r.proche?.dplus, 980)
  }
  const sans = rechercher('Saint-Leu', 'Mafate', criteres, profil, ctx)
  assert.ok(sans.statut === 'bloque' && sans.proche === null)
})

test('suggestion 40–50 km depuis La Possession : 42 km', () => {
  const r = suggerer('La Possession', { mode: 'distance', min: 40, max: 50 }, { ...criteres, denivele: null }, profil, ctx)
  assert.deepEqual(r, { statut: 'trouve', id: 'ilet-a-malheur' })
  assert.equal(calcul('ilet-a-malheur').km.toFixed(1), '42.0')
  assert.equal(calcul('ilet-a-malheur').indicatif, true)
})

test('suggestion par niveau : le niveau choisi fixe la plage, même différent de celui de la VMA', () => {
  const sansFiltre = { ...criteres, denivele: 0 }
  const debutant = suggerer('La Possession', { mode: 'niveau', niveau: 'débutant' }, sansFiltre, { ...profil, vma: 16 }, ctx)
  assert.equal(debutant.statut, 'bloque')
  assert.match(debutant.statut === 'bloque' ? debutant.contraintes[0] : '', /« débutant »/)
  const confirme = suggerer('La Possession', { mode: 'niveau', niveau: 'confirmé' }, sansFiltre, { ...profil, vma: 8 }, ctx)
  assert.match(confirme.statut === 'bloque' ? confirme.contraintes[0] : '', /« confirmé »/)
})

test('export : une alerte seule ne demande pas de confirmation ; un sentier dégradé est détecté', () => {
  const t = calcul('roche-ecrite')
  assert.equal(confirmationRequise(t), false)
  assert.equal(confirmationRequise(calcul('mafate')), true)
  const apres = calcul('roche-ecrite', {}, { forcages: [forcer('S4', 'ferme')] })
  assert.equal(sentiersDegrades(apres, etatsDuTrajet(t)).length, 1)
  assert.equal(sentiersDegrades(t, etatsDuTrajet(t)).length, 0)
})

test('tracés : longueur affichée respectée à 2 % et jonctions exactes', () => {
  for (const s of SENTIERS) assert.ok(Math.abs(longueur(s.trace) / s.km - 1) < 0.02, `${s.id} : ${longueur(s.trace)}`)
  assert.deepEqual(sentier('S1').trace.at(-1), sentier('S2').trace[0])
  assert.deepEqual(sentier('S13').trace.at(-1), sentier('S6').trace[0])
})

test('GPX : aller-retour fermé, points d’eau avertis, mention de démo, sans temps ni altitude', () => {
  const t = calcul('mafate')
  const xml = genererGpx(t, 'aller-retour', maintenant())
  assert.deepEqual(t.trace[0], t.trace.at(-1))
  assert.equal(xml.match(/<trkpt /g)?.length, t.trace.length)
  assert.match(xml, /<name>Point d'eau X \(indicatif\)<\/name>/)
  assert.match(xml, /FICHIER DE DÉMONSTRATION/)
  assert.match(xml, /S2 \(désactivé/)
  assert.match(xml, /creator="Sentier &amp; Marée"/)
  assert.equal(xml.match(/<time>/g)?.length, 1)
  assert.doesNotMatch(xml, /<ele>|julien|@/)
  assert.match(nomFichierGpx(calcul('roche-ecrite'), maintenant()), /^meteosport_le-brule_roche-ecrite_\d{4}-\d\d-\d\d\.gpx$/)
})

test('pêche : tous les spots sont classés ; une donnée absente est dite indisponible', () => {
  const spots = classerSpots('Saint-Paul', 1, ctx)
  assert.equal(spots.length, 4)
  assert.equal(spots[0].spot.id, 'saint-paul')
  const nord = spots.find((s) => s.spot.id === 'sainte-marie')
  assert.equal(nord?.criteres.filter((c) => c.type === 'indisponible').length, 3)
})

test('comparateur : les quatre issues sont atteignables, la vigilance prime', () => {
  const issue = (depart: string, duree = 3, x: Partial<Contexte> = {}) =>
    comparer(depart, duree, ['trail', 'peche'], profil, { ...ctx, ...x })
  assert.deepEqual([issue('Saint-Denis')?.issue, issue('Saint-Denis')?.propice], ['devant', 'trail'])
  assert.deepEqual([issue('Saint-Paul')?.issue, issue('Saint-Paul')?.propice], ['devant', 'peche'])
  assert.equal(issue('La Possession')?.issue, 'equivalent')
  assert.equal(issue('Cilaos')?.issue, 'aucune')
  assert.equal(issue('Saint-Denis', 3, { vigilance: true })?.issue, 'vigilance')
  const peche = comparer('La Possession', 3, ['peche', 'trail'], profil, ctx)
  assert.equal(peche?.propice, 'peche')
})
