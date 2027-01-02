import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Fragment, useEffect, useState } from 'react';
import { toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { AlsnogInstemmen, Ingestemd } from './AlsnogInstemmen';
import { BestandVersturen } from './BestandVersturen';
import {
  type Bijstandsaanvraag,
  type Bijstandsdocument,
  haalBijstandsaanvraag,
  type Leefvorm,
  stemInVoorBijstand,
  voegBijstandsdocumentToe,
} from './bff';
import { Bijstandsbesluit } from './Bijstandsbesluit';
import { beslissingUiterlijk, dagVan, datum, maand } from './opmaak';
import { Schermkop } from './Schermkop';

// Eén eigen aanvraag voor bijzondere bijstand (R-060 tot en met R-062 en R-068 van inkomen). Bestaat ze niet of is ze van een ander, dan staat er hetzelfde.

/** De enige kostensoort (R-060). */
export const KOSTENSOORT = 'bijzondere bijstand voor de eigen bijdrage bij een toevoeging';

export const LEEFVORMTEKST: Readonly<Record<Leefvorm, string>> = {
  alleen: 'Ik woon alleen',
  'met partner': 'Met mijn partner',
  'met kind': 'Met mijn kind of kinderen, zonder partner',
  'met anderen': 'Met iemand anders',
};

type Stand =
  | { soort: 'laden' }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' }
  | { soort: 'geladen'; aanvraag: Bijstandsaanvraag };

export function BijstandsaanvraagScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });

  useEffect(() => {
    haalBijstandsaanvraag(id).then(
      (aanvraag) => zetStand(aanvraag === undefined ? { soort: 'niet gevonden' } : { soort: 'geladen', aanvraag }),
      () => zetStand({ soort: 'fout' }),
    );
  }, [id]);

  /** Na een stuk waar de gemeente om vroeg: wat er nog ontbreekt en de termijn. Lukt het niet, dan blijft staan wat er stond. */
  const ververs = () =>
    haalBijstandsaanvraag(id).then(
      (aanvraag) => {
        if (aanvraag !== undefined) zetStand({ soort: 'geladen', aanvraag });
      },
      () => undefined,
    );

  return (
    <>
      <Paragraph>
        <Link href="/">Terug naar mijn zaken</Link>
      </Paragraph>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <>
          <Schermkop titel="Aanvraag niet gevonden" />
          <Mededeling soort="fout" rol="alert">
            U kunt deze aanvraag niet bekijken. Heeft u een vraag? Neem contact op met de gemeente.
          </Mededeling>
        </>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De aanvraag kon niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {stand.soort === 'geladen' && <Aanvraag aanvraag={stand.aanvraag} ververs={ververs} />}
    </>
  );
}

