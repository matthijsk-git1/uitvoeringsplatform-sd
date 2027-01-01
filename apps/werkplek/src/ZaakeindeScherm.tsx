import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useCallback, useEffect, useState } from 'react';
import type { Uitkomst } from './bff/besluit';
import {
  type Eindebrief,
  haalZaakeinde,
  heropenZaak,
  type KanNiet,
  openEindebrief,
  type Sluithandeling,
  sluitZaak,
  stuurDoor,
  type Zaakeinde,
} from './bff/zaakeinde';
import { voorFormulier, waarom } from './besluitweigering';
import { Briefkaart } from './Briefkaart';
import { useFocusNa } from './focus-na';
import { intrekwegInWoorden } from './Intrekformulier';
import { datum } from './opmaak';
import { Uitkomstplek } from './Uitkomstplek';
import { WmoZaakkop } from './Zaakkop';
import { Doorstuurformulier, Heropenen, Sluitformulier, sluitredenInWoorden } from './Zaakeindeformulieren';

// Een zaak doorsturen, sluiten zonder besluit of weer openen (R-091 en R-092; ADR-0055). Eén verzoek bij het openen (`GET /api/meldingen/:id/einde`), dus
// één auditregel. De API zegt wat kan; het scherm rekent niets uit.

const UITKOMST = 'einde-uitkomst';

/** Waarom er niets meer te doorsturen of te sluiten valt. De andere redenen hebben een eigen kaart. */
const KAN_NIET: Partial<Record<KanNiet, string>> = {
  ingetrokken: 'De inwoner trok de aanvraag in. De zaak is al afgerond; doorsturen of sluiten hoeft niet meer.',
  'al vastgesteld':
    'Het besluit is al vastgesteld. Doorsturen of sluiten kan niet meer. Het besluit moet nog naar de inwoner.',
  'al bekendgemaakt': 'De inwoner heeft het besluit al. Doorsturen of sluiten kan niet meer.',
};

const doorWie = (naam: string | null): string => (naam === null ? '' : ` door ${naam}`);

export function ZaakeindeScherm({ id, peildatum }: { id: string; peildatum: string | undefined }) {
  const [stand, zetStand] = useState<Zaakeinde | 'niet gevonden' | 'fout'>();
  const [bericht, zetBericht] = useState('');
  const focusNa = useFocusNa();

  const laad = useCallback(
    () =>
      haalZaakeinde(id, peildatum).then(
        (gevonden) => gevonden ?? ('niet gevonden' as const),
        () => 'fout' as const,
      ),
    [id, peildatum],
  );
  useEffect(() => {
    let actief = true;
    void laad().then((nieuw) => {
      if (actief) zetStand(nieuw);
    });
    return () => {
      actief = false;
    };
  }, [laad]);

  async function verder(tekst: string) {
    zetStand(await laad());
    zetBericht(tekst);
    focusNa(UITKOMST);
  }

  /** Gelukt of intussen anders: opnieuw ophalen en zeggen wat er is. Een andere weigering hoort bij het formulier. */
  async function rondAf<T>(uitkomst: Uitkomst<T>, gelukt: (antwoord: T) => string, nietGedaan: string) {
    if ('gelukt' in uitkomst) await verder(gelukt(uitkomst.gelukt));
    else if (uitkomst.status === 409) await verder(`${nietGedaan}. ${standVeranderd(uitkomst)}`);
    else return { reden: uitkomst.status === 422 ? uitkomst.reden : '', tekst: `${nietGedaan}. ${waarom(uitkomst)}` };
    return undefined;
  }

  const zaak = typeof stand === 'object' ? stand : undefined;
  return (
    <>
      <WmoZaakkop
        id={id}
        peildatum={peildatum}
        deel="Doorsturen of sluiten"
        geenToegang={stand === 'niet gevonden'}
        zaak={zaak}
      />
      <Uitkomstplek id={UITKOMST} bericht={bericht} />
      {stand === undefined && <Paragraph>Bezig met laden…</Paragraph>}
      {stand === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze melding is niet gevonden of niet aan jou toegewezen.
        </Mededeling>
      )}
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De gegevens konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {zaak && <Inhoud melding={id} zaak={zaak} rondAf={rondAf} />}
    </>
  );
}

/** Na een 409 is de stand al opnieuw opgehaald: dan hoeft de medewerker de pagina niet te vernieuwen. */
const standVeranderd = (u: Exclude<Uitkomst<unknown>, { gelukt: unknown }>): string =>
  waarom(u).replace(' Vernieuw de pagina om de stand te zien.', '');

