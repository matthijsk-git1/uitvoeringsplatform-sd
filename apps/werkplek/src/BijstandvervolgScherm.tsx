import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useEffect, useState } from 'react';
import { MAX_AFHANDELTOELICHTING } from './bff/bijstandsbetaling';
import {
  type Bijstandsvervolg,
  haalBijstandsvervolg,
  handelStukAf,
  handelVervolgAf,
  VERVOLGTAAKSOORTEN,
  type Vervolgtaak,
} from './bff/bijstandsvervolg';
import { bijstandsaanvraagscherm } from './bff/inkomen';
import { useBijstandshandeling } from './Bijstandhandeling';
import { BijstandNakomendeStukken, ontvangst, Stuklink } from './BijstandNakomendeStukken';
import { BijstandVervolgfeit, VASTLEGFORMULIER, type Vastleggen } from './BijstandVervolgfeit';
import { Vervolgverschil } from './BijstandVervolgverschil';
import { EerstNodig, type Punt } from './EerstNodig';
import { useFocusNa } from './focus-na';
import { Knoppen } from './Jeugdhandeling';
import { datum, tijdstip } from './opmaak';
import { vervolgfeitInWoorden } from './opmaak-bijstand';
import { Schrijfindeling } from './Schrijfscherm';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import { BijstandZaakkop } from './Zaakkop';
import './zaak.css';
import './bijstand.css';

// Wat er na een toekenning bekend wordt (R-070 van inkomen, ADR-0047), voor de consulent: een nieuw besluit van de Raad, geld dat de inwoner terugkreeg, of
// een ingetrokken toevoeging, en de stukken waar dat in staat (V-I34). Het eerste besluit verandert niet. Wat er te doen is en hoeveel er hoogstens terug te vorderen is, zegt de API; er volgt nooit
// vanzelf een besluit. Vrije tekst over een inwoner: niets in browseropslag of in een log.

type Stand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; vervolg: Bijstandsvervolg }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

const STATUS_ID = 'vervolg-bericht';
const TOELICHTING = 'afhandelen-toelichting';

