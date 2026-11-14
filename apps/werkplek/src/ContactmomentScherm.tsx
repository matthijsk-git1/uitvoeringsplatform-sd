import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Melding as Mededeling } from '@uitvoeringsplatform/design-system/melding';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useState } from 'react';
import {
  BSN_VORM,
  type Geregistreerd,
  type Geweigerd,
  type Kanaal,
  KANALEN,
  legContactmomentVast,
  type Onderwerp,
  ONDERWERPEN,
  registreerAlsMelding,
  type Vastgelegd,
} from './bff/contactmoment';
import { datum, tijdstip } from './opmaak';

// Het contactmoment (W8; plan-werkplek-contactmoment.md): een vraag die geen melding is vastleggen, anoniem of aan
// een inwoner die de gemeente al kent, en zo'n contactmoment als melding registreren (R-019, R-VB2, ADR-0032). Alleen
// vaste velden, geen vrije tekst (CM6). Elke consulent van de gemeente mag het; de rol beslist (ADR-0032).
//
// Het BSN (dreigingsmodel contactmoment, CM10): een gewoon tekstveld zonder automatisch aanvullen en zonder `name`
// (dus nooit in een gewone formulierverzending of een adres). Het gaat alleen in de body van het verzoek, en het veld
// is leeg zodra het antwoord er is, ook na een weigering. Nooit in de opslag van de browser, nooit in een melding op
// het scherm: elke fout is een vaste zin. De werkplek toetst alleen de vorm; de API beslist.
//
// Alleen in dit scherm: het ID van het contactmoment staat alleen in de toestand van dit scherm. Er is geen route die
// een contactmoment teruggeeft (CM2); wie het scherm verlaat, kan het niet meer vanuit de werkplek registreren ([Q]).

const KANAALNAMEN: Record<Kanaal, string> = { telefoon: 'Telefoon', balie: 'Balie', 'e-mail': 'E-mail' };
const ONDERWERPNAMEN: Record<Onderwerp, string> = { 'algemene voorziening': 'Algemene voorziening' };

/** Bij een weigering met een BSN: een vaste zin, zonder het BSN (plan W8). */
const ONBEKEND_BSN =
  'Niet vastgelegd. Is de inwoner niet bekend bij de gemeente, leg het contactmoment dan vast zonder BSN.';
const NIET_INGELOGD = 'Je bent niet meer ingelogd. Log opnieuw in.';

const bezet = ({ opnieuwNaSeconden: s }: Geweigerd): string =>
  s === undefined
    ? 'Het is even bezet. Probeer het zo opnieuw.'
    : `Het is even bezet. Probeer het over ${s} seconden opnieuw.`;

/** De zin bij een geweigerd vastleggen; nooit de tekst van de API (die kan de invoer noemen). */
function vastlegfout(geweigerd: Geweigerd, metBsn: boolean): string {
  switch (geweigerd.status) {
    case 422:
      return metBsn ? ONBEKEND_BSN : 'Niet vastgelegd. Kies het kanaal en het onderwerp opnieuw.';
    case 400:
      return 'Niet vastgelegd: de invoer klopt niet. Kies het kanaal en het onderwerp opnieuw.';
    case 401:
      return NIET_INGELOGD;
    case 403:
      return 'Alleen een consulent kan een contactmoment vastleggen.';
    case 503:
      return bezet(geweigerd);
    default:
      return 'Het contactmoment is niet vastgelegd. Probeer het opnieuw.';
  }
}

/** De zin bij een geweigerd registreren, en of het opnieuw kan (dan blijft de knop). */
function registreerfout(geweigerd: Geweigerd): { tekst: string; opnieuw: boolean } {
  switch (geweigerd.status) {
    case 409:
      return { tekst: 'Dit contactmoment is al een melding.', opnieuw: false };
    case 404:
      return {
        tekst: 'Het contactmoment is niet gevonden. Het kan niet meer als melding worden geregistreerd.',
        opnieuw: false,
      };
    case 422:
      return { tekst: 'Dit contactmoment kan geen melding worden.', opnieuw: false };
    case 401:
      return { tekst: NIET_INGELOGD, opnieuw: false };
    case 403:
      return { tekst: 'Alleen een consulent kan een contactmoment als melding registreren.', opnieuw: false };
    case 503:
      return { tekst: bezet(geweigerd), opnieuw: true };
    default:
      return { tekst: 'Registreren als melding is niet gelukt. Probeer het opnieuw.', opnieuw: true };
  }
}

