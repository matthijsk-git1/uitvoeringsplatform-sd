import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { useEffect, useRef, useState } from 'react';
import { AlOntvangen } from './AlOntvangen';
import { BevestigingScherm } from './BevestigingScherm';
import { BffFout, bezetTekst, type EigenGegevens, haalEigenGegevens, type Ingediend, meld } from './bff';
import { EersteEmailadres, EMAILADRES_ID, GEEN_GELDIG_ADRES, useVraagtOmEmailadres } from './EersteEmailadres';
import { datum } from './opmaak';
import { useFocusOpInvoer } from './useFocusOpInvoer';
import { useInzending } from './useInzending';
import { useVerzending } from './useVerzending';

// P1 Melden (flows stap 1; lo-fi P1): drie stappen met voortgang. De eigen gegevens komen uit de
// gesimuleerde BRP en zijn hier niet te wijzigen; de hulpvraag is het enige antwoord. Daarna nakijken,
// met "wijzigen" bij het antwoord, en versturen. Alleen voor zichzelf (keuze 2 van het plan).

const MAX_HULPVRAAG = 4000; // gelijk aan de grens in de API (portaal.controller.ts)

type Stap = 'gegevens' | 'hulpvraag' | 'nakijken';
const STAPPEN: Record<Stap, { nummer: number; titel: string }> = {
  gegevens: { nummer: 1, titel: 'Uw gegevens' },
  hulpvraag: { nummer: 2, titel: 'Uw hulpvraag' },
  nakijken: { nummer: 3, titel: 'Nakijken en versturen' },
};

type Gegevensstand =
  { soort: 'laden' } | { soort: 'gevonden'; gegevens: EigenGegevens } | { soort: 'onbekend' } | { soort: 'fout' };

