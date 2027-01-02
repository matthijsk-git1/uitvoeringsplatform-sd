import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { leesBedrag, toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { type FormEvent, useState } from 'react';
import { type Bijstandsfeit, legFeitVast, type NieuwFeit } from './bff/bijstandsbeoordeling';
import { LEEFVORMEN } from './bff/inkomen';
import type { Blokprops } from './BijstandbeoordelingScherm';
import { useBijstandshandeling } from './Bijstandhandeling';
import { useFocusNa } from './focus-na';
import { Bedragveld, Datumveld, GEEN_BEDRAG, GEEN_DAG } from './Invoervelden';
import { hoofdletter, Knoppen } from './Jeugdhandeling';
import { datum, maand, plusMaanden } from './opmaak';
import { isVastgesteld, LEEFVORMTEKST } from './opmaak-bijstand';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import { telt } from './gebruik';

// Het inkomen, het vermogen en de leefvorm waar de beoordeling op rust (R-065 van inkomen). Ze tellen zoals ze waren op de dag van aanvraag. De consulent
// verbetert een gegeven; wat er stond, blijft bewaard en leesbaar. De eigen bijdrage komt alleen uit het besluit van de Raad.

type Inkomstenfeit = Exclude<Bijstandsfeit, { soort: 'eigen bijdrage' }>;
type Soort = Inkomstenfeit['soort'];

const isInkomstenfeit = (feit: Bijstandsfeit): feit is Inkomstenfeit => feit.soort !== 'eigen bijdrage';

/** De laatste maand waar het inkomen over gaat; bij een gemiddelde de derde. */
const laatsteMaand = (feit: Extract<Inkomstenfeit, { soort: 'inkomen' }>): string =>
  feit.overDrieMaanden ? plusMaanden(feit.geldtVanaf, 2) : feit.geldtVanaf;

const drieMaanden = (laatste: string): string => `${maand(plusMaanden(laatste, -2))} tot en met ${maand(laatste)}`;

function feitInWoorden(feit: Inkomstenfeit): string {
  switch (feit.soort) {
    case 'inkomen':
      return feit.overDrieMaanden
        ? `${toonBedrag(feit.bedrag)}, gemiddeld over ${drieMaanden(laatsteMaand(feit))}`
        : `${toonBedrag(feit.bedrag)} in ${maand(feit.geldtVanaf)}`;
    case 'vermogen':
      return feit.bedrag === null ? `niet meer dan ${toonBedrag(feit.getoondeGrens)}` : toonBedrag(feit.bedrag);
    case 'leefvorm':
      return LEEFVORMTEKST[feit.leefvorm];
  }
}

const NAAM: Readonly<Record<Soort, string>> = {
  inkomen: 'Inkomen per maand',
  vermogen: 'Vermogen',
  leefvorm: 'Met wie de inwoner woont',
};

/** Wat het formulier vastlegt: een verbetering van `oud`, of wat een aanvraag op papier niet zei (R-097). */
interface VastTeLeggen {
  readonly soort: Soort;
  readonly geldtVanaf: string;
  /** Bij het inkomen: de laatste maand waar het over gaat. */
  readonly laatsteMaand: string;
  readonly oud: Inkomstenfeit | undefined;
}

const teVerbeteren = (oud: Inkomstenfeit): VastTeLeggen => ({
  soort: oud.soort,
  geldtVanaf: oud.geldtVanaf,
  laatsteMaand: oud.soort === 'inkomen' ? laatsteMaand(oud) : oud.geldtVanaf,
  oud,
});

const naamVanDeHandeling = ({ soort, oud }: VastTeLeggen): string =>
  `${hoofdletter(soort)} ${oud === undefined ? 'vastleggen' : 'verbeteren'}`;

const knopId = (soort: Soort) => `feit-${soort}`;
const FORMULIER = 'feit-formulier';

export function BijstandFeiten(props: Blokprops) {
  const [open, zetOpen] = useState<VastTeLeggen>();
  const focusNa = useFocusNa();
  const feiten = props.beoordeling.feiten.filter(isInkomstenfeit);
  const eerder = feiten.filter((f) => !f.telt);
  const { nogOnbekend, vermogensgrens } = props.beoordeling;
  const vastTeLeggen: VastTeLeggen[] = [
    ...feiten.filter((f) => f.telt).map(teVerbeteren),
    ...nogOnbekend.map((n) => ({ ...n, laatsteMaand: n.geldtVanaf, oud: undefined })),
  ].filter((f) => f.soort !== 'vermogen' || vermogensgrens !== null);
  return (
    <Kaart variant="overzicht" titel="Gegevens van de inwoner">
      <p className="uitvoeringsplatform-uitleg">Zoals het was op de dag van aanvraag.</p>
      <dl className="uitvoeringsplatform-gegevens">
        {feiten
          .filter((f) => f.telt)
          .map((feit) => [
            <dt key={`${feit.soort}-naam`}>{NAAM[feit.soort]}</dt>,
            <dd key={feit.soort}>
              {feitInWoorden(feit)}
              <br />
              <span className="uitvoeringsplatform-uitleg">{herkomst(feit)}</span>
            </dd>,
          ])}
        {nogOnbekend.map(({ soort }) => [
          <dt key={`${soort}-naam`}>{NAAM[soort]}</dt>,
          <dd key={soort}>
            nog niet bekend
            <br />
            <span className="uitvoeringsplatform-uitleg">Het staat niet in de aanvraag. Vraag de inwoner erom.</span>
          </dd>,
        ])}
      </dl>
      {open ? (
        <Formulier
          key={open.soort}
          {...props}
          wat={open}
          onVastgelegd={(beoordeling, bericht) => {
            zetOpen(undefined);
            props.onVastgelegd(beoordeling, bericht);
          }}
          onAnnuleren={() => {
            zetOpen(undefined);
            focusNa(knopId(open.soort));
          }}
        />
      ) : isVastgesteld(props.beoordeling.zaakkop) ? null : (
        <div className="uitvoeringsplatform-verslag__knoppen">
          {vastTeLeggen.map((wat) => (
            <Button
              key={wat.soort}
              id={knopId(wat.soort)}
              purpose="secondary"
              onClick={() => {
                zetOpen(wat);
                focusNa(FORMULIER);
              }}
            >
              {naamVanDeHandeling(wat)}
            </Button>
          ))}
        </div>
      )}
      {eerder.length > 0 && (
        <details>
          <summary>Wat er eerder stond</summary>
          <ul>
            {eerder.map((feit) => (
              <li key={feit.volgnummer}>
                {NAAM[feit.soort]}: {feitInWoorden(feit)}. {herkomst(feit)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Kaart>
  );
}

const herkomst = (feit: Bijstandsfeit): string =>
  feit.herkomst === 'inwoner'
    ? 'Opgegeven door de inwoner.'
    : feit.herkomst === 'op papier'
      ? 'Overgenomen uit de aanvraag op papier.'
      : `Vastgelegd door een medewerker, bekend sinds ${datum(feit.bekendOp)}.`;

const VELDEN = ['vervangt', 'leefvorm', 'keuze', 'bedrag', 'bekendOp'] as const;

function Formulier({
  beoordeling,
  wat,
  onVastgelegd,
  onAnnuleren,
}: Blokprops & { wat: VastTeLeggen; onAnnuleren: () => void }) {
  const { aanvraag, feiten, vermogensgrens } = beoordeling;
  const { soort, oud } = wat;
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(VELDEN);
  const [bedrag, zetBedrag] = useState('');
  const [keuze, zetKeuze] = useState<string>();
  const [leefvorm, zetLeefvorm] = useState<(typeof LEEFVORMEN)[number]>();
  const [bekendOp, zetBekendOp] = useState('');
  useWaarschuwBijVertrek(bedrag !== '' || bekendOp !== '' || keuze !== undefined || leefvorm !== undefined);

  const centen = leesBedrag(bedrag);
  const metBedrag = soort === 'inkomen' || (soort === 'vermogen' && keuze === 'boven');
  const opties =
    soort === 'inkomen'
      ? [
          { waarde: 'een maand', label: `Het inkomen in ${maand(wat.laatsteMaand)}` },
          { waarde: 'drie maanden', label: `Het gemiddelde van ${drieMaanden(wat.laatsteMaand)}` },
        ]
      : [
          { waarde: 'niet boven', label: `Niet meer dan ${toonBedrag(vermogensgrens ?? 0)}` },
          { waarde: 'boven', label: `Meer dan ${toonBedrag(vermogensgrens ?? 0)}` },
        ];

  function nieuw(): Pick<NieuwFeit, 'geldtVanaf' | 'waarde'> {
    if (soort === 'leefvorm') {
      if (leefvorm === undefined) throw new Error('Vastleggen zonder keuze');
      return { geldtVanaf: wat.geldtVanaf, waarde: { soort, leefvorm } };
    }
    if (soort === 'vermogen') {
      const waarde = {
        soort,
        getoondeGrens: vermogensgrens ?? 0,
        bedrag: metBedrag ? centen : null,
      };
      return { geldtVanaf: wat.geldtVanaf, waarde };
    }
    const laatste = wat.laatsteMaand;
    return keuze === 'drie maanden'
      ? {
          geldtVanaf: plusMaanden(laatste, -2),
          waarde: { soort: 'inkomen', bedrag: centen ?? 0, overDrieMaanden: true },
        }
      : { geldtVanaf: laatste, waarde: { soort: 'inkomen', bedrag: centen ?? 0 } };
  }

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const klaar = await doe(
      () =>
        legFeitVast(aanvraag, {
          gezien: Math.max(0, ...feiten.map((f) => f.volgnummer)),
          bekendOp,
          vervangt: oud?.volgnummer ?? null,
          ...nieuw(),
        }),
      `${NAAM[soort]} is niet vastgelegd`,
      {
        ...(soort === 'leefvorm' && leefvorm === undefined && { leefvorm: 'Kies met wie de inwoner woont.' }),
        ...(soort !== 'leefvorm' && keuze === undefined && { keuze: 'Maak een keuze.' }),
        ...(metBedrag && centen === null && { bedrag: GEEN_BEDRAG }),
        ...(bekendOp === '' && { bekendOp: GEEN_DAG }),
      },
    );
    if (klaar)
      onVastgelegd(klaar, `${NAAM[soort]} is vastgelegd.${oud === undefined ? '' : ' Wat er stond, blijft bewaard.'}`);
  }

  return (
    <form
      {...telt('bijstandsfeit')}
      id={FORMULIER}
      tabIndex={-1}
      ref={formulier}
      noValidate
      onSubmit={(e) => void verstuur(e)}
      aria-label={naamVanDeHandeling(wat)}
    >
      {oud !== undefined && <Paragraph>Nu staat er: {feitInWoorden(oud)}.</Paragraph>}
      {melding}
      {soort === 'leefvorm' ? (
        <div data-veld="leefvorm">
          <Keuzegroep
            id="feit-leefvorm-keuze"
            legenda="Met wie woonde de inwoner op de dag van aanvraag?"
            opties={LEEFVORMEN.map((l) => ({ waarde: l, label: hoofdletter(LEEFVORMTEKST[l]) }))}
            gekozen={leefvorm}
            fout={foutBij('leefvorm')}
            onKies={tenzijBezig(zetLeefvorm)}
          />
        </div>
      ) : (
        <div data-veld="keuze">
          <Keuzegroep
            id="feit-keuze"
            legenda={soort === 'inkomen' ? 'Welk inkomen telt?' : 'Hoeveel vermogen was er?'}
            uitleg={
              soort === 'inkomen'
                ? 'Wisselt het inkomen sterk, neem dan het gemiddelde van drie maanden.'
                : 'Vraag het bedrag alleen als het boven de grens ligt.'
            }
            opties={opties}
            gekozen={keuze}
            fout={foutBij('keuze')}
            onKies={tenzijBezig(zetKeuze)}
          />
        </div>
      )}
      {metBedrag && (
        <div data-veld="bedrag">
          <Bedragveld
            id="feit-bedrag"
            label={soort === 'inkomen' ? 'Netto inkomen per maand, met vakantietoeslag' : 'Vermogen'}
            fout={foutBij('bedrag')}
            waarde={bedrag}
            onWijzig={tenzijBezig(zetBedrag)}
          />
        </div>
      )}
      <div data-veld="bekendOp">
        <Datumveld
          id="feit-bekend"
          label="Dag waarop de gemeente dit te weten kwam"
          fout={foutBij('bekendOp')}
          waarde={bekendOp}
          onWijzig={tenzijBezig(zetBekendOp)}
        />
      </div>
      {foutBij('vervangt') && <Paragraph>{foutBij('vervangt')}</Paragraph>}
      <Knoppen bezig={bezig} ja="Vastleggen" onAnnuleren={onAnnuleren} />
    </form>
  );
}
