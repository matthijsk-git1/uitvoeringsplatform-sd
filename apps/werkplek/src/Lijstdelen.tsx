import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Keuzelijst, type Lijstkeuze } from '@uitvoeringsplatform/design-system/keuzelijst';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import type { ReactNode, Ref } from 'react';
import { type Pagina, PAGINAGROOTTE } from './lijst';
import './lijstdelen.css';

// De delen van elke werkvoorraad (AUD-059, AUD-063 en AUD-068), gelijk voor alle domeinen: één regel met zoeken en
// filters, een kaart met het aantal en de knop voor de uitleg bij de termijnen, en bladeren. De selectie zelf staat in
// het scherm (`./lijst.ts`); wat iemand ziet, beslist de API.

/** Het ID van de lijst: na het bladeren gaat de focus erheen. */
export const LIJST_ID = 'lijst';

/** De regel met zoeken en filters boven een lijst. */
export function Lijstfilters({ geblokkeerd, children }: { geblokkeerd: boolean; children: ReactNode }) {
  return (
    <fieldset className="lijstfilters" disabled={geblokkeerd}>
      <legend className="uitvoeringsplatform-verborgen">Zoeken en filteren</legend>
      {children}
    </fieldset>
  );
}

/** Zoeken op zaaknummer. De zoektekst gaat niet naar de server en wordt niet bewaard. */
export function Zoekveld({
  veld,
  tekst,
  onZoek,
}: {
  veld: Ref<HTMLInputElement>;
  tekst: string;
  onZoek: (tekst: string) => void;
}) {
  return (
    <Veld id="zaaknummer" label="Zoek op zaaknummer">
      {(koppeling) => (
        <input
          {...koppeling}
          type="search"
          ref={veld}
          placeholder="Bijv. 2026-000123"
          autoComplete="off"
          spellCheck={false}
          value={tekst}
          onChange={(event) => onZoek(event.target.value)}
        />
      )}
    </Veld>
  );
}

/** Eén filter als keuzelijst, met achter elke keuze hoeveel regels je dan overhoudt. */
export function Filterlijst({
  id,
  label,
  leeg,
  opties,
  aantal,
  gekozen,
  onKies,
}: {
  id: string;
  label: string;
  leeg: string;
  opties: readonly Lijstkeuze[];
  aantal: (waarde: string) => number;
  gekozen: string;
  onKies: (waarde: string) => void;
}) {
  return (
    <Veld id={id} label={label}>
      {(koppeling) => (
        <Keuzelijst
          koppeling={koppeling}
          leeg={leeg}
          opties={opties.map((o) => ({ ...o, label: `${o.label} (${aantal(o.waarde)})` }))}
          gekozen={gekozen}
          onKies={onKies}
        />
      )}
    </Veld>
  );
}

/** Wie aan zet is, zoals het scherm het noemt: bij Jeugd is de inwoner de ouder die de aanvraag deed. */
const wieAanZet = (wie: string, jeugd: boolean): string => (jeugd && wie === 'inwoner' ? 'ouder' : wie);

/** De keuzes in het filter Wacht op; in een eigen lijst is de consulent jijzelf. */
export const wachtOpKeuzes = (wie: readonly string[], eigen = false, jeugd = false): readonly Lijstkeuze[] =>
  wie.map((w) => {
    const naam = eigen && w === 'consulent' ? 'jou' : wieAanZet(w, jeugd);
    return { waarde: w, label: naam.charAt(0).toUpperCase() + naam.slice(1) };
  });

/** Wie nu aan zet is (AUD-065). In de eigen lijst valt op wat op jou wacht; de rest is van een ander. */
export function WachtOp({ wie, eigen = false, jeugd = false }: { wie: string; eigen?: boolean; jeugd?: boolean }) {
  return eigen && wie === 'consulent' ? (
    <strong>jou</strong>
  ) : (
    <span className="lijst__wacht-op">{wieAanZet(wie, jeugd)}</span>
  );
}

/** Het nummer met het team eronder, voor een teamleider: zo is er naast de termijn plaats voor wie aan zet is. */
export function NummerMetTeam({
  zaaknummer,
  team,
  begin,
}: {
  zaaknummer: string;
  team: string;
  /** Hoe de zaak begon, als dat iets zegt. */
  begin?: string | undefined;
}) {
  return (
    <>
      <strong>{zaaknummer}</strong>
      <span className="lijst__team">{begin === undefined ? team : `${team}, ${begin}`}</span>
    </>
  );
}

