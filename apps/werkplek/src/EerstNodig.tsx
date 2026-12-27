import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import type { ReactNode } from 'react';
import './eerst-nodig.css';

// Het blok "Eerst nodig" onder de kop van een zaak (AUD-060): wat een volgende stap tegenhoudt, wat je moet weten, en wat goed is om te
// weten. Elke regel zegt wat er is, wat het gevolg is en wat je kunt doen. Is er niets, dan staat het blok er niet. De soort staat er
// als woord en als pictogram, nooit alleen als kleur (WCAG 1.4.1). Wat er speelt, leidt de API af.

export type Soort =
  /** Een volgende stap kan niet; `houdt` zegt welke. */
  | { soort: 'houdt tegen'; houdt: 'het besluit' | 'de bekendmaking' | 'de toewijzing' | 'de betaling' }
  /** Je kunt verder, maar moet dit weten. */
  | { soort: 'aandacht' }
  /** Goed om te weten; je hoeft niets te doen. */
  | { soort: 'informatie' };

export type Punt = Soort & {
  /** Eén per regel, zodat een open formulier blijft staan als de zaak opnieuw is opgehaald. */
  sleutel: string;
  /** Waar het over gaat, in een paar woorden en met een kleine letter. */
  naam: string;
  tekst: ReactNode;
  /** Een knop die ter plekke een formulier opent, of een link naar waar je het doet. */
  actie?: ReactNode;
};

const VOLGORDE = ['houdt tegen', 'aandacht', 'informatie'] as const;

const woord = (punt: Punt): string => {
  if (punt.soort === 'houdt tegen') return `Houdt ${punt.houdt} tegen`;
  return punt.soort === 'aandacht' ? 'Aandacht' : 'Informatie';
};

/** Lijntekeningen zonder eigen betekenis voor een schermlezer: het woord staat ernaast. */
const PICTOGRAM: Record<Punt['soort'], ReactNode> = {
  'houdt tegen': (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m5.7 5.7 12.6 12.6" />
    </>
  ),
  aandacht: <path d="M12 4 2.8 20h18.4ZM12 10v4.5M12 17v.5" />,
  informatie: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5M12 7.5V8" />
    </>
  ),
};

export function EerstNodig({ punten }: { punten: readonly Punt[] }) {
  if (punten.length === 0) return null;
  const opVolgorde = VOLGORDE.flatMap((soort) => punten.filter((p) => p.soort === soort));
  return (
    <div className="eerstnodig">
      <Kaart variant="overzicht" titel="Eerst nodig">
        <ul>
          {opVolgorde.map((punt) => (
            <li key={punt.sleutel} className={`eerstnodig__punt eerstnodig__punt--${punt.soort.replace(' ', '-')}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                {PICTOGRAM[punt.soort]}
              </svg>
              <div className="eerstnodig__tekst">
                <strong>
                  {woord(punt)}: {punt.naam}.
                </strong>{' '}
                {punt.tekst}
              </div>
              {punt.actie && <div className="eerstnodig__actie">{punt.actie}</div>}
            </li>
          ))}
        </ul>
      </Kaart>
    </div>
  );
}