function Inhoud({
  melding,
  zaak,
  rondAf,
}: {
  melding: string;
  zaak: Zaakeinde;
  rondAf: <T>(
    uitkomst: Uitkomst<T>,
    gelukt: (antwoord: T) => string,
    nietGedaan: string,
  ) => Promise<{ reden: string; tekst: string } | undefined>;
}) {
  const { betreft, doorsturing, verloop } = zaak;
  const laatste = verloop.at(-1);
  const gesloten = zaak.heropenenKan && laatste?.handeling === 'gesloten' ? laatste : undefined;
  const kanNiet = zaak.sluitenKanNiet === null ? undefined : KAN_NIET[zaak.sluitenKanNiet];
  const eerder = gesloten ? verloop.slice(0, -1) : verloop;
  return (
    <>
      {kanNiet && (
        <Kaart titel="Doorsturen of sluiten kan niet">
          <Paragraph>{kanNiet}</Paragraph>
        </Kaart>
      )}
      {doorsturing && (
        <Kaart titel="Doorgestuurd">
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Naar</dt>
            <dd>{`${doorsturing.naar} (${doorsturing.soort})`}</dd>
            <dt>Doorgestuurd op</dt>
            <dd>{datum(doorsturing.doorgestuurdOp)}</dd>
            <dt>Waarom</dt>
            <dd className="uitvoeringsplatform-vrije-tekst">{doorsturing.reden}</dd>
            <dt>Vastgelegd</dt>
            <dd>{`Op ${datum(doorsturing.vastgelegdOp)}${doorWie(doorsturing.door)}`}</dd>
          </dl>
          <Paragraph>{hoeDeInwonerHetHoort(doorsturing.kanaal)}</Paragraph>
        </Kaart>
      )}
      {gesloten && (
        <Kaart titel="De zaak is gesloten">
          <Paragraph>{handelingInWoorden(gesloten)}</Paragraph>
          <Paragraph>{hoeDeInwonerHetHoort(gesloten.kanaal)}</Paragraph>
          <Paragraph>
            Klopt het niet, of wil de inwoner toch verder? Open de zaak dan weer. Doet de inwoner alsnog een aanvraag,
            dan gaat de zaak vanzelf open.
          </Paragraph>
          <Heropenen
            vastleggen={async () =>
              rondAf(
                await heropenZaak(melding),
                () => 'De zaak is weer open en staat in je werkvoorraad.',
                'De zaak is niet geopend',
              )
            }
          />
        </Kaart>
      )}
      {(doorsturing?.kanaal === 'post' || gesloten?.kanaal === 'post') && <Brief melding={melding} />}
      {zaak.doorsturenKanNiet === null && (
        <Kaart titel={`${betreft === 'melding' ? 'Melding' : 'Aanvraag'} doorsturen`}>
          <Paragraph>
            Gaat duidelijk een andere gemeente of instantie hierover? Dan stuur je de {betreft} door (Awb, art. 2:3 lid
            1). Dat doe je buiten dit systeem; hier leg je vast dat het is gebeurd. Stuur alleen de {betreft} zelf, niet
            de rest van het dossier.
          </Paragraph>
          <Mededeling soort="neutraal">
            {betreft === 'aanvraag'
              ? 'Twijfel je, of is de inwoner het er niet mee eens? Stuur dan niet door, maar wijs de aanvraag af. Daartegen kan de inwoner bezwaar maken, tegen doorsturen niet.'
              : 'Twijfel je, of is de inwoner het er niet mee eens? Stuur dan niet door, maar zeg dat de inwoner een aanvraag kan doen. Daarop volgt een besluit, en daartegen kan de inwoner bezwaar maken.'}
          </Mededeling>
          <Doorstuurformulier
            betreft={betreft}
            vastleggen={async (invoer) =>
              rondAf(
                await stuurDoor(melding, invoer),
                ({ doorgestuurdOp, kanaal }) =>
                  `Vastgelegd: de ${betreft} is doorgestuurd op ${datum(doorgestuurdOp)}. ${bevestigingVolgt(kanaal)}`,
                'Het doorsturen is niet vastgelegd',
              )
            }
          />
        </Kaart>
      )}
      {zaak.doorsturenKanNiet === 'besluit aangeboden' && (
        <Kaart titel="Aanvraag doorsturen">
          <Paragraph>
            Het besluit ligt bij een ander om te toetsen of vast te stellen. Doorsturen kan dan niet. Komt het besluit
            terug, dan kan het weer.
          </Paragraph>
        </Kaart>
      )}
      {zaak.sluitenKanNiet === null && (
        <Kaart titel="Zaak sluiten zonder besluit">
          <Paragraph>
            {betreft === 'melding'
              ? 'Komt er geen aanvraag? Sluit de zaak dan, zodat ze uit de werkvoorraad gaat.'
              : 'Op een aanvraag volgt een besluit. Sluiten kan daarom alleen als er al een zaak over hetzelfde loopt, of als de inwoner is overleden. Wil de inwoner niet verder, leg dan bij het besluit vast dat hij de aanvraag intrekt.'}{' '}
            Je kunt de zaak later weer openen.
          </Paragraph>
          <Sluitformulier
            redenen={zaak.sluitredenen}
            geenAanvraagVanaf={zaak.geenAanvraagVanaf}
            vastleggen={async (invoer) =>
              rondAf(
                await sluitZaak(melding, invoer),
                ({ kanaal }) =>
                  `De zaak is gesloten. ${kanaal === null ? 'Er gaat niets meer naar de inwoner.' : bevestigingVolgt(kanaal)}`,
                'De zaak is niet gesloten',
              )
            }
          />
        </Kaart>
      )}
      {eerder.length > 0 && (
        <Kaart titel="Eerder gesloten en geopend">
          <ul>
            {eerder.map((h, i) => (
              <li key={`${h.dag} ${i}`}>{handelingInWoorden(h)}</li>
            ))}
          </ul>
        </Kaart>
      )}
    </>
  );
}

