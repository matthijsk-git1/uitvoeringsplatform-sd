import { useState } from 'react';
import { useFocusNa } from './focus-na';
import { paginaMet, paginaVan, pastBijZoekterm, zoeksleutel } from './lijst';
import { LIJST_ID } from './Lijstdelen';

// De teamwerkvoorraad van een teamleider in elk domein (AUD-063, AUD-068): zoeken, filteren op team, termijn, consulent
// en wie aan zet is, en bladeren over de lijst die de API gaf. Na het verdelen volgt de lijst de regel, ook naar een andere pagina.

/** Wat de lijst van een regel moet weten; het scherm vertaalt zijn eigen velden hierheen. */
export interface Teamregel {
  readonly id: string;
  readonly zaaknummer: string;
  readonly team: string;
  /** De waarde in het filter Termijn. */
  readonly termijnkeuze: string;
  /** Wie nu aan zet is: de waarde in het filter Wacht op. */
  readonly wachtOp: string;
  /** Het interne ID van de consulent, of null als de zaak nog bij niemand ligt. */
  readonly toegewezenAan: string | null;
}

/** De keuzes in het filter Consulent die geen ID van een consulent zijn. */
export const NIEMAND = 'niemand';
export const IEMAND_ANDERS = 'iemand anders';

export const alles = { zoek: '', team: '', termijn: '', consulent: '', wachtOp: '' };
export type Teamselectie = typeof alles;

/** De waarde van een regel in het filter Consulent; `bekend` zijn de consulenten met een naam in de keuzelijst. */
export function consulentkeuze(toegewezenAan: string | null, bekend: ReadonlySet<string>): string {
  if (toegewezenAan === null) return NIEMAND;
  return bekend.has(toegewezenAan) ? toegewezenAan : IEMAND_ANDERS;
}

export function selecteer<R extends Teamregel>(
  regels: readonly R[],
  keuze: Teamselectie,
  bekend: ReadonlySet<string>,
): R[] {
  const zoekterm = zoeksleutel(keuze.zoek);
  return regels.filter(
    (r) =>
      (!keuze.team || r.team === keuze.team) &&
      (!keuze.termijn || r.termijnkeuze === keuze.termijn) &&
      (!keuze.consulent || consulentkeuze(r.toegewezenAan, bekend) === keuze.consulent) &&
      (!keuze.wachtOp || r.wachtOp === keuze.wachtOp) &&
      pastBijZoekterm(r.zaaknummer, zoekterm),
  );
}

export function useTeamlijst<R extends Teamregel>(
  regels: readonly R[],
  {
    bekend,
    knopId,
    onWijzig,
  }: {
    bekend: ReadonlySet<string>;
    /** Het ID van de knop bij een regel, voor de focus. */
    knopId: (id: string) => string;
    /** Bij een andere selectie of pagina: het bericht van zonet hoort daar niet meer bij. */
    onWijzig: () => void;
  },
) {
  const [keuze, zetKeuze] = useState(alles);
  const [gevraagd, zetGevraagd] = useState(0);
  const [buiten, zetBuiten] = useState<{ id: string; zaaknummer: string }>();
  const focusNa = useFocusNa();
  const selectie = selecteer(regels, keuze, bekend);

  function kies(nieuw: Teamselectie, nummer = 0) {
    zetKeuze(nieuw);
    zetGevraagd(nummer);
    zetBuiten(undefined);
    onWijzig();
  }

  return {
    keuze,
    selectie,
    pagina: paginaVan(selectie, gevraagd),
    kies,
    blader(nummer: number) {
      kies(keuze, nummer);
      focusNa(LIJST_ID);
    },
    /** De regel die na het verdelen buiten de selectie valt, en de weg erheen. */
    buiten,
    vergeetBuiten: () => zetBuiten(undefined),
    toonBuiten() {
      if (!buiten) return;
      kies(alles, paginaMet(regels, buiten.id) ?? 0);
      focusNa(knopId(buiten.id));
    },
    /**
     * Na het verdelen met de nieuwe lijst: houd de selectie vast en ga mee naar de pagina waar de regel nu staat. Geeft
     * terug of de regel in beeld is. Een team waar niets meer ligt, valt uit het filter.
     */
    volg(id: string, nieuw: readonly R[]): boolean {
      const filters = keuze.team && !nieuw.some((r) => r.team === keuze.team) ? { ...keuze, team: '' } : keuze;
      zetKeuze(filters);
      const nummer = paginaMet(selecteer(nieuw, filters, bekend), id);
      if (nummer !== undefined) zetGevraagd(nummer);
      const regel = nieuw.find((r) => r.id === id);
      zetBuiten(nummer === undefined && regel ? { id: regel.id, zaaknummer: regel.zaaknummer } : undefined);
      return nummer !== undefined;
    },
  };
}
