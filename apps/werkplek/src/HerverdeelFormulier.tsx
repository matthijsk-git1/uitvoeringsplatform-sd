import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
// Een mededeling, zoals een fout; niet te verwarren met een Wmo-melding.
import { Melding as Mededeling } from '@uitvoeringsplatform/design-system/melding';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { HERVERDEELREDENEN, herverdeel } from './bff/herverdelen';
import type { Teamwerkvoorraadregel } from './bff/teamwerkvoorraad';
import type { Teamnamen } from './teamnamen';

// Toewijzen of herverdelen van één melding (T2; R-010, R-022; plan-werkplek-herverdelen-en-overdragen.md), onder de
// regel van de teamwerkvoorraad. De consulent komt uit de consulenten van het team van die melding, op naam (ADR-0034).
// Bevestigen is één aanroep. Het scherm toetst niets zelf (beslispunt D): geen verplichte velden, geen grens op de
// toelichting. De API zegt met 422 wat er mist, met een auditregel `herverdelen geweigerd`, en het scherm zet dat
// bij het veld. De API noemt één fout per keer: eerst de reden, dan de consulent (`melding-herverdelen.ts`).

const REDEN: Record<(typeof HERVERDEELREDENEN)[number], string> = {
  afwezig: 'Afwezig',
  'uit dienst': 'Uit dienst',
  'te hoge belasting': 'Te hoge belasting',
  anders: 'Anders',
};

type Veldnaam = 'naar' | 'reden' | 'toelichting';

/** Welke fout van de API bij welk veld hoort, en in welke woorden (`toetsReden` en `melding-herverdelen.ts`). */
const FOUT_BIJ_VELD: Record<string, { veld: Veldnaam; tekst: string }> = {
  'consulent ontbreekt': { veld: 'naar', tekst: 'Kies een consulent.' },
  'nieuwe consulent is dezelfde als de huidige': {
    veld: 'naar',
    tekst: 'Deze consulent heeft de melding al. Kies een andere.',
  },
  'reden ontbreekt': { veld: 'reden', tekst: 'Kies een reden.' },
  'onbekende reden': { veld: 'reden', tekst: 'Kies een reden uit de lijst.' },
  'toelichting ontbreekt': { veld: 'toelichting', tekst: 'Bij de reden Anders is een toelichting nodig.' },
  'toelichting te lang': { veld: 'toelichting', tekst: 'De toelichting is te lang: hoogstens 500 tekens.' },
};

/** Hoe het formulier eindigt, als het niet open blijft. */
export type Afloop =
  | { soort: 'herverdeeld'; consulent: string }
  | { soort: 'niet gevonden' }
  | { soort: 'onzeker' }
  | { soort: 'geannuleerd' };

/** De woorden van de handeling: toewijzen bij een melding zonder consulent, anders herverdelen. */
export function handelingVoor(melding: Pick<Teamwerkvoorraadregel, 'toegewezenAan'>) {
  return melding.toegewezenAan === null
    ? { naam: 'Toewijzen', gedaan: 'toegewezen' }
    : { naam: 'Herverdelen', gedaan: 'herverdeeld' };
}

