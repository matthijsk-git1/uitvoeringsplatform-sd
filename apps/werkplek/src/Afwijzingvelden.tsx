import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type Afwijzingsgrond, AFWIJZINGSGRONDEN, type BeschikkingMetAanvraag } from './bff/besluit';
import { Datumveld } from './Invoervelden';
import { useFocusNa } from './focus-na';
import './afwijzing.css';

// Wat de consulent bij een afwijzing invult, naast de motivering (R-088 en R-089; ADR-0055): één of meer gronden uit een vaste lijst, wat er is
// gevraagd als de inwoner niet meewerkt, en of de afwijzing steunt op gegevens die afwijken van wat de inwoner zelf gaf. Het scherm kiest niets
// vooraf. Welke gronden er bij de voorziening kunnen, zegt de API.

/** Een grond in een paar woorden, zoals ook de toetser en de besluitvormer haar zien. */
export const GRONDNAAM: Record<Afwijzingsgrond, string> = {
  'eigen mogelijkheden': 'De inwoner kan het zelf of met anderen oplossen',
  'andere wet': 'De inwoner kan zorg krijgen uit de Wet langdurige zorg',
  'andere gemeente': 'De inwoner woont in een andere gemeente',
  'werkt niet mee': 'De inwoner werkt niet mee aan het onderzoek',
};

const GRONDUITLEG: Record<Afwijzingsgrond, string> = {
  'eigen mogelijkheden':
    'Op eigen kracht, met iets dat algemeen gebruikelijk is, met gebruikelijke hulp, mantelzorg of het netwerk, of met een algemene voorziening. Schrijf in de motivering welke het is.',
  'andere wet':
    'Alleen als de inwoner recht heeft op verblijf met zorg in een instelling, of als dat aannemelijk is en hij niet meewerkt aan een besluit daarover. Het geldt niet voor een verzekerde uit artikel 11.1.1, derde lid, van de Wet langdurige zorg (Wmo 2015, art. 2.3.5 lid 7).',
  'andere gemeente': 'De gemeente beslist alleen over de aanvraag van haar eigen ingezetenen.',
  'werkt niet mee':
    'Alleen als je daardoor niet kunt vaststellen of de inwoner recht heeft op ondersteuning. Leg vast wat je vroeg en wanneer.',
};

export interface Afwijzingformulier {
  gronden: readonly Afwijzingsgrond[];
  gevraagd: string;
  /** Een leeg veld telt niet mee. */
  gevraagdOp: readonly string[];
  steuntOpAfwijkendeGegevens: 'ja' | 'nee' | '';
}

export type Afwijzingveld = 'gronden' | 'gevraagd' | 'vraagdag';
export const vraagdagVeld = (nummer: number): string => `concept-vraagdag-${nummer}`;
/** Waar de focus heen gaat als er bij dit veld iets mis is. */
export const AFWIJZINGVELD_ID: Record<Afwijzingveld, string> = {
  gronden: 'concept-gronden-keuze',
  gevraagd: 'concept-gevraagd',
  vraagdag: vraagdagVeld(0),
};

