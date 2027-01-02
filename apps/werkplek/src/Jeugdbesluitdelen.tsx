import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import type { BekendgemaaktBesluit, VasteTekst } from './bff/jeugdbesluit';
import { NietBehandelenregels } from './Aanvulkaart';
import { Grondenregels } from './Afwijzingvelden';
import { datum } from './opmaak';

// Delen van het besluit van Jeugd (R-043) die meer dan één scherm toont. Alleen lezen.

/** "2 uur per week". */
export const omvangInWoorden = (omvang: {
  volume: number | null;
  eenheid: string | null;
  frequentie: string | null;
}): string => [omvang.volume, omvang.eenheid, omvang.frequentie].filter((d) => d !== null).join(' ') || 'niet ingevuld';

/** Wat de aanbieder vroeg, als het besluit daarvan afwijkt (R-114); ook in de brief. */
export const Afwijking = ({
  van: { naVerwijzing },
}: {
  van: { naVerwijzing?: { afwijking: string | null } | undefined };
}) =>
  naVerwijzing && naVerwijzing.afwijking !== null ? (
    <>
      <dt>Wat de aanbieder vroeg</dt>
      <dd>{naVerwijzing.afwijking}</dd>
    </>
  ) : null;

/** Wat het systeem in het besluit zet, uit de wet en de instelling van de gemeente. */
export function VasteDelen({
  vast,
  kort = false,
}: {
  vast: VasteTekst;
  /** Naast het formulier: wat voor elke aanvraag gelijk is, staat dicht. Wie vaststelt, ziet alles. */
  kort?: boolean;
}) {
  const ondertekening = (
    <>
      <dt>Rechtsmiddelen</dt>
      <dd>{vast.rechtsmiddelen}</dd>
      <dt>Ondertekening</dt>
      <dd>
        {vast.namens ??
          'De functie van wie namens het college over jeugdhulp besluit, is voor deze gemeente nog niet ingesteld. Aanbieden en vaststellen kunnen dan niet.'}
      </dd>
      <dt>Mandaatbesluit</dt>
      <dd>{vast.mandaatbesluit ?? 'Nog niet ingesteld. Aanbieden en vaststellen kunnen dan niet.'}</dd>
    </>
  );
  return (
    <Kaart titel="Vaste delen van het besluit">
      <Paragraph>Deze delen vult het systeem in. Je kunt ze hier niet veranderen.</Paragraph>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Wettelijk voorschrift</dt>
        <dd>{vast.wettelijkVoorschrift}</dd>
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

/** Het besluit zoals de ouder het kreeg. */
export function BekendgemaaktJeugdbesluit({
  besluit,
  verzondenOp,
}: {
  besluit: BekendgemaaktBesluit;
  verzondenOp: string | null;
}) {
  return (
    <Kaart titel="Het besluit">
      <Paragraph>{besluit.besluit}</Paragraph>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Dagtekening</dt>
        <dd>{datum(besluit.dagtekening)}</dd>
        {verzondenOp !== null && (
          <>
            <dt>Per post verstuurd op</dt>
            <dd>{datum(verzondenOp)}</dd>
          </>
        )}
        <dt>Bezwaar kan tot en met</dt>
        <dd>{datum(besluit.bezwaarTot)}</dd>
        {besluit.uitkomst === 'afwijzing' && (
          <Grondenregels wet="Jeugdwet" gronden={besluit.gronden} gevraagd={besluit.gevraagd} />
        )}
        {besluit.uitkomst === 'niet behandelen' && <NietBehandelenregels tekst={besluit} />}
        {besluit.uitkomst === undefined && (
          <>
            <dt>Aanbieder</dt>
            <dd>{besluit.aanbieder}</dd>
            <dt>Omvang</dt>
            <dd>{omvangInWoorden(besluit.omvang)}</dd>
            <dt>Periode</dt>
            <dd>
              {datum(besluit.ingangsdatum)} tot en met {datum(besluit.einddatum)}
            </dd>
            <Afwijking van={besluit} />
          </>
        )}
        <dt>Motivering</dt>
        <dd className="uitvoeringsplatform-vrije-tekst">{besluit.motivering}</dd>
        <dt>Wettelijk voorschrift</dt>
        <dd>{besluit.wettelijkVoorschrift}</dd>
        <dt>Rechtsmiddelen</dt>
        <dd>{besluit.rechtsmiddelen}</dd>
        <dt>Ondertekening</dt>
        <dd>{besluit.namens}</dd>
        <dt>Mandaatbesluit</dt>
        <dd>{besluit.mandaatbesluit}</dd>
      </dl>
    </Kaart>
  );
}
