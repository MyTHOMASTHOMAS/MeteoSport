import { COTATIONS, ETATS, PARAMS, VERDICTS, ZONES } from '../constants/index.ts'
import { trouverLieu } from '../mocks/lieux.ts'
import { DATE_PREVISION, DATE_PREVISION_PERIMEE, PREVISIONS, ZONES_EN_PANNE } from '../mocks/meteo.ts'
import { ITINERAIRES, itineraire, PANEL_PILOTE, POINTS_EAU, sentier } from '../mocks/trail.ts'
import type {
  Alerte, Cotation, CriteresTrail, EtatSentier, Forcage, HeurePrevue, Itineraire, Point, PointEau,
  Sens, Sentier, Verdict, ZoneId,
} from '../types/index.ts'
import { distance, longueur } from './geo.ts'
import { dateHeure, enDuree, enHeure, enMinutes, maintenant, nombre } from './temps.ts'

/** Tout ce dont les calculs dépendent, en plus des critères de l'utilisateur. */
export interface Contexte {
  forcages: Forcage[]
  alertes: Alerte[]
  vigilance: boolean
  panne: boolean
}

export interface Profil {
  vma: number | null
  poids: number | null
}

export type CriteresCalcul = Pick<CriteresTrail, 'heureDepart' | 'type' | 'remplacements'>

/* ---------- Données ---------- */

export const zoneEnPanne = (zone: ZoneId, ctx: Contexte) => ctx.panne && ZONES_EN_PANNE.includes(zone)
export const dateDonneeZone = (zone: ZoneId, ctx: Contexte) =>
  zoneEnPanne(zone, ctx) ? DATE_PREVISION_PERIMEE : DATE_PREVISION

const enCours = (fin: Date | null, retrait?: Date) => !retrait && (fin === null || fin > maintenant())

export const alerteEnCours = (a: Alerte) => enCours(a.jusquau, a.retireeLe)
export const alertesDe = (cible: string, ctx: Contexte) =>
  ctx.alertes.filter((a) => alerteEnCours(a) && a.cibles.includes(cible))
export const finAlerte = (a: { jusquau: Date | null }) => (a.jusquau ? `Jusqu'au ${dateHeure(a.jusquau)}` : 'Sans limite de durée')

export const forcageEnCours = (sentierId: string, forcages: Forcage[]) =>
  forcages.find((f) => f.sentierId === sentierId && f.type === 'forcage' && enCours(f.jusquau, f.retireLe))

/* ---------- État des sentiers ---------- */

export interface EtatEffectif {
  etat: EtatSentier
  /** Origine et date, toujours affichées (REQ-004, REQ-104). */
  origine: string
  forcage?: Forcage
  saisie?: Forcage
  regleNonEvaluable: boolean
}

/** État hors règles de sécurité : c'est celui de l'espace d'administration (ECR-ADM-03). */
export function etatAdministre(s: Sentier, forcages: Forcage[]): Omit<EtatEffectif, 'regleNonEvaluable'> {
  const forcage = forcageEnCours(s.id, forcages)
  if (forcage) return { etat: forcage.etat, origine: `Forcé par l'administrateur, ${dateHeure(forcage.date)}`, forcage }
  if (!s.source) {
    const saisie = forcages.find((f) => f.sentierId === s.id && f.type === 'saisie')
    if (!saisie) return { etat: 'inconnu', origine: 'Aucune source automatique, aucune saisie' }
    return { etat: saisie.etat, origine: `Saisie manuelle, ${dateHeure(saisie.date)}`, saisie }
  }
  if (s.source.indisponible) return { etat: 'inconnu', origine: `Dernière information : ${dateHeure(s.source.date)}` }
  return { etat: s.source.etat, origine: `${s.source.nom}, ${dateHeure(s.source.date)}` }
}