export function Afwijzingvelden({
  mogelijk,
  formulier: f,
  fout,
  onWijzig,
}: {
  mogelijk: BeschikkingMetAanvraag['afwijzingsgronden'];
  formulier: Afwijzingformulier;
  fout: { veld: string; tekst: string | undefined } | undefined;
  onWijzig: (deel: Partial<Afwijzingformulier>) => void;
}) {
  const focusNa = useFocusNa();
  const foutBij = (veld: Afwijzingveld) => (fout?.veld === veld ? fout.tekst : undefined);
  const teKiezen = mogelijk.filter((g) => g.kan);
  const wissel = (grond: Afwijzingsgrond, aan: boolean) =>
    onWijzig({ gronden: AFWIJZINGSGRONDEN.filter((g) => (g === grond ? aan : f.gronden.includes(g))) });
  const dagen = f.gevraagdOp.length === 0 ? [''] : f.gevraagdOp;
  return (
    <>
      <fieldset
        id={AFWIJZINGVELD_ID.gronden}
        tabIndex={-1}
        className="uitvoeringsplatform-keuzegroep"
        aria-describedby={['concept-gronden-uitleg', foutBij('gronden') && 'concept-gronden-fout']
          .filter(Boolean)
          .join(' ')}
      >
        <legend>Waarom wijst de gemeente af?</legend>
        <p id="concept-gronden-uitleg" className="uitvoeringsplatform-keuzegroep__uitleg">
          Kies één of meer gronden. In het besluit staat bij elke grond het artikel.
        </p>
        {foutBij('gronden') && (
          <p id="concept-gronden-fout" className="uitvoeringsplatform-keuzegroep__fout">
            {foutBij('gronden')}
          </p>
        )}
        {teKiezen.map(({ grond, artikel }, i) => (
          <div key={grond}>
            <label className="uitvoeringsplatform-keuzegroep__optie">
              <input
                type="checkbox"
                name="concept-gronden"
                value={grond}
                aria-describedby={`concept-grond-${i}`}
                checked={f.gronden.includes(grond)}
                onChange={(e) => wissel(grond, e.target.checked)}
              />
              {GRONDNAAM[grond]}
            </label>
            <p id={`concept-grond-${i}`} className="uitvoeringsplatform-uitleg afwijzing__uitleg">
              Wmo 2015, {artikel}. {GRONDUITLEG[grond]}
            </p>
          </div>
        ))}
        {mogelijk.some((g) => g.grond === 'andere gemeente' && !g.kan) && (
          <p className="uitvoeringsplatform-uitleg">
            Dat de inwoner in een andere gemeente woont, is hier geen grond: opvang en beschermd wonen zijn er voor elke
            ingezetene van Nederland (Wmo 2015, art. 2.3.5 lid 1 onder b).
          </p>
        )}
      </fieldset>
      {f.gronden.includes('werkt niet mee') && (
        <>
          <Veld
            id={AFWIJZINGVELD_ID.gevraagd}
            label="Wat vroeg de gemeente?"
            uitleg="De inwoner leest dit in het besluit. Hoogstens 2.000 tekens."
            fout={foutBij('gevraagd')}
          >
            {(koppeling) => (
              <textarea
                {...koppeling}
                rows={3}
                value={f.gevraagd}
                onChange={(e) => onWijzig({ gevraagd: e.target.value })}
              />
            )}
          </Veld>
          {dagen.map((dag, i) => (
            <Datumveld
              // Een dag heeft geen eigen kenmerk; de volgorde is die van het scherm.
              key={i}
              id={vraagdagVeld(i)}
              label={i === 0 ? 'Op welke dag vroeg de gemeente dit?' : `Op welke dag nog meer? (${i + 1})`}
              fout={i === 0 ? foutBij('vraagdag') : undefined}
              waarde={dag}
              onWijzig={(waarde) => onWijzig({ gevraagdOp: dagen.map((d, j) => (j === i ? waarde : d)) })}
            />
          ))}
          {dagen.at(-1) !== '' && dagen.length < 20 && (
            <p>
              <Button
                type="button"
                purpose="secondary"
                onClick={() => {
                  onWijzig({ gevraagdOp: [...dagen, ''] });
                  focusNa(vraagdagVeld(dagen.length));
                }}
              >
                Nog een dag toevoegen
              </Button>
            </p>
          )}
        </>
      )}
      <Keuzegroep
        id="concept-afwijkend"
        legenda="Steunt de afwijzing op gegevens die afwijken van wat de inwoner zelf gaf?"
        uitleg="Zo ja, dan mag de inwoner eerst reageren (Awb, art. 4:7). Sla het concept op; daarna vraag je op dit scherm om de reactie."
        opties={[
          { waarde: 'ja', label: 'Ja' },
          { waarde: 'nee', label: 'Nee' },
        ]}
        gekozen={f.steuntOpAfwijkendeGegevens || undefined}
        onKies={(waarde) => onWijzig({ steuntOpAfwijkendeGegevens: waarde })}
      />
      <Mededeling soort="neutraal">
        Vraagt de inwoner na een afwijzing hetzelfde opnieuw aan, dan moet hij nieuwe feiten of veranderde
        omstandigheden noemen (Awb, art. 4:6).
      </Mededeling>
    </>
  );
}
