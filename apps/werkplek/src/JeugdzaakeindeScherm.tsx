import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useCallback } from 'react';
import { jeugdaanvraagscherm } from './bff/jeugd';
import type { Jeugdhandeling } from './bff/jeugdhandeling';
import {
  haalJeugdzaakeinde,
  heropenJeugdzaak,
  type Jeugdeindebrief,
  type JeugdKanNiet,
  type Jeugdsluithandeling,
  type Jeugdzaakeinde,
  openJeugdeindebrief,
  sluitJeugdzaak,
  stuurJeugdaanvraagDoor,
} from './bff/jeugdzaakeinde';
import { Briefkaart } from './Briefkaart';
import { waaromNietVaststellen, weigering } from './jeugdeisen';
import { voorFormulier } from './JeugdReactie';
import { datum } from './opmaak';
import { Uitkomstplek } from './Uitkomstplek';
import { JeugdZaakkop } from './Zaakkop';
import {
  type Afloop,
  Doorgestuurdkaart,
  doorWie,
  Geenzaak,
  type RondAf,
  UITKOMST,
  useEindestand,
} from './Zaakeindedelen';
import {
  Doorstuurformulier,
  type Eindetaal,
  Heropenen,
  Sluitformulier,
  sluitredenInWoorden,
} from './Zaakeindeformulieren';

// Een aanvraag jeugdhulp doorsturen, of de zaak sluiten zonder besluit en weer openen (R-095 en R-096 van jeugd; ADR-0055). Eén verzoek bij het openen
// (`GET /api/jeugd/aanvragen/:id/einde`), dus één auditregel. Bij het vastleggen en bij de brief vraagt de API opnieuw wie het gezag heeft (R-039).

export const JEUGD_EINDE: Eindetaal = {
  wie: 'ouder',
  krijgtBevestiging: 'De ouder krijgt een bevestiging, als die nu het gezag heeft.',
  overleden: 'Het kind is overleden',
  andereZaak: {
    uitleg:
      'Een andere zaak over hetzelfde kind. De ouder leest dit nummer alleen als die ouder de andere zaak ook zelf aanvroeg.',
    nietGevonden: 'Met dit nummer is geen andere zaak over dit kind gevonden die nog loopt. Controleer het nummer.',
  },
};

/** Waarom er niets door te sturen of te sluiten valt. Bij de andere redenen staat er een eigen kaart. */
const KAN_NIET: Partial<Record<JeugdKanNiet, string>> = {
  'nog niet opgepakt': 'Pak de aanvraag eerst op. Dat doe je op het overzicht.',
  ingetrokken: 'De ouder trok de aanvraag in. De zaak is al afgerond; doorsturen of sluiten hoeft niet meer.',
  'al vastgesteld':
    'Het besluit is al vastgesteld. Doorsturen of sluiten kan niet meer. Het besluit moet nog naar de ouder.',
  'al bekendgemaakt': 'De ouder heeft het besluit al. Doorsturen of sluiten kan niet meer.',
};

/** Een fout in de invoer, een bezette aanvraag en een bron die zwijgt horen bij het formulier. Anders is de stand veranderd. */
async function afloopVan<T>(werk: Promise<Jeugdhandeling<T>>, nietGedaan: string): Promise<Afloop<T>> {
  const u = await werk.catch(() => undefined);
  if (u === undefined) return { reden: '', tekst: `${nietGedaan}. Probeer het opnieuw.` };
  switch (u.soort) {
    case 'gedaan':
      return { gelukt: u.antwoord };
    case 'ongeldig':
      return { reden: u.reden, tekst: `${nietGedaan}. ${nietGelukt(u.reden)}` };
    case 'bezet':
      return { reden: '', tekst: weigering(u, nietGedaan) };
    default:
      return { veranderd: weigering(u, nietGedaan) };
  }
}
const nietGelukt = (reden: string): string =>
  reden === 'gezagsbron niet bereikbaar' ? waaromNietVaststellen(reden) : 'Probeer het opnieuw.';

export function JeugdzaakeindeScherm({ id }: { id: string }) {
  const { stand, zaak, bericht, rondAf } = useEindestand(useCallback(() => haalJeugdzaakeinde(id), [id]));
  return (
    <>
      <JeugdZaakkop id={id} deel="Doorsturen of sluiten" geenToegang={stand === 'niet gevonden'} zaak={zaak} />
      <Uitkomstplek id={UITKOMST} bericht={bericht} />
      <Geenzaak stand={stand} soort="aanvraag" />
      {zaak && <Inhoud aanvraag={id} zaak={zaak} rondAf={rondAf} />}
    </>
  );
}

