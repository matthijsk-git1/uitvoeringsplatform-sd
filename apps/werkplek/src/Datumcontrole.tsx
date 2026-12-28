import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { datum } from './opmaak';

// Een typefout in het jaartal van een ingangsdatum of einddatum staat anders zo in het besluit en in het bericht aan de aanbieder
// (AUD-047; R-028 van wmo-aanvraag, R-043 van jeugd). De API weigert alleen wat niet kan: een dag vóór 2015. Wat vreemd is maar wel
// kan, noemt het scherm; opslaan blijft mogelijk. De grenzen van een jaar en tien jaar zijn een eigen keuze [P].

/** Dezelfde dag, een aantal jaren later; als tekst, want alleen de volgorde telt. */
const jarenLater = (dag: string, jaren: number): string => `${Number(dag.slice(0, 4)) + jaren}${dag.slice(4)}`;

/** Een half getypt jaartal, zoals 0002, telt nog niet mee; dat weigert de API. */
const isIngevuld = (dag: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(dag) && dag >= '2015';

export function opvallendeDatums(d: { ingangsdatum: string; einddatum: string; aanvraagdatum: string }): string[] {
  const gevonden: string[] = [];
  if (isIngevuld(d.ingangsdatum)) {
    const ingang = `De ingangsdatum, ${datum(d.ingangsdatum)}, ligt`;
    const aanvraag = `de aanvraag van ${datum(d.aanvraagdatum)}`;
    if (d.ingangsdatum < d.aanvraagdatum) gevonden.push(`${ingang} vóór ${aanvraag}.`);
    else if (d.ingangsdatum > jarenLater(d.aanvraagdatum, 1))
      gevonden.push(`${ingang} meer dan een jaar na ${aanvraag}.`);
    if (isIngevuld(d.einddatum) && d.einddatum > jarenLater(d.ingangsdatum, 10)) {
      gevonden.push(`De einddatum, ${datum(d.einddatum)}, ligt meer dan tien jaar na de ingangsdatum.`);
    }
  }
  return gevonden;
}

/** Het blok staat er altijd, zodat een schermlezer de tekst voorleest als die verschijnt. */
export function Datumcontrole(d: { ingangsdatum: string; einddatum: string; aanvraagdatum: string }) {
  const gevonden = opvallendeDatums(d);
  return (
    <div aria-live="polite">
      {gevonden.length > 0 && (
        <Mededeling soort="neutraal">
          {gevonden.join(' ')} Controleer het jaartal. Klopt het, dan kun je gewoon opslaan.
        </Mededeling>
      )}
    </div>
  );
}