/** État vu par l'utilisateur : une règle de sécurité prime sur un forçage « ouvert » (SPEC-TRAIL-05). */
export function etatEffectif(s: Sentier, ctx: Contexte): EtatEffectif {
  const base = etatAdministre(s, ctx.forcages)
  const regleNonEvaluable = Boolean(s.regle) && zoneEnPanne(s.zone, ctx)
  if (base.etat !== 'ferme' && s.regle?.declenchee && !regleNonEvaluable) {
    return { ...base, etat: 'desactive', regleNonEvaluable }
  }
  return { ...base, regleNonEvaluable }
}

const indisponible = (etat: EtatSentier) => etat === 'ferme' || etat === 'desactive'

/* ---------- Calcul d'un itinéraire ---------- */

export function palier(vma: number | null) {
  const valeur = vma ?? PARAMS.vmaDefaut
  return PARAMS.paliers.findLast((p) => valeur >= p.min) ?? PARAMS.paliers[0]
}

export interface Passage {
  sentier: Sentier
  sens: Sens
  debut: number
  fin: number
  etat: EtatEffectif
  /** null : prévision de la zone indisponible. Aucune valeur n'est inventée (R-07). */
  previsions: HeurePrevue[] | null
}

export interface Critere {
  texte: string
  gravite: Exclude<Verdict, 'favorable'>
}

export interface Trajet {
  itineraire: Itineraire
  sentiers: Sentier[]
  passages: Passage[]
  km: number
  dplus: number
  duree: number
  arrivee: number
  apresCoucher: boolean
  cotation: Cotation
  verdict: Verdict
  criteres: Critere[]
  incomplet: boolean
  indicatif: boolean
  alertes: Alerte[]
  /** null : non calculable, car une prévision manque. */
  eau: number | null
  kcal: number
  equipement: string[]
  trace: Point[]
  pointsEau: (PointEau & { km: number })[]
}

const RANG: Record<Verdict, number> = { favorable: 0, defavorable: 1, 'a-risque': 2 }

function previsionsDuPassage(zone: ZoneId, debut: number, fin: number, ctx: Contexte): HeurePrevue[] | null {
  if (zoneEnPanne(zone, ctx)) return null
  const heures: HeurePrevue[] = []
  for (let h = Math.floor(debut / 60); h * 60 < fin; h++) {
    const prevue = PREVISIONS[zone][Math.floor(h / 24)]?.[h % 24]
    if (!prevue) return null
    heures.push(prevue)
  }
  return heures
}

function criteresMeteo(passages: Passage[]): Critere[] {
  const trouves = new Map<string, { critere: Omit<Critere, 'texte'>; texte: string; sens: Set<Sens> }>()
  const ajouter = (
    p: Passage, h: HeurePrevue, libelle: string, valeur: number, seuils: { inconfort: number; danger: number },
  ) => {
    if (valeur < seuils.inconfort) return
    const texte = `${libelle}, zone ${ZONES[p.sentier.zone]}, ${h.heure} h`
    const existant = trouves.get(texte)
    if (existant) existant.sens.add(p.sens)
    else {
      const gravite = valeur >= seuils.danger ? 'a-risque' : 'defavorable'
      trouves.set(texte, { critere: { gravite }, texte, sens: new Set([p.sens]) })
    }
  }
  for (const p of passages) {
    for (const h of p.previsions ?? []) {
      ajouter(p, h, `Pluie ${h.pluie} mm/h`, h.pluie, PARAMS.pluie)
      ajouter(p, h, `Vent ${h.vent} km/h`, h.vent, PARAMS.vent)
      ajouter(p, h, `Chaleur ${h.temperature} °C`, h.temperature, PARAMS.chaleur)
    }
  }
  return [...trouves.values()].map(({ critere, texte, sens }) => ({
    ...critere,
    texte: `${texte}, ${[...sens].join(' et ')}`,
  }))
}

function heuresDePassage(passages: Passage[], id: string): string {
  return passages
    .filter((p) => p.sentier.id === id)
    .map((p) => `${enHeure(p.debut)} (${p.sens})`)
    .join(' et ')
}