function Aanvraag({ aanvraag, ververs }: { aanvraag: Bijstandsaanvraag; ververs: () => Promise<void> }) {
  const [ingestemd, zetIngestemd] = useState(false);
  const { aanvulling, besluiten, beslotenOp } = aanvraag;
  const loopt = beslotenOp === null;
  const extra = (aanvulling?.stukken ?? []).flatMap(({ soort, uitleg }) =>
    soort === 'besluit van de Raad' ? [] : { soort, uitleg },
  );
  return (
    <>
      <Schermkop titel="Bijzondere bijstand" zaaknummer={aanvraag.zaaknummer} />
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Zaaknummer</dt>
        <dd>{aanvraag.zaaknummer}</dd>
        <dt>Aangevraagd</dt>
        <dd>{KOSTENSOORT}</dd>
        <dt>Ontvangen op</dt>
        <dd>
          {datum(aanvraag.datumVanOntvangst)}
          {aanvraag.weg === 'post' && ', per post'}
          {aanvraag.weg === 'balie' && ', aan de balie'}
        </dd>
        <dt>{loopt ? 'Beslissing uiterlijk op' : 'Besluit bekendgemaakt op'}</dt>
        <dd>{loopt ? beslissingUiterlijk(aanvraag.beslissing, 'uw stukken') : datum(beslotenOp)}</dd>
        <dt>Berichten via dit portaal</dt>
        <dd>{aanvraag.instemmingPortaal || ingestemd ? 'ja' : 'nee'}</dd>
      </dl>
      {ingestemd && <Ingestemd />}
      {aanvraag.kanNogInstemmen && !ingestemd && (
        <AlsnogInstemmen
          gevolg="Dit geldt alleen voor deze aanvraag."
          stemIn={() => stemInVoorBijstand(aanvraag.id)}
          naAfloop={() => zetIngestemd(true)}
        />
      )}
      {loopt && !aanvraag.instemmingPortaal && !aanvraag.kanNogInstemmen && (
        <Paragraph>U krijgt het besluit per post, niet via dit portaal.</Paragraph>
      )}
      {[...besluiten].reverse().map((besluit) => (
        <section key={besluit.volgnummer} aria-labelledby={`besluit-${besluit.volgnummer}`}>
          <Heading level={2} id={`besluit-${besluit.volgnummer}`}>
            {/* Een later besluit komt naast het eerste, dat blijft staan (R-070). */}
            {besluit.volgnummer === 1
              ? 'Het besluit van de gemeente'
              : `Later besluit van ${datum(besluit.dagtekening)}`}
          </Heading>
          {besluit.kanaal === 'post' && (
            <Paragraph>De gemeente stuurde u dit besluit per post op {datum(besluit.bekendgemaaktOp)}.</Paragraph>
          )}
          {besluit.eerder.length > 0 && <VerbeterdeDag besluit={besluit} />}
          <Bijstandsbesluit besluit={besluit} />
        </section>
      ))}
      {loopt ? (
        <>
          {aanvulling !== null && <GevraagdeStukken {...aanvulling} />}
          <BesluitVanDeRaad
            aanvraag={aanvraag.id}
            documenten={aanvraag.documenten}
            naToevoegen={aanvulling === null ? undefined : ververs}
          />
          {extra.map(({ soort, uitleg }) => (
            <GevraagdStuk
              key={soort}
              aanvraag={aanvraag.id}
              soort={soort}
              uitleg={uitleg}
              documenten={aanvraag.documenten}
              naToevoegen={ververs}
            />
          ))}
          <Vervolg {...aanvraag} />
        </>
      ) : (
        <>
          {(aanvraag.stukkenNaBesluit ?? []).length > 0 && (
            <Kaart titel="Is er iets veranderd?">
              <Paragraph>
                Nam de Raad voor Rechtsbijstand een nieuw besluit over uw eigen bijdrage, of kreeg u geld terug? Laat
                dat dan zo snel mogelijk aan de gemeente weten. Dat bent u verplicht. U kunt het stuk hieronder sturen.
              </Paragraph>
              <Paragraph>De gemeente bekijkt het stuk. Neemt zij daarna een nieuw besluit, dan krijgt u dat.</Paragraph>
            </Kaart>
          )}
          {aanvraag.stukkenNaBesluit?.map((soort) => (
            <Stuk
              key={soort}
              aanvraag={aanvraag.id}
              // Wat er al is, staat hieronder bij alles wat de inwoner stuurde.
              documenten={[]}
              naToevoegen={ververs}
              soort={soort}
              nogNiets={NA_HET_BESLUIT[soort]}
              bijHetVeld="Kijk goed of dit het juiste bestand is. U kunt het daarna niet zelf verwijderen. Staat er een omschrijving van uw rechtszaak in? Die mag u onleesbaar maken."
            />
          ))}
          {aanvraag.documenten.length > 0 && (
            <Kaart titel="Wat u heeft gestuurd">
              <OntvangenStukken stukken={aanvraag.documenten} voluit />
            </Kaart>
          )}
        </>
      )}
      <Opgegeven {...aanvraag} />
    </>
  );
}

/** Wat de inwoner zelf opgaf, in het portaal of in een brief (R-097). Wat er niet in de brief stond, vult niemand in. */
function Opgegeven({
  weg,
  leefvorm,
  inkomensmaand,
  maandinkomen,
  vermogen,
  getoondeGrens,
  rekeningnummer,
}: Bijstandsaanvraag) {
  const nietGenoemd = 'staat niet in uw aanvraag';
  return (
    <Kaart titel={weg === 'portaal' ? 'Wat u heeft ingevuld' : 'Wat er in uw aanvraag op papier staat'}>
      {weg !== 'portaal' && (
        <Paragraph>
          Een medewerker van de gemeente nam dit over. Klopt er iets niet? Neem dan contact op met de gemeente.
        </Paragraph>
      )}
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Met wie u woont</dt>
        <dd>{leefvorm === null ? nietGenoemd : LEEFVORMTEKST[leefvorm]}</dd>
        <dt>{inkomensmaand === null ? 'Inkomen' : `Inkomen in ${maand(inkomensmaand)}`}</dt>
        <dd>{maandinkomen === null ? nietGenoemd : toonBedrag(maandinkomen)}</dd>
        <dt>Vermogen</dt>
        <dd>
          {vermogen !== null
            ? toonBedrag(vermogen)
            : getoondeGrens === null
              ? nietGenoemd
              : `niet meer dan ${toonBedrag(getoondeGrens)}`}
        </dd>
        <dt>Rekeningnummer</dt>
        <dd>{rekeningnummer ?? 'nog niet bekend bij de gemeente'}</dd>
      </dl>
    </Kaart>
  );
}