function Inhoud({ aanvraag, zaak, rondAf }: { aanvraag: string; zaak: Jeugdzaakeinde; rondAf: RondAf }) {
  const { doorsturing, verloop } = zaak;
  const laatste = verloop.at(-1);
  const gesloten = zaak.heropenenKan && laatste?.handeling === 'gesloten' ? laatste : undefined;
  const kanNiet = zaak.sluitenKanNiet === null ? undefined : KAN_NIET[zaak.sluitenKanNiet];
  const eerder = gesloten ? verloop.slice(0, -1) : verloop;
  const overzicht = <Link href={jeugdaanvraagscherm(aanvraag)}>Naar het overzicht</Link>;
  return (
    <>
      {kanNiet && (
        <Kaart titel="Doorsturen of sluiten kan niet">
          <Paragraph>{kanNiet}</Paragraph>
          {zaak.sluitenKanNiet === 'nog niet opgepakt' && <Paragraph>{overzicht}</Paragraph>}
        </Kaart>
      )}
      {doorsturing && <Doorgestuurdkaart doorsturing={doorsturing} hoe={hoeDeOuderHetHoort(doorsturing.kanaal)} />}
      {gesloten && (
        <Kaart titel="De zaak is gesloten">
          <Paragraph>{handelingInWoorden(gesloten)}</Paragraph>
          <Paragraph>{hoeDeOuderHetHoort(gesloten.kanaal, gesloten.reden === 'overleden')}</Paragraph>
          <Paragraph>Klopt het niet? Open de zaak dan weer.</Paragraph>
          <Heropenen
            taal={JEUGD_EINDE}
            vastleggen={async () =>
              rondAf(
                await afloopVan(heropenJeugdzaak(aanvraag), 'De zaak is niet geopend'),
                () => 'De zaak is weer open en staat in je werkvoorraad.',
              )
            }
          />
        </Kaart>
      )}
      {(doorsturing?.kanaal === 'post' || gesloten?.kanaal === 'post') && <Brief aanvraag={aanvraag} />}
      {zaak.doorsturenKanNiet === null && (
        <Kaart titel="Aanvraag doorsturen">
          <Paragraph>
            Gaat duidelijk een andere gemeente of instantie hierover? Dan stuur je de aanvraag door (Awb, art. 2:3 lid
            1). Dat doe je buiten dit systeem; hier leg je vast dat het is gebeurd. Stuur alleen de aanvraag zelf, niet
            de rest van het dossier.
          </Paragraph>
          <Mededeling soort="neutraal">
            Twijfel je, of is de ouder het er niet mee eens? Stuur dan niet door, maar wijs de aanvraag af. Daartegen
            kan de ouder bezwaar maken, tegen doorsturen niet.
          </Mededeling>
          {zaak.andereGemeenteKanNiet !== null && (
            <Paragraph>
              Naar een andere gemeente kan pas als je bij Woonplaats van het kind vastlegde dat het daar woont
              (Jeugdwet, art. 2.3 lid 1). {overzicht}
            </Paragraph>
          )}
          <Doorstuurformulier
            taal={JEUGD_EINDE}
            betreft="aanvraag"
            vastleggen={async (invoer) =>
              rondAf(
                await afloopVan(stuurJeugdaanvraagDoor(aanvraag, invoer), 'Het doorsturen is niet vastgelegd'),
                ({ doorgestuurdOp, kanaal }) =>
                  `Vastgelegd: de aanvraag is doorgestuurd op ${datum(doorgestuurdOp)}. ${bevestigingVolgt(kanaal)}`,
              )
            }
          />
        </Kaart>
      )}
      {zaak.doorsturenKanNiet === 'besluit aangeboden' && (
        <Kaart titel="Aanvraag doorsturen">
          <Paragraph>
            Het besluit ligt bij een ander om vast te stellen. Doorsturen kan dan niet. Komt het besluit terug, dan kan
            het weer.
          </Paragraph>
        </Kaart>
      )}
      {zaak.sluitenKanNiet === null && (
        <Kaart titel="Zaak sluiten zonder besluit">
          <Paragraph>
            Op een aanvraag volgt een besluit. Sluiten kan daarom alleen als er al een zaak over hetzelfde loopt, of als
            het kind is overleden. Wil de ouder niet verder, leg dan op het overzicht vast dat de aanvraag is
            ingetrokken. Je kunt de zaak later weer openen.
          </Paragraph>
          <Sluitformulier
            taal={JEUGD_EINDE}
            redenen={zaak.sluitredenen}
            geenAanvraagVanaf={null}
            vastleggen={async (invoer) =>
              rondAf(
                await afloopVan(sluitJeugdzaak(aanvraag, invoer), 'De zaak is niet gesloten'),
                ({ reden, kanaal }) =>
                  `De zaak is gesloten. ${reden === 'overleden' ? NIETS_MEER : bevestigingVolgt(kanaal)}`,
              )
            }
          />
        </Kaart>
      )}
      {eerder.length > 0 && (
        <Kaart titel="Eerder gesloten en geopend">
          <ul>
            {eerder.map((h, i) => (
              <li key={`${h.vastgelegdOp} ${i}`}>{handelingInWoorden(h)}</li>
            ))}
          </ul>
        </Kaart>
      )}
    </>
  );
}

