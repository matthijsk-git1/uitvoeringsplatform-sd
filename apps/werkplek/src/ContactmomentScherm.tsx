import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Schermkop } from './Schermkop';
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
  type Uitkomst,
  type Vastgelegd,
} from './bff/contactmoment';
import { datum, tijdstip } from './opmaak';
import { telt } from './gebruik';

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
/**
 * Bij een invoerfout met een BSN: de API vindt de vorm niet goed. De werkplek toetst zelf alleen negen cijfers; de
 * API toetst ook de elfproef (R-006). Een vaste zin, zonder het BSN; het veld is dan al leeg (CM10).
 */
const ONGELDIG_BSN = 'Niet vastgelegd: de invoer klopt niet. Controleer het BSN en typ het opnieuw.';
const NIET_INGELOGD = 'Je bent niet meer ingelogd. Log opnieuw in.';

const bezet = ({ opnieuwNaSeconden: s }: Geweigerd): string =>
  s === undefined
    ? 'Het is even bezet. Probeer het zo opnieuw.'
    : `Het is even bezet. Probeer het over ${s} seconden opnieuw.`;

type NietGelukt<T> = Exclude<Uitkomst<T>, { gelukt: T }>;

/**
 * De zin bij een vastleggen dat niet (zeker) gelukt is; nooit de tekst van de API (die kan de invoer noemen). Zonder
 * antwoord van de API is de uitkomst onbekend: dan zegt het scherm niet dat het mislukt is (review #243, K2).
 */
function vastlegfout(uitkomst: NietGelukt<Vastgelegd>, metBsn: boolean): string {
  if ('onzeker' in uitkomst)
    return 'Het is niet zeker of het contactmoment is vastgelegd: er kwam geen antwoord. Probeer het later opnieuw.';
  if ('onleesbaar' in uitkomst)
    return (
      'Het contactmoment is vastgelegd, maar het antwoord kon niet worden gelezen. Als melding registreren kan ' +
      'daarom niet vanuit dit scherm.'
    );
  const { geweigerd } = uitkomst;
  switch (geweigerd.status) {
    case 422:
      return metBsn ? ONBEKEND_BSN : 'Niet vastgelegd. Kies het kanaal en het onderwerp opnieuw.';
    case 400:
      return metBsn ? ONGELDIG_BSN : 'Niet vastgelegd: de invoer klopt niet. Kies het kanaal en het onderwerp opnieuw.';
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

/**
 * De zin bij een registreren dat niet (zeker) gelukt is, en of het opnieuw kan (dan blijft de knop). Zonder antwoord
 * kan het opnieuw: is het al een melding, dan zegt de API dat (409), zonder tweede melding (CM7).
 */
function registreerfout(uitkomst: NietGelukt<Geregistreerd>): { tekst: string; opnieuw: boolean } {
  if ('onzeker' in uitkomst)
    return {
      tekst:
        'Het is niet zeker of het contactmoment als melding is geregistreerd: er kwam geen antwoord. Probeer het ' +
        'opnieuw; is het al een melding, dan staat dat hier.',
      opnieuw: true,
    };
  if ('onleesbaar' in uitkomst)
    return {
      tekst:
        'Het contactmoment is geregistreerd als melding, maar het antwoord kon niet worden gelezen. Het nummer van ' +
        'de melding is daarom niet bekend.',
      opnieuw: false,
    };
  const { geweigerd } = uitkomst;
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
  // Na een fout in het formulier de focus op het eerste foute veld, als de fout er staat (review #243, M2): zo hoort
  // een schermlezer de fout, als beschrijving van het veld.
  const formulier = useRef<HTMLFormElement>(null);
  const [focusNaFout, zetFocusNaFout] = useState(0);
  useEffect(() => {
    if (focusNaFout === 0) return;
    const eerste = invoerfouten.kanaal
      ? formulier.current?.querySelector<HTMLInputElement>('input[name="contactmoment-kanaal"]')
      : invoerfouten.bsn
        ? formulier.current?.querySelector<HTMLInputElement>('#contactmoment-bsn')
        : null;
    eerste?.focus();
    // Alleen na een nieuwe poging met een fout, niet bij elke wijziging van de fouten.
  }, [focusNaFout]);

  async function vastleggen(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (bezig) return;
    const opgegeven = bsn.trim();
    const fouten: { kanaal?: string; bsn?: string } = {};
    if (kanaal === undefined) fouten.kanaal = 'Kies het kanaal.';
    if (opgegeven !== '' && !BSN_VORM.test(opgegeven))
      fouten.bsn = 'Een BSN heeft negen cijfers. Laat het veld leeg als de inwoner anoniem blijft.';
    zetInvoerfouten(fouten);
    if (kanaal === undefined || fouten.bsn !== undefined) {
      zetFocusNaFout((n) => n + 1);
      return;
    }

    zetBezig(true);
    zetFout(null);
    zetBevestiging('');
    const uitkomst = await legContactmomentVast({
      kanaal,
      onderwerp,
      ...(opgegeven === '' ? {} : { bsn: opgegeven }),
    });
    // Het antwoord is er: het BSN gaat uit het veld, wat het antwoord ook is.
    zetBsn('');
    // Het vorige contactmoment (met de knop registreren) blijft staan tot er een nieuw is vastgelegd: er is geen
    // route om het terug te halen (CM12; review #243, K1).
    if ('gelukt' in uitkomst) {
      zetVastgelegd(uitkomst.gelukt);
      zetRegistratie({ soort: 'kan' });
      zetRegistreerFout(null);
      zetBevestiging('Het contactmoment is vastgelegd.');
    } else {
      zetFout(vastlegfout(uitkomst, opgegeven !== ''));
    }
    if ('gelukt' in uitkomst || 'onleesbaar' in uitkomst) {
      zetKanaal(undefined);
      zetOnderwerp(ONDERWERPEN[0]);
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
      const { tekst, opnieuw } = registreerfout(uitkomst);
      zetRegistreerFout(tekst);
      if (!opnieuw) zetRegistratie({ soort: 'kan niet meer' });
    }
    zetBezig(false);
  }

  return (
    <>
      <Schermkop titel="Contactmoment vastleggen" />
      {/* R-019 en R-VB2; B-008 par. 3.4 en besluit vraag 4 (besluiten-briefing-b.md). Niet "anders is het een melding":
          dat zegt geen bron (review #243, M1), en de twijfelregel is nog niet besloten (twijfels-briefing-b.md punt 2). */}
      <Paragraph>
        Een contactmoment is voor een vraag die alleen over een algemene voorziening gaat. Een contactmoment is geen
        melding: het start geen termijn en komt niet in de werkvoorraad.
      </Paragraph>
      <Paragraph>
        Een vraag over meer dan een algemene voorziening is geen contactmoment. Of het een melding is, beslist de inhoud
        van de vraag, niet het kanaal.
      </Paragraph>

      <form {...telt('contactmoment')} ref={formulier} noValidate onSubmit={(e) => void vastleggen(e)}>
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
        <dt>Zaaknummer</dt>
        <dd>{geregistreerd.zaaknummer}</dd>
        <dt>Meldingsdatum</dt>
        <dd>{datum(geregistreerd.meldingsdatum)}</dd>
      </dl>
      <Paragraph>De meldingsdatum is de dag van het contactmoment.</Paragraph>
      <Paragraph>
        De melding wordt verdeeld volgens de verdeelregel van het team. Ze komt dus niet per se bij jou.
      </Paragraph>
    </Kaart>
  );
}
