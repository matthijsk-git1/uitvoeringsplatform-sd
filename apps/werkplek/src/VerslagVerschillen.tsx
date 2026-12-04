import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
// Een mededeling, zoals een fout; niet te verwarren met een Wmo-melding.
import { Melding as Mededeling } from '@uitvoeringsplatform/design-system/melding';
import { type SyntheticEvent, useRef, useState } from 'react';
import { haalVerschillen, type Onderwerpinhoud, type Verschillen, type Verslag } from './bff/verslag';
import { tijdstip } from './opmaak';
import './verslag.css';

// Wat er veranderde in een versie van het verslag (R-017; #273, B10: het lo-fi voorstel in het issue, akkoord van
// Matthijs op 2026-12-04). Per versie vanaf 2 een uitklapblok, dicht. Open je het, dan haalt het scherm de verschillen
// op bij de API, die vergelijkt: elke keer openen is één auditregel `raadplegen` (de inhoud van een vervangen versie
// lezen). Per onderwerp dat veranderde wat er stond en wat er kwam, onder elkaar, in gewone tekst; onderwerpen die
// gelijk bleven, staan er met één regel. Geen markering per woord.

type Stand =
  | { soort: 'dicht' }
  | { soort: 'laden' }
  | { soort: 'gevonden'; verschillen: Verschillen }
  | { soort: 'niet gevonden' }
  | { soort: 'sessie verlopen' }
  | { soort: 'fout' };

const lijst = new Intl.ListFormat('nl-NL', { type: 'conjunction' });

/** Wat er in een onderwerp stond, in woorden; lege velden zeggen dat ze leeg zijn. */
function Inhoud({ inhoud }: { inhoud: Onderwerpinhoud }) {
  return (
    <>
      <span className="uitvoeringsplatform-vrije-tekst">
        {inhoud.inhoud ??
          (inhoud.nietVanToepassingReden === null ? '(leeg)' : `Niet van toepassing: ${inhoud.nietVanToepassingReden}`)}
      </span>
      {inhoud.herkomst !== null && (
        <>
          <br />
          Herkomst: {inhoud.herkomst}
        </>
      )}
    </>
  );
}

function Uitkomst({ verschillen }: { verschillen: Verschillen }) {
  const gewijzigd = verschillen.onderwerpen.filter((o) => o.stand === 'gewijzigd');
  const ongewijzigd = verschillen.onderwerpen.filter((o) => o.stand === 'ongewijzigd').map((o) => o.letter);
  return (
    <>
      {gewijzigd.map((o) => (
        <div key={o.letter} className="uitvoeringsplatform-verslag__verschil">
          <Heading level={3}>Onderwerp {o.letter}: veranderd</Heading>
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Was (versie {verschillen.vorigeVersie})</dt>
            <dd>
              <Inhoud inhoud={o.vorige} />
            </dd>
            <dt>Werd (versie {verschillen.versie})</dt>
            <dd>
              <Inhoud inhoud={o.nieuwe} />
            </dd>
          </dl>
        </div>
      ))}
      {ongewijzigd.length > 0 && <Paragraph>Onderwerp {lijst.format(ongewijzigd)}: ongewijzigd.</Paragraph>}
    </>
  );
}

/** Het uitklapblok bij een versie vanaf 2. `verzoek` is het tijdstip van het correctieverzoek dat deze versie opleverde. */
export function Verschilblok({
  melding,
  versie,
  verzoek,
}: {
  melding: string;
  versie: number;
  verzoek: string | undefined;
}) {
  const [stand, zetStand] = useState<Stand>({ soort: 'dicht' });
  /** Telt het openen en sluiten: een antwoord van een eerdere keer openen, dat pas later binnenkomt, telt niet meer. */
  const keer = useRef(0);

  async function wissel(gebeurtenis: SyntheticEvent<HTMLDetailsElement>) {
    const deze = ++keer.current;
    if (!gebeurtenis.currentTarget.open) {
      zetStand({ soort: 'dicht' });
      return;
    }
    zetStand({ soort: 'laden' });
    const uitkomst = await haalVerschillen(melding, versie);
    if (deze !== keer.current) return;
    zetStand(
      uitkomst.uitkomst === 'gevonden'
        ? { soort: 'gevonden', verschillen: uitkomst.verschillen }
        : { soort: uitkomst.uitkomst },
    );
  }

  return (
    <details className="uitvoeringsplatform-verslag__verschillen" onToggle={(e) => void wissel(e)}>
      <summary>
        Wat veranderde in versie {versie}
        {verzoek !== undefined && ` (correctieverzoek van ${tijdstip(verzoek)})`}
      </summary>
      <div aria-live="polite">
        {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
        {stand.soort === 'gevonden' && <Uitkomst verschillen={stand.verschillen} />}
      </div>
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          De verschillen zijn niet gevonden: deze melding is niet (meer) aan jou toegewezen.
        </Mededeling>
      )}
      {stand.soort === 'sessie verlopen' && (
        <Mededeling soort="fout" rol="alert">
          Je sessie is verlopen.{' '}
          <Link href="/" target="_blank" rel="noopener">
            Log opnieuw in in een nieuw tabblad
          </Link>{' '}
          en open dit blok daarna opnieuw.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De verschillen konden niet worden opgehaald. Sluit dit blok en open het opnieuw.
        </Mededeling>
      )}
    </details>
  );
}

/** De versies vanaf 2, de nieuwste eerst, met het tijdstip van het correctieverzoek dat ze opleverde. */
export function Verschilblokken({ melding, verslag }: { melding: string; verslag: Verslag }) {
  const verzoeken = verslag.versies.flatMap((v) => v.correctieverzoeken);
  const latere = [...verslag.versies].filter((v) => v.versie >= 2).reverse();
  return (
    <>
      {latere.map((v) => (
        <Verschilblok
          key={v.versie}
          melding={melding}
          versie={v.versie}
          verzoek={verzoeken.find((c) => c.nieuweVersie === v.versie)?.ingediendOp}
        />
      ))}
    </>
  );
}
