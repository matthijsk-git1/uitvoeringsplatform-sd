import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { leesBedrag, toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { type FormEvent, useCallback, useEffect, useId, useState } from 'react';
import { BffFout } from './bff/basis';
import { type Beleidsoverzicht, haalBeleid, kijkBeleidNa, stelBeleidVoor, trekBeleidsvoorstelIn } from './bff/beleid';
import type { Beleidsgevolgen, Beleidswens } from './bff/voorstellen';
import { foutBijVeld, Foutmelding, type Handelprops, type Onderwerp, useBeheerhandeling, Wie } from './beheerhandeling';
import { Beleidstabel, Beleidsvergelijking } from './Beleidstabel';
import { BELEIDSTITEL, beleidszinnen, periodeInWoorden } from './beleidwoorden';
import { useFocusNa } from './focus-na';
import { Bedragveld, Datumveld, GEEN_BEDRAG, GEEN_DAG, GEEN_REDEN, Getalveld, Redenveld } from './Invoervelden';
import { datum, tijdstip } from './opmaak';
import { alsInvoer } from './opmaak-bijstand';
import { Schermkop } from './Schermkop';
import { Voorstelstand } from './Voorstelstand';

// Het beleid voor bijzondere bijstand (`/beheer/inrichting/beleid`; R-080, ADR-0052): wat er geldt en nog komt, nieuw beleid voorstellen, en wat er
// veranderde. Het beleid wijzigt als één geheel, vanaf de eerste dag van een maand; daarom staat alles in één formulier, gevuld met wat er het laatst
// geldt. Er verandert pas iets als een goedkeurder het goedkeurt (`GoedkeurenScherm.tsx`). De API toetst elke waarde; het scherm leest alleen wat er staat.

type Gegevens =
  | { soort: 'laden' }
  | { soort: 'binnen'; beleid: Beleidsoverzicht | null }
  | { soort: 'geweigerd' }
  | { soort: 'fout' };

const GEEN_BEHEERDER = 'Alleen een beheerder kan het beleid voor bijzondere bijstand beheren.';
const WAAROM_NIET: Partial<Record<Gegevens['soort'], string>> = {
  geweigerd: GEEN_BEHEERDER,
  fout: 'Het beleid kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.',
};
const ONDERWERP: Onderwerp = {
  geenBeheerder: GEEN_BEHEERDER,
  nietGevonden: 'dit voorstel',
  bezet: 'Het beleid',
};

export function BeheerBeleidScherm() {
  const [gegevens, zetGegevens] = useState<Gegevens>({ soort: 'laden' });

  const haal = useCallback(async () => {
    try {
      zetGegevens({ soort: 'binnen', beleid: (await haalBeleid()).beleid });
    } catch (fout) {
      zetGegevens({ soort: fout instanceof BffFout && fout.status === 403 ? 'geweigerd' : 'fout' });
    }
  }, []);
  const { bevestiging, handel } = useBeheerhandeling(haal, ONDERWERP);
  useEffect(() => void haal(), [haal]);

  const waaromNiet = WAAROM_NIET[gegevens.soort];
  return (
    <>
      <Paragraph>
        <Link href="/beheer/inrichting">Terug naar de inrichting</Link>
      </Paragraph>
      <Schermkop titel={BELEIDSTITEL} />
      <Paragraph>
        Met dit beleid rekent het systeem een aanvraag voor bijzondere bijstand door. Voor een aanvraag telt wat geldt
        op de eerste dag van die maand. Nieuw beleid vraagt een tweede persoon: je doet een voorstel, en een goedkeurder
        keurt het goed of wijst het af. Er gaat geen bericht naar de goedkeurder; laat het dus zelf weten.
      </Paragraph>
      {bevestiging}
      {gegevens.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {waaromNiet !== undefined && (
        <Mededeling soort="fout" rol="alert">
          {waaromNiet}
        </Mededeling>
      )}
      {gegevens.soort === 'binnen' && gegevens.beleid === null && (
        <Paragraph>
          Bijzondere bijstand staat bij deze gemeente nog niet aan, dus er is geen beleid. Dat regelt de leverancier.
        </Paragraph>
      )}
      {gegevens.soort === 'binnen' && gegevens.beleid !== null && <Overzicht {...gegevens.beleid} {...handel} />}
    </>
  );
}

type Beleidsprops = Beleidsoverzicht & Handelprops;

function Overzicht(props: Beleidsprops) {
  const { perioden, voorstel, bezig, voerUit, fout } = props;
  const id = useId();
  return (
    <>
      {perioden.length === 0 && (
        <Paragraph>Er is nog geen beleid vastgelegd. Zonder beleid kan niemand een berekening maken.</Paragraph>
      )}
      {perioden.map(({ vanaf, totEnMet, beleid }) => {
        const naam = `Beleid ${periodeInWoorden({ ingangsdag: vanaf, laatsteDag: totEnMet })}`;
        return (
          <Kaart key={vanaf} titel={naam}>
            {beleid === null ? (
              <Paragraph>In deze maanden is er geen beleid, en dan kan niemand een berekening maken.</Paragraph>
            ) : (
              <Beleidstabel naam={naam} beleid={beleid} />
            )}
          </Kaart>
        );
      })}
      <Kaart titel="Nieuw beleid">
        {voorstel && <Voorstelstand {...{ voorstel, bezig, voerUit }} plek={id} trekIn={trekBeleidsvoorstelIn} />}
        <Foutmelding plek={id} fout={fout} />
        {voorstel?.status !== 'open' && <Voorstellen {...props} plek={id} />}
      </Kaart>
      <Wijzigingen {...props} />
    </>
  );
}

const NIEUW = 'Nieuw beleid voorstellen';

/** Eerst een knop, dan het formulier. */
function Voorstellen(props: Beleidsprops & { plek: string }) {
  const { plek, bezig } = props;
  const [open, zetOpen] = useState(false);
  const focusNa = useFocusNa();
  const knop = `${plek}-voorstellen`;
  if (!open) {
    return (
      <Button id={knop} purpose="secondary" disabled={bezig} onClick={bezig ? undefined : () => zetOpen(true)}>
        {NIEUW}
      </Button>
    );
  }
  return (
    <Voorstelformulier
      {...props}
      onDicht={(gelukt) => {
        zetOpen(false);
        if (!gelukt) focusNa(knop);
      }}
    />
  );
}

/** Wat er getypt staat. */
interface Invoer {
  ingangsdag: string;
  laatsteDag: string;
  vrijgesteld: string;
  draagkracht: string;
  periode: string;
  drempel: 'landelijk' | 'eigen' | 'nee' | undefined;
  eigen: string;
  termijn: string;
  bron: string;
  waarom: string;
}
type Veldnaam = keyof Invoer;

const DREMPEL = [
  { waarde: 'landelijk', label: 'Ja, het landelijke bedrag' },
  { waarde: 'eigen', label: 'Ja, een eigen bedrag' },
  { waarde: 'nee', label: 'Nee' },
] as const;

/** Gevuld met wat er het laatst geldt. Een ingangsdag kiest de beheerder altijd zelf. */
function beginInvoer(perioden: Beleidsoverzicht['perioden']): Invoer {
  const laatste = perioden.at(-1);
  const b = laatste?.beleid;
  if (!laatste || !b) {
    const leeg = { ingangsdag: '', laatsteDag: '', vrijgesteld: '', draagkracht: '', periode: '' };
    return { ...leeg, drempel: undefined, eigen: '', termijn: '', bron: '', waarom: '' };
  }
  return {
    ingangsdag: '',
    laatsteDag: laatste.totEnMet,
    vrijgesteld: percentageAlsInvoer(b.vrijgesteldPercentage),
    draagkracht: percentageAlsInvoer(b.draagkrachtpercentage),
    periode: String(b.draagkrachtperiode),
    drempel: !b.drempelbedragToepassen ? 'nee' : b.eigenDrempelbedrag === null ? 'landelijk' : 'eigen',
    eigen: b.eigenDrempelbedrag === null ? '' : alsInvoer(b.eigenDrempelbedrag),
    termijn: b.aanvraagtermijn === null ? '' : String(b.aanvraagtermijn),
    bron: b.bronnen.length === 1 ? (b.bronnen[0] ?? '') : '',
    waarom: '',
  };
}

const percentageAlsInvoer = (honderdsten: number): string => (honderdsten / 100).toString().replace('.', ',');
/** "35", "35,5" of "35%", in honderdste procenten: dezelfde vorm als een bedrag in centen. */
const leesPercentage = (tekst: string): number | null => leesBedrag(tekst.replace(/%\s*$/, ''));
const leesMaanden = (tekst: string): number | null => (/^\s*\d{1,3}\s*$/.test(tekst) ? Number(tekst) : null);

const GEEN_PERCENTAGE = 'Vul een percentage in, bijvoorbeeld 35 of 37,5.';
const GEEN_MAANDEN = 'Vul een aantal maanden in.';

type Leesfouten = Partial<Record<Veldnaam, string>>;

/** Het beleid dat er staat, of per veld waarom het niet te lezen is. Of een waarde mag, zegt de API. */
function lees(invoer: Invoer): { wens: Beleidswens } | { fouten: Leesfouten } {
  const vrijgesteld = leesPercentage(invoer.vrijgesteld);
  const draagkracht = leesPercentage(invoer.draagkracht);
  const periode = leesMaanden(invoer.periode);
  const eigen = invoer.drempel === 'eigen' ? leesBedrag(invoer.eigen) : null;
  const termijn = leesMaanden(invoer.termijn);
  const fouten: Leesfouten = {
    ...(invoer.ingangsdag === '' && { ingangsdag: GEEN_DAG }),
    ...(invoer.laatsteDag === '' && { laatsteDag: GEEN_DAG }),
    ...(vrijgesteld === null && { vrijgesteld: GEEN_PERCENTAGE }),
    ...(draagkracht === null && { draagkracht: GEEN_PERCENTAGE }),
    ...(periode === null && { periode: GEEN_MAANDEN }),
    ...(invoer.drempel === undefined && { drempel: 'Kies of het drempelbedrag telt.' }),
    ...(invoer.drempel === 'eigen' && eigen === null && { eigen: GEEN_BEDRAG }),
    ...(termijn === null && invoer.termijn.trim() !== '' && { termijn: 'Vul een aantal maanden in, of niets.' }),
    ...(invoer.bron.trim() === '' && { bron: 'Vul een bron in.' }),
    ...(invoer.waarom.trim() === '' && { waarom: GEEN_REDEN }),
  };
  if (Object.keys(fouten).length > 0 || vrijgesteld === null || draagkracht === null || periode === null) {
    return { fouten };
  }
  return {
    wens: {
      vrijgesteldPercentage: vrijgesteld,
      draagkrachtpercentage: draagkracht,
      draagkrachtperiode: periode,
      drempelbedragToepassen: invoer.drempel !== 'nee',
      eigenDrempelbedrag: eigen,
      aanvraagtermijn: termijn,
      bron: invoer.bron.trim(),
      ingangsdag: invoer.ingangsdag,
      laatsteDag: invoer.laatsteDag,
    },
  };
}

/** Op volgorde van het scherm: de focus gaat naar het eerste veld dat niet klopt. */
const VELDEN: readonly Veldnaam[] = [
  'ingangsdag',
  'laatsteDag',
  'vrijgesteld',
  'draagkracht',
  'periode',
  'drempel',
  'eigen',
  'termijn',
  'bron',
  'waarom',
];
const VELD_BIJ: Record<string, Veldnaam> = {
  'dag in het verleden': 'ingangsdag',
  'periode ongeldig': 'ingangsdag',
  'bron ongeldig': 'bron',
  'eigen drempelbedrag te hoog': 'eigen',
  'reden ongeldig': 'waarom',
};

function Voorstelformulier({
  perioden,
  landelijkDrempelbedrag,
  versie,
  plek,
  onDicht,
  bezig,
  fout,
  voerUit,
  kijkNa,
}: Beleidsprops & {
  plek: string;
  /** `gelukt`: het voorstel staat er; anders is er geannuleerd. */
  onDicht: (gelukt: boolean) => void;
}) {
  const id = useId();
  const focusNa = useFocusNa();
  const [invoer, zetInvoer] = useState(() => beginInvoer(perioden));
  const [fouten, zetFouten] = useState<Leesfouten>({});
  /** Wat er is nagekeken. Verandert de invoer daarna, of het beleid, dan gaat de vraag dicht. */
  const [nagekeken, zetNagekeken] = useState<{
    invoer: Invoer;
    versie: number;
    wens: Beleidswens;
    gevolgen: Beleidsgevolgen;
  }>();
  const vraag = nagekeken?.invoer === invoer && nagekeken.versie === versie ? nagekeken : undefined;
  const veld = (naam: Veldnaam) => `${id}-${naam}`;
  const waar = {
    plek,
    vormfout: 'Controleer wat je hebt ingevuld.',
    veldBij: (reden: string) => {
      const naam = VELD_BIJ[reden];
      return naam && veld(naam);
    },
  };
  /** Wat elk veld nodig heeft. Tijdens het nakijken en versturen neemt het niets aan. */
  const koppel = (naam: Exclude<Veldnaam, 'drempel'>) => ({
    id: veld(naam),
    fout: fouten[naam] ?? foutBijVeld(fout, veld(naam)),
    waarde: invoer[naam],
    onWijzig: (waarde: string) => {
      if (!bezig) zetInvoer({ ...invoer, [naam]: waarde });
    },
  });

  async function nakijken(e: FormEvent) {
    e.preventDefault();
    if (bezig) return;
    zetNagekeken(undefined);
    const gelezen = lees(invoer);
    zetFouten('fouten' in gelezen ? gelezen.fouten : {});
    if ('fouten' in gelezen) {
      const eerste = VELDEN.find((naam) => gelezen.fouten[naam] !== undefined);
      if (eerste) focusNa(veld(eerste));
      return;
    }
    const { wens } = gelezen;
    const antwoord = await kijkNa(() => kijkBeleidNa(wens), waar);
    if (antwoord) zetNagekeken({ invoer, versie, wens, gevolgen: antwoord.gevolgen });
  }

  async function doeVoorstel(wens: Beleidswens) {
    const gelukt = await voerUit(
      () => stelBeleidVoor(wens, invoer.waarom, versie),
      `Voorgesteld: nieuw beleid ${periodeInWoorden(wens)}. Er verandert pas iets als een goedkeurder het goedkeurt.`,
      waar,
    );
    zetNagekeken(undefined);
    if (gelukt) onDicht(true);
  }

  return (
    <>
      <form aria-label={NIEUW} onSubmit={(e) => void nakijken(e)} noValidate>
        <Paragraph>
          Alles hieronder geldt samen, als één geheel. Er staat al in wat er het laatst geldt; pas aan wat er verandert.
        </Paragraph>
        <Datumveld
          {...koppel('ingangsdag')}
          label="Gaat in op"
          uitleg="De eerste dag van een maand, niet in het verleden. Is het voorstel dan nog niet goedgekeurd, dan vervalt het."
        />
        <Datumveld
          {...koppel('laatsteDag')}
          label="Geldt tot en met"
          uitleg="De laatste dag van een maand, hoogstens vijf jaar na de ingangsdag."
        />
        <Getalveld
          {...koppel('vrijgesteld')}
          label="Vrijgesteld inkomen"
          uitleg="In procenten van de norm. Bij 110 telt inkomen tot 110% van de norm niet mee."
        />
        <Getalveld
          {...koppel('draagkracht')}
          label="Draagkracht"
          uitleg="In procenten van het inkomen boven de vrijstelling: zoveel daarvan telt mee."
        />
        <Getalveld {...koppel('periode')} label="Draagkrachtperiode" uitleg="In maanden." />
        <div id={veld('drempel')} tabIndex={-1}>
          <Keuzegroep
            id={`${veld('drempel')}-keuze`}
            legenda="Telt het drempelbedrag?"
            uitleg={
              landelijkDrempelbedrag === null
                ? 'Er is deze maand geen landelijk drempelbedrag vastgelegd.'
                : `Het landelijke bedrag is deze maand ${toonBedrag(landelijkDrempelbedrag)}. Een eigen bedrag is niet hoger.`
            }
            uitgeschakeld={bezig}
            fout={fouten.drempel}
            opties={DREMPEL}
            gekozen={invoer.drempel}
            onKies={(drempel) => zetInvoer({ ...invoer, drempel })}
          />
        </div>
        {invoer.drempel === 'eigen' && <Bedragveld {...koppel('eigen')} label="Eigen drempelbedrag" />}
        <Getalveld
          {...koppel('termijn')}
          label="Aanvraagtermijn"
          uitleg="Tot hoeveel maanden na het ontstaan van de kosten een aanvraag op tijd is. Laat leeg als er geen termijn is."
        />
        <Getalveld
          {...koppel('bron')}
          label="Bron"
          uitleg="Waar dit beleid staat, zoals de naam en de datum van de beleidsregels."
        />
        <Redenveld
          {...koppel('waarom')}
          label="Waarom"
          uitleg="De goedkeurder leest dit, en het blijft bewaard. Noem geen inwoners."
        />
        {!vraag && (
          <>
            <Button type="submit" purpose="primary" disabled={bezig}>
              Voorstel nakijken
            </Button>{' '}
            <Button purpose="secondary" disabled={bezig} onClick={bezig ? undefined : () => onDicht(false)}>
              Annuleren
            </Button>
          </>
        )}
      </form>
      {vraag && (
        <>
          <Beleidsvergelijking naam="Oud en nieuw beleid" wens={vraag.wens} nu={vraag.gevolgen.nu} />
          <Bevestiging
            kop={`Nieuw beleid ${periodeInWoorden(vraag.wens)} voorstellen?`}
            niveau={3}
            ja="Ja, voorstellen"
            bezig={bezig}
            onJa={() => void doeVoorstel(vraag.wens)}
            onAnnuleren={() => {
              zetNagekeken(undefined);
              focusNa(veld('waarom'));
            }}
          >
            {beleidszinnen(vraag.wens, vraag.gevolgen).join(' ')}
            <br />
            Er verandert pas iets als een goedkeurder dit goedkeurt. Is dat gebeurd, dan kun je het niet meer intrekken:
            wijzigen kan dan alleen met een nieuw voorstel.
          </Bevestiging>
        </>
      )}
    </>
  );
}

function Wijzigingen({ wijzigingen, meer }: Beleidsoverzicht) {
  return (
    <Kaart titel="Laatste wijzigingen">
      {wijzigingen.length === 0 ? (
        <Paragraph>Er is nog niets vastgelegd.</Paragraph>
      ) : (
        <Tabel
          variant="overzicht"
          bijschrift="Laatste wijzigingen"
          bijschriftVerborgen
          kolommen={[
            { kop: 'Gaat in op', smal: 'vrij' },
            { kop: 'Geldt tot en met' },
            { kop: 'Bron' },
            { kop: 'Vastgelegd' },
            { kop: 'Door' },
          ]}
          rijen={wijzigingen.map((w, i) => ({
            // De lijst is een momentopname en verandert als geheel: de plek is de sleutel.
            sleutel: String(i),
            cellen: [datum(w.ingangsdag), datum(w.laatsteDag), w.bron, tijdstip(w.tijdstip), <Wie key="door" {...w} />],
          }))}
        />
      )}
      {meer && <Paragraph>Dit zijn de laatste {wijzigingen.length} wijzigingen. Oudere staan hier niet.</Paragraph>}
    </Kaart>
  );
}