/** Wat er nu gebeurt (R-061 en R-062). De teksten komen uit de API; het portaal verzint ze niet. */
export function Vervolg({
  beslissing,
  behandeling,
}: {
  beslissing: { uitleg: string };
  behandeling: { uitleg: string } | null;
}) {
  return (
    <Kaart titel="Wat gebeurt er nu?">
      <Paragraph>{beslissing.uitleg}</Paragraph>
      {behandeling !== null && <Paragraph>{behandeling.uitleg}</Paragraph>}
    </Kaart>
  );
}

/** V-I33: klopte de dag van verzending niet, dan ziet de inwoner ook wat er eerst stond. De reden is van de gemeente en komt hier niet. */
function VerbeterdeDag({ besluit: { eerder } }: { besluit: Bijstandsaanvraag['besluiten'][number] }) {
  return (
    <Mededeling>
      {eerder.map(({ bekendgemaaktOp, bezwaarTot, verbeterdOp }) => (
        <Paragraph key={`${bekendgemaaktOp} ${verbeterdOp}`}>
          De gemeente verbeterde deze dag op {datum(verbeterdOp)}. Eerst stond hier {datum(bekendgemaaktOp)}, en dat
          bezwaar maken kon tot en met {datum(bezwaarTot)}.
        </Paragraph>
      ))}
      <Paragraph>Heeft u hier vragen over? Neem dan contact op met de gemeente.</Paragraph>
    </Mededeling>
  );
}

/** Waar de gemeente om vroeg, en wat er al is (R-063). Een stuk kan ook per post of aan de balie zijn gekomen. */
function GevraagdeStukken({ uiterlijk, stukken }: NonNullable<Bijstandsaanvraag['aanvulling']>) {
  const compleet = stukken.every(({ ontvangenOp }) => ontvangenOp !== null);
  return (
    <Kaart titel="De gemeente vraagt om stukken">
      <Paragraph>
        {compleet
          ? 'De gemeente heeft alles ontvangen waar zij om vroeg.'
          : `De gemeente heeft deze stukken nodig om te beslissen. U kunt ze hieronder sturen, tot en met ${datum(uiterlijk)}.`}
      </Paragraph>
      <dl className="uitvoeringsplatform-gegevens">
        {stukken.map(({ soort, ontvangenOp }) => (
          <Fragment key={soort}>
            <dt>{STUK[soort].naam}</dt>
            <dd>{ontvangenOp === null ? 'nog niet ontvangen' : `ontvangen op ${datum(ontvangenOp)}`}</dd>
          </Fragment>
        ))}
      </dl>
    </Kaart>
  );
}

type Documentsoort = Bijstandsdocument['soort'];
interface Stuktekst {
  /** Als kop. */
  naam: string;
  /** Hoe het in een zin heet: "Uw besluit is verstuurd." */
  kort: string;
  /** Bij het veld: "Kies het besluit". */
  kies: string;
  knop: string;
  veld: string;
}
const STUK: Readonly<Record<Documentsoort, Stuktekst>> = {
  'besluit van de Raad': {
    naam: 'Besluit van de Raad voor Rechtsbijstand',
    kort: 'Uw besluit',
    kies: 'Kies het besluit',
    knop: 'Besluit versturen',
    veld: 'besluit-van-de-raad',
  },
  'bewijs van inkomen': {
    naam: 'Bewijs van uw inkomen',
    kort: 'Uw bewijs van inkomen',
    kies: 'Kies het bewijs van uw inkomen',
    knop: 'Bewijs van inkomen versturen',
    veld: 'bewijs-van-inkomen',
  },
  'nota van de advocaat': {
    naam: 'Nota van uw advocaat',
    kort: 'De nota',
    kies: 'Kies de nota van uw advocaat',
    knop: 'Nota versturen',
    veld: 'nota-van-de-advocaat',
  },
  'opgave woonsituatie': {
    naam: 'Met wie u woont',
    kort: 'Uw antwoord',
    kies: 'Kies het bestand met uw antwoord over met wie u woont',
    knop: 'Antwoord over uw woonsituatie versturen',
    veld: 'opgave-woonsituatie',
  },
  'opgave vermogen': {
    naam: 'Uw vermogen',
    kort: 'Uw antwoord',
    kies: 'Kies het bestand met uw antwoord over uw vermogen',
    knop: 'Antwoord over uw vermogen versturen',
    veld: 'opgave-vermogen',
  },
  'opgave rekeningnummer': {
    naam: 'Uw rekeningnummer',
    kort: 'Uw antwoord',
    kies: 'Kies het bestand met uw rekeningnummer',
    knop: 'Rekeningnummer versturen',
    veld: 'opgave-rekeningnummer',
  },
  'toestemming partner': {
    naam: 'Toestemming van uw partner',
    kort: 'De toestemming van uw partner',
    kies: 'Kies het bestand met de toestemming van uw partner',
    knop: 'Toestemming van uw partner versturen',
    veld: 'toestemming-partner',
  },
  // Alleen om te tonen: een medewerker voegt de scan toe.
  'aanvraag op papier': {
    naam: 'Uw aanvraag op papier',
    kort: 'Uw aanvraag op papier',
    kies: 'Kies uw aanvraag',
    knop: 'Aanvraag versturen',
    veld: 'aanvraag-op-papier',
  },
  'bewijs van teruggave': {
    naam: 'Bewijs dat u geld terugkreeg',
    kort: 'Uw bewijs',
    kies: 'Kies het bewijs',
    knop: 'Bewijs versturen',
    veld: 'bewijs-van-teruggave',
  },
};