const bevestigingVolgt = (kanaal: 'portaal' | 'post'): string =>
  kanaal === 'portaal'
    ? 'De inwoner krijgt de bevestiging als bericht in Mijn Wmo.'
    : 'Druk de bevestiging hieronder af en verstuur haar per post.';

function hoeDeInwonerHetHoort(kanaal: 'portaal' | 'post' | null): string {
  if (kanaal === null) return 'Er gaat niets meer naar de inwoner.';
  return kanaal === 'portaal'
    ? 'De inwoner kreeg de bevestiging als bericht in Mijn Wmo.'
    : 'De inwoner krijgt de bevestiging per post.';
}

function handelingInWoorden(h: Sluithandeling): string {
  if (h.handeling === 'heropend') {
    return h.bijAanvraag
      ? `Weer geopend op ${datum(h.dag)}, omdat er een aanvraag kwam.`
      : `Weer geopend op ${datum(h.dag)}${doorWie(h.door)}.`;
  }
  const reden = h.reden === null ? '' : ` Reden: ${sluitredenInWoorden(h.reden)}.`;
  const latenWeten =
    h.latenWeten === null
      ? ''
      : ` De inwoner liet dit weten op ${datum(h.latenWeten.dag)}, ${intrekwegInWoorden(h.latenWeten.weg)}.`;
  const andere = h.andereZaak === null ? '' : ` De zaak die doorloopt, is ${h.andereZaak}.`;
  return `Gesloten op ${datum(h.dag)}${doorWie(h.door)}.${reden}${latenWeten}${andere}`;
}

const Brief = ({ melding }: { melding: string }) => (
  <Briefkaart<Eindebrief>
    titel="Bevestiging afdrukken"
    wie="inwoner"
    uitleg={
      <Paragraph>
        De inwoner stemde niet in met berichten via Mijn Wmo en krijgt de bevestiging daarom per post.
      </Paragraph>
    }
    openen={async () => {
      const uitkomst = voorFormulier(await openEindebrief(melding), 'De brief is niet geopend');
      return 'gelukt' in uitkomst ? { brief: uitkomst.gelukt } : { fout: uitkomst.tekst };
    }}
  >
    {(brief, kopId) => <Brieftekst brief={brief} kopId={kopId} />}
  </Briefkaart>
);

/** De tekst van de bevestiging; de reden en de laatste zinnen komen uit de API. */
function Brieftekst({ brief, kopId }: { brief: Eindebrief; kopId: string }) {
  const inhoud = brief.doorsturing ?? brief.sluiting;
  if (inhoud === null) return null;
  return (
    <>
      <Paragraph>Aan: {brief.aan}</Paragraph>
      <Paragraph>
        Dagtekening: {datum(inhoud.dagtekening)}
        <br />
        Zaaknummer: {brief.zaaknummer}
      </Paragraph>
      <Heading level={3} id={kopId}>
        {brief.doorsturing ? `Uw ${inhoud.betreft} is doorgestuurd` : 'Uw zaak is gesloten'}
      </Heading>
      {brief.doorsturing && (
        <>
          <Paragraph>
            Op {datum(inhoud.ontvangenOp)} ontvingen wij uw {inhoud.betreft}. Die hebben wij op{' '}
            {datum(brief.doorsturing.doorgestuurdOp)} doorgestuurd naar {brief.doorsturing.naar}.
          </Paragraph>
          <Paragraph>Waarom:</Paragraph>
          <Paragraph className="uitvoeringsplatform-vrije-tekst">{inhoud.reden}</Paragraph>
        </>
      )}
      {brief.sluiting && (
        <Paragraph>
          Op {datum(brief.sluiting.geslotenOp)} sloot de gemeente de zaak over uw {inhoud.betreft} van{' '}
          {datum(inhoud.ontvangenOp)}. {inhoud.reden}
        </Paragraph>
      )}
      <Paragraph>{inhoud.gevolg}</Paragraph>
      <Paragraph>{inhoud.daarna}</Paragraph>
    </>
  );
}