function criteresSentiers(sentiers: Sentier[], passages: Passage[], ctx: Contexte): { criteres: Critere[]; incomplet: boolean } {
  const criteres: Critere[] = []
  let incomplet = false
  for (const s of sentiers) {
    const etat = etatEffectif(s, ctx)
    if (etat.etat === 'ferme') {
      criteres.push({ gravite: 'a-risque', texte: `Sentier ${s.id} fermé (${etat.origine})` })
    } else if (etat.etat === 'desactive' && s.regle) {
      criteres.push({
        gravite: 'a-risque',
        texte: `Sentier ${s.id}, règle « ${s.regle.nom} » (${s.regle.motif}), zone ${ZONES[s.zone]}, ${heuresDePassage(passages, s.id)}`,
      })
    } else if (etat.etat === 'inconnu') {
      incomplet = true
      criteres.push({ gravite: 'defavorable', texte: `État du sentier ${s.id} (secteur ${s.secteur}) : non évaluable` })
    }
    if (etat.regleNonEvaluable && s.regle) {
      incomplet = true
      criteres.push({ gravite: 'defavorable', texte: `Règle « ${s.regle.nom} » du sentier ${s.id} : non évaluable` })
    }
  }
  const zonesSansPrevision = new Set(passages.filter((p) => !p.previsions).map((p) => p.sentier.zone))
  for (const zone of zonesSansPrevision) {
    incomplet = true
    const ids = sentiers.filter((s) => s.zone === zone).map((s) => s.id).join(', ')
    criteres.push({ gravite: 'defavorable', texte: `Pluie, vent et chaleur, zone ${ZONES[zone]} (${ids}) : non évaluables` })
  }
  return { criteres, incomplet }
}

/** Litres par heure, par tranche de température. */
const litresParHeure = (t: number) => (t < 20 ? 0.4 : t < 27 ? 0.5 : 0.7)

function quantiteEau(passages: Passage[], poids: number): number | null {
  let litres = 0
  for (const p of passages) {
    if (!p.previsions) return null
    const chaleur = Math.max(...p.previsions.map((h) => h.temperature))
    litres += ((p.fin - p.debut) / 60) * litresParHeure(chaleur) * (poids / PARAMS.poidsDefaut)
  }
  return Math.ceil(litres * 4) / 4
}

function listeEquipement(passages: Passage[], apresCoucher: boolean): string[] {
  const heures = passages.flatMap((p) => (p.previsions ?? []).map((h) => ({ ...h, zone: ZONES[p.sentier.zone] })))
  const extreme = (valeur: (h: (typeof heures)[number]) => number) =>
    heures.reduce<(typeof heures)[number] | null>((max, h) => (!max || valeur(h) > valeur(max) ? h : max), null)
  const liste: string[] = []
  const pluie = extreme((h) => h.pluie)
  const chaud = extreme((h) => h.temperature)
  const froid = extreme((h) => -h.temperature)
  const vent = extreme((h) => h.vent)
  if (pluie && pluie.pluie >= PARAMS.pluie.inconfort) {
    liste.push(`Veste de pluie : ${pluie.pluie} mm/h, zone ${pluie.zone}, ${pluie.heure} h`)
  }
  if (chaud && chaud.temperature >= 25) {
    liste.push(`Casquette et crème solaire : ${chaud.temperature} °C, zone ${chaud.zone}, ${chaud.heure} h`)
  }
  if (froid && froid.temperature <= 12) {
    liste.push(`Couche chaude : ${froid.temperature} °C, zone ${froid.zone}, ${froid.heure} h`)
  }
  if (vent && vent.vent >= PARAMS.vent.inconfort) {
    liste.push(`Coupe-vent : ${vent.vent} km/h, zone ${vent.zone}, ${vent.heure} h`)
  }
  if (apresCoucher) liste.push(`Lampe frontale : arrivée après le coucher du soleil (${PARAMS.coucherSoleil})`)
  return liste
}

