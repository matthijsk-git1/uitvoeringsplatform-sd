import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import type { UitgezonderdDossier } from './bff/bijstandsvernietiging';
import { BijstandUitzonderen } from './BijstandUitzonderen';
import { datum } from './opmaak';

// De dossiers bijzondere bijstand die nu zijn uitgezonderd van vernietigen (R-073 van inkomen, V-I35), onder de vernietigingslijst: tot wanneer, waarom en wie het
// vastlegde. De teamleider kan een andere laatste dag kiezen. Of een dossier hier staat, beslist de API.

const KOLOMMEN = [
  { kop: 'Dossier', smal: 'vrij', heel: true },
  { kop: 'Blijft tot en met' },
  { kop: 'Reden' },
  { kop: 'Vastgelegd' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

const FORMULIER = 'uitgezonderd-andere-dag';

export function BijstandUitgezonderd({
  stand,
  open,
  geblokkeerd,
  knopId,
  onOpen,
  onKlaar,
  onAnnuleren,
}: {
  /** Undefined zolang het overzicht nog niet binnen is. */
  stand: readonly UitgezonderdDossier[] | 'fout' | undefined;
  /** Het dossier waarvan het formulier open staat. */
  open: string | undefined;
  /** Er staat op dit scherm al een formulier open. */
  geblokkeerd: boolean;
  knopId: (id: string) => string;
  onOpen: (id: string) => void;
  onKlaar: (bericht: string) => void;
  onAnnuleren: (id: string) => void;
}) {
  if (stand === undefined) return null;
  if (stand === 'fout') {
    return (
      <Mededeling soort="fout" rol="alert">
        De uitgezonderde dossiers konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
      </Mededeling>
    );
  }
  return (
    <Kaart variant="overzicht" titel="Uitgezonderd van vernietigen">
      {stand.length === 0 ? (
        <Paragraph>Er is nu geen dossier van jouw team uitgezonderd.</Paragraph>
      ) : (
        <Tabel
          variant="overzicht"
          bijschrift="Uitgezonderd van vernietigen: de dossiers van jouw team, eerst wat het eerst weer op de lijst komt"
          bijschriftVerborgen
          kolommen={KOLOMMEN}
          rijen={stand.map((d) => ({
            sleutel: d.id,
            cellen: [
              <div key="nummer">
                <strong>{d.zaaknummer}</strong>
                <span className="lijst__team">{`Gesloten op ${datum(d.geslotenOp)}`}</span>
              </div>,
              <time key="dag" dateTime={d.uitgezonderdTotEnMet}>
                {datum(d.uitgezonderdTotEnMet)}
              </time>,
              <span key="reden" className="bijstand__toelichting">
                {d.reden}
              </span>,
              <div key="wie">
                {d.door ?? 'Naam onbekend'}
                <span className="lijst__team">{datum(d.vastgelegdOp)}</span>
              </div>,
              <div key="actie" className="uitvoeringsplatform-tabel__knoppen">
                <Button
                  id={knopId(d.id)}
                  purpose="secondary"
                  disabled={geblokkeerd && open !== d.id}
                  aria-label={`Andere laatste dag kiezen voor dossier ${d.zaaknummer}`}
                  aria-expanded={open === d.id}
                  aria-controls={open === d.id ? FORMULIER : undefined}
                  onClick={() => {
                    // De knop blijft bij aria-disabled te gebruiken.
                    if (!geblokkeerd) onOpen(d.id);
                  }}
                >
                  Andere laatste dag
                </Button>
              </div>,
            ],
            onder: open === d.id && (
              <div id={FORMULIER}>
                <BijstandUitzonderen dossier={d} huidig={d} onKlaar={onKlaar} onAnnuleren={() => onAnnuleren(d.id)} />
              </div>
            ),
          }))}
        />
      )}
    </Kaart>
  );
}