export function HerverdeelFormulier({
  id: formulierId,
  melding,
  namen,
  onAfloop,
}: {
  /** Het ID van het formulier, waar de knop van de regel met `aria-controls` naar wijst. */
  id: string;
  melding: Teamwerkvoorraadregel;
  namen: Teamnamen;
  onAfloop: (afloop: Afloop) => void;
}) {
  const id = useId();
  const handeling = handelingVoor(melding);
  const [naar, zetNaar] = useState('');
  const [reden, zetReden] = useState('');
  const [toelichting, zetToelichting] = useState('');
  const [bezig, zetBezig] = useState(false);
  const [fouten, zetFouten] = useState<Partial<Record<Veldnaam, string>>>({});
  const [mededeling, zetMededeling] = useState('');
  const kop = useRef<HTMLHeadingElement>(null);

  // Bij openen de focus op de kop, zodat een schermlezer hoort waar hij is (WCAG 2.4.3).
  useEffect(() => kop.current?.focus(), []);

  // Na een fout van de API de focus op dat veld.
  const [focusOp, zetFocusOp] = useState<{ veld: Veldnaam } | null>(null);
  useEffect(() => {
    if (focusOp) document.getElementById(`${id}-${focusOp.veld}`)?.focus();
  }, [focusOp, id]);

  const team = namen.team(melding.team) ?? melding.team;
  const keuzes = namen.keuzes(melding.team, melding.toegewezenAan);

  async function bevestig(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (bezig) return;
    zetBezig(true);
    zetFouten({});
    zetMededeling('');
    let uitkomst: Awaited<ReturnType<typeof herverdeel>> | undefined;
    try {
      uitkomst = await herverdeel(melding.id, { naar, reden, toelichting });
    } catch {
      uitkomst = undefined;
    }
    zetBezig(false);

    if (uitkomst === undefined) {
      zetMededeling(`${handeling.naam} is niet gelukt. Probeer het opnieuw.`);
    } else if (uitkomst.soort === 'herverdeeld') {
      onAfloop({ soort: 'herverdeeld', consulent: uitkomst.herverdeeld.consulent });
    } else if (uitkomst.soort === 'niet gevonden' || uitkomst.soort === 'onzeker') {
      onAfloop({ soort: uitkomst.soort });
    } else if (uitkomst.soort === 'bezet') {
      const over = uitkomst.opnieuwNa;
      zetMededeling(
        `De melding is even bezet. Ze is niet ${handeling.gedaan}; probeer het ${
          over === null ? 'zo' : `over ${over} ${over === 1 ? 'seconde' : 'seconden'}`
        } opnieuw.`,
      );
    } else if (uitkomst.soort === 'vormfout') {
      zetMededeling(
        `${handeling.naam} is niet gelukt: het verzoek had niet de goede vorm. Een toelichting is hoogstens 500 tekens.`,
      );
    } else {
      const bekend = FOUT_BIJ_VELD[uitkomst.fout];
      if (bekend) {
        zetFouten({ [bekend.veld]: bekend.tekst });
        zetMededeling(`${handeling.naam} is niet gelukt. Kijk bij het veld wat er mist.`);
        zetFocusOp({ veld: bekend.veld });
      } else {
        zetMededeling(
          uitkomst.fout === ''
            ? `${handeling.naam} is niet gelukt. Probeer het opnieuw.`
            : `${handeling.naam} is niet gelukt: ${uitkomst.fout}.`,
        );
      }
    }
  }

  const huidig = melding.toegewezenAan === null ? undefined : namen.consulent(melding.toegewezenAan);

  return (
    <form id={formulierId} aria-labelledby={`${id}-kop`} onSubmit={(e) => void bevestig(e)} noValidate>
      <Heading level={2} id={`${id}-kop`} ref={kop} tabIndex={-1}>
        Melding {melding.id} {handeling.naam.toLowerCase()}
      </Heading>
      {huidig && <Paragraph>Nu bij {huidig}.</Paragraph>}
      {mededeling && (
        <Mededeling soort="fout" rol="alert">
          {mededeling}
        </Mededeling>
      )}
      <Veld
        id={`${id}-naar`}
        label="Consulent"
        uitleg={keuzes.length === 0 ? `${team} heeft geen consulenten.` : `De consulenten van ${team}.`}
        fout={fouten.naar}
      >
        {(koppeling) => (
          <select {...koppeling} value={naar} onChange={(e) => zetNaar(e.target.value)}>
            <option value="">Kies een consulent</option>
            {keuzes.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        )}
      </Veld>
      <Veld id={`${id}-reden`} label="Reden" fout={fouten.reden}>
        {(koppeling) => (
          <select {...koppeling} value={reden} onChange={(e) => zetReden(e.target.value)}>
            <option value="">Kies een reden</option>
            {HERVERDEELREDENEN.map((r) => (
              <option key={r} value={r}>
                {REDEN[r]}
              </option>
            ))}
          </select>
        )}
      </Veld>
      <Veld
        id={`${id}-toelichting`}
        label="Toelichting"
        uitleg="Nodig bij de reden Anders, hoogstens 500 tekens. Schrijf er geen gegevens van de inwoner in, en niets over de gezondheid van een collega."
        fout={fouten.toelichting}
      >
        {(koppeling) => (
          <textarea {...koppeling} rows={3} value={toelichting} onChange={(e) => zetToelichting(e.target.value)} />
        )}
      </Veld>
      <Paragraph>De consulent krijgt een taak voor de overdracht. De termijn van het onderzoek loopt door.</Paragraph>
      <div className="uitvoeringsplatform-herverdelen__knoppen">
        <Button type="submit" purpose="primary" disabled={bezig}>
          Bevestigen
        </Button>
        <Button type="button" purpose="secondary" onClick={() => onAfloop({ soort: 'geannuleerd' })}>
          Annuleren
        </Button>
      </div>
    </form>
  );
}