const TERMIJNEN = [
  { waarde: 'alle', label: 'Alle' },
  { waarde: 'verstreken', label: 'Verstreken' },
  { waarde: 'vandaag', label: 'Vandaag' },
  { waarde: 'let op', label: 'Let op' },
] as const;
export type Termijnwaarde = (typeof TERMIJNEN)[number]['waarde'];

/** De termijn als keuzerondjes, voor de eigen werkvoorraad: zo staat het aantal dat haast heeft er meteen. */
export function Termijnfilter({
  aantal,
  gekozen,
  geblokkeerd,
  onKies,
}: {
  aantal: (waarde: Termijnwaarde) => number;
  gekozen: Termijnwaarde;
  geblokkeerd: boolean;
  onKies: (waarde: Termijnwaarde) => void;
}) {
  return (
    <Keuzegroep
      id="termijn"
      legenda="Termijn"
      indeling="horizontaal"
      opties={TERMIJNEN.map(({ waarde, label }) => ({
        waarde,
        label: (
          <span>
            {label} <span className="lijstfilters__aantal">{aantal(waarde)}</span>
          </span>
        ),
      }))}
      gekozen={gekozen}
      uitgeschakeld={geblokkeerd}
      onKies={onKies}
    />
  );
}

const aantalZaken = (aantal: number, woord: 'melding' | 'aanvraag'): string =>
  `${aantal} ${aantal === 1 ? woord : woord === 'melding' ? 'meldingen' : 'aanvragen'}`;

/** Hoeveel er in beeld komt: "5 meldingen", of met een filter "2 van 5 meldingen". */
export const telling = (selectie: number, alles: number, woord: 'melding' | 'aanvraag'): string =>
  selectie === alles ? aantalZaken(alles, woord) : `${selectie} van ${aantalZaken(alles, woord)}`;

/** De witte kaart met de lijst: de titel of de tabbladen, hoeveel het er zijn, en één knop voor de uitleg bij alle termijnen. */
export function Lijstkaart({
  titel,
  tabbladen,
  kop,
  metUitleg = false,
  onUitleg,
  children,
}: {
  titel: string;
  /** Bij een werkvoorraad met meer dan één lijst: de keuze tussen de lijsten, in plaats van een zichtbare titel. */
  tabbladen?: ReactNode;
  /** Het aantal en de volgorde. Zonder regels in beeld blijft de kop weg. */
  kop: string | undefined;
  metUitleg?: boolean;
  /** Zonder termijnen in de lijst is er geen uitleg om te tonen. */
  onUitleg?: (metUitleg: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div id={LIJST_ID} className={tabbladen ? 'lijst lijst--tabbladen' : 'lijst'} tabIndex={-1}>
      <Kaart variant="overzicht" titel={titel}>
        {tabbladen}
        {kop && (
          <p className="lijst__kop">
            {kop}
            {onUitleg && (
              <>
                {' '}
                ·{' '}
                <button type="button" onClick={() => onUitleg(!metUitleg)}>
                  {metUitleg ? 'Verberg uitleg bij de termijnen' : 'Toon uitleg bij de termijnen'}
                </button>
              </>
            )}
          </p>
        )}
        {children}
      </Kaart>
    </div>
  );
}

/** Bladeren per vijftien regels; past alles op één pagina, dan staat er niets. */
export function Bladeren({
  pagina: { nummer, totaal },
  geblokkeerd,
  onBlader,
}: {
  pagina: Pagina<unknown>;
  geblokkeerd: boolean;
  onBlader: (nummer: number) => void;
}) {
  if (totaal <= PAGINAGROOTTE) return null;
  const eerste = nummer * PAGINAGROOTTE + 1;
  const laatste = Math.min(totaal, eerste + PAGINAGROOTTE - 1);
  const knop = (naam: string, naar: number, kan: boolean) => (
    // De knop blijft bij aria-disabled klikbaar: toets het ook in de handeling.
    <Button purpose="secondary" disabled={geblokkeerd || !kan} onClick={() => !geblokkeerd && kan && onBlader(naar)}>
      {naam}
    </Button>
  );
  return (
    <div className="lijst__bladeren">
      <span role="status">
        {eerste} tot en met {laatste} van {totaal}
      </span>
      {knop('Vorige', nummer - 1, nummer > 0)}
      {knop('Volgende', nummer + 1, laatste < totaal)}
    </div>
  );
}
