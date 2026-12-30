import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { leesBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useState } from 'react';
import { type Raadsbesluit, TOEVOEGINGSOORTEN } from './bff/bijstandsbeoordeling';
import {
  type Bijstandsvervolg,
  INTREKKINGSREDENEN,
  legVervolgfeitVast,
  MAX_STUK,
  type NakomendStuk,
  type NieuwVervolg,
  TERUGBETALERS,
  type Vervolgfeit,
} from './bff/bijstandsvervolg';
import { useBijstandshandeling } from './Bijstandhandeling';
import { ontvangst, Stuklink } from './BijstandNakomendeStukken';
import { useFocusNa } from './focus-na';
import { Bedragveld, Datumveld, GEEN_BEDRAG, GEEN_DAG } from './Invoervelden';
import { hoofdletter, Knoppen } from './Jeugdhandeling';
import { vervolgfeitInWoorden } from './opmaak-bijstand';
import { Veldenrij } from './Schrijfscherm';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';

// Vastleggen wat de gemeente na het besluit hoort (R-070 van inkomen; V-I8, V-I18, V-I26). Een verbetering wijst het gegeven aan dat niet klopte; het oude
// blijft staan. Komt het uit een nieuw stuk, dan is dat stuk daarmee beoordeeld (V-I34). De regels toetst de API. Niets over de rechtszaak.

interface Vervolgprops {
  vervolg: Bijstandsvervolg;
  onVastgelegd: (vervolg: Bijstandsvervolg, bericht: string) => void;
}

/** Een open formulier: het stuk waar het gegeven in staat, of null, en de knop waar het begon. */
export interface Vastleggen {
  stuk: string | null;
  knop: string;
}

const KNOP = 'vervolgfeit-vastleggen';
export const VASTLEGFORMULIER = 'vervolgfeit-formulier';

export function BijstandVervolgfeit({
  vervolg,
  open,
  onOpen,
  onVastgelegd,
}: Vervolgprops & { open: Vastleggen | null; onOpen: (open: Vastleggen | null) => void }) {
  const focusNa = useFocusNa();
  if (open === null) {
    return (
      <Button
        id={KNOP}
        purpose="secondary"
        onClick={() => {
          onOpen({ stuk: null, knop: KNOP });
          focusNa(VASTLEGFORMULIER);
        }}
      >
        Iets vastleggen
      </Button>
    );
  }
  return (
    <Formulier
      key={open.stuk ?? ''}
      vervolg={vervolg}
      stuk={vervolg.stukken.find((s) => s.id === open.stuk)}
      onVastgelegd={onVastgelegd}
      onAnnuleren={() => {
        onOpen(null);
        focusNa(open.knop);
      }}
    />
  );
}

/** Wat er meestal in zo'n stuk staat; de consulent kan iets anders kiezen. */
const VOORSTEL: Partial<Readonly<Record<NakomendStuk['soort'], NieuwVervolg['soort']>>> = {
  'besluit van de Raad': 'besluit van de Raad',
  'bewijs van teruggave': 'teruggave',
};

const WAT = [
  { waarde: 'besluit van de Raad', label: 'De Raad nam een nieuw besluit' },
  { waarde: 'teruggave', label: 'De inwoner kreeg geld terug' },
  { waarde: 'toevoeging ingetrokken', label: 'De toevoeging is ingetrokken' },
] as const satisfies readonly { waarde: NieuwVervolg['soort']; label: string }[];
/** Een besluit van de Raad staat als eigen bijdrage bij de gegevens. */
const FEITSOORT: Readonly<Record<NieuwVervolg['soort'], Vervolgfeit['soort']>> = {
  'besluit van de Raad': 'eigen bijdrage',
  teruggave: 'teruggave',
  'toevoeging ingetrokken': 'toevoeging ingetrokken',
};
const DATUMLABEL: Readonly<Record<NieuwVervolg['soort'], string>> = {
  'besluit van de Raad': 'Datum van het besluit',
  teruggave: 'Dag waarop de inwoner het geld kreeg',
  'toevoeging ingetrokken': 'Ingetrokken vanaf',
};
const VELDEN = [
  'wat',
  'vervangt',
  'bedrag',
  'soort',
  'verlaging',
  'betaaldDoor',
  'intrekking',
  'datum',
  'stuk',
  'kenmerk',
  'bekendOp',
] as const;
type Fouten = Partial<Record<(typeof VELDEN)[number], string>>;
const JA_NEE = [
  { waarde: 'ja', label: 'Ja' },
  { waarde: 'nee', label: 'Nee' },
] as const;
const NIEUW = 'nieuw';

