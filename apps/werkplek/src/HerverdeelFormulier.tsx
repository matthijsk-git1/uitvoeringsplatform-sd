import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
// Een mededeling, zoals een fout; niet te verwarren met een Wmo-melding.
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Keuzelijst } from '@uitvoeringsplatform/design-system/keuzelijst';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import {
  HERVERDEELREDENEN,
  type Herverdeelinvoer,
  type Herverdeling,
  TEAMOVERDRACHTREDENEN,
  type Teamoverdracht,
  type TeVerdelenZaak,
} from './bff/herverdelen';
import {
  foutBijHerverdelen,
  MAX_TOELICHTING,
  type Veldnaam,
  WOORDEN_BIJ_REDEN,
  WOORDEN_BIJ_TEAMREDEN,
} from './herverdeeleisen';
import type { Teamnamen, Zaakwoord } from './teamnamen';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';

// Toewijzen of herverdelen van één melding (T2; R-010, R-022; plan-werkplek-herverdelen-en-overdragen.md), onder de
// regel van de teamwerkvoorraad. De consulent komt uit de consulenten van het team van die melding, op naam (ADR-0034).
// Bevestigen is één aanroep. Het scherm toetst niets zelf (beslispunt D): geen verplichte velden, geen grens op de
// toelichting. De API zegt met 422 wat er mist, met een auditregel `herverdelen geweigerd`, en het scherm zet dat
// bij het veld. De API noemt één fout per keer: eerst de reden, dan de consulent (`melding-herverdelen.ts`).
//
// Jeugd gebruikt hetzelfde formulier voor een aanvraag (R-041 van jeugd; `./JeugdteamScherm.tsx`): de woorden, de route
// en of er een reden nodig is, geeft het scherm mee.
//
// Zijn er andere teams van het domein, dan kan de zaak ook daarheen (AUD-017): zelfde formulier, een andere lijst met
// redenen, en altijd een reden. Welke teams dat zijn, zegt de API.

/** Hoe het formulier eindigt, als het niet open blijft. */
export type Afloop =
  | { soort: 'herverdeeld'; consulent: string }
  /** De zaak ligt nu bij een ander team, nog zonder consulent. */
  | { soort: 'ander team'; team: string }
  | { soort: 'niet gevonden' }
  | { soort: 'onzeker' }
  /** De melding lag intussen bij een ander (409, besluit 11); er is niets gewijzigd. */
  | { soort: 'veranderd' }
  | { soort: 'geannuleerd' };

/** De woorden van de handeling: toewijzen bij een zaak zonder consulent, anders herverdelen. */
export function handelingVoor(zaak: Pick<TeVerdelenZaak, 'toegewezenAan'>) {
  return zaak.toegewezenAan === null
    ? { naam: 'Toewijzen', gedaan: 'toegewezen' }
    : { naam: 'Herverdelen', gedaan: 'herverdeeld' };
}

/** De woorden bij een zaak die naar een ander team gaat. */
const OVERDRAGEN = { naam: 'Overdragen', gedaan: 'overgedragen' };

const hoofdletter = (woord: string): string => woord.charAt(0).toUpperCase() + woord.slice(1);