export function BijstandvervolgScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState('');
  const [afhandelen, zetAfhandelen] = useState<Afhandeling | null>(null);
  const [vastleggen, zetVastleggen] = useState<Vastleggen | null>(null);
  const focusNa = useFocusNa();

  useEffect(() => {
    let actief = true;
    haalBijstandsvervolg(id).then(
      (vervolg) => actief && zetStand(vervolg ? { soort: 'gevonden', vervolg } : { soort: 'niet gevonden' }),
      () => actief && zetStand({ soort: 'fout' }),
    );
    return () => {
      actief = false;
    };
  }, [id]);

  const vastgelegd = (vervolg: Bijstandsvervolg, tekst: string) => {
    zetStand({ soort: 'gevonden', vervolg });
    zetAfhandelen(null);
    zetVastleggen(null);
    zetBericht(tekst);
    focusNa(STATUS_ID);
  };
  const nu = stand.soort === 'gevonden' ? stand.vervolg : undefined;
  const besluitadres = `${bijstandsaanvraagscherm(id)}/vervolgbesluit`;
  return (
    <div className="zaak bijstand">
      <BijstandZaakkop id={id} deel="Na het besluit" geenToegang={stand.soort === 'niet gevonden'} zaak={nu} />
      <div role="status" id={STATUS_ID} tabIndex={-1}>
        {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
        {bericht && <Mededeling soort="info">{bericht}</Mededeling>}
      </div>
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze aanvraag is niet gevonden of niet aan jou toegewezen.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De gegevens van na het besluit konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {nu && nu.vervolg === null && (
        <Kaart variant="overzicht" titel="Niets vast te leggen">
          <Paragraph>
            Bij deze aanvraag is geen bijstand toegekend. Verandert er iets, dan vraagt de inwoner opnieuw aan.
          </Paragraph>
        </Kaart>
      )}
      {nu && nu.vervolg !== null && (
        <>
          <EerstNodig
            punten={watErTeDoenIs(nu, besluitadres, {
              onAfhandelen: (gekozen) => {
                zetAfhandelen(gekozen);
                focusNa(TOELICHTING);
              },
              onVastleggen: (gekozen) => {
                zetVastleggen(gekozen);
                focusNa(VASTLEGFORMULIER);
              },
            })}
          />
          {afhandelen && (
            <Afhandelen
              key={afhandelen.knop}
              vervolg={nu}
              {...afhandelen}
              onVastgelegd={vastgelegd}
              onAnnuleren={() => {
                zetAfhandelen(null);
                focusNa(afhandelen.knop);
              }}
            />
          )}
          <Schrijfindeling
            ernaast={
              <Vervolgverschil vervolg={nu.vervolg}>
                {nu.vervolg.draagkrachtVrij > 0 && (
                  <p className="uitvoeringsplatform-uitleg">
                    Van de draagkracht die de inwoner gebruikte, was {toonBedrag(nu.vervolg.draagkrachtVrij)} achteraf
                    niet nodig. Het systeem past dat niet aan.
                  </p>
                )}
                {nu.vervolg.hoogstens > 0 || nu.vervolg.eerderBesloten > 0 ? (
                  <Link href={besluitadres}>
                    {nu.vervolg.hoogstens > 0
                      ? 'Besluit over terugvorderen voorbereiden'
                      : 'Besluit over terugvorderen bekijken'}
                  </Link>
                ) : null}
              </Vervolgverschil>
            }
          >
            <BijstandNakomendeStukken vervolg={nu} onVastgelegd={vastgelegd} />
            <Kaart variant="overzicht" titel="Wat er na het besluit bekend werd">
              {nu.feiten.length === 0 ? (
                <Paragraph>Nog niets.</Paragraph>
              ) : (
                <ul className="uitvoeringsplatform-linklijst">
                  {nu.feiten.map((f) => (
                    <li key={f.volgnummer}>
                      {vervolgfeitInWoorden(f)} Bekend sinds {datum(f.bekendOp)}.
                      {f.afgehandeld && (
                        <span className="uitvoeringsplatform-vrije-tekst">
                          {' '}
                          Afgehandeld op {tijdstip(f.afgehandeld.tijdstip)}: {f.afgehandeld.toelichting}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <BijstandVervolgfeit vervolg={nu} open={vastleggen} onOpen={zetVastleggen} onVastgelegd={vastgelegd} />
            </Kaart>
          </Schrijfindeling>
        </>
      )}
    </div>
  );
}

/** Wat er wordt afgehandeld: een gegeven of een stuk; en de knop waar dat begon. */
type Afhandeling = { knop: string } & ({ feit: number } | { stuk: string });

const TAAK: Readonly<Record<Exclude<Vervolgtaak['soort'], 'stuk beoordelen'>, { naam: string; tekst: string }>> = {
  'terugvordering beoordelen': {
    naam: 'beoordeel of de gemeente terugvordert',
    tekst:
      'De inwoner kreeg geld terug. De gemeente kan terugvorderen, maar hoeft het niet. Ook afzien is een besluit.',
  },
  'teruggave nagaan': {
    naam: 'ga na of de inwoner geld terugkreeg',
    tekst:
      'De eigen bijdrage is lager dan bij de toekenning. Betaalde de Raad of de advocaat iets terug, leg dat dan vast. Betaalde de inwoner de eigen bijdrage nooit, dan is er niets terug te vorderen.',
  },
  'eigen bijdrage hoger': {
    naam: 'de eigen bijdrage is hoger',
    tekst: 'De toegekende bijstand verandert niet. Voor het verschil kan de inwoner opnieuw aanvragen; wijs daarop.',
  },
  'toevoeging ingetrokken': {
    naam: 'de toevoeging is ingetrokken',
    tekst: 'Zoek uit wat dit voor de inwoner betekent. Er volgt niet vanzelf een terugvordering.',
  },
  'terugvordering te hoog': {
    naam: 'er is te veel teruggevorderd',
    tekst:
      'De gemeente vorderde meer terug dan er nu terug te vorderen is. Dit systeem kan dat besluit niet herstellen. Regel het herstel erbuiten.',
  },
};

function watErTeDoenIs(
  { aanvraag, stukken, taken, zaakkop }: Bijstandsvervolg,
  besluitadres: string,
  {
    onAfhandelen,
    onVastleggen,
  }: { onAfhandelen: (gekozen: Afhandeling) => void; onVastleggen: (gekozen: Vastleggen) => void },
) {
  const eerstBesluit = taken.some((t) => t.soort === 'terugvordering beoordelen');
  const eerstStuk = taken.some((t) => t.soort === 'stuk beoordelen');
  const punten: Punt[] = taken.flatMap((taak): Punt[] => {
    if (taak.soort === 'stuk beoordelen') return stukpunt(taak.stuk);
    return [feitpunt(taak)];
  });
  function stukpunt(id: string): Punt[] {
    const stuk = stukken.find((s) => s.id === id);
    if (!stuk) return [];
    const [vastleggen, afhandelen] = [`stuk-vastleggen-${id}`, `stuk-afhandelen-${id}`];
    return [
      {
        sleutel: vastleggen,
        soort: 'aandacht',
        naam: 'beoordeel het nieuwe stuk',
        tekst: (
          <>
            <Stuklink aanvraag={aanvraag} stuk={stuk} />, {ontvangst(stuk)}. Tot je het hebt beoordeeld, kan er geen
            besluit over terugvorderen komen en kan het dossier niet dicht.
          </>
        ),
        actie: (
          <>
            <Button id={vastleggen} purpose="secondary" onClick={() => onVastleggen({ stuk: id, knop: vastleggen })}>
              Vastleggen wat erin staat
            </Button>
            <Button id={afhandelen} purpose="secondary" onClick={() => onAfhandelen({ stuk: id, knop: afhandelen })}>
              Er verandert niets
            </Button>
          </>
        ),
      },
    ];
  }
  function feitpunt({ soort, feit }: Exclude<Vervolgtaak, { soort: 'stuk beoordelen' }>): Punt {
    const { naam, tekst } = TAAK[soort];
    if (soort === 'terugvordering beoordelen' && eerstStuk) {
      return { sleutel: soort, soort: 'aandacht', naam, tekst: `${tekst} Beoordeel eerst het nieuwe stuk.` };
    }
    if (soort === 'terugvordering beoordelen') {
      return {
        sleutel: soort,
        soort: 'aandacht',
        naam,
        tekst,
        actie: <Link href={besluitadres}>Besluit voorbereiden</Link>,
      };
    }
    const knop = `afhandelen-${feit}-${VERVOLGTAAKSOORTEN.indexOf(soort)}`;
    return {
      sleutel: knop,
      soort: 'aandacht',
      naam,
      tekst: eerstBesluit ? `${tekst} Afhandelen kan na het besluit over terugvorderen.` : tekst,
      actie: eerstBesluit ? undefined : (
        <Button id={knop} purpose="secondary" onClick={() => onAfhandelen({ feit, knop })}>
          Afhandelen
        </Button>
      ),
    };
  }
  // Zonder taak is er alleen nog een vastgesteld besluit dat op de post moet (R-070).
  if (taken.length === 0 && zaakkop.vervolgNodig) {
    punten.push({
      sleutel: 'versturen',
      soort: 'houdt tegen',
      houdt: 'de bekendmaking',
      naam: 'brief nog niet verstuurd',
      tekst: 'Stuur het besluit over terugvorderen per post en leg vast op welke dag. Pas dan is het bekendgemaakt.',
      actie: <Link href={besluitadres}>Naar het besluit</Link>,
    });
  }
  return punten;
}

function Afhandelen({
  vervolg: { aanvraag, feiten, stukken },
  onVastgelegd,
  onAnnuleren,
  ...wat
}: {
  vervolg: Bijstandsvervolg;
  onVastgelegd: (vervolg: Bijstandsvervolg, bericht: string) => void;
  onAnnuleren: () => void;
} & Afhandeling) {
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(['toelichting']);
  const feit = 'feit' in wat ? feiten.find((f) => f.volgnummer === wat.feit) : undefined;
  const stuk = 'stuk' in wat ? stukken.find((s) => s.id === wat.stuk) : undefined;
  const [toelichting, zetToelichting] = useState('');
  useWaarschuwBijVertrek(toelichting !== '');

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const klaar = await doe(
      () =>
        'stuk' in wat
          ? handelStukAf(aanvraag, wat.stuk, toelichting.trim())
          : handelVervolgAf(aanvraag, wat.feit, toelichting.trim()),
      'Dit is niet afgehandeld',
      toelichting.trim() === ''
        ? { toelichting: stuk ? 'Schrijf waarom er niets verandert.' : 'Schrijf wat je hebt gedaan.' }
        : {},
    );
    if (klaar) onVastgelegd(klaar, 'Afgehandeld.');
  }

  return (
    <Kaart variant="overzicht" titel="Afhandelen">
      {feit && <Paragraph>{vervolgfeitInWoorden(feit)}</Paragraph>}
      {stuk && (
        <Paragraph>
          <Stuklink aanvraag={aanvraag} stuk={stuk} />, {ontvangst(stuk)}.
        </Paragraph>
      )}
      <form ref={formulier} noValidate aria-label="Afhandelen" onSubmit={(e) => void verstuur(e)}>
        {melding}
        <div data-veld="toelichting">
          <Veld
            id={TOELICHTING}
            label={stuk ? 'Waarom verandert er niets?' : 'Wat heb je gedaan?'}
            uitleg={`Dit blijft bij de aanvraag staan en is later niet te wijzigen. Schrijf niets over de rechtszaak. Hoogstens ${MAX_AFHANDELTOELICHTING} tekens.`}
            fout={foutBij('toelichting')}
          >
            {(koppeling) => (
              <textarea
                {...koppeling}
                rows={4}
                readOnly={bezig}
                value={toelichting}
                onChange={(e) => tenzijBezig(zetToelichting)(e.target.value)}
              />
            )}
          </Veld>
        </div>
        <Knoppen bezig={bezig} ja="Afhandelen" onAnnuleren={onAnnuleren} />
      </form>
    </Kaart>
  );
}