function assembler(sentiers: Sentier[], retour: boolean): Point[] {
  const aller = sentiers.flatMap((s, i) => (i === 0 ? s.trace : s.trace.slice(1)))
  return retour ? [...aller, ...aller.slice(0, -1).reverse()] : aller
}

export function calculerTrajet(base: Itineraire, criteres: CriteresCalcul, profil: Profil, ctx: Contexte): Trajet {
  const sentiers = base.sentiers.map((id) => sentier(criteres.remplacements[id] ?? id))
  const allerRetour = criteres.type === 'aller-retour'
  const vitesse = (profil.vma ?? PARAMS.vmaDefaut) * palier(profil.vma).allure
  const depart = enMinutes(criteres.heureDepart)

  const passages: Passage[] = []
  let horloge = depart
  const parcourir = (s: Sentier, sens: Sens) => {
    const dplus = sens === 'aller' ? s.dplusAller : s.dplusRetour
    const debut = horloge
    horloge += ((s.km + dplus / 100) / vitesse) * 60
    passages.push({
      sentier: s, sens, debut, fin: horloge,
      etat: etatEffectif(s, ctx),
      previsions: previsionsDuPassage(s.zone, debut, horloge, ctx),
    })
  }
  for (const s of sentiers) parcourir(s, 'aller')
  if (allerRetour) for (const s of sentiers.toReversed()) parcourir(s, 'retour')

  const { criteres: surSentiers, incomplet } = criteresSentiers(sentiers, passages, ctx)
  const tous: Critere[] = [...criteresMeteo(passages), ...surSentiers]
  if (ctx.vigilance) tous.unshift({ gravite: 'a-risque', texte: 'Vigilance officielle majeure sur le secteur' })
  const verdict = tous.reduce<Verdict>((pire, c) => (RANG[c.gravite] > RANG[pire] ? c.gravite : pire), 'favorable')

  const apresCoucher = horloge > enMinutes(PARAMS.coucherSoleil)
  const trace = assembler(sentiers, allerRetour)
  const pointsEau = POINTS_EAU.flatMap((p) => {
    const index = sentiers.findIndex((s) => s.id === p.sentierId)
    if (index < 0) return []
    const avant = sentiers.slice(0, index).reduce((total, s) => total + s.km, 0)
    const surSentier = sentiers[index].trace.findIndex((q) => q[0] === p.position[0] && q[1] === p.position[1])
    return [{ ...p, km: avant + longueur(sentiers[index].trace.slice(0, surSentier + 1)) }]
  })

  return {
    itineraire: base,
    sentiers,
    passages,
    km: passages.reduce((total, p) => total + p.sentier.km, 0),
    dplus: passages.reduce((t, p) => t + (p.sens === 'aller' ? p.sentier.dplusAller : p.sentier.dplusRetour), 0),
    duree: horloge - depart,
    arrivee: horloge,
    apresCoucher,
    cotation: COTATIONS[Math.max(...sentiers.map((s) => COTATIONS.indexOf(s.cotation)))],
    verdict,
    criteres: tous,
    incomplet,
    indicatif: sentiers.some((s) => !s.panel),
    alertes: ctx.alertes.filter((a) => alerteEnCours(a) && sentiers.some((s) => a.cibles.includes(s.id))),
    eau: quantiteEau(passages, profil.poids ?? PARAMS.poidsDefaut),
    kcal: Math.ceil(((horloge - depart) / 60) * 2 * (profil.poids ?? PARAMS.poidsDefaut) / 100) * 100,
    equipement: listeEquipement(passages, apresCoucher),
    trace,
    pointsEau,
  }
}

export const nomTrajet = (t: Trajet) => `${t.itineraire.depart} → ${t.itineraire.arrivee}`

