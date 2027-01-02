import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { leesBedrag, toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useRef, useState } from 'react';
import { LEEFVORMEN } from './bff/inkomen';
import {
  type Aangenomen,
  haalPapierformulier,
  neemPapierenAanvraagAan,
  type Papierformulier,
  type Papierweg,
  PAPIERWEGEN,
} from './bff/papierenaanvraag';
import { bijstandsfout } from './bijstandeisen';
import { useBijstandshandeling } from './Bijstandhandeling';
import { foutInBestand } from './documentweergave';
import { useFocusNa } from './focus-na';
import { telt } from './gebruik';
import { Bedragveld, Datumveld, GEEN_BEDRAG, GEEN_DAG } from './Invoervelden';
import { hoofdletter, Knoppen } from './Jeugdhandeling';
import { maand } from './opmaak';
import { LEEFVORMTEKST } from './opmaak-bijstand';
import { Aanvragergegevens, type Gekozen, PapierenAanvragerZoeken } from './PapierenAanvragerZoeken';
import { Schermkop } from './Schermkop';
import { useInzending } from './useInzending';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import './zaak.css';
import './bijstand.css';

// Een aanvraag voor bijzondere bijstand op papier aannemen (R-097 van inkomen), voor een inkomensconsulent of inkomensteamleider. Eerst de aanvrager opzoeken
// en vergelijken, dan overnemen wat de brief zegt. Verplicht zijn de scan, hoe de brief binnenkwam en de dag. Bij elk ander gegeven kan de medewerker zeggen dat
// het er niet in staat; het scherm kiest dat nooit zelf. Niets ervan staat in de opslag van de browser of in een adres.

const STATUS_ID = 'papier-bericht';
const FORMULIER = 'papier-formulier';

export function PapierenAanvraagScherm() {
  const [gekozen, zetGekozen] = useState<Gekozen>();
  const [aangenomen, zetAangenomen] = useState<Aangenomen>();
  const focusNa = useFocusNa();
  return (
    <div className="zaak bijstand">
      <Schermkop titel="Aanvraag op papier aannemen" />
      <Paragraph>
        Voor een aanvraag voor bijzondere bijstand die per post kwam of aan de balie is afgegeven. De dag van ontvangst
        telt: daarmee begint de termijn om te beslissen.
      </Paragraph>
      <div role="status" id={STATUS_ID} tabIndex={-1}>
        {aangenomen && (
          <Mededeling soort="info">
            De aanvraag is aangenomen met zaaknummer {aangenomen.zaaknummer}. De teamleider wijst haar toe aan een
            consulent.
          </Mededeling>
        )}
      </div>
      {gekozen === undefined ? (
        <PapierenAanvragerZoeken
          // Na een aanvraag begint het zoeken opnieuw.
          key={aangenomen?.id ?? ''}
          onGekozen={(nieuw) => {
            zetAangenomen(undefined);
            zetGekozen(nieuw);
            focusNa(FORMULIER);
          }}
        />
      ) : (
        <>
          <Kaart variant="overzicht" titel="Aanvrager">
            <Aanvragergegevens aanvrager={gekozen.aanvrager} />
          </Kaart>
          <Briefformulier
            bsn={gekozen.bsn}
            onAangenomen={(nieuw) => {
              zetGekozen(undefined);
              zetAangenomen(nieuw);
              focusNa(STATUS_ID);
            }}
            onAnnuleren={() => {
              zetGekozen(undefined);
              focusNa('papier-bsn');
            }}
          />
        </>
      )}
    </div>
  );
}

const WEGEN: Readonly<Record<Papierweg, string>> = { post: 'Per post', balie: 'Afgegeven aan de balie' };
const NIET_IN_DE_BRIEF = { waarde: 'niet', label: 'Dit staat niet in de brief' } as const;
/** Wie het jaar typt, geeft eerst een jaar als 0002. */
const isHeleDag = (dag: string): boolean => dag >= '2000';
const KIES = 'Maak een keuze.';

// Op volgorde van het scherm: de focus gaat naar het eerste veld met een fout. `datum`, `bedrag` en `bestand` heten zoals in `bijstandeisen.ts`.
const VELDEN = [
  'bestand',
  'weg',
  'datum',
  'leefvorm',
  'inkomen',
  'maandinkomen',
  'vermogen',
  'bedrag',
  'rekening',
  'rekeningnummer',
  'afzender',
  'kantoor',
  'betaling',
] as const;

