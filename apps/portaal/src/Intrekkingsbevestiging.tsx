import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import type { Intrekkingsbevestiging as Inhoud } from './bff';
import { datum } from './opmaak';

// De bevestiging dat een aanvraag is ingetrokken (R-048 van wmo-aanvraag, R-049 van jeugd): wat, wanneer en hoe. Wat er nu gebeurt,
// komt uit de API; het portaal verzint het niet.

/** Hoe de inwoner de gemeente liet weten dat hij niet verder wil. */
const VIA: Record<Inhoud['weg'], string> = {
  brief: 'Per brief',
  'e-mail': 'Per e-mail',
  telefoon: 'Per telefoon',
  balie: 'Aan de balie',
};

export function Intrekkingsbevestiging({
  inhoud,
  voorziening,
  jeugdige,
}: {
  inhoud: Inhoud;
  voorziening: string;
  /** Alleen bij Jeugd: voor welk kind. */
  jeugdige?: string;
}) {
  return (
    <>
      <Paragraph>U heeft de gemeente laten weten dat u niet verder wilt met deze aanvraag.</Paragraph>
      <dl className="uitvoeringsplatform-gegevens">
        {jeugdige !== undefined && (
          <>
            <dt>Voor</dt>
            <dd>{jeugdige}</dd>
          </>
        )}
        <dt>Aangevraagd</dt>
        <dd>{voorziening}</dd>
        <dt>Aanvraagdatum</dt>
        <dd>{datum(inhoud.aanvraagdatum)}</dd>
        <dt>Ingetrokken op</dt>
        <dd>{datum(inhoud.ingetrokkenOp)}</dd>
        <dt>Hoe u dat liet weten</dt>
        <dd>{VIA[inhoud.weg]}</dd>
      </dl>
      <Kaart titel="Wat gebeurt er nu?">
        <Paragraph>{inhoud.gevolg}</Paragraph>
        <Paragraph>{inhoud.daarna}</Paragraph>
      </Kaart>
    </>
  );
}