/** Explication par texte type, sans IA (SPEC-CALC-07). */
export function expliquer(t: Trajet, evites: Sentier[] = []): string {
  const phrases: string[] = []
  if (evites.length > 0) {
    const motifs = evites.map((s) =>
      s.regle?.declenchee ? `${s.id} (règle « ${s.regle.nom} »)` : `${s.id} (fermé)`)
    phrases.push(`Ce trajet évite ${motifs.join(', ')}.`)
  }
  if (t.criteres.length === 0) {
    phrases.push(`Aucun critère ne pose problème aux heures de passage, pour une sortie d'environ ${enDuree(t.duree)}.`)
  } else {
    const liste = t.criteres.map((c) => c.texte).join(' ; ')
    phrases.push(`Le verdict tient compte de ${t.criteres.length} critère${t.criteres.length > 1 ? 's' : ''} : ${liste}.`)
  }
  phrases.push(`Le critère le plus grave l'emporte : le verdict est « ${VERDICTS[t.verdict].toLowerCase()} ».`)
  if (t.incomplet) phrases.push("Une donnée manque : le verdict est incomplet et ne peut pas être favorable.")
  return phrases.join(' ')
}

/* ---------- Trajet conseillé (SPEC-TRAIL-07) ---------- */

export type Filtres = Pick<CriteresTrail, 'denivele' | 'cotationMax'>

function contraintes(t: Trajet, filtres: Filtres): string[] {
  const liste: string[] = []
  if (filtres.denivele !== null && t.dplus > filtres.denivele) {
    liste.push(`Dénivelé accepté insuffisant : ${nombre(t.dplus)} m nécessaires (${nombre(filtres.denivele)} m saisis).`)
  }
  if (filtres.cotationMax && COTATIONS.indexOf(t.cotation) > COTATIONS.indexOf(filtres.cotationMax)) {
    liste.push(`Difficulté maximale dépassée : ${t.cotation} (maximum demandé : ${filtres.cotationMax}).`)
  }
  return liste
}

export type Conseil =
  | { statut: 'sans-objet' | 'non-disponible' | 'aucun' }
  | { statut: 'trouve'; trajet: Trajet; evites: Sentier[] }

export function conseiller(choisi: Trajet, criteres: CriteresTrail, profil: Profil, ctx: Contexte): Conseil {
  const evites = choisi.sentiers.filter((s) => indisponible(etatEffectif(s, ctx).etat))
  if (evites.length === 0) return { statut: 'sans-objet' }
  if (!evites.some((s) => s.panel)) return { statut: 'non-disponible' }

  const depart = trouverLieu(choisi.itineraire.depart)?.position ?? choisi.trace[0]
  // Jamais d'autre horaire : la même heure de départ s'applique à tous les candidats (R-04).
  const candidats = PANEL_PILOTE.map((id) => calculerTrajet(itineraire(id), { ...criteres, remplacements: {} }, profil, ctx))
    .filter((t) => t.passages.every((p) => p.sentier.panel && p.etat.etat === 'ouvert' && !p.etat.regleNonEvaluable))
    .filter((t) => contraintes(t, criteres).length === 0)
  const memesLieux = (t: Trajet) =>
    Number(t.itineraire.depart === choisi.itineraire.depart) + Number(t.itineraire.arrivee === choisi.itineraire.arrivee)
  candidats.sort((a, b) =>
    RANG[a.verdict] - RANG[b.verdict] ||
    memesLieux(b) - memesLieux(a) ||
    Math.sign(a.alertes.length) - Math.sign(b.alertes.length) ||
    distance(depart, a.trace[0]) - distance(depart, b.trace[0]))
  return candidats.length > 0 ? { statut: 'trouve', trajet: candidats[0], evites } : { statut: 'aucun' }
}

/* ---------- Recherche ---------- */

export type Recherche =
  | { statut: 'trouve'; id: string }
  | { statut: 'bloque'; contraintes: string[]; proche: Trajet | null }

const depuis = (depart: string, criteres: CriteresCalcul, profil: Profil, ctx: Contexte) =>
  ITINERAIRES.filter((i) => i.depart === depart).map((i) => calculerTrajet(i, criteres, profil, ctx))