const alsOpties = <W extends string>(waarden: readonly W[]) =>
  waarden.map((waarde) => ({ waarde, label: hoofdletter(waarde) }));

function Formulier({
  vervolg,
  stuk: uitStuk,
  onVastgelegd,
  onAnnuleren,
}: Vervolgprops & { stuk: NakomendStuk | undefined; onAnnuleren: () => void }) {
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(VELDEN);
  const [wat, zetWat] = useState(uitStuk && VOORSTEL[uitStuk.soort]);
  const [vervangt, zetVervangt] = useState<string>();
  const [bedrag, zetBedrag] = useState('');
  const [soort, zetSoort] = useState<Raadsbesluit['soort']>();
  const [verlaging, zetVerlaging] = useState<'ja' | 'nee'>();
  const [betaaldDoor, zetBetaaldDoor] = useState<(typeof TERUGBETALERS)[number]>();
  const [intrekking, zetIntrekking] = useState<(typeof INTREKKINGSREDENEN)[number]>();
  const [dag, zetDag] = useState('');
  const [stuk, zetStuk] = useState('');
  const [kenmerk, zetKenmerk] = useState('');
  const [bekendOp, zetBekendOp] = useState('');
  useWaarschuwBijVertrek([bedrag, dag, stuk, kenmerk, bekendOp].some((t) => t !== ''));

  const teVerbeteren = vervolg.feiten.filter((f) => wat && f.soort === FEITSOORT[wat] && !f.gecorrigeerd);
  const verbetering = teVerbeteren.length > 0 && vervangt !== undefined && vervangt !== NIEUW;
  const centen = leesBedrag(bedrag);

  /** Wat het scherm zelf ziet ontbreken, en anders wat er naar de API gaat. */
  function lees(): { fouten: Fouten } | { nieuw: NieuwVervolg } {
    const fouten: Fouten = {
      ...(wat === undefined && { wat: 'Kies wat er veranderde.' }),
      ...(teVerbeteren.length > 0 && vervangt === undefined && { vervangt: 'Kies of dit nieuw is.' }),
      ...(dag === '' && { datum: GEEN_DAG }),
      ...(bekendOp === '' && { bekendOp: GEEN_DAG }),
      ...((wat === 'besluit van de Raad' || wat === 'teruggave') && centen === null && { bedrag: GEEN_BEDRAG }),
      ...(wat === 'besluit van de Raad' && {
        ...(soort === undefined && { soort: 'Kies de soort toevoeging.' }),
        ...(verlaging === undefined && { verlaging: 'Kies of de verlaging in het besluit staat.' }),
        ...(kenmerk.trim() === '' && { kenmerk: 'Vul het kenmerk in.' }),
      }),
      ...(wat === 'teruggave' && {
        ...(betaaldDoor === undefined && { betaaldDoor: 'Kies wie het geld terugbetaalde.' }),
        ...(stuk.trim() === '' && { stuk: 'Schrijf uit welk stuk de teruggave blijkt.' }),
      }),
      ...(wat === 'toevoeging ingetrokken' && intrekking === undefined && { intrekking: 'Kies waarom.' }),
    };
    if (Object.keys(fouten).length > 0) return { fouten };
    if (wat === 'besluit van de Raad' && centen !== null && soort) {
      const besluit = { datum: dag, kenmerk: kenmerk.trim(), soort, verlaging: verlaging === 'ja' };
      return { nieuw: { soort: wat, eigenBijdrage: centen, besluit } };
    }
    if (wat === 'teruggave' && centen !== null && betaaldDoor) {
      return { nieuw: { soort: wat, bedrag: centen, betaaldDoor, stuk: stuk.trim(), geldtVanaf: dag } };
    }
    if (wat === 'toevoeging ingetrokken' && intrekking) {
      return { nieuw: { soort: wat, reden: intrekking, geldtVanaf: dag } };
    }
    return { fouten: { wat: 'Kies wat er veranderde.' } };
  }

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const gelezen = lees();
    const klaar = await doe(
      () => {
        if (!('nieuw' in gelezen)) throw new Error('Vastleggen zonder gegeven');
        const { nieuw } = gelezen;
        return legVervolgfeitVast(vervolg, {
          bekendOp,
          vervangt: verbetering ? Number(vervangt) : null,
          nieuw,
          ...(uitStuk && { uitStuk: uitStuk.id }),
        });
      },
      'Dit is niet vastgelegd',
      'fouten' in gelezen ? gelezen.fouten : {},
    );
    if (!klaar) return;
    onVastgelegd(
      klaar,
      klaar.taken.length === 0 ? 'Vastgelegd.' : 'Vastgelegd. Kijk bij "Eerst nodig" wat er te doen is.',
    );
  }

  return (
    <form
      id={VASTLEGFORMULIER}
      tabIndex={-1}
      ref={formulier}
      noValidate
      onSubmit={(e) => void verstuur(e)}
      aria-label="Vastleggen wat er veranderde"
      className="bijstand__rekenen"
    >
      {uitStuk && (
        <Paragraph>
          Uit dit stuk: <Stuklink aanvraag={vervolg.aanvraag} stuk={uitStuk} />, {ontvangst(uitStuk)}. Met het
          vastleggen is het stuk beoordeeld.
        </Paragraph>
      )}
      {melding}
      <div data-veld="wat">
        <Keuzegroep
          id="vervolg-wat"
          legenda="Wat veranderde er?"
          uitleg="Schrijf niets over de rechtszaak zelf."
          opties={WAT}
          gekozen={wat}
          fout={foutBij('wat')}
          onKies={tenzijBezig((gekozen) => {
            zetWat(gekozen);
            zetVervangt(undefined);
          })}
        />
      </div>
      {wat && (
        <>
          {teVerbeteren.length > 0 && (
            <div data-veld="vervangt">
              <Keuzegroep
                id="vervolg-vervangt"
                legenda="Is dit nieuw, of verbeter je iets?"
                opties={[
                  { waarde: NIEUW, label: 'Dit is nieuw' },
                  ...teVerbeteren.map((f) => ({
                    waarde: String(f.volgnummer),
                    label: `Verbetering van: ${vervolgfeitInWoorden(f)}`,
                  })),
                ]}
                gekozen={vervangt}
                fout={foutBij('vervangt')}
                onKies={tenzijBezig(zetVervangt)}
              />
            </div>
          )}
          {wat !== 'toevoeging ingetrokken' && (
            <div data-veld="bedrag">
              <Bedragveld
                id="vervolg-bedrag"
                label={wat === 'teruggave' ? 'Bedrag dat de inwoner terugkreeg' : 'Nieuwe eigen bijdrage'}
                {...(wat === 'teruggave' &&
                  verbetering && { uitleg: 'In euro’s. Kreeg de inwoner dit geld toch niet, vul dan 0 in.' })}
                fout={foutBij('bedrag')}
                waarde={bedrag}
                onWijzig={tenzijBezig(zetBedrag)}
              />
            </div>
          )}
          {wat === 'besluit van de Raad' && (
            <Veldenrij keuzes>
              <div data-veld="soort">
                <Keuzegroep
                  id="vervolg-soort"
                  legenda="Soort toevoeging"
                  opties={alsOpties(TOEVOEGINGSOORTEN)}
                  gekozen={soort}
                  fout={foutBij('soort')}
                  onKies={tenzijBezig(zetSoort)}
                />
              </div>
              <div data-veld="verlaging">
                <Keuzegroep
                  id="vervolg-verlaging"
                  legenda="Staat in het besluit dat de verlaging is toegepast?"
                  opties={JA_NEE}
                  gekozen={verlaging}
                  fout={foutBij('verlaging')}
                  onKies={tenzijBezig(zetVerlaging)}
                />
              </div>
            </Veldenrij>
          )}
          {wat === 'teruggave' && (
            <div data-veld="betaaldDoor">
              <Keuzegroep
                id="vervolg-betaald-door"
                legenda="Wie betaalde het terug?"
                opties={TERUGBETALERS.map((t) => ({ waarde: t, label: `De ${t}` }))}
                gekozen={betaaldDoor}
                fout={foutBij('betaaldDoor')}
                onKies={tenzijBezig(zetBetaaldDoor)}
              />
            </div>
          )}
          {wat === 'toevoeging ingetrokken' && (
            <div data-veld="intrekking">
              <Keuzegroep
                id="vervolg-intrekking"
                legenda="Waarom is de toevoeging ingetrokken?"
                opties={alsOpties(INTREKKINGSREDENEN)}
                gekozen={intrekking}
                fout={foutBij('intrekking')}
                onKies={tenzijBezig(zetIntrekking)}
              />
            </div>
          )}
          <div data-veld="datum">
            <Datumveld
              id="vervolg-datum"
              label={DATUMLABEL[wat]}
              fout={foutBij('datum')}
              waarde={dag}
              onWijzig={tenzijBezig(zetDag)}
            />
          </div>
          {wat === 'teruggave' && (
            <Tekstveld
              veld="stuk"
              label="Uit welk stuk blijkt dit?"
              uitleg={`Bijvoorbeeld een brief van de Raad, met de datum. Hoogstens ${MAX_STUK} tekens.`}
              fout={foutBij('stuk')}
              waarde={stuk}
              onWijzig={tenzijBezig(zetStuk)}
            />
          )}
          {wat === 'besluit van de Raad' && (
            <Tekstveld
              veld="kenmerk"
              label="Kenmerk van de Raad"
              fout={foutBij('kenmerk')}
              waarde={kenmerk}
              onWijzig={tenzijBezig(zetKenmerk)}
            />
          )}
          <div data-veld="bekendOp">
            <Datumveld
              id="vervolg-bekend"
              label="Dag waarop de gemeente dit hoorde"
              fout={foutBij('bekendOp')}
              waarde={bekendOp}
              onWijzig={tenzijBezig(zetBekendOp)}
            />
          </div>
        </>
      )}
      <Knoppen bezig={bezig} ja="Vastleggen" onAnnuleren={onAnnuleren} />
    </form>
  );
}

const Tekstveld = ({
  veld,
  label,
  uitleg,
  fout,
  waarde,
  onWijzig,
}: {
  veld: 'stuk' | 'kenmerk';
  label: string;
  uitleg?: string;
  fout: string | undefined;
  waarde: string;
  onWijzig: (waarde: string) => void;
}) => (
  <div data-veld={veld}>
    <Veld id={`vervolg-${veld}`} label={label} uitleg={uitleg} fout={fout}>
      {(koppeling) => (
        <input
          {...koppeling}
          type="text"
          autoComplete="off"
          value={waarde}
          onChange={(e) => onWijzig(e.target.value)}
        />
      )}
    </Veld>
  </div>
);
