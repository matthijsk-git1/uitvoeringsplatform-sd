import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import type { ReactNode } from 'react';
import { datum } from './opmaak';
import './lijstdelen.css';
import './bijstand.css';

// Wat nu is uitgezonderd van vernietigen, onder de vernietigingslijst: tot wanneer, waarom en wie het vastlegde. Voor de Wmo (R-035, GC-267) en voor bijzondere
// bijstand (R-073 van inkomen, V-I35); elk scherm geeft zijn eigen woorden en zijn eigen formulier. Of iets hier staat, beslist de API.

export interface Uitgezonderde {
  /** Intern ID; komt nooit in beeld. */
  id: string;
  zaaknummer: string;
  /** Eén regel onder het nummer. */
  bijzonderheid: string;
  uitgezonderdTotEnMet: string;
  reden: string;
  door: string | null;
  vastgelegdOp: string;
}

export interface Uitzonderingswoorden {
  kolom: string;
  fout: string;
  leeg: string;
  /** Na "Uitgezonderd van vernietigen: "; de toegankelijke naam van de tabel. */
  bijschrift: string;
  knop: string;
  /** De toegankelijke naam van de knop, voor het zaaknummer. */
  knopBij: string;
}

const FORMULIER = 'uitgezonderd-andere-dag';

export function Uitgezonderd({
  stand,
  woorden,
  open,
  geblokkeerd,
  knopId,
  onOpen,
  formulier,
}: {
  /** Undefined zolang het overzicht nog niet binnen is. */
  stand: readonly Uitgezonderde[] | 'fout' | undefined;
  woorden: Uitzonderingswoorden;
  /** Het ID van wat het formulier open heeft staan. */
  open: string | undefined;
  /** Er staat op dit scherm al een formulier open, of er loopt een verzoek. */
  geblokkeerd: boolean;
  knopId: (id: string) => string;
  /** Ontbreekt op een lijst van een andere dag: dan is het overzicht alleen om te lezen. */
  onOpen?: ((id: string) => void) | undefined;
  formulier: (id: string) => ReactNode;
}) {
  if (stand === undefined) return null;
  if (stand === 'fout') {
    return (
      <Mededeling soort="fout" rol="alert">
        {woorden.fout}
      </Mededeling>
    );
  }
  return (
    <Kaart variant="overzicht" titel="Uitgezonderd van vernietigen">
      {stand.length === 0 ? (
        <Paragraph>{woorden.leeg}</Paragraph>
      ) : (
        <Tabel
          variant="overzicht"
          bijschrift={`Uitgezonderd van vernietigen: ${woorden.bijschrift}`}
          bijschriftVerborgen
          kolommen={[
            { kop: woorden.kolom, smal: 'vrij', heel: true },
            { kop: 'Blijft tot en met' },
            { kop: 'Reden' },
            { kop: 'Vastgelegd' },
            ...(onOpen ? [{ kop: 'Actie', verborgen: true, smal: 'acties' } as const] : []),
          ]}
          rijen={stand.map((u) => ({
            sleutel: u.id,
            cellen: [
              <div key="nummer">
                <strong>{u.zaaknummer}</strong>
                <span className="lijst__team">{u.bijzonderheid}</span>
              </div>,
              <time key="dag" dateTime={u.uitgezonderdTotEnMet}>
                {datum(u.uitgezonderdTotEnMet)}
              </time>,
              <span key="reden" className="bijstand__toelichting">
                {u.reden}
              </span>,
              <div key="wie">
                {u.door ?? 'Naam onbekend'}
                <span className="lijst__team">{datum(u.vastgelegdOp)}</span>
              </div>,
              onOpen && (
                <div key="actie" className="uitvoeringsplatform-tabel__knoppen">
                  <Button
                    id={knopId(u.id)}
                    purpose="secondary"
                    disabled={geblokkeerd && open !== u.id}
                    aria-label={`${woorden.knopBij} ${u.zaaknummer}`}
                    aria-expanded={open === u.id}
                    aria-controls={open === u.id ? FORMULIER : undefined}
                    onClick={() => {
                      // De knop blijft bij aria-disabled te gebruiken.
                      if (!geblokkeerd) onOpen(u.id);
                    }}
                  >
                    {woorden.knop}
                  </Button>
                </div>
              ),
            ],
            onder: open === u.id && <div id={FORMULIER}>{formulier(u.id)}</div>,
          }))}
        />
      )}
    </Kaart>
  );
}
