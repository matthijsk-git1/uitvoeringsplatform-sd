import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useCallback, useEffect, useRef, useState } from 'react';
import { metPeildatum } from './adres';
import { INTREKKEN } from './anker';
import { type Besluitmomenten, haalBesluitmomenten } from './bff/besluit';
import { BffFout } from './bff/basis';
import { haalMedewerker } from './bff/medewerker';
import { type Bewaring, haalMelding, type Melding } from './bff/melding';
import { isKlaar } from './bff/werkvoorraad';
import { datum, onderzoek, uitersteBeslisdatum } from './opmaak';
import { pakOpMetMelding } from './oppakken';
import { WmoZaakkop } from './Zaakkop';
import { AfgehandeldeTaken, type Ik, OpenTaken } from './ZaakTaken';
import './zaak.css';

// De zaak (W2): één melding met de hulpvraag, de termijnen, of het onderzoek is uitgevoerd en de taken. Eén
// verzoek, `GET /api/meldingen/:id`, dus één auditregel per keer openen; het verslag vraagt dit scherm niet op
// (plan-werkplek-zaak-en-verslag.md). Het scherm rekent niets uit: alles komt uit de API. Niets van andere
// meldingen, ook niet van dezelfde inwoner (R-011).
// Van wie een taak is (V4): de API geeft de eigenaar als intern ID (ADR-0029); de zaak vergelijkt dat met het ID uit
// `GET /api/ik` en toont "van jou" of "van een collega", nooit het ID zelf ([P] in het plan, open punt "Van jou" bij een
// taak). `/api/ik` schrijft geen auditregel, en de zaak vraagt het alleen als er taken zijn.

type Stand =
  { soort: 'laden' } | { soort: 'gevonden'; melding: Melding } | { soort: 'niet gevonden' } | { soort: 'fout' };