export function MeldenScherm() {
  const [stap, zetStap] = useState<Stap>('gegevens');
  const [gegevens, zetGegevens] = useState<Gegevensstand>({ soort: 'laden' });
  const [hulpvraag, zetHulpvraag] = useState('');
  const [instemming, zetInstemming] = useState(false);
  const vraagtOmEmailadres = useVraagtOmEmailadres();
  const [emailadres, zetEmailadres] = useState('');
  const focusOpInvoer = useFocusOpInvoer();
  const [invoerfout, zetInvoerfout] = useState<string | undefined>();
  // Bij een 503 de tekst "even bezet" (ADR-0033), anders de algemene fout.
  const [verzendfout, zetVerzendfout] = useState<'fout' | 'adres' | 'al ontvangen' | { bezet: string } | null>(null);
  const [inzending] = useInzending();
  const { bezig, verzend } = useVerzending();
  const [ingediend, zetIngediend] = useState<Ingediend | undefined>();
  const kop = useRef<HTMLDivElement>(null);
  const veld = useRef<HTMLTextAreaElement>(null);
  const eersteKeer = useRef(true);

  useEffect(() => {
    haalEigenGegevens().then(
      (g) => zetGegevens(g ? { soort: 'gevonden', gegevens: g } : { soort: 'onbekend' }),
      () => zetGegevens({ soort: 'fout' }),
    );
  }, []);

  // Bij een nieuwe stap de focus op de kop, zodat een schermlezer de nieuwe stap meldt.
  useEffect(() => {
    if (eersteKeer.current) {
      eersteKeer.current = false;
      return;
    }
    kop.current?.focus();
  }, [stap]);

  function naarNakijken() {
    const tekst = hulpvraag.trim();
    if (tekst.length === 0) {
      zetInvoerfout('Beschrijf waar u hulp bij nodig heeft.');
      veld.current?.focus();
      return;
    }
    if (tekst.length > MAX_HULPVRAAG) {
      zetInvoerfout(`Gebruik hoogstens ${MAX_HULPVRAAG} tekens.`);
      veld.current?.focus();
      return;
    }
    zetInvoerfout(undefined);
    zetStap('nakijken');
  }

  async function versturen() {
    zetVerzendfout(null);
    try {
      const adres = instemming && vraagtOmEmailadres ? emailadres.trim() : '';
      zetIngediend(await meld(hulpvraag.trim(), instemming, inzending, adres === '' ? undefined : adres));
    } catch (fout) {
      const bezet = bezetTekst(fout, 'Uw melding is niet verstuurd', 'Het portaal');
      if (bezet !== null) zetVerzendfout({ bezet });
      else if (fout instanceof BffFout && fout.status === 422 && fout.reden === GEEN_GELDIG_ADRES) {
        zetVerzendfout('adres');
        focusOpInvoer(EMAILADRES_ID);
      } else zetVerzendfout(fout instanceof BffFout && fout.status === 409 ? 'al ontvangen' : 'fout');
    }
  }

  if (ingediend) return <BevestigingScherm ingediend={ingediend} />;

  const { nummer, titel } = STAPPEN[stap];
  return (
    <>
      <Paragraph>
        <Link href="/">Terug naar mijn zaken</Link>
      </Paragraph>
      <div ref={kop} tabIndex={-1}>
        <Paragraph className="uitvoeringsplatform-voortgang">Stap {nummer} van 3</Paragraph>
        <Heading level={1}>{titel}</Heading>
      </div>

      {stap === 'gegevens' && (
        <>
          {gegevens.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
          {gegevens.soort === 'fout' && (
            <Mededeling soort="fout" rol="alert">
              Uw gegevens konden niet worden opgehaald. Probeer het later opnieuw.
            </Mededeling>
          )}
          {gegevens.soort === 'onbekend' && (
            <Mededeling soort="fout" rol="alert">
              Uw gegevens zijn niet gevonden in de Basisregistratie Personen. U kunt nu geen melding doen via het
              portaal.
            </Mededeling>
          )}
          {gegevens.soort === 'gevonden' && (
            <>
              <Gegevens gegevens={gegevens.gegevens} />
              <Button purpose="primary" onClick={() => zetStap('hulpvraag')}>
                Volgende stap
              </Button>
            </>
          )}
        </>
      )}

      {stap === 'hulpvraag' && (
        <>
          <Veld
            id="hulpvraag"
            label="Waar heeft u hulp bij nodig?"
            uitleg="Beschrijf in uw eigen woorden wat er speelt. Proof of concept: gebruik alleen verzonnen gegevens."
            fout={invoerfout}
          >
            {(koppeling) => (
              <textarea
                ref={veld}
                rows={6}
                value={hulpvraag}
                {...koppeling}
                onChange={(e) => zetHulpvraag(e.target.value)}
              />
            )}
          </Veld>
          <div className="uitvoeringsplatform-knoppen">
            <Button purpose="secondary" onClick={() => zetStap('gegevens')}>
              Vorige stap
            </Button>
            <Button purpose="primary" onClick={naarNakijken}>
              Volgende stap
            </Button>
          </div>
        </>
      )}

      {stap === 'nakijken' && gegevens.soort === 'gevonden' && (
        <>
          <Kaart titel="Uw gegevens">
            <Gegevens gegevens={gegevens.gegevens} />
          </Kaart>
          <Kaart titel="Uw hulpvraag">
            <Paragraph className="uitvoeringsplatform-vrije-tekst">{hulpvraag.trim()}</Paragraph>
            <Paragraph>
              <Button purpose="secondary" aria-label="Wijzigen uw hulpvraag" onClick={() => zetStap('hulpvraag')}>
                Wijzigen
              </Button>
            </Paragraph>
          </Kaart>
          <Kaart titel="Berichten van de gemeente">
            <Veld
              id="instemming"
              uitleg="De gemeente mag u alleen via dit portaal berichten sturen als u dat zelf aangeeft, zoals het verslag van het onderzoek. Kruist u niets aan, dan kan de gemeente het verslag nog niet via het portaal met u delen."
            >
              {/* Het keuzevakje binnen zijn eigen label; geen ID nodig. */}
              {({ 'aria-describedby': beschrijving }) => (
                <label>
                  <input
                    type="checkbox"
                    checked={instemming}
                    aria-describedby={beschrijving}
                    onChange={(e) => zetInstemming(e.target.checked)}
                  />{' '}
                  Ik ontvang berichten van de gemeente via dit portaal
                </label>
              )}
            </Veld>
            {instemming && vraagtOmEmailadres && (
              <EersteEmailadres adres={emailadres} onWijzig={zetEmailadres} ongeldig={verzendfout === 'adres'} />
            )}
          </Kaart>
          {verzendfout === 'fout' && (
            <Mededeling soort="fout" rol="alert">
              Uw melding kon niet worden verstuurd. Probeer het opnieuw.
            </Mededeling>
          )}
          {verzendfout === 'al ontvangen' && <AlOntvangen wat="melding" />}
          {typeof verzendfout === 'object' && verzendfout !== null && (
            <Mededeling soort="fout" rol="alert">
              {verzendfout.bezet}
            </Mededeling>
          )}
          <Button purpose="primary" disabled={bezig} onClick={() => void verzend(versturen)}>
            Melding versturen
          </Button>
        </>
      )}
    </>
  );
}

/** De eigen gegevens met herkomst en waarom ze nodig zijn; niet te wijzigen (ADR-0026). */
function Gegevens({ gegevens }: { gegevens: EigenGegevens }) {
  const { adres } = gegevens;
  return (
    <>
      <Paragraph>
        Deze gegevens komen uit de Basisregistratie Personen (BRP). U kunt ze hier niet wijzigen. We gebruiken ze om uw
        melding aan u te koppelen.
      </Paragraph>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Naam</dt>
        <dd>
          {gegevens.voornamen} {gegevens.achternaam}
        </dd>
        <dt>Geboortedatum</dt>
        <dd>{datum(gegevens.geboortedatum)}</dd>
        <dt>Adres</dt>
        <dd>
          {adres.straat} {adres.huisnummer}, {adres.postcode} {adres.woonplaats}
        </dd>
      </dl>
    </>
  );
}
