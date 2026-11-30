import {
  Check, ChevronDown, ChevronRight, CircleMinus, CircleQuestionMark, Eye, EyeOff, Info, LoaderCircle,
  TriangleAlert, X, type LucideIcon,
} from 'lucide-react'
import {
  useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode,
} from 'react'
import { Link } from 'wouter'
import { ETATS, VERDICTS } from '../../constants/index.ts'
import type { EtatSentier, Verdict } from '../../types/index.ts'

type Variante = 'principal' | 'secondaire' | 'danger'

/* ---------- Boutons et liens ---------- */

interface BoutonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante
  enCours?: boolean
}

export function Bouton({ variante = 'principal', enCours = false, children, disabled, ...props }: BoutonProps) {
  return (
    <button type="button" className={`bouton ${variante}`} disabled={disabled || enCours} {...props}>
      {enCours && <LoaderCircle className="tourne" size={20} aria-hidden />}
      {children}
    </button>
  )
}

export function LienBouton({ href, variante = 'principal', children }: { href: string; variante?: Variante; children: ReactNode }) {
  return <Link href={href} className={`bouton ${variante}`}>{children}</Link>
}

export function BoutonTexte(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className="lien" {...props} />
}

export function BoutonIcone({ icone: Icone, libelle, ...props }: { icone: LucideIcon; libelle: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className="bouton-icone" aria-label={libelle} title={libelle} {...props}>
      <Icone size={22} aria-hidden />
    </button>
  )
}

/** Ligne de menu : lien si `href` est donné, sinon bouton. */
export function LigneMenu({ href, onClick, children }: { href?: string; onClick?: () => void; children: ReactNode }) {
  const contenu = <><span>{children}</span><ChevronRight size={20} aria-hidden /></>
  return href
    ? <Link href={href} className="ligne-menu">{contenu}</Link>
    : <button type="button" className="ligne-menu" onClick={onClick}>{contenu}</button>
}

/* ---------- Formulaires ---------- */

export function Erreur({ id, children }: { id?: string; children: ReactNode }) {
  return <p className="erreur" id={id}><CircleMinus size={16} aria-hidden /> {children}</p>
}

interface ChampProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  libelle: string
  aide?: string
  erreur?: string | null
  unite?: string
  apres?: ReactNode
  onChange: (valeur: string) => void
}

export function Champ({ libelle, aide, erreur, unite, apres, onChange, ...props }: ChampProps) {
  const id = useId()
  const aideId = `${id}-aide`
  return (
    <div className="champ">
      <label htmlFor={id}>{libelle}</label>
      <div className={`saisie${erreur ? ' en-erreur' : ''}`}>
        <input
          id={id}
          aria-invalid={Boolean(erreur)}
          aria-describedby={erreur || aide ? aideId : undefined}
          onChange={(e) => onChange(e.target.value)}
          {...props}
        />
        {unite && <span className="unite">{unite}</span>}
        {apres}
      </div>
      {erreur ? <Erreur id={aideId}>{erreur}</Erreur> : aide && <p className="aide" id={aideId}>{aide}</p>}
    </div>
  )
}

