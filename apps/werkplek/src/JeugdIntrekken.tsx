import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { isVastgesteld, type Jeugdzaak } from './bff/jeugd';
import { openIntrekkingsbrief, trekAanvraagIn } from './bff/jeugdhandeling';
import { Briefkaart } from './Briefkaart';
import { Intrekformulier, Intrekkingstekst, intrekveldfout, intrekwegInWoorden } from './Intrekformulier';
import { type Handelprops, hoofdletter } from './Jeugdhandeling';
import { waaromNietIntrekken, weigering } from './jeugdeisen';
import { datum, tijdstip } from './opmaak';

// Een aanvraag voor jeugdhulp intrekken (R-049 van jeugd; ADR-0045, aanvulling Jeugd): de ouder laat weten dat hij niet verder wil, en
// de jeugdconsulent legt de dag en de manier vast. De API vraagt dan opnieuw wie het gezag heeft, en sluit het dossier. De ouder krijgt
// een bericht in het portaal, of een brief die de consulent afdrukt.

const NIET_GEDAAN = 'Het intrekken is niet vastgelegd';

/** Vastleggen kan tot het besluit vaststaat. */
export const magIntrekken = (zaak: Jeugdzaak): boolean =>
  zaak.intrekking === null && zaak.stand === 'in behandeling' && !isVastgesteld(zaak.besluit);

export function AanvraagIntrekken({ zaak, onAfloop }: Handelprops) {
  return (
    <details>
      <summary>Aanvraag intrekken</summary>
      <Formulier zaak={zaak} onAfloop={onAfloop} />
    </details>
  );
}

function Formulier({ zaak, onAfloop }: Handelprops) {
  return (
    <Intrekformulier
      wie="ouder"
      uitleg={
        <Paragraph>
          Laat de ouder die aanvroeg weten dat hij niet verder wil? Leg dat hier vast. Er komt dan geen besluit, en er
          gaat niets naar een aanbieder. Het kan alleen als deze ouder nu als enige het gezag heeft; het systeem vraagt
          dat opnieuw aan de gezagsbron.
        </Paragraph>
      }
      gevolg="Het dossier gaat daarmee dicht en open taken vervallen. Dit kan niet worden teruggedraaid: wil de ouder toch jeugdhulp, dan is een nieuwe aanvraag nodig, en begint de termijn opnieuw."
      vastleggen={async (invoer) => {
        const uitkomst = await trekAanvraagIn(zaak.id, invoer).catch(() => undefined);
        if (uitkomst === undefined) return { reden: '', tekst: `${NIET_GEDAAN}. Probeer het opnieuw.` };
        switch (uitkomst.soort) {
          case 'gedaan': {
            const { ingetrokkenOp, kanaal } = uitkomst.antwoord;
            const bevestiging =
              kanaal === 'portaal'
                ? 'De ouder krijgt de bevestiging als bericht in het portaal.'
                : 'Druk de bevestiging hieronder af en verstuur haar per post.';
            const tekst = `Vastgelegd: de aanvraag is ingetrokken op ${datum(ingetrokkenOp)}. ${bevestiging}`;
            onAfloop({ soort: 'info', tekst });
            return undefined;
          }
          case 'ongeldig':
            if (intrekveldfout(uitkomst.reden, 'ouder') !== undefined) return { reden: uitkomst.reden, tekst: '' };
            // Over het gezag: het antwoord van de bron en een nieuwe taak staan bij de aanvraag, dus die wordt opnieuw opgehaald.
            onAfloop({ soort: 'fout', tekst: `${NIET_GEDAAN}. ${waaromNietIntrekken(uitkomst.reden)}` });
            return undefined;
          case 'bezet':
            return { reden: '', tekst: weigering(uitkomst, NIET_GEDAAN) };
          default:
            onAfloop({ soort: 'fout', tekst: weigering(uitkomst, NIET_GEDAAN) });
            return undefined;
        }
      }}
    />
  );
}

/** Wat er is vastgelegd toen de ouder de aanvraag introk. */
export function Ingetrokken({
  aanvraag,
  intrekking,
}: {
  aanvraag: string;
  intrekking: NonNullable<Jeugdzaak['intrekking']>;
}) {
  return (
    <>
      <Kaart variant="overzicht" titel="Aanvraag ingetrokken">
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Ingetrokken op</dt>
          <dd>{datum(intrekking.ingetrokkenOp)}</dd>
          <dt>Hoe de ouder dat liet weten</dt>
          <dd>{hoofdletter(intrekwegInWoorden(intrekking.weg))}</dd>
          <dt>Vastgelegd op</dt>
          <dd>{tijdstip(intrekking.vastgelegdOp)}</dd>
          <dt>Bevestiging</dt>
          <dd>{intrekking.kanaal === 'portaal' ? 'Bericht in het portaal' : 'Brief per post'}</dd>
        </dl>
        <Paragraph>Er komt geen besluit op deze aanvraag.</Paragraph>
      </Kaart>
      {intrekking.kanaal === 'post' && <Intrekkingsbrief aanvraag={aanvraag} />}
    </>
  );
}

/** De bevestiging om af te drukken. Het openen toetst het gezag opnieuw en staat in de audittrail. */
function Intrekkingsbrief({ aanvraag }: { aanvraag: string }) {
  const nietGeopend = 'De brief is niet geopend';
  return (
    <Briefkaart
      titel="Bevestiging afdrukken"
      wie="ouder"
      uitleg={
        <Paragraph>
          De ouder krijgt de bevestiging per post. Bij het openen vraagt het systeem de gezagsbron opnieuw of de ouder
          nu het gezag heeft.
        </Paragraph>
      }
      openen={async () => {
        const uitkomst = await openIntrekkingsbrief(aanvraag).catch(() => undefined);
        if (uitkomst === undefined) return { fout: `${nietGeopend}. Probeer het opnieuw.` };
        if (uitkomst.soort === 'gedaan') return { brief: uitkomst.antwoord };
        if (uitkomst.soort === 'ongeldig') {
          return { fout: `${nietGeopend}. ${waaromNietIntrekken(uitkomst.reden)} Verstuur de bevestiging nu niet.` };
        }
        return { fout: weigering(uitkomst, nietGeopend) };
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
            Uw aanvraag voor jeugdhulp is ingetrokken
          </Heading>
          <Intrekkingstekst brief={brief} waarvoor={`${brief.voorziening} voor ${brief.kind}`} />
        </>
      )}
    </Briefkaart>
  );
}
