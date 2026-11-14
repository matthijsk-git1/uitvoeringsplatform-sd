import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Melding as Mededeling } from '@uitvoeringsplatform/design-system/melding';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { metPeildatum } from './adres';
import { BffFout } from './bff/basis';
import {
  haalVerslag,
  type Letter,
  type Onderwerp,
  type OnderwerpInvoer,
  slaConceptOp,
  type Verslag,
} from './bff/verslag';
import { tijdstip } from './opmaak';

// Het verslag van het onderzoek (W4; R-012, ADR-0028): het concept lezen en opslaan
// (plan-werkplek-zaak-en-verslag.md, stap 2). De zeven onderwerpen heten "Onderwerp a" tot en met "g", met de
// wettekst uit de API als uitleg (besluit 2). Opslaan is een knop, geen automatisch opslaan: elke keer opslaan is
// één auditregel. Het scherm stuurt wat er staat en toetst zelf niets: of een onderwerp klopt (inhoud, of niet van
// toepassing met een reden, nooit beide; de grenzen), zegt de API met een 422. Delen met de inwoner en de
// correcties komen met stap 3 en 4.

/** Een onderwerp zoals het in het formulier staat. */
interface Invoer {
  inhoud: string;
  nietVanToepassing: boolean;
  reden: string;
  herkomst: string;
}

type Stand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; verslag: Verslag; invoer: Record<Letter, Invoer> }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

type Bericht = { soort: 'opgeslagen' } | { soort: 'fout'; tekst: string } | null;

function invoerVan(onderwerpen: readonly Onderwerp[]): Record<Letter, Invoer> {
  return Object.fromEntries(
    onderwerpen.map((o) => [
      o.letter,
      {
        inhoud: o.inhoud ?? '',
        nietVanToepassing: o.nietVanToepassingReden !== null,
        reden: o.nietVanToepassingReden ?? '',
        herkomst: o.herkomst ?? '',
      },
    ]),
  ) as Record<Letter, Invoer>;
}

/** Wat er op het scherm staat, voor `PUT`: de reden alleen als "niet van toepassing" aan staat. */
function verzoekVan(letter: Letter, { inhoud, nietVanToepassing, reden, herkomst }: Invoer): OnderwerpInvoer {
  return nietVanToepassing ? { letter, inhoud, nietVanToepassing: { reden }, herkomst } : { letter, inhoud, herkomst };
}

/** De API beslist of je het verslag mag zien; niet toegewezen is hetzelfde als niet gevonden (ADR-0020). */
export function VerslagScherm({ id, peildatum }: { id: string; peildatum: string | undefined }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState<Bericht>(null);
  const [bezig, zetBezig] = useState(false);

  const laad = useCallback(async () => {
    try {
      const verslag = await haalVerslag(id);
      zetStand(
        verslag ? { soort: 'gevonden', verslag, invoer: invoerVan(verslag.onderwerpen) } : { soort: 'niet gevonden' },
      );
    } catch (fout) {
      zetStand(fout instanceof BffFout && fout.status === 404 ? { soort: 'niet gevonden' } : { soort: 'fout' });
    }
  }, [id]);

  useEffect(() => {
    void laad();
  }, [laad]);

  function wijzig(letter: Letter, wijziging: Partial<Invoer>) {
    zetStand((huidig) =>
      huidig.soort === 'gevonden'
        ? { ...huidig, invoer: { ...huidig.invoer, [letter]: { ...huidig.invoer[letter], ...wijziging } } }
        : huidig,
    );
  }

  async function opslaan(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (stand.soort !== 'gevonden' || bezig) return;
    zetBezig(true);
    zetBericht(null);
    const uitkomst = await slaConceptOp(
      id,
      stand.verslag.onderwerpen.map(({ letter }) => verzoekVan(letter, stand.invoer[letter])),
    );
    if (uitkomst.uitkomst === 'opgeslagen') {
      // Wat de API bewaarde, zonder spaties aan begin en eind.
      const verslag = uitkomst.verslag;
      zetStand({ soort: 'gevonden', verslag, invoer: invoerVan(verslag.onderwerpen) });
      zetBericht({ soort: 'opgeslagen' });
    } else {
      zetBericht({ soort: 'fout', tekst: foutbij(uitkomst) });
    }
    zetBezig(false);
  }

  return (
    <>
      <Paragraph>
        <Link href={metPeildatum(`/meldingen/${encodeURIComponent(id)}`, peildatum)}>Terug naar de zaak</Link>
      </Paragraph>
      <Heading level={1}>Verslag van melding {id}</Heading>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze melding is niet gevonden of niet aan jou toegewezen.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Het verslag kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && (
        <form onSubmit={(e) => void opslaan(e)} noValidate>
          <Kopgegevens verslag={stand.verslag} />
          {stand.verslag.onderwerpen.map((o) => (
            <OnderwerpVelden
              key={o.letter}
              onderwerp={o}
              invoer={stand.invoer[o.letter]}
              onWijzig={(wijziging) => wijzig(o.letter, wijziging)}
            />
          ))}
          {bericht?.soort === 'fout' && (
            <Mededeling soort="fout" rol="alert">
              {bericht.tekst}
            </Mededeling>
          )}
          <div role="status">
            {bericht?.soort === 'opgeslagen' && <Mededeling soort="info">Het concept is opgeslagen.</Mededeling>}
          </div>
          <Paragraph>
            <Button purpose="primary" type="submit" disabled={bezig}>
              Opslaan
            </Button>
          </Paragraph>
        </form>
      )}
    </>
  );
}

