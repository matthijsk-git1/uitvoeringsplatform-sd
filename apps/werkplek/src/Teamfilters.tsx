import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import type { Lijstkeuze } from '@uitvoeringsplatform/design-system/keuzelijst';
import { useRef } from 'react';
import { telPer } from './lijst';
import { Filterlijst, Lijstfilters, wachtOpKeuzes, Zoekveld } from './Lijstdelen';
import {
  alles,
  consulentkeuze,
  IEMAND_ANDERS,
  NIEMAND,
  selecteer,
  type Teamregel,
  type Teamselectie,
} from './teamlijst';

/** De lopende termijn in het filter; een domein vult aan met wat daar geen lopende termijn heeft. */
export const TERMIJNKEUZES: readonly Lijstkeuze[] = [
  { waarde: 'verstreken', label: 'Verstreken' },
  { waarde: 'vandaag', label: 'Vandaag' },
  { waarde: 'let op', label: 'Let op' },
  { waarde: 'ruim', label: 'Ruim' },
];

interface Props {
  regels: readonly Teamregel[];
  keuze: Teamselectie;
  teams: readonly Lijstkeuze[];
  termijnen: readonly Lijstkeuze[];
  /** De consulenten van de eigen teams op naam; leeg zolang de namen er niet zijn. */
  consulenten: readonly Lijstkeuze[];
  /** Wie er in dit domein aan zet kan zijn. */
  wachtOp: readonly string[];
  jeugd?: boolean | undefined;
  geblokkeerd: boolean;
  kies: (selectie: Teamselectie) => void;
}

/** Zoeken en filteren in de teamwerkvoorraad, in elk domein gelijk (`./teamlijst.ts`). */
export function Teamfilters({
  regels,
  keuze,
  teams,
  termijnen,
  consulenten,
  wachtOp,
  jeugd = false,
  geblokkeerd,
  kies,
}: Props) {
  const zoekveld = useRef<HTMLInputElement>(null);
  const bekend = new Set(consulenten.map((c) => c.waarde));
  const iemandAnders = regels.some((r) => consulentkeuze(r.toegewezenAan, bekend) === IEMAND_ANDERS);
  /** Hoeveel regels je overhoudt als je deze waarde kiest en de andere filters zo laat. */
  const aantal = (sleutel: keyof Teamselectie, waardeVan: (regel: Teamregel) => string) =>
    telPer(selecteer(regels, { ...keuze, [sleutel]: '' }, bekend), waardeVan);
  const zet = (sleutel: keyof Teamselectie) => (waarde: string) => kies({ ...keuze, [sleutel]: waarde });
  return (
    <Lijstfilters geblokkeerd={geblokkeerd}>
      <Zoekveld veld={zoekveld} tekst={keuze.zoek} onZoek={zet('zoek')} />
      <Filterlijst
        id="filter-team"
        label="Team"
        leeg="Alle teams"
        opties={teams}
        aantal={aantal('team', (r) => r.team)}
        gekozen={keuze.team}
        onKies={zet('team')}
      />
      <Filterlijst
        id="filter-termijn"
        label="Termijn"
        leeg="Alle termijnen"
        opties={termijnen}
        aantal={aantal('termijn', (r) => r.termijnkeuze)}
        gekozen={keuze.termijn}
        onKies={zet('termijn')}
      />
      <Filterlijst
        id="filter-consulent"
        label="Consulent"
        leeg="Iedereen"
        opties={[
          { waarde: NIEMAND, label: 'Niet toegewezen' },
          ...consulenten,
          ...(iemandAnders || keuze.consulent === IEMAND_ANDERS
            ? [{ waarde: IEMAND_ANDERS, label: consulenten.length > 0 ? 'Overig toegewezen' : 'Toegewezen' }]
            : []),
        ]}
        aantal={aantal('consulent', (r) => consulentkeuze(r.toegewezenAan, bekend))}
        gekozen={keuze.consulent}
        onKies={zet('consulent')}
      />
      <Filterlijst
        id="filter-wacht-op"
        label="Wacht op"
        leeg="Iedereen"
        opties={wachtOpKeuzes(wachtOp, false, jeugd)}
        aantal={aantal('wachtOp', (r) => r.wachtOp)}
        gekozen={keuze.wachtOp}
        onKies={zet('wachtOp')}
      />
      <Button
        purpose="secondary"
        onClick={() => {
          kies(alles);
          zoekveld.current?.focus();
        }}
      >
        Filters wissen
      </Button>
    </Lijstfilters>
  );
}
