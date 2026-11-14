import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
// Een mededeling, zoals een fout; niet te verwarren met een Wmo-melding.
import { Melding as Mededeling } from '@uitvoeringsplatform/design-system/melding';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useEffect, useState } from 'react';
import { haalTeamwerkvoorraad, type Teamwerkvoorraad } from './bff/teamwerkvoorraad';
import { datum } from './opmaak';
import { Termijn } from './Termijn';

// De teamwerkvoorraad van de teamleider (T1; ADR-0020; plan-werkplek-teamwerkvoorraad.md): de meldingen van de
// teams waarvan je teamleider bent, toegewezen of niet. Eén verzoek, `GET /api/teamwerkvoorraad`, met een auditregel
// per getoonde melding (doel `termijnen bewaken`). De teamleider ziet termijn en status, niet de inhoud (T4): geen
// link naar een melding en geen oppakken. Het scherm rekent niets uit en sorteert niet: volgorde, termijn en
// termijnstatus komen uit de API (R-001 t/m R-003).

const KOLOMMEN = [
  { kop: 'Melding' },
  { kop: 'Meldingsdatum' },
  { kop: 'Einde onderzoek' },
  { kop: 'Termijn' },
  { kop: 'Status' },
  { kop: 'Team' },
  { kop: 'Toegewezen' },
];

/**
 * [P] Alleen of de melding is toegewezen, niet aan wie: het interne ID zegt de teamleider niets, en een naam komt
 * met de route voor de leden van een team (T2; plan van aanpak, nieuwe [Q]'s).
 */
const toegewezen = (toegewezenAan: string | null): string =>
  toegewezenAan === null ? 'niet toegewezen' : 'toegewezen';

export function TeamwerkvoorraadScherm({ peildatum }: { peildatum: string | undefined }) {
  const [teamwerkvoorraad, zetTeamwerkvoorraad] = useState<Teamwerkvoorraad | undefined>();
  const [fout, zetFout] = useState(false);

  useEffect(() => {
    haalTeamwerkvoorraad(peildatum).then(
      (gevonden) => zetTeamwerkvoorraad(gevonden),
      () => zetFout(true),
    );
  }, [peildatum]);

  return (
    <>
      <Heading level={1}>Teamwerkvoorraad</Heading>
      {teamwerkvoorraad && <Paragraph>Peildatum {datum(teamwerkvoorraad.peildatum)}.</Paragraph>}
      {fout && (
        <Mededeling soort="fout" rol="alert">
          De teamwerkvoorraad kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {teamwerkvoorraad && teamwerkvoorraad.meldingen.length === 0 && (
        <Paragraph>Er liggen geen meldingen bij jouw teams.</Paragraph>
      )}
      {teamwerkvoorraad && teamwerkvoorraad.meldingen.length > 0 && (
        <Tabel
          bijschrift="Teamwerkvoorraad: meldingen van jouw teams op volgorde van het einde van de onderzoekstermijn"
          kolommen={KOLOMMEN}
          rijen={teamwerkvoorraad.meldingen.map((m) => ({
            sleutel: m.id,
            cellen: [
              m.id,
              datum(m.meldingsdatum),
              m.einddatum ? datum(m.einddatum) : 'onbekend',
              <Termijn key="termijn" melding={m} />,
              m.status,
              m.team,
              toegewezen(m.toegewezenAan),
            ],
          }))}
        />
      )}
    </>
  );
}