type Registratie = { soort: 'kan' } | { soort: 'gelukt'; geregistreerd: Geregistreerd } | { soort: 'kan niet meer' };

export function ContactmomentScherm() {
  const [kanaal, zetKanaal] = useState<Kanaal | undefined>(undefined);
  const [onderwerp, zetOnderwerp] = useState<Onderwerp>(ONDERWERPEN[0]);
  const [bsn, zetBsn] = useState('');
  const [invoerfouten, zetInvoerfouten] = useState<{ kanaal?: string; bsn?: string }>({});
  const [bezig, zetBezig] = useState(false);
  const [fout, zetFout] = useState<string | null>(null);
  const [bevestiging, zetBevestiging] = useState('');
  const [vastgelegd, zetVastgelegd] = useState<Vastgelegd | null>(null);
  const [registratie, zetRegistratie] = useState<Registratie>({ soort: 'kan' });
  const [registreerFout, zetRegistreerFout] = useState<string | null>(null);

  async function vastleggen(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (bezig) return;
    const opgegeven = bsn.trim();
    const fouten: { kanaal?: string; bsn?: string } = {};
    if (kanaal === undefined) fouten.kanaal = 'Kies het kanaal.';
    if (opgegeven !== '' && !BSN_VORM.test(opgegeven))
      fouten.bsn = 'Een BSN heeft negen cijfers. Laat het veld leeg als de inwoner anoniem blijft.';
    zetInvoerfouten(fouten);
    if (kanaal === undefined || fouten.bsn !== undefined) return;

    zetBezig(true);
    zetFout(null);
    zetBevestiging('');
    zetVastgelegd(null);
    zetRegistreerFout(null);
    const uitkomst = await legContactmomentVast({
      kanaal,
      onderwerp,
      ...(opgegeven === '' ? {} : { bsn: opgegeven }),
    });
    // Het antwoord is er: het BSN gaat uit het veld, wat het antwoord ook is.
    zetBsn('');
    if ('gelukt' in uitkomst) {
      zetVastgelegd(uitkomst.gelukt);
      zetRegistratie({ soort: 'kan' });
      zetBevestiging('Het contactmoment is vastgelegd.');
      zetKanaal(undefined);
      zetOnderwerp(ONDERWERPEN[0]);
    } else {
      zetFout(vastlegfout(uitkomst.geweigerd, opgegeven !== ''));
    }
    zetBezig(false);
  }

  async function registreren() {
    if (bezig || vastgelegd === null) return;
    zetBezig(true);
    zetRegistreerFout(null);
    const uitkomst = await registreerAlsMelding(vastgelegd.id);
    if ('gelukt' in uitkomst) {
      zetRegistratie({ soort: 'gelukt', geregistreerd: uitkomst.gelukt });
      zetBevestiging('Het contactmoment is geregistreerd als melding.');
    } else {
      const { tekst, opnieuw } = registreerfout(uitkomst.geweigerd);
      zetRegistreerFout(tekst);
      if (!opnieuw) zetRegistratie({ soort: 'kan niet meer' });
    }
    zetBezig(false);
  }

  return (
    <>
      <Heading level={1}>Contactmoment vastleggen</Heading>
      <Paragraph>
        Een contactmoment is voor een vraag die geen melding is: alleen een vraag over een algemene voorziening. Een
        contactmoment start geen termijn en komt niet in de werkvoorraad.
      </Paragraph>
      <Paragraph>
        Gaat de vraag over meer, dan is het een melding: de inhoud van de vraag beslist, niet het kanaal.
      </Paragraph>

      <form noValidate onSubmit={(e) => void vastleggen(e)}>
        <Keuzegroep
          id="contactmoment-kanaal"
          legenda="Kanaal"
          uitleg="Hoe kwam de vraag binnen?"
          fout={invoerfouten.kanaal}
          opties={KANALEN.map((k) => ({ waarde: k, label: KANAALNAMEN[k] }))}
          gekozen={kanaal}
          onKies={zetKanaal}
        />
        <Keuzegroep
          id="contactmoment-onderwerp"
          legenda="Onderwerp"
          opties={ONDERWERPEN.map((o) => ({ waarde: o, label: ONDERWERPNAMEN[o] }))}
          gekozen={onderwerp}
          onKies={zetOnderwerp}
        />
        <Veld
          id="contactmoment-bsn"
          label="BSN (niet verplicht)"
          uitleg="Alleen bij een inwoner die de gemeente al kent. Laat het leeg als de inwoner anoniem blijft."
          fout={invoerfouten.bsn}
        >
          {(koppeling) => (
            <input
              type="text"
              className="uitvoeringsplatform-veld__kort"
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              value={bsn}
              {...koppeling}
              onChange={(e) => zetBsn(e.target.value)}
            />
          )}
        </Veld>
        {fout && (
          <Mededeling soort="fout" rol="alert">
            {fout}
          </Mededeling>
        )}
        <Paragraph>
          <Button type="submit" purpose="primary" disabled={bezig}>
            Contactmoment vastleggen
          </Button>
        </Paragraph>
      </form>

      <div role="status">{bevestiging && <Mededeling soort="info">{bevestiging}</Mededeling>}</div>

      {vastgelegd && (
        <Kaart titel="Vastgelegd">
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Kanaal</dt>
            <dd>{KANAALNAMEN[vastgelegd.kanaal]}</dd>
            <dt>Onderwerp</dt>
            <dd>{ONDERWERPNAMEN[vastgelegd.onderwerp]}</dd>
            <dt>Tijdstip</dt>
            <dd>{tijdstip(vastgelegd.tijdstip)}</dd>
            <dt>Inwoner</dt>
            <dd>{vastgelegd.aanPersoon ? 'Ja, aan een inwoner die de gemeente kent' : 'Nee, anoniem'}</dd>
          </dl>
          {vastgelegd.aanPersoon ? (
            registratie.soort === 'kan' && (
              <>
                <Paragraph id="contactmoment-registreren-uitleg">
                  Was dit contact al een melding? Registreer het dan als melding; de meldingsdatum wordt de dag van het
                  contactmoment. Dat kan alleen nu, in dit scherm: de werkplek kan een contactmoment later niet meer
                  terughalen.
                </Paragraph>
                {registreerFout && (
                  <Mededeling soort="fout" rol="alert">
                    {registreerFout}
                  </Mededeling>
                )}
                <Button
                  purpose="secondary"
                  disabled={bezig}
                  aria-describedby="contactmoment-registreren-uitleg"
                  onClick={() => void registreren()}
                >
                  Registreren als melding
                </Button>
              </>
            )
          ) : (
            <Paragraph>Een anoniem contactmoment kan geen melding worden: de inwoner meldt dan zelf.</Paragraph>
          )}
          {registratie.soort === 'kan niet meer' && registreerFout && (
            <Mededeling soort="fout" rol="alert">
              {registreerFout}
            </Mededeling>
          )}
        </Kaart>
      )}

      {registratie.soort === 'gelukt' && <GeregistreerdeMelding geregistreerd={registratie.geregistreerd} />}
    </>
  );
}

/** Na het registreren: het nummer en de meldingsdatum. Geen link: de melding hoeft niet bij jou te komen [P]. */
function GeregistreerdeMelding({ geregistreerd }: { geregistreerd: Geregistreerd }) {
  return (
    <Kaart titel="Geregistreerd als melding">
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Melding</dt>
        <dd>{geregistreerd.melding}</dd>
        <dt>Meldingsdatum</dt>
        <dd>{datum(geregistreerd.meldingsdatum)}</dd>
      </dl>
      <Paragraph>De meldingsdatum is de dag van het contactmoment.</Paragraph>
      <Paragraph>
        De melding wordt verdeeld volgens de verdeelregel van het team. Ze komt dus niet vanzelf in jouw werkvoorraad.
      </Paragraph>
    </Kaart>
  );
}