function foutbij(uitkomst: Exclude<Awaited<ReturnType<typeof slaConceptOp>>, { uitkomst: 'opgeslagen' }>): string {
  switch (uitkomst.uitkomst) {
    case 'niet gevonden':
      return 'Het concept is niet opgeslagen: deze melding is niet gevonden of niet (meer) aan jou toegewezen.';
    case 'ongeldig':
      return `Het concept is niet opgeslagen: ${uitkomst.reden ?? 'de invoer klopt niet'}.`;
    case 'bezet':
      // ADR-0033, aanvulling 2026-11-14: een lock_timeout is 503 met Retry-After; niets is opgeslagen.
      return 'Even bezet, probeer het zo opnieuw. Het concept is nog niet opgeslagen.';
    case 'fout':
      return 'Het concept kon niet worden opgeslagen. Probeer het opnieuw.';
  }
}

function Kopgegevens({ verslag }: { verslag: Verslag }) {
  return (
    <>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Status</dt>
        <dd>{verslag.status === 'concept' ? 'concept, nog niet gedeeld met de inwoner' : 'gedeeld met de inwoner'}</dd>
        <dt>Laatst opgeslagen</dt>
        <dd>{verslag.bijgewerkt === null ? 'nog niet' : tijdstip(verslag.bijgewerkt)}</dd>
      </dl>
      <Paragraph>
        Per onderwerp dat de wet noemt (Wmo 2015, art. 2.3.2 lid 4): wat het onderzoek opleverde, of dat het niet van
        toepassing is en waarom, en waar het vandaan komt. De inwoner ziet het concept niet.
      </Paragraph>
      {verslag.status === 'verstrekt' && (
        <Mededeling soort="info">
          Het verslag is al met de inwoner gedeeld. Wat je hier opslaat, ziet de inwoner niet: een nieuwe versie komt er
          alleen met een correctieverzoek van de inwoner.
        </Mededeling>
      )}
    </>
  );
}

/** Een onderwerp: de inhoud met de wettekst als uitleg, niet van toepassing met een reden, en de herkomst. */
function OnderwerpVelden({
  onderwerp: { letter, wettekst },
  invoer,
  onWijzig,
}: {
  onderwerp: Onderwerp;
  invoer: Invoer;
  onWijzig: (wijziging: Partial<Invoer>) => void;
}) {
  // De naam van elk veld noemt het onderwerp, voor wie met een schermlezer van veld naar veld gaat.
  const bij = (
    <>
      {' '}
      <span className="uitvoeringsplatform-verborgen">onderwerp {letter}</span>
    </>
  );
  return (
    <Kaart titel={`Onderwerp ${letter}`}>
      <Veld id={`inhoud-${letter}`} label={<>Inhoud{bij}</>} uitleg={`Het college onderzoekt ${wettekst}`}>
        {(koppeling) => (
          <textarea
            {...koppeling}
            rows={6}
            value={invoer.inhoud}
            onChange={(e) => onWijzig({ inhoud: e.target.value })}
          />
        )}
      </Veld>
      <Veld id={`niet-van-toepassing-${letter}`}>
        {/* Het keuzevakje binnen zijn eigen label. */}
        {({ id }) => (
          <label>
            <input
              id={id}
              type="checkbox"
              checked={invoer.nietVanToepassing}
              onChange={(e) => onWijzig({ nietVanToepassing: e.target.checked })}
            />{' '}
            Niet van toepassing{bij}
          </label>
        )}
      </Veld>
      {invoer.nietVanToepassing && (
        <Veld id={`reden-${letter}`} label={<>Reden{bij}</>}>
          {(koppeling) => (
            <textarea
              {...koppeling}
              rows={3}
              value={invoer.reden}
              onChange={(e) => onWijzig({ reden: e.target.value })}
            />
          )}
        </Veld>
      )}
      <Veld
        id={`herkomst-${letter}`}
        label={<>Herkomst{bij}</>}
        uitleg="Waar het vandaan komt, zoals het gesprek of de hulpvraag."
      >
        {(koppeling) => (
          <input
            {...koppeling}
            type="text"
            value={invoer.herkomst}
            onChange={(e) => onWijzig({ herkomst: e.target.value })}
          />
        )}
      </Veld>
    </Kaart>
  );
}