export function HerverdeelFormulier({
  id: formulierId,
  zaak,
  woord,
  verstuur,
  verstuurNaarTeam,
  metReden,
  herkomst,
  gevolg,
  termijn,
  namen,
  bezig,
  zetBezig,
  onToelichting,
  onAfloop,
}: {
  /** Het ID van het formulier, waar de knop van de regel met `aria-controls` naar wijst. */
  id: string;
  zaak: TeVerdelenZaak;
  /** Hoe de zaak in dit domein heet. */
  woord: Zaakwoord;
  verstuur: (zaak: string, invoer: Herverdeelinvoer) => Promise<Herverdeling>;
  /** Ontbreekt als een zaak in dit domein niet naar een ander team kan. */
  verstuurNaarTeam?: (zaak: string, invoer: Herverdeelinvoer) => Promise<Teamoverdracht>;
  /** Of er bij een consulent een reden nodig is: alleen als de zaak er al een heeft (R-010 van de Wmo, R-041 van Jeugd). */
  metReden: boolean;
  /** Waarom de zaak bij dit team ligt, als daar iets over te zeggen is (R-082 van de Wmo). */
  herkomst?: string | undefined;
  /** Wat er gebeurt als een consulent de zaak krijgt, in woorden. */
  gevolg: ReactNode;
  /** Wat er met de termijn gebeurt, bij een consulent en bij een ander team. */
  termijn: string;
  namen: Teamnamen;
  bezig: boolean;
  zetBezig: (bezig: boolean) => void;
  /** Of er een toelichting staat: het scherm opent of sluit dan geen formulier vanaf een regel (AUD-021). */
  onToelichting: (ingevuld: boolean) => void;
  /** Met wat er is gedaan of geprobeerd: `toegewezen`, `herverdeeld` of `overgedragen`. */
  onAfloop: (afloop: Afloop, gedaan: string) => void;
}) {
  const id = useId();
  const [waarheen, zetWaarheen] = useState<'consulent' | 'team'>('consulent');
  const naarTeam = waarheen === 'team';
  const handeling = naarTeam ? OVERDRAGEN : handelingVoor(zaak);
  const [naar, zetNaar] = useState('');
  const [reden, zetReden] = useState('');
  const [toelichting, zetToelichting] = useState('');
  const metToelichting = toelichting !== '';
  useWaarschuwBijVertrek(metToelichting);
  useEffect(() => {
    onToelichting(metToelichting);
    return () => onToelichting(false);
  }, [metToelichting, onToelichting]);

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

  const team = namen.team(zaak.team) ?? zaak.team;
  const andereTeams = verstuurNaarTeam === undefined ? [] : namen.andereTeams(zaak.team);
  const keuzes = naarTeam ? andereTeams : namen.keuzes(zaak.team, zaak.toegewezenAan);
  const vraagtReden = metReden || naarTeam;

  function kiesWaarheen(nieuw: 'consulent' | 'team') {
    zetWaarheen(nieuw);
    // Een andere lijst met namen en met redenen: wat er gekozen was, bestaat daar niet.
    zetNaar('');
    zetReden('');
    zetFouten({});
    zetMededeling('');
    if (nieuw === 'consulent' && !metReden) zetToelichting('');
  }

  async function bevestig(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (bezig) return;
    zetBezig(true);
    zetFouten({});
    zetMededeling('');
    let uitkomst: Herverdeling | Teamoverdracht | undefined;
    try {
      // `van`: bij wie de zaak lag in de lijst waarop dit formulier openging (besluit 11).
      uitkomst = await ((naarTeam && verstuurNaarTeam) || verstuur)(zaak.id, {
        van: zaak.toegewezenAan,
        naar,
        reden,
        toelichting,
      });
    } catch {
      uitkomst = undefined;
    }
    zetBezig(false);

    if (uitkomst === undefined) {
      zetMededeling(`${handeling.naam} is niet gelukt. Probeer het opnieuw.`);
    } else if (
      uitkomst.soort === 'herverdeeld' ||
      uitkomst.soort === 'ander team' ||
      uitkomst.soort === 'niet gevonden' ||
      uitkomst.soort === 'onzeker' ||
      uitkomst.soort === 'veranderd'
    ) {
      onAfloop(uitkomst, handeling.gedaan);
    } else if (uitkomst.soort === 'bezet') {
      const over = uitkomst.opnieuwNa;
      zetMededeling(
        `De ${woord} is even bezet. Ze is niet ${handeling.gedaan}; probeer het ${
          over === null ? 'zo' : `over ${over} ${over === 1 ? 'seconde' : 'seconden'}`
        } opnieuw.`,
      );
    } else if (uitkomst.soort === 'vormfout') {
      zetMededeling(
        `${handeling.naam} is niet gelukt: het verzoek had niet de goede vorm. Een toelichting is hoogstens ${MAX_TOELICHTING} tekens.`,
      );
    } else {
      const bekend = foutBijHerverdelen(uitkomst.reden, woord);
      if (bekend) {
        zetFouten({ [bekend.veld]: bekend.tekst });
        zetMededeling(`${handeling.naam} is niet gelukt. Kijk bij het veld wat er mist.`);
        zetFocusOp({ veld: bekend.veld });
      } else {
        zetMededeling(
          uitkomst.reden === ''
            ? `${handeling.naam} is niet gelukt. Probeer het opnieuw.`
            : `${handeling.naam} is niet gelukt: ${uitkomst.reden}.`,
        );
      }
    }
  }

  const huidig = zaak.toegewezenAan === null ? undefined : namen.consulent(zaak.toegewezenAan);

  return (
    <form id={formulierId} aria-labelledby={`${id}-kop`} onSubmit={(e) => void bevestig(e)} noValidate>
      <Heading level={2} id={`${id}-kop`} ref={kop} tabIndex={-1}>
        {hoofdletter(woord)} {zaak.zaaknummer} {handelingVoor(zaak).naam.toLowerCase()}
      </Heading>
      {huidig && <Paragraph>Nu bij {huidig}.</Paragraph>}
      {herkomst !== undefined && <Paragraph>{herkomst}</Paragraph>}
      {mededeling && (
        <Mededeling soort="fout" rol="alert">
          {mededeling}
        </Mededeling>
      )}
      {andereTeams.length > 0 && (
        <Keuzegroep
          id={`${id}-waarheen`}
          legenda={`Waar gaat de ${woord} heen?`}
          opties={[
            { waarde: 'consulent', label: `Naar een consulent van ${team}` },
            { waarde: 'team', label: 'Naar een ander team' },
          ]}
          gekozen={waarheen}
          onKies={kiesWaarheen}
        />
      )}
      <Veld
        id={`${id}-naar`}
        label={naarTeam ? 'Team' : 'Consulent'}
        uitleg={
          naarTeam
            ? 'De teamleider van dat team wijst haar daar toe.'
            : keuzes.length === 0
              ? `${team} heeft geen consulenten.`
              : `De consulenten van ${team}.`
        }
        fout={fouten.naar}
      >
        {(koppeling) => (
          <Keuzelijst
            koppeling={koppeling}
            leeg={naarTeam ? 'Kies een team' : 'Kies een consulent'}
            opties={keuzes.map((k) => ({ waarde: k.id, label: k.label }))}
            gekozen={naar}
            onKies={zetNaar}
          />
        )}
      </Veld>
      {vraagtReden && (
        <>
          <Veld id={`${id}-reden`} label="Reden" fout={fouten.reden}>
            {(koppeling) => (
              <Keuzelijst
                koppeling={koppeling}
                leeg="Kies een reden"
                opties={
                  naarTeam
                    ? TEAMOVERDRACHTREDENEN.map((r) => ({ waarde: r, label: WOORDEN_BIJ_TEAMREDEN[r] }))
                    : HERVERDEELREDENEN.map((r) => ({ waarde: r, label: WOORDEN_BIJ_REDEN[r] }))
                }
                gekozen={reden}
                onKies={zetReden}
              />
            )}
          </Veld>
          <Veld
            id={`${id}-toelichting`}
            label="Toelichting"
            uitleg={`Nodig bij de reden Anders, hoogstens ${MAX_TOELICHTING} tekens. Schrijf er geen gegevens van de inwoner in, en niets over de gezondheid van een collega.`}
            fout={fouten.toelichting}
          >
            {(koppeling) => (
              <textarea {...koppeling} rows={3} value={toelichting} onChange={(e) => zetToelichting(e.target.value)} />
            )}
          </Veld>
        </>
      )}
      <Paragraph>
        {naarTeam ? `${team} kan daarna niet meer bij de ${woord}.` : gevolg} {termijn}
      </Paragraph>
      <div className="uitvoeringsplatform-herverdelen__knoppen">
        <Button type="submit" purpose="primary" disabled={bezig}>
          Bevestigen
        </Button>
        <Button
          type="button"
          purpose="secondary"
          disabled={bezig}
          onClick={() => !bezig && onAfloop({ soort: 'geannuleerd' }, handeling.gedaan)}
        >
          Annuleren
        </Button>
      </div>
    </form>
  );
}
