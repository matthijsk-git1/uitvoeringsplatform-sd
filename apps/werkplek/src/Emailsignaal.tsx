import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import type { Zaakverwijzing } from './bff/zaakverwijzing';

// Het signaal boven de teamwerkvoorraad (R-021, AUD-045; ADR-0031, aanvulling 2026-12-25): bij welke zaken de e-mail over een bericht na
// 48 uur nog niet weg is. De API rekent het bij elk ophalen opnieuw uit; het scherm bewaart niets en er valt niets weg te klikken. Alleen
// nummers: geen e-mailadres, geen inwoner en niet om welk bericht het gaat.

/** Meer nummers dan dit staan ingeklapt: bij een storing raakt het vaak veel zaken tegelijk. */
const HOOGSTENS_OPEN = 5;

const WOORDEN = {
  melding: ['melding', 'meldingen'],
  aanvraag: ['aanvraag', 'aanvragen'],
} as const;

export function Emailsignaal({ zaken, woord }: { zaken: readonly Zaakverwijzing[]; woord: keyof typeof WOORDEN }) {
  if (zaken.length === 0) return null;
  const [enkelvoud, meervoud] = WOORDEN[woord];
  const nummers = (
    <ul>
      {zaken.map(({ id, zaaknummer }) => (
        <li key={id}>{zaaknummer}</li>
      ))}
    </ul>
  );
  return (
    <div className="emailsignaal">
      <Mededeling soort="fout">
        <p>
          <strong>
            {zaken.length === 1
              ? `Bij 1 ${enkelvoud} is de e-mail na 48 uur nog niet verstuurd.`
              : `Bij ${zaken.length} ${meervoud} is de e-mail na 48 uur nog niet verstuurd.`}
          </strong>
        </p>
        <p>
          Het bericht staat in het portaal, maar de inwoner kreeg daar nog geen e-mail over. Het systeem blijft het
          proberen, en dit signaal verdwijnt als de e-mail alsnog weg is. Blijft het staan, meld het dan bij het beheer
          van het platform.
        </p>
        {zaken.length <= HOOGSTENS_OPEN ? (
          nummers
        ) : (
          <details>
            <summary>
              Toon de {zaken.length} {meervoud}
            </summary>
            {nummers}
          </details>
        )}
      </Mededeling>
    </div>
  );
}