export function ChampMotDePasse(props: Omit<ChampProps, 'type' | 'apres'>) {
  const [visible, setVisible] = useState(false)
  return (
    <Champ
      {...props}
      type={visible ? 'text' : 'password'}
      apres={
        <BoutonIcone
          icone={visible ? EyeOff : Eye}
          libelle={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          onClick={() => setVisible(!visible)}
        />
      }
    />
  )
}

interface SelectionProps {
  libelle: string
  valeur: string
  options: { valeur: string; libelle: string }[]
  aide?: string
  onChange: (valeur: string) => void
}

export function Selection({ libelle, valeur, options, aide, onChange }: SelectionProps) {
  const id = useId()
  return (
    <div className="champ">
      <label htmlFor={id}>{libelle}</label>
      <div className="saisie">
        <select id={id} value={valeur} onChange={(e) => onChange(e.target.value)}>
          {options.map((o) => <option key={o.valeur} value={o.valeur}>{o.libelle}</option>)}
        </select>
      </div>
      {aide && <p className="aide">{aide}</p>}
    </div>
  )
}

interface ChoixProps {
  type: 'checkbox' | 'radio'
  nom?: string
  coche: boolean
  onChange: (coche: boolean) => void
  children: ReactNode
}

export function Choix({ type, nom, coche, onChange, children }: ChoixProps) {
  return (
    <label className={`choix${coche ? ' coche' : ''}`}>
      <input type={type} name={nom} checked={coche} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  )
}

interface OptionsProps<T extends string> {
  libelle: string
  valeur: T
  options: { valeur: T; libelle: string }[]
  onChange: (valeur: T) => void
}

export function Segmente<T extends string>({ libelle, valeur, options, onChange }: OptionsProps<T>) {
  return (
    <div className="segmente" role="group" aria-label={libelle}>
      {options.map((o) => (
        <button type="button" key={o.valeur} aria-pressed={o.valeur === valeur} onClick={() => onChange(o.valeur)}>
          {o.valeur === valeur && <Check size={18} aria-hidden />} {o.libelle}
        </button>
      ))}
    </div>
  )
}

export function Filtres<T extends string>({ libelle, valeur, options, onChange }: OptionsProps<T>) {
  return (
    <div className="filtres" role="group" aria-label={libelle}>
      {options.map((o) => (
        <button type="button" key={o.valeur} aria-pressed={o.valeur === valeur} onClick={() => onChange(o.valeur)}>
          {o.valeur === valeur && <Check size={16} aria-hidden />} {o.libelle}
        </button>
      ))}
    </div>
  )
}

/* ---------- Contenus ---------- */

type TypeMessage = 'info' | 'avertissement' | 'danger' | 'succes'
const ICONES_MESSAGE: Record<TypeMessage, LucideIcon> = {
  info: Info, avertissement: TriangleAlert, danger: CircleMinus, succes: Check,
}

export function Message({ type, titre, children, annonce = false }: {
  type: TypeMessage; titre: string; children?: ReactNode; annonce?: boolean
}) {
  const Icone = ICONES_MESSAGE[type]
  return (
    <div className={`message ${type}`} role={annonce ? 'status' : undefined}>
      <Icone size={24} aria-hidden />
      <div><strong>{titre}</strong>{children && <div className="petit">{children}</div>}</div>
    </div>
  )
}

export function Bloc({ titre, children, className = '' }: { titre?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`bloc ${className}`}>{titre && <h2>{titre}</h2>}{children}</section>
}

export function Repliable({ titre, ouvert = false, children }: { titre: string; ouvert?: boolean; children: ReactNode }) {
  return (
    <details className="repliable" open={ouvert}>
      <summary>{titre}<ChevronDown size={20} aria-hidden /></summary>
      <div className="pile">{children}</div>
    </details>
  )
}

const ICONES_ETAT: Record<EtatSentier, LucideIcon> = {
  ouvert: Check, ferme: X, desactive: CircleMinus, inconnu: CircleQuestionMark,
}

/** État d'un sentier : toujours un pictogramme et un libellé, jamais la couleur seule. */
export function BadgeEtat({ etat, libelle }: { etat: EtatSentier; libelle?: string }) {
  const Icone = ICONES_ETAT[etat]
  return <span className={`badge ${etat}`}><Icone size={16} aria-hidden /> {libelle ?? ETATS[etat]}</span>
}

const ICONES_VERDICT: Record<Verdict, LucideIcon> = {
  favorable: Check, defavorable: TriangleAlert, 'a-risque': CircleMinus,
}

export function TitreVerdict({ verdict }: { verdict: Verdict }) {
  const Icone = ICONES_VERDICT[verdict]
  return <p className={`verdict ${verdict}`}><Icone size={28} aria-hidden /> {VERDICTS[verdict]}</p>
}

/** Commande réservée au présentateur : elle n'existe pas dans l'application. */
export function NoteDemo({ children }: { children: ReactNode }) {
  return <aside className="note-demo"><span>Démonstration</span>{children}</aside>
}

/* ---------- Fenêtre modale ---------- */

export function Modale({ titre, onFermer, tiroir = false, children }: {
  titre: string; onFermer: () => void; tiroir?: boolean; children: ReactNode
}) {
  const dialogue = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const element = dialogue.current
    if (element && !element.open) element.showModal()
  }, [])
  return (
    <dialog
      ref={dialogue}
      className={tiroir ? 'modale tiroir' : 'modale'}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        onFermer()
      }}
    >
      <header>
        <h2 id={id}>{titre}</h2>
        <BoutonIcone icone={X} libelle="Fermer" onClick={onFermer} />
      </header>
      <div className="pile">{children}</div>
    </dialog>
  )
}
