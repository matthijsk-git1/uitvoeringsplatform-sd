import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import type { Aanbod, OntbrekendDeel, VasteBlokken } from './bff/besluit';
import { datum, tijdstip } from './opmaak';

// De vaste delen van het sjabloon van de beschikking (R-028): de API vult ze uit de aanvraag, het verstrekte verslag
// en de instelling van de gemeente. Niemand vult ze in de werkplek in; consulent, toetser en besluitvormer lezen ze.

export const DEELNAMEN: Record<OntbrekendDeel, string> = {
  functie: 'de functie van wie namens het college besluit (instelling van de gemeente)',
  mandaatbesluit: 'het mandaatbesluit (instelling van de gemeente)',
  motivering: 'de motivering',
  ingangsdatum: 'de ingangsdatum',
  einddatum: 'de einddatum',
  omvang: 'de omvang (volume, eenheid en frequentie)',
  gronden: 'de grond van de afwijzing',
  gevraagd: 'wat de gemeente vroeg',
  gevraagdOp: 'wanneer de gemeente dat vroeg',
  steuntOpAfwijkendeGegevens: 'of de afwijzing steunt op gegevens die afwijken van wat de inwoner zelf gaf',
};

/** Wie de hulp levert, en met welk product (R-028, R-031): iedereen ziet dat vóór het aanbieden, goedkeuren en vaststellen. */
export function Aanbodregels({ aanbod }: { aanbod: Aanbod | null }) {
  return (
    <>
      <dt>Aanbieder</dt>
      <dd>
        {aanbod?.naam ??
          'De gemeente koos voor deze voorziening nog geen aanbieder en product. Vaststellen kan dan niet.'}
      </dd>
      {aanbod && (
        <>
          <dt>Product</dt>
          <dd>
            categorie {aanbod.categorie}, code {aanbod.code}
          </dd>
        </>
      )}
    </>
  );
}

type Beschikkingdelenprops = {
  vast: VasteBlokken;
  /** Er is vastgesteld: de API geeft de delen dan zoals ze in de beschikking staan (R-030). */
  vastgesteld?: boolean;
  /** Naast het formulier: wat voor elke zaak gelijk is, staat dicht. Wie toetst of vaststelt, ziet alles. */
  kort?: boolean;
};

export function Beschikkingdelen({ vast, vastgesteld = false, kort = false }: Beschikkingdelenprops) {
  const ondertekening = (
    <>
      <dt>Rechtsmiddelen</dt>
      <dd>{vast.rechtsmiddelen}</dd>
      <dt>Ondertekening</dt>
      <dd>
        {vast.namens === null
          ? 'De functie van wie namens het college besluit, is voor deze gemeente nog niet ingesteld. Vaststellen kan dan niet.'
          : vast.namens}
      </dd>
      <dt>Mandaatbesluit</dt>
      <dd>{vast.mandaatbesluit ?? 'Nog niet ingesteld.'}</dd>
    </>
  );
  return (
    <Kaart titel="Vaste delen van de beschikking">
      <Paragraph>
        {vastgesteld
          ? 'Zo staan deze delen in de vastgestelde beschikking'
          : 'Deze delen komen uit de aanvraag, het verslag en de instelling van de gemeente'}{' '}
        (sjabloon {vast.sjabloonversie}).
      </Paragraph>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Besluit</dt>
        <dd>
          {vast.uitkomst ?? 'nog niet gekozen'}: {vast.voorziening.naam}
        </dd>
        <dt>Aanvraag van</dt>
        <dd>{datum(vast.aanvraagdatum)}</dd>
        <dt>Wettelijk voorschrift</dt>
        <dd>{vast.wettelijkVoorschrift}</dd>
        <dt>Verslag</dt>
        <dd>
          {vast.verslag
            ? `versie ${vast.verslag.versie}, verstrekt op ${tijdstip(vast.verslag.verstrektOp)}`
            : 'Er is geen verstrekt verslag bij deze melding.'}
        </dd>
        {!kort && ondertekening}
      </dl>
      {kort && (
        <details>
          <summary>Rechtsmiddelen en ondertekening</summary>
          <dl className="uitvoeringsplatform-gegevens">{ondertekening}</dl>
        </details>
      )}
    </Kaart>
  );
}
