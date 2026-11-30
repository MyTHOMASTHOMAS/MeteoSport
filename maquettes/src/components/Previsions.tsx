import { useState } from 'react'
import { ZONES } from '../constants/index.ts'
import { useApp } from '../context/AppContext.tsx'
import { dateHeure, maintenant } from '../lib/temps.ts'
import { dateDonneeZone, zoneEnPanne } from '../lib/trail.ts'
import { PREVISIONS } from '../mocks/meteo.ts'
import type { ZoneId } from '../types/index.ts'
import { Bloc, Filtres, Message, Segmente } from './ui/index.tsx'

type Jour = '0' | '1' | '2'

/** `concerne` nomme ce que la panne touche : les sentiers ou le spot (SPEC-METEO-06). */
export function Previsions({ zones, concerne }: { zones: ZoneId[]; concerne: (zone: ZoneId) => string }) {
  const { ctx } = useApp()
  const [zoneChoisie, setZone] = useState<ZoneId>(zones[0])
  const [jour, setJour] = useState<Jour>('0')
  const [vue, setVue] = useState<'heure' | 'jour'>('heure')

  // L'itinéraire peut changer (onglet, ajustement) : la zone choisie peut ne plus en faire partie.
  const zone = zones.includes(zoneChoisie) ? zoneChoisie : zones[0]
  const panne = zoneEnPanne(zone, ctx)
  // Les heures passées du jour ne sont pas affichées (SPEC-METEO-03).
  const heures = PREVISIONS[zone][Number(jour)].filter((h) => jour !== '0' || h.heure >= maintenant().getHours())
  const temperatures = heures.map((h) => h.temperature)

  return (
    <Bloc titre="Prévisions sur 3 jours">
      {zones.length > 1 && (
        <Filtres libelle="Zone météo" valeur={zone} onChange={setZone} options={zones.map((z) => ({ valeur: z, libelle: ZONES[z] }))} />
      )}
      <Filtres
        libelle="Jour"
        valeur={jour}
        onChange={setJour}
        options={[
          { valeur: '0', libelle: "Aujourd'hui" },
          { valeur: '1', libelle: 'Demain' },
          { valeur: '2', libelle: 'Après-demain' },
        ]}
      />
      {panne ? (
        <Message type="avertissement" titre={`Prévision indisponible pour la zone ${ZONES[zone]}`}>
          {concerne(zone)}. Dernière mise à jour : {dateHeure(dateDonneeZone(zone, ctx))}. Aucune valeur n'est estimée.
        </Message>
      ) : (
        <>
          <Segmente
            libelle="Affichage"
            valeur={vue}
            onChange={setVue}
            options={[{ valeur: 'heure', libelle: 'Par heure' }, { valeur: 'jour', libelle: 'Par jour' }]}
          />
          {vue === 'heure' ? (
            <table className="previsions">
              <tbody>
                {heures.map((h) => (
                  <tr key={h.heure}>
                    <th scope="row">{h.heure} h</th>
                    <td>{h.ciel}, {h.temperature} °C, vent {h.vent} km/h{h.pluie > 0 && `, ${h.pluie} mm`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p>
              De {Math.min(...temperatures)} à {Math.max(...temperatures)} °C, vent jusqu'à{' '}
              {Math.max(...heures.map((h) => h.vent))} km/h, pluie {heures.reduce((total, h) => total + h.pluie, 0)} mm
              {jour === '0' && ' (heures restantes)'}
            </p>
          )}
          <p className="discret">Prévision du {dateHeure(dateDonneeZone(zone, ctx))} · zone {ZONES[zone]}</p>
        </>
      )}
    </Bloc>
  )
}
