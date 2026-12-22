import { Button } from '@nl-design-system-candidate/button-react';
import { Keuzelijst } from '@uitvoeringsplatform/design-system/keuzelijst';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import type { Teamwerkvoorraadregel } from './bff/teamwerkvoorraad';
import type { Teamnamen } from './teamnamen';

export const alles = { team: '', termijn: '', toewijzing: '' };
type Selectie = typeof alles;

export function selecteer(regels: Teamwerkvoorraadregel[], keuze: Selectie) {
  return regels.filter((m) => {
    const termijn = m.status === 'afgerond' ? 'afgerond' : (m.termijnstatus ?? 'onbekend');
    const toegewezen = m.toegewezenAan === null ? 'nee' : 'ja';
    return (
      (!keuze.team || m.team === keuze.team) &&
      (!keuze.termijn || termijn === keuze.termijn) &&
      (!keuze.toewijzing || toegewezen === keuze.toewijzing)
    );
  });
}

const termijnen = [
  { waarde: 'verstreken', label: 'Verstreken' },
  { waarde: 'vandaag', label: 'Vandaag' },
  { waarde: 'let op', label: 'Let op' },
  { waarde: 'ruim', label: 'Ruim' },
  { waarde: 'onderzoek uitgevoerd', label: 'Onderzoek uitgevoerd' },
  { waarde: 'onbekend', label: 'Onbekend' },
  { waarde: 'afgerond', label: 'Afgerond met open taak' },
];
const toewijzingen = [
  { waarde: 'nee', label: 'Niet toegewezen' },
  { waarde: 'ja', label: 'Toegewezen' },
];

interface Props {
  regels: Teamwerkvoorraadregel[];
  namen: Teamnamen | undefined;
  keuze: Selectie;
  geblokkeerd: boolean;
  kies: (selectie: Selectie) => void;
}

export function Teamfilters({ regels, namen, keuze, geblokkeerd, kies }: Props) {
  const teams = Array.from(new Set(regels.map((m) => m.team)), (waarde) => ({
    waarde,
    label: namen?.team(waarde) ?? waarde,
  }));
  const velden = [
    { sleutel: 'team', label: 'Team', leeg: 'Alle teams', opties: teams },
    { sleutel: 'termijn', label: 'Termijn', leeg: 'Alle termijnen', opties: termijnen },
    { sleutel: 'toewijzing', label: 'Toewijzing', leeg: 'Alle toewijzingen', opties: toewijzingen },
  ] as const;
  return (
    <fieldset className="teamfilters" disabled={geblokkeerd}>
      <legend className="uitvoeringsplatform-verborgen">Teamwerkvoorraad filteren</legend>
      {velden.map(({ sleutel, label, leeg, opties }) => (
        <Veld key={sleutel} id={'filter-' + sleutel} label={label}>
          {(koppeling) => (
            <Keuzelijst
              koppeling={koppeling}
              leeg={leeg}
              opties={opties}
              gekozen={keuze[sleutel]}
              onKies={(waarde) => kies({ ...keuze, [sleutel]: waarde })}
            />
          )}
        </Veld>
      ))}
      <Button
        purpose="secondary"
        onClick={() => {
          kies(alles);
          document.getElementById('filter-team')?.focus();
        }}
      >
        Filters wissen
      </Button>
    </fieldset>
  );
}