const ONZEKER =
  'Het is niet zeker of de aanvraag is aangenomen: er kwam geen duidelijk antwoord. Laat alles staan en kies nog een keer voor aannemen. Is ze er al, dan komt er geen tweede.';

function Briefformulier({
  bsn,
  onAangenomen,
  onAnnuleren,
}: {
  bsn: string;
  onAangenomen: (aangenomen: Aangenomen) => void;
  onAnnuleren: () => void;
}) {
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(VELDEN, undefined, ONZEKER);
  const [inzending] = useInzending();
  const bestandsveld = useRef<HTMLInputElement>(null);
  const [weg, zetWeg] = useState<Papierweg>();
  const [dag, zetDag] = useState('');
  /** Wat bij die dag hoort, of waarom het met die dag niet kan. */
  const [bijDeDag, zetBijDeDag] = useState<Papierformulier | { fout: string }>();
  const laatsteDag = useRef('');
  const [leefvorm, zetLeefvorm] = useState<(typeof LEEFVORMEN)[number] | 'niet'>();
  const [inkomen, zetInkomen] = useState<'wel' | 'niet'>();
  const [maandinkomen, zetMaandinkomen] = useState('');
  const [vermogen, zetVermogen] = useState<'niet boven' | 'boven' | 'niet'>();
  const [bedrag, zetBedrag] = useState('');
  const [rekening, zetRekening] = useState<'wel' | 'niet'>();
  const [rekeningnummer, zetRekeningnummer] = useState('');
  const [afzender, zetAfzender] = useState<'inwoner' | 'kantoor'>();
  const [kantoor, zetKantoor] = useState('');
  const [betaling, zetBetaling] = useState<'nee' | 'ja'>();
  useWaarschuwBijVertrek(true);

  const gegevens = bijDeDag && 'vermogensgrens' in bijDeDag ? bijDeDag : undefined;
  const dagfout = bijDeDag && 'fout' in bijDeDag ? bijDeDag.fout : undefined;

  async function kiesDag(nieuw: string) {
    zetDag(nieuw);
    zetBijDeDag(undefined);
    laatsteDag.current = nieuw;
    if (!isHeleDag(nieuw)) return;
    const uitkomst = await haalPapierformulier(nieuw).catch(() => undefined);
    // Een antwoord bij een dag die er niet meer staat, telt niet.
    if (laatsteDag.current !== nieuw) return;
    if (uitkomst === undefined) {
      zetBijDeDag({ fout: 'De vermogensgrens bij deze dag kon niet worden opgehaald. Kies de dag opnieuw.' });
    } else if ('reden' in uitkomst) {
      zetBijDeDag({ fout: bijstandsfout(uitkomst.reden)?.tekst ?? 'Met deze dag kan het niet.' });
    } else {
      // Bij een andere grens is de vraag over het vermogen een andere vraag.
      if (gegevens?.vermogensgrens !== uitkomst.vermogensgrens) zetVermogen(undefined);
      zetBijDeDag(uitkomst);
    }
  }

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const bestand = bestandsveld.current?.files?.[0];
    const bestandsfout = foutInBestand(bestand);
    const inkomenInCenten = inkomen === 'wel' ? leesBedrag(maandinkomen) : null;
    const vermogenInCenten = vermogen === 'boven' ? leesBedrag(bedrag) : null;
    const klaar = await doe(
      async () => {
        if (bestand === undefined || weg === undefined || gegevens === undefined) throw new Error('Onvolledig');
        return neemPapierenAanvraagAan({
          bsn,
          weg,
          ontvangenOp: dag,
          leefvorm: leefvorm === undefined || leefvorm === 'niet' ? null : leefvorm,
          maandinkomen: inkomenInCenten,
          vermogen:
            vermogen === undefined || vermogen === 'niet'
              ? null
              : { getoondeGrens: gegevens.vermogensgrens, bedrag: vermogenInCenten },
          rekeningnummer: rekening === 'wel' ? rekeningnummer.trim() : null,
          kantoor: afzender === 'kantoor' ? { naam: kantoor.trim(), wilBetaling: betaling === 'ja' } : null,
          scan: new Uint8Array(await bestand.arrayBuffer()),
          inzending,
        });
      },
      'De aanvraag is niet aangenomen',
      {
        ...(bestandsfout !== undefined && { bestand: bestandsfout }),
        ...(weg === undefined && { weg: 'Kies hoe de brief binnenkwam.' }),
        ...(!isHeleDag(dag)
          ? { datum: GEEN_DAG }
          : gegevens === undefined && { datum: dagfout ?? 'Wacht tot de gegevens bij deze dag er zijn.' }),
        ...(gegevens !== undefined && {
          ...(leefvorm === undefined && { leefvorm: KIES }),
          ...(inkomen === undefined && { inkomen: KIES }),
          ...(inkomen === 'wel' && inkomenInCenten === null && { maandinkomen: GEEN_BEDRAG }),
          ...(vermogen === undefined && { vermogen: KIES }),
          ...(vermogen === 'boven' && vermogenInCenten === null && { bedrag: GEEN_BEDRAG }),
          ...(rekening === undefined && { rekening: KIES }),
          ...(rekening === 'wel' &&
            rekeningnummer.trim() === '' && { rekeningnummer: 'Vul het rekeningnummer uit de brief in.' }),
          ...(afzender === undefined && { afzender: KIES }),
          ...(afzender === 'kantoor' && kantoor.trim() === '' && { kantoor: 'Vul de naam van het kantoor in.' }),
          ...(afzender === 'kantoor' && betaling === undefined && { betaling: KIES }),
        }),
      },
    );
    if (klaar) onAangenomen(klaar);
  }

  return (
    <Kaart variant="overzicht" titel="De brief">
      <form
        {...telt('papieren aanvraag')}
        id={FORMULIER}
        tabIndex={-1}
        ref={formulier}
        noValidate
        onSubmit={(e) => void verstuur(e)}
        aria-label="De brief overnemen"
        className="bijstand__rekenen"
      >
        {melding}
        <div data-veld="bestand">
          <Veld
            id="papier-scan"
            label="Scan van de brief"
            uitleg="PDF, JPEG of PNG, hoogstens 5 MB. Zet alles in één bestand. De scan blijft bij de aanvraag en is niet te verwijderen. Proof of concept: gebruik alleen verzonnen gegevens."
            fout={foutBij('bestand')}
          >
            {(koppeling) => (
              <input ref={bestandsveld} type="file" accept="application/pdf,image/jpeg,image/png" {...koppeling} />
            )}
          </Veld>
        </div>
        <div data-veld="weg">
          <Keuzegroep
            id="papier-weg"
            legenda="Hoe kwam de brief binnen?"
            opties={PAPIERWEGEN.map((w) => ({ waarde: w, label: WEGEN[w] }))}
            gekozen={weg}
            fout={foutBij('weg')}
            onKies={tenzijBezig(zetWeg)}
          />
        </div>
        <div data-veld="datum">
          <Datumveld
            id="papier-dag"
            label="Dag waarop de gemeente de brief ontving"
            uitleg="Dat kan eerder zijn dan vandaag."
            fout={foutBij('datum') ?? dagfout}
            waarde={dag}
            onWijzig={tenzijBezig((nieuw: string) => void kiesDag(nieuw))}
          />
        </div>
        <div role="status">{isHeleDag(dag) && bijDeDag === undefined && <Paragraph>Bezig met laden…</Paragraph>}</div>
        {gegevens !== undefined && (
          <>
            <Paragraph>
              Neem over wat de brief zegt. Vul niets in wat er niet staat: de consulent vraagt de inwoner daar later om.
            </Paragraph>
            <div data-veld="leefvorm">
              <Keuzegroep
                id="papier-leefvorm"
                legenda="Met wie woont de inwoner?"
                opties={[
                  ...LEEFVORMEN.map((l) => ({ waarde: l, label: hoofdletter(LEEFVORMTEKST[l]) })),
                  NIET_IN_DE_BRIEF,
                ]}
                gekozen={leefvorm}
                fout={foutBij('leefvorm')}
                onKies={tenzijBezig(zetLeefvorm)}
              />
            </div>
            <div data-veld="inkomen">
              <Keuzegroep
                id="papier-inkomen"
                legenda={`Wat was het inkomen in ${maand(gegevens.inkomensmaand)}?`}
                uitleg="Netto, met vakantietoeslag. Alleen het inkomen over deze maand telt."
                opties={[{ waarde: 'wel', label: 'Dit staat in de brief' }, NIET_IN_DE_BRIEF]}
                gekozen={inkomen}
                fout={foutBij('inkomen')}
                onKies={tenzijBezig(zetInkomen)}
              />
            </div>
            {inkomen === 'wel' && (
              <div data-veld="maandinkomen">
                <Bedragveld
                  id="papier-bedrag-inkomen"
                  label={`Netto inkomen in ${maand(gegevens.inkomensmaand)}`}
                  fout={foutBij('maandinkomen')}
                  waarde={maandinkomen}
                  onWijzig={tenzijBezig(zetMaandinkomen)}
                />
              </div>
            )}
            <div data-veld="vermogen">
              <Keuzegroep
                id="papier-vermogen"
                legenda="Hoeveel vermogen heeft de inwoner?"
                uitleg="Vermogen is spaargeld en bezit, min schulden."
                opties={[
                  { waarde: 'niet boven', label: `Niet meer dan ${toonBedrag(gegevens.vermogensgrens)}` },
                  { waarde: 'boven', label: `Meer dan ${toonBedrag(gegevens.vermogensgrens)}` },
                  NIET_IN_DE_BRIEF,
                ]}
                gekozen={vermogen}
                fout={foutBij('vermogen')}
                onKies={tenzijBezig(zetVermogen)}
              />
            </div>
            {vermogen === 'boven' && (
              <div data-veld="bedrag">
                <Bedragveld
                  id="papier-bedrag-vermogen"
                  label="Vermogen"
                  fout={foutBij('bedrag')}
                  waarde={bedrag}
                  onWijzig={tenzijBezig(zetBedrag)}
                />
              </div>
            )}
            <div data-veld="rekening">
              <Keuzegroep
                id="papier-rekening-keuze"
                legenda="Noemt de brief het rekeningnummer van de inwoner?"
                uitleg="Alleen dat van de inwoner zelf, niet dat van de advocaat."
                opties={[
                  { waarde: 'wel', label: 'Ja' },
                  { waarde: 'niet', label: 'Nee' },
                ]}
                gekozen={rekening}
                fout={foutBij('rekening')}
                onKies={tenzijBezig(zetRekening)}
              />
            </div>
            {rekening === 'wel' && (
              <div data-veld="rekeningnummer">
                <Veld
                  id="papier-rekeningnummer"
                  label="Rekeningnummer (IBAN)"
                  uitleg="Klopt het nummer uit de brief niet, kies dan hierboven Nee. De consulent vraagt er later om."
                  fout={foutBij('rekeningnummer')}
                >
                  {(koppeling) => (
                    <input
                      {...koppeling}
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      value={rekeningnummer}
                      onChange={(e) => tenzijBezig(zetRekeningnummer)(e.target.value)}
                    />
                  )}
                </Veld>
              </div>
            )}
            <div data-veld="afzender">
              <Keuzegroep
                id="papier-afzender"
                legenda="Wie stuurde de brief?"
                uitleg="Stuurt de advocaat de brief, dan blijft het de aanvraag van de inwoner. Brieven van de gemeente gaan naar de inwoner."
                opties={[
                  { waarde: 'inwoner', label: 'De inwoner zelf' },
                  { waarde: 'kantoor', label: 'Het kantoor van de advocaat' },
                ]}
                gekozen={afzender}
                fout={foutBij('afzender')}
                onKies={tenzijBezig(zetAfzender)}
              />
            </div>
            {afzender === 'kantoor' && (
              <>
                <div data-veld="kantoor">
                  <Veld id="papier-kantoor" label="Naam van het kantoor" fout={foutBij('kantoor')}>
                    {(koppeling) => (
                      <input
                        {...koppeling}
                        type="text"
                        autoComplete="off"
                        value={kantoor}
                        onChange={(e) => tenzijBezig(zetKantoor)(e.target.value)}
                      />
                    )}
                  </Veld>
                </div>
                <div data-veld="betaling">
                  <Keuzegroep
                    id="papier-betaling"
                    legenda="Vraagt het kantoor om het geld zelf te krijgen?"
                    uitleg="Het systeem betaalt alleen aan de inwoner. Bij ja behandelt een medewerker de aanvraag buiten het systeem."
                    opties={[
                      { waarde: 'nee', label: 'Nee' },
                      { waarde: 'ja', label: 'Ja' },
                    ]}
                    gekozen={betaling}
                    fout={foutBij('betaling')}
                    onKies={tenzijBezig(zetBetaling)}
                  />
                </div>
              </>
            )}
          </>
        )}
        <Knoppen bezig={bezig} ja="Aanvraag aannemen" onAnnuleren={onAnnuleren} />
      </form>
    </Kaart>
  );
}
