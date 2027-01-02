import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { type ReactNode, useEffect, useRef } from 'react';
import { INTREKKEN } from './anker';
import { openIntrekkingsbrief, trekAanvraagIn, type Uitkomst } from './bff/besluit';
import { Briefkaart } from './Briefkaart';
import { Intrekformulier, Intrekkingstekst } from './Intrekformulier';
import { datum } from './opmaak';

// Een aanvraag intrekken (R-048; ADR-0045): de inwoner laat weten dat hij niet verder wil, en de consulent legt de dag en de manier
// vast. De inwoner krijgt een bericht in Mijn Wmo, of een brief die de consulent afdrukt.

function waarom(u: Exclude<Uitkomst<unknown>, { gelukt: unknown }>): string {
  if (u.status === 404) return 'Deze melding is niet gevonden of niet (meer) aan jou toegewezen.';
  if (u.status === 503)
    return `De melding is even bezet. Probeer het ${u.opnieuwNa === null ? 'zo' : `over ${u.opnieuwNa} seconden`} opnieuw.`;
  if (u.status === 409) return 'De stand is veranderd. Vernieuw de pagina om de stand te zien.';
  return 'Probeer het opnieuw.';
}

/** De stand is intussen anders: het scherm haalt hem opnieuw op en zegt waarom er niets is vastgelegd. */
const INTUSSEN: Record<string, string> = {
  ingetrokken: 'Deze aanvraag was al ingetrokken.',
  doorgestuurd: 'De aanvraag is doorgestuurd. Intrekken kan niet meer.',
  'zaak gesloten': 'De zaak is gesloten. Open haar eerst weer, vanaf het overzicht.',
  'al vastgesteld': 'De beschikking is al vastgesteld. Intrekken kan niet meer.',
  'al bekendgemaakt': 'De beschikking is al vastgesteld en bekendgemaakt. Intrekken kan niet meer.',
};

export function AanvraagIntrekken({
  melding,
  children,
  onVeranderd,
}: {
  melding: string;
  /** Wat er verder in deze kaart staat. */
  children?: ReactNode;
  /** Er is ingetrokken, nu of eerder, of er ligt intussen een besluit: het scherm haalt de stand opnieuw op. */
  onVeranderd: (tekst: string) => Promise<void>;
}) {
  // Kwam de consulent hier met de link op de zaak, dan staat het formulier al open, met de focus erbij.
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (window.location.hash !== `#${INTREKKEN}` || !details.current) return;
    details.current.open = true;
    details.current.querySelector('summary')?.focus();
  }, []);
  return (
    <Kaart titel="Minder vaak nodig">
      {children}
      <details id={INTREKKEN} ref={details}>
        <summary>Aanvraag intrekken</summary>
        <Intrekformulier
          wie="inwoner"
          uitleg={
            <Paragraph>
              Laat de inwoner weten dat hij niet verder wil met de aanvraag? Leg dat hier vast. Er komt dan geen
              besluit, en er gaat niets naar een aanbieder. De inwoner krijgt een bevestiging.
            </Paragraph>
          }
          gevolg="De melding wordt daarmee afgerond. Dit kan niet worden teruggedraaid: wil de inwoner toch ondersteuning, dan is een nieuwe melding nodig, en begint de termijn opnieuw."
          vastleggen={async (invoer) => {
            const uitkomst = await trekAanvraagIn(melding, invoer);
            if ('gelukt' in uitkomst) {
              const { ingetrokkenOp, kanaal } = uitkomst.gelukt;
              const bevestiging =
                kanaal === 'portaal'
                  ? 'De inwoner krijgt de bevestiging als bericht in Mijn Wmo.'
                  : 'Druk de bevestiging hieronder af en verstuur haar per post.';
              await onVeranderd(`Vastgelegd: de aanvraag is ingetrokken op ${datum(ingetrokkenOp)}. ${bevestiging}`);
              return undefined;
            }
            const intussen = uitkomst.status === 409 ? INTUSSEN[uitkomst.reden] : undefined;
            if (intussen !== undefined) {
              await onVeranderd(intussen);
              return undefined;
            }
            return { reden: uitkomst.reden, tekst: `Het intrekken is niet vastgelegd. ${waarom(uitkomst)}` };
          }}
        />
      </details>
    </Kaart>
  );
}

/** De bevestiging om af te drukken, voor een inwoner die geen bericht in Mijn Wmo kreeg. */
export function Intrekkingsbrief({ melding }: { melding: string }) {
  return (
    <Briefkaart
      titel="Bevestiging afdrukken"
      wie="inwoner"
      uitleg={
        <Paragraph>
          De inwoner stemde niet in met berichten via Mijn Wmo en krijgt de bevestiging daarom per post.
        </Paragraph>
      }
      openen={async () => {
        const uitkomst = await openIntrekkingsbrief(melding);
        return 'gelukt' in uitkomst
          ? { brief: uitkomst.gelukt }
          : { fout: `De brief is niet geopend. ${waarom(uitkomst)}` };
      }}
    >
      {(brief, kopId) => (
        <>
          <Paragraph>Aan: {brief.aan}</Paragraph>
          <Paragraph>
            Dagtekening: {datum(brief.dagtekening)}
            <br />
            Zaaknummer: {brief.zaaknummer}
          </Paragraph>
          <Heading level={3} id={kopId}>
            Uw aanvraag is ingetrokken
          </Heading>
          <Intrekkingstekst brief={brief} waarvoor={brief.voorziening.naam} />
        </>
      )}
    </Briefkaart>
  );
}