type Kanaal = Jeugdsluithandeling['kanaal'];

const NIETS_MEER = 'Er gaat niets meer naar de ouder.';
/** R-039: de ouder die aanvroeg, had op dat moment niet het gezag. */
const GEEN_GEZAG =
  'Er ging niets naar de ouder die aanvroeg: die had toen volgens de gezagsbron niet het gezag, of was geblokkeerd.';

function bevestigingVolgt(kanaal: Kanaal): string {
  if (kanaal === null) return GEEN_GEZAG;
  return kanaal === 'portaal'
    ? 'De ouder krijgt de bevestiging als bericht in het portaal.'
    : 'Druk de bevestiging hieronder af en verstuur haar per post.';
}

function hoeDeOuderHetHoort(kanaal: Kanaal, naOverlijden = false): string {
  if (kanaal === null) return naOverlijden ? NIETS_MEER : GEEN_GEZAG;
  return kanaal === 'portaal'
    ? 'De ouder kreeg de bevestiging als bericht in het portaal.'
    : 'De ouder krijgt de bevestiging per post.';
}

function handelingInWoorden(h: Jeugdsluithandeling): string {
  const wanneer = `op ${datum(h.vastgelegdOp)}${doorWie(h.door)}.`;
  if (h.handeling === 'heropend') return `Weer geopend ${wanneer}`;
  const reden = h.reden === null ? '' : ` Reden: ${sluitredenInWoorden(h.reden, JEUGD_EINDE)}.`;
  const andere = h.andereZaak === null ? '' : ` De zaak die doorloopt, is ${h.andereZaak}.`;
  return `Gesloten ${wanneer}${reden}${andere}`;
}

const Brief = ({ aanvraag }: { aanvraag: string }) => (
  <Briefkaart<Jeugdeindebrief>
    titel="Bevestiging afdrukken"
    wie="ouder"
    uitleg={
      <Paragraph>
        De ouder krijgt de bevestiging per post. Bij het openen vraagt het systeem de gezagsbron opnieuw of de ouder nu
        het gezag heeft.
      </Paragraph>
    }
    openen={async () => {
      const uitkomst = await voorFormulier(openJeugdeindebrief(aanvraag), 'De brief is niet geopend');
      if ('gelukt' in uitkomst) return { brief: uitkomst.gelukt };
      return { fout: uitkomst.reden === '' ? uitkomst.tekst : `${uitkomst.tekst} Verstuur de bevestiging nu niet.` };
    }}
  >
    {(brief, kopId) => <Brieftekst brief={brief} kopId={kopId} />}
  </Briefkaart>
);

/** De tekst van de bevestiging; de reden en de laatste zinnen komen uit de API. */
function Brieftekst({ brief, kopId }: { brief: Jeugdeindebrief; kopId: string }) {
  const inhoud = brief.doorsturing ?? brief.sluiting;
  if (inhoud === null) return null;
  const waarvoor = `${inhoud.voorziening} voor ${inhoud.kind}`;
  return (
    <>
      <Paragraph>Aan: {brief.aan}</Paragraph>
      <Paragraph>
        Dagtekening: {datum(inhoud.dagtekening)}
        <br />
        Zaaknummer: {brief.zaaknummer}
      </Paragraph>
      <Heading level={3} id={kopId}>
        {brief.doorsturing ? 'Uw aanvraag voor jeugdhulp is doorgestuurd' : 'Uw zaak is gesloten'}
      </Heading>
      {brief.doorsturing && (
        <>
          <Paragraph>
            Op {datum(inhoud.aanvraagdatum)} vroeg u {waarvoor} aan. Die aanvraag hebben wij op{' '}
            {datum(brief.doorsturing.doorgestuurdOp)} doorgestuurd naar {brief.doorsturing.naar}.
          </Paragraph>
          <Paragraph>Waarom:</Paragraph>
          <Paragraph className="uitvoeringsplatform-vrije-tekst">{inhoud.reden}</Paragraph>
        </>
      )}
      {brief.sluiting && (
        <Paragraph>
          Op {datum(inhoud.aanvraagdatum)} vroeg u {waarvoor} aan. De gemeente sloot die zaak op{' '}
          {datum(brief.sluiting.geslotenOp)}. {inhoud.reden}
        </Paragraph>
      )}
      <Paragraph>{inhoud.gevolg}</Paragraph>
      <Paragraph>{inhoud.daarna}</Paragraph>
    </>
  );
}