/** Départ → arrivée : toutes les contraintes bloquantes, et un parcours proche s'il existe. */
export function rechercher(
  depart: string, arrivee: string, criteres: CriteresCalcul & Filtres, profil: Profil, ctx: Contexte,
): Recherche {
  const trajets = depuis(depart, criteres, profil, ctx)
  const demande = trajets.find((t) => t.itineraire.arrivee === arrivee)
  const bloquantes = demande
    ? contraintes(demande, criteres)
    : [`Aucun sentier officiel balisé du référentiel ne relie ${depart} à ${arrivee}.`]
  if (demande && bloquantes.length === 0) return { statut: 'trouve', id: demande.itineraire.id }
  const proche = trajets
    .filter((t) => t !== demande && contraintes(t, criteres).length === 0)
    .sort((a, b) => b.km - a.km)[0] ?? null
  return { statut: 'bloque', contraintes: bloquantes, proche }
}

export type Objectif = { mode: 'distance'; min: number; max: number } | { mode: 'niveau'; niveau: string }

/** Suggestion par distance ou par niveau : la trace la plus proche du milieu de la plage (SPEC-TRAIL-04). */
export function suggerer(
  depart: string, objectif: Objectif, criteres: CriteresCalcul & Filtres, profil: Profil, ctx: Contexte,
): Recherche {
  // Le niveau choisi fixe seulement la plage de durée ; la VMA reste utilisée pour estimer les temps.
  const p = objectif.mode === 'niveau'
    ? PARAMS.paliers.find((x) => x.nom === objectif.niveau) ?? palier(profil.vma)
    : palier(profil.vma)
  const [min, max] = objectif.mode === 'distance' ? [objectif.min, objectif.max] : [p.dureeMin, p.dureeMax]
  const valeur = (t: Trajet) => (objectif.mode === 'distance' ? t.km : t.duree)
  const tous = depuis(depart, criteres, profil, ctx)
  const admissibles = tous
    .filter((t) => contraintes(t, criteres).length === 0)
    .sort((a, b) => Math.abs(valeur(a) - (min + max) / 2) - Math.abs(valeur(b) - (min + max) / 2))
  // Tolérance d'un mètre : les distances sont des sommes de nombres décimaux.
  const dansLaPlage = admissibles.find((t) => valeur(t) >= min - 0.001 && valeur(t) <= max + 0.001)
  if (dansLaPlage) return { statut: 'trouve', id: dansLaPlage.itineraire.id }

  const plage = objectif.mode === 'distance'
    ? `de ${nombre(min)} à ${nombre(max)} km`
    : `pour le niveau « ${p.nom} » (${enDuree(min)} à ${enDuree(max)})`
  const liste = [`Aucune trace ${plage} depuis ${depart}.`]
  if (tous.length > 0 && admissibles.length === 0) {
    liste.push('Le dénivelé ou la difficulté demandés écartent toutes les traces de ce départ.')
  }
  const ecart = (t: Trajet) => Math.max(min - valeur(t), valeur(t) - max)
  return { statut: 'bloque', contraintes: liste, proche: admissibles.toSorted((a, b) => ecart(a) - ecart(b))[0] ?? null }
}

/* ---------- Validation et export (SPEC-GPX-01) ---------- */

export const etatsDuTrajet = (t: Trajet): Record<string, EtatSentier> =>
  Object.fromEntries(t.passages.map((p) => [p.sentier.id, p.etat.etat]))

/** Une alerte administrateur seule ne déclenche pas de confirmation (SPEC-GPX-01 AC-3). */
export const confirmationRequise = (t: Trajet) =>
  t.verdict !== 'favorable' || Object.values(etatsDuTrajet(t)).some(indisponible)

/** Sentiers devenus fermés ou désactivés depuis la validation. */
export const sentiersDegrades = (t: Trajet, etats: Record<string, EtatSentier>): string[] =>
  Object.entries(etatsDuTrajet(t))
    .filter(([id, etat]) => indisponible(etat) && etat !== etats[id])
    .map(([id, etat]) => `Le sentier ${id} est désormais ${ETATS[etat].toLowerCase()}.`)