/** De API beslist of je de melding mag zien; niet toegewezen is hetzelfde als niet gevonden. */
export function ZaakScherm({
  id,
  peildatum,
  terugNaar,
}: {
  id: string;
  peildatum: string | undefined;
  /** Wat op het startscherm staat, waar de link terug heen gaat (`App.tsx`). */
  terugNaar: { href: string; naam: string };
}) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState('');
  const [bezig, zetBezig] = useState(false);
  const [ik, zetIk] = useState<Ik>(undefined);
  /** Of `/api/ik` al is gevraagd: één keer per scherm, ook als de melding opnieuw wordt opgehaald. */
  const ikGevraagd = useRef(false);
  const statusregio = useRef<HTMLDivElement>(null);
  const oppakknop = useRef<HTMLButtonElement>(null);
  const focusNaOppakken = useRef(false);

  const laad = useCallback(async () => {
    try {
      const gevonden = await haalMelding(id, peildatum);
      focusNaOppakken.current = oppakknop.current !== null && document.activeElement === oppakknop.current;
      zetStand(gevonden ? { soort: 'gevonden', melding: gevonden } : { soort: 'niet gevonden' });
      if (gevonden && gevonden.taken.length > 0 && !ikGevraagd.current) {
        ikGevraagd.current = true;
        zetIk(
          await haalMedewerker().then(
            ({ id: mijnId }) => ({ id: mijnId }),
            () => 'onbekend' as const,
          ),
        );
      }
    } catch (fout) {
      focusNaOppakken.current = oppakknop.current !== null && document.activeElement === oppakknop.current;
      zetStand(fout instanceof BffFout && fout.status === 404 ? { soort: 'niet gevonden' } : { soort: 'fout' });
    }
  }, [id, peildatum]);

  useEffect(() => {
    void laad();
  }, [laad]);

  useEffect(() => {
    if (focusNaOppakken.current && !oppakknop.current && document.activeElement === document.body)
      statusregio.current?.focus();
    focusNaOppakken.current = false;
  }, [stand]);

  async function oppakken(opTePakken: Melding) {
    if (bezig) return;
    zetBezig(true);
    zetBericht('');
    zetBericht(await pakOpMetMelding(opTePakken));
    await laad();
    zetBezig(false);
  }

  const melding = stand.soort === 'gevonden' ? stand.melding : undefined;
  return (
    <div className="zaak">
      <Link href={terugNaar.href}>{`Terug naar ${terugNaar.naam}`}</Link>
      <WmoZaakkop
        id={id}
        peildatum={peildatum}
        deel="Overzicht"
        geenToegang={stand.soort === 'niet gevonden'}
        zaak={melding && { zaaknummer: melding.zaaknummer, cliënt: melding.cliënt, zaakkop: melding }}
      >
        {melding?.status === 'nieuw' && (
          <Button
            ref={oppakknop}
            purpose="primary"
            aria-label={`Oppakken melding ${melding.zaaknummer}`}
            disabled={bezig}
            onClick={() => void oppakken(melding)}
          >
            Oppakken
          </Button>
        )}
      </WmoZaakkop>
      {melding?.vorigeConsulent && (
        <Paragraph>{`Vorige consulent: ${melding.vorigeConsulent.naam ?? 'naam onbekend'}`}</Paragraph>
      )}
      <div role="status" tabIndex={-1} ref={statusregio}>
        {bericht && <Mededeling soort="info">{bericht}</Mededeling>}
      </div>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze melding is niet gevonden of niet aan jou toegewezen.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De melding kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {melding && (
        <>
          <Zaakeinde melding={melding} peildatum={peildatum} />
          {melding.verslagVerouderd && !isKlaar(melding) && (
            <Mededeling soort="info">
              Toen de aanvraag kwam, was het verslag ouder dan een half jaar. Ga na of het nog klopt voordat je het
              besluit voorbereidt.
            </Mededeling>
          )}
          <OpenTaken melding={melding} ik={ik} peildatum={peildatum} />
          <div className="zaak__overzicht">
            <Termijnen melding={melding} />
            <div className="zaak__kolom zaak__werk">
              <Kaart id="hulpvraag" variant="overzicht" titel="Hulpvraag">
                {melding.hulpvraag === null ? (
                  <Paragraph>Geen hulpvraag vastgelegd.</Paragraph>
                ) : (
                  <Paragraph className="uitvoeringsplatform-vrije-tekst">{melding.hulpvraag}</Paragraph>
                )}
              </Kaart>
              <Zaakverloop key={metPeildatum(melding.id, peildatum)} melding={melding} peildatum={peildatum} />
            </div>
            <div className="zaak__kolom">
              <AfgehandeldeTaken melding={melding} ik={ik} peildatum={peildatum} />
              <Bewaren bewaring={melding.bewaring} />
              <MinderVaak melding={melding} peildatum={peildatum} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const eindescherm = (melding: Melding, peildatum: string | undefined): string =>
  metPeildatum(`/meldingen/${encodeURIComponent(melding.id)}/einde`, peildatum);

/** De zaak eindigde zonder besluit (R-091 en R-092 van wmo-aanvraag). Waarom, staat op het scherm daarvan. */
function Zaakeinde({ melding, peildatum }: { melding: Melding; peildatum: string | undefined }) {
  if (melding.einde === null) return null;
  const { soort, op } = melding.einde;
  return (
    <Mededeling soort="info">
      {soort === 'gesloten'
        ? `Deze zaak is gesloten op ${datum(op)}, zonder besluit. `
        : `Deze zaak is doorgestuurd op ${datum(op)}. `}
      <Link href={eindescherm(melding, peildatum)}>
        {soort === 'gesloten' ? 'Bekijk waarom, of open de zaak weer' : 'Bekijk waarheen en waarom'}
      </Link>
    </Mededeling>
  );
}

type Moment = Besluitmomenten[number] | Melding['documentmomenten'][number] | Melding['verslagmomenten'][number];

const titels = {
  aangeboden: ['Conceptbesluit aangeboden', 'conceptbesluiten aangeboden'],
  goedgekeurd: ['Conceptbesluit goedgekeurd', 'conceptbesluiten goedgekeurd'],
  teruggestuurd: ['Conceptbesluit teruggestuurd', 'conceptbesluiten teruggestuurd'],
  vastgesteld: ['Beschikking vastgesteld', 'beschikkingen vastgesteld'],
  bekendgemaakt: ['Beschikking vastgesteld en bekendgemaakt', 'beschikkingen vastgesteld en bekendgemaakt'],
  ingetrokken: ['Aanvraag ingetrokken', 'aanvragen ingetrokken'],
  toegevoegd: ['Document toegevoegd', 'documenten toegevoegd'],
  vrijgegeven: ['Document vrijgegeven aan de inwoner', 'documenten vrijgegeven aan de inwoner'],
  reactie: ['Reactie op verslag ontvangen', 'reacties op verslag ontvangen'],
  correctieverzoek: ['Correctieverzoek ontvangen', 'correctieverzoeken ontvangen'],
  afhandeling: ['Correctieverzoek afgehandeld', 'correctieverzoeken afgehandeld'],
} satisfies Record<Moment['soort'], [string, string]>;
// Per post zijn vaststellen en bekendmaken twee momenten (R-030).
const PER_POST: [string, string] = ['Beschikking per post verstuurd', 'beschikkingen per post verstuurd'];

function gegroepeerdeMijlpalen(momenten: Moment[]) {
  const groepen = new Map<string, Moment & { aantal: number }>();
  for (const { dag, soort } of momenten) {
    const sleutel = dag + soort;
    const groep = groepen.get(sleutel);
    if (groep) groep.aantal++;
    else groepen.set(sleutel, { dag, soort, aantal: 1 });
  }
  const perPost = momenten.some((m) => m.soort === 'vastgesteld');
  return Array.from(groepen.values(), ({ dag, soort, aantal }) => {
    const [enkelvoud, meervoud] = perPost && soort === 'bekendgemaakt' ? PER_POST : titels[soort];
    return { dag, titel: aantal === 1 ? enkelvoud : `${aantal} ${meervoud}`, uitleg: null };
  });
}

// De aanvraag kan ook vóór de eerste verstrekking binnenkomen (R-025).
function Zaakverloop({ melding: m, peildatum }: { melding: Melding; peildatum: string | undefined }) {
  const [besluit, zetBesluit] = useState<Besluitmomenten | null>(null);
  const [laden, zetLaden] = useState(false);
  const [fout, zetFout] = useState('');
  async function wisselBesluitmomenten() {
    if (laden) return;
    if (besluit !== null) {
      zetBesluit(null);
      return;
    }
    zetFout('');
    zetLaden(true);
    try {
      zetBesluit(await haalBesluitmomenten(m.id, peildatum));
    } catch (e) {
      zetFout(
        e instanceof BffFout && (e.status === 404 || e.status === 403)
          ? 'Je kunt de besluitmomenten niet bekijken.'
          : 'De besluitmomenten zijn niet opgehaald. Probeer het later opnieuw.',
      );
    } finally {
      zetLaden(false);
    }
  }

  // Toon bij stappen op dezelfde dag de laatst uitgevoerde besluitstap bovenaan.
  const mijlpalen = [
    { dag: m.aanvraagdatum, titel: 'Aanvraag ontvangen', uitleg: 'De beslistermijn begint bij de aanvraag.' },
    { dag: m.onderzoek.dag, titel: 'Verslag verstrekt', uitleg: 'Het onderzoek is uitgevoerd.' },
    { dag: m.meldingsdatum, titel: 'Melding ontvangen', uitleg: 'Start van de melding bij de gemeente.' },
    ...(m.einde === null
      ? []
      : [
          {
            dag: m.einde.op,
            titel: m.einde.soort === 'gesloten' ? 'Zaak gesloten' : 'Zaak doorgestuurd',
            uitleg: 'Zonder besluit.',
          },
        ]),
    ...gegroepeerdeMijlpalen([...m.documentmomenten, ...m.verslagmomenten, ...(besluit ?? []).slice().reverse()]),
  ].flatMap(({ dag, titel, uitleg }) => (dag === null ? [] : [{ dag, titel, uitleg }]));
  mijlpalen.sort((a, b) => b.dag.localeCompare(a.dag));
  return (
    <Kaart variant="overzicht" titel="Zaakverloop">
      <p className="zaak__toelichting">Mijlpalen uit deze melding, nieuwste eerst</p>
      {m.aanvraagdatum !== null && (
        <div className="zaak__besluitmomenten">
          <Button
            purpose="secondary"
            aria-disabled={laden}
            aria-expanded={besluit !== null}
            aria-describedby="besluitdoel"
            onClick={() => void wisselBesluitmomenten()}
          >
            {besluit === null ? 'Toon besluitmomenten' : 'Verberg besluitmomenten'}
          </Button>
          <div id="besluitdoel" className="zaak__toelichting" aria-live="polite">
            {laden
              ? 'Besluitmomenten ophalen…'
              : fout ||
                (besluit?.length === 0
                  ? 'Er zijn nog geen besluitmomenten op deze peildatum.'
                  : besluit !== null
                    ? 'Besluitmomenten toegevoegd voor het doel besluit voorbereiden.'
                    : 'Aparte raadpleging voor het doel besluit voorbereiden.')}
          </div>
        </div>
      )}
      <ol className="zaak__verloop">
        {mijlpalen.map(({ dag, titel, uitleg }) => (
          <li key={dag + titel}>
            <time dateTime={dag}>{datum(dag)}</time>
            <strong>{titel}</strong>
            {uitleg && <span>{uitleg}</span>}
          </li>
        ))}
      </ol>
      <details>
        <summary>Welke gebeurtenissen zie ik?</summary>
        <Paragraph>
          Je ziet wanneer de gemeente de melding en een eventuele aanvraag ontving. Bij een verstrekt verslag zie je de
          dag van de eerste verstrekking en de laatste reactie per versie tot en met de peildatum. Je ziet ook wanneer
          correctieverzoeken zijn ontvangen en afgehandeld en wanneer documenten zijn toegevoegd of vrijgegeven aan de
          inwoner. De einddatums staan apart bij Termijnen.
        </Paragraph>
      </details>
    </Kaart>
  );
}

function Termijnen({ melding: m }: { melding: Melding }) {
  // Hoe dringend het is, staat in de kop. Hier de datums, en waar ze vandaan komen.
  return (
    <Kaart id="termijnen" variant="overzicht" titel="Termijnen">
      <dl className="zaak__termijnen">
        {m.termijn === 'beslistermijn' && (
          <>
            <dt>Einde beslistermijn</dt>
            <dd>{uitersteBeslisdatum({ einddatum: m.einddatum, staatStil: m.termijnstatus === 'staat stil' })}</dd>
          </>
        )}
        <dt>Einde onderzoek</dt>
        <dd>{m.eindeOnderzoekstermijn ? datum(m.eindeOnderzoekstermijn) : 'onbekend'}</dd>
        <dt>Onderzoek uitgevoerd</dt>
        <dd>{onderzoek(m.onderzoek)}</dd>
      </dl>
      {isKlaar(m) && (
        <Paragraph>
          {m.status === 'gesloten'
            ? 'Er loopt geen termijn zolang de zaak gesloten is.'
            : 'Er loopt geen termijn meer.'}
        </Paragraph>
      )}
      {m.einddatum === null && !isKlaar(m) ? (
        // Is de einddatum niet te bepalen, dan is de uitleg direct nodig.
        <p className="uitvoeringsplatform-uitleg">{m.uitleg}</p>
      ) : (
        <details>
          <summary>Uitleg over de termijn</summary>
          <p className="uitvoeringsplatform-uitleg">{m.uitleg}</p>
        </details>
      )}
    </Kaart>
  );
}

// Intrekken doe je bij het besluit, met een eigen raadpleging (R-048 van wmo-aanvraag). Is de beschikking al vastgesteld en moet ze nog
// op de post, dan kan het niet meer. Doorsturen en sluiten (R-091 en R-092) hebben een eigen scherm.
function MinderVaak({ melding: m, peildatum }: { melding: Melding; peildatum: string | undefined }) {
  const vastgesteld = m.taken.some((t) => t.soort === 'besluit versturen');
  if (isKlaar(m) || vastgesteld) return null;
  return (
    <Kaart variant="overzicht" titel="Minder vaak nodig">
      <ul>
        {m.aanvraagdatum !== null && (
          <li>
            <Link href={`${metPeildatum(`/meldingen/${encodeURIComponent(m.id)}/besluit`, peildatum)}#${INTREKKEN}`}>
              Aanvraag intrekken
            </Link>
          </li>
        )}
        <li>
          <Link href={eindescherm(m, peildatum)}>Doorsturen of sluiten</Link>
        </li>
      </ul>
    </Kaart>
  );
}

// R-034 van archief (ADR-0040): de categorie uit het selectiebesluit, de grondslag, de laatste wijziging en de
// vroegste dag van vernietigen, zoals de API ze afleidt; het scherm rekent niets uit. Zonder categorie (een melding
// die nog loopt) is er geen dag: het systeem verzint geen termijn. Geen eigen verzoek en geen eigen raadpleging.
function Bewaren({ bewaring }: { bewaring: Bewaring | null }) {
  return (
    <Kaart variant="overzicht" titel="Bewaren en vernietigen">
      {bewaring === null ? (
        <Paragraph>
          Geen categorie: deze zaak heeft nog geen bewaartermijn en geen vroegste dag van vernietigen. Een zaak krijgt
          een categorie als ze is afgehandeld.
        </Paragraph>
      ) : (
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Categorie</dt>
          <dd>{`${bewaring.categorie.nummer} ${bewaring.categorie.omschrijving}`}</dd>
          <dt>Grondslag</dt>
          <dd>{bewaring.grondslag}</dd>
          <dt>Laatste wijziging</dt>
          <dd>{datum(bewaring.laatsteWijziging)}</dd>
          <dt>Vroegste dag van vernietigen</dt>
          <dd>{datum(bewaring.vroegsteDagVanVernietigen)}</dd>
        </dl>
      )}
    </Kaart>
  );
}