/** V-I34: wat de inwoner na een toekenning kan sturen. */
const NA_HET_BESLUIT: Readonly<Record<NonNullable<Bijstandsaanvraag['stukkenNaBesluit']>[number], string>> = {
  'besluit van de Raad': 'Kreeg u een nieuw besluit van de Raad, stuur het dan hier.',
  'bewijs van teruggave':
    'Kreeg u geld terug van de Raad of van uw advocaat, stuur dan bijvoorbeeld de brief of een afschrift waarop dat staat.',
};

interface Stukken {
  aanvraag: string;
  /** Alles bij de aanvraag; elk stuk toont alleen zijn eigen soort. */
  documenten: readonly Bijstandsdocument[];
  naToevoegen?: (() => Promise<void>) | undefined;
}

/** Het besluit van de Raad voor Rechtsbijstand: meteen na het aanvragen of later, en meer dan een keer als het eerste niet leesbaar was (R-060). */
export function BesluitVanDeRaad(stukken: Stukken) {
  return (
    <Stuk
      {...stukken}
      soort="besluit van de Raad"
      nogNiets="De gemeente heeft het besluit nodig waarin staat hoe hoog uw eigen bijdrage is. Heeft u het nog niet? Dan kunt u het later hier toevoegen. Uw aanvraag is al ontvangen."
      bijHetVeld="Staat er een omschrijving van uw rechtszaak in? Die mag u onleesbaar maken."
    />
  );
}

/** Een ander stuk, alleen als de gemeente erom vroeg (R-063). De uitleg komt uit de API. */
function GevraagdStuk({ uitleg, ...stuk }: Stukken & { soort: Documentsoort; uitleg: string }) {
  return <Stuk {...stuk} nogNiets={uitleg} />;
}

/** `voluit` naast het besluit van de gemeente: "uw besluit" zou dan ook dat kunnen zijn. */
function OntvangenStukken({ stukken, voluit = false }: { stukken: readonly Bijstandsdocument[]; voluit?: boolean }) {
  return (
    <ul className="uitvoeringsplatform-linklijst">
      {stukken.map(({ id, soort, toegevoegdOp }) => (
        <li key={id}>
          {voluit ? `${STUK[soort].naam}, ` : `${STUK[soort].kort} is `}
          {/* De brief kwam misschien eerder: de dag van ontvangst staat bij de aanvraag (R-097). */}
          {soort === 'aanvraag op papier' ? 'toegevoegd' : 'ontvangen'} op {dagVan(toegevoegdOp)}
          {voluit ? '' : '.'}
        </li>
      ))}
    </ul>
  );
}

function Stuk({
  aanvraag,
  documenten,
  naToevoegen,
  soort,
  nogNiets,
  bijHetVeld,
}: Stukken & { soort: Documentsoort; nogNiets: string; bijHetVeld?: string }) {
  const [toegevoegd, zetToegevoegd] = useState(() => documenten.filter((d) => d.soort === soort));
  const { naam, kort, kies, knop, veld } = STUK[soort];
  return (
    <Kaart titel={naam}>
      {toegevoegd.length === 0 ? <Paragraph>{nogNiets}</Paragraph> : <OntvangenStukken stukken={toegevoegd} />}
      <BestandVersturen
        id={veld}
        label={
          toegevoegd.length === 0 ? kies : 'Kies een ander bestand, bijvoorbeeld als het eerste niet goed leesbaar was'
        }
        {...(bijHetVeld === undefined ? {} : { uitleg: bijHetVeld })}
        knop={knop}
        wat="bestand"
        waar="Uw aanvraag"
        gelukt={`${kort} is verstuurd.`}
        verstuur={async (bestand, inzending) => {
          const document = await voegBijstandsdocumentToe(aanvraag, soort, bestand, inzending);
          zetToegevoegd((eerder) => [...eerder.filter(({ id }) => id !== document.id), document]);
          await naToevoegen?.();
        }}
      />
    </Kaart>
  );
}
