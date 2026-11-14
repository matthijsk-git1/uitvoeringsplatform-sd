import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Melding as Mededeling } from '@uitvoeringsplatform/design-system/melding';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useCallback, useEffect, useState } from 'react';
import { haalMijnTeams, type MijnTeams } from './bff/mijn-teams';
import { haalTeamwerkvoorraad, type Teamwerkvoorraad } from './bff/teamwerkvoorraad';
import { type Afloop, HerverdeelFormulier, handelingVoor } from './HerverdeelFormulier';
import './herverdelen.css';
import { datum } from './opmaak';
import { teamnamen, zonderNamen } from './teamnamen';
import { Termijn } from './Termijn';

// De teamwerkvoorraad van de teamleider (T1; ADR-0020; plan-werkplek-teamwerkvoorraad.md): de meldingen van de
// teams waarvan je teamleider bent, toegewezen of niet. `GET /api/teamwerkvoorraad`, met een auditregel per getoonde
// melding (doel `termijnen bewaken`). De teamleider ziet termijn en status, niet de inhoud (T4): geen link naar een
// melding en geen oppakken. Het scherm rekent niets uit en sorteert niet: volgorde, termijn en termijnstatus komen
// uit de API (R-001 t/m R-003).
//
// Toewijzen en herverdelen (T2; R-010; plan-werkplek-herverdelen-en-overdragen.md): per regel een handeling die
// onder de regel het formulier opent (`./HerverdeelFormulier.tsx`). De namen van de teams en de consulenten komen
// uit `GET /api/mijn-teams` (ADR-0034), met een auditregel per team (doel `werk verdelen`), ook in de kolom
// Toegewezen (beslispunt C); geen extra veld in de teamwerkvoorraad. Na het herverdelen haalt het scherm de lijst
// opnieuw op, niet de teams: de consulenten van een team veranderen er niet door.

const KOLOMMEN = [
  { kop: 'Melding' },
  { kop: 'Meldingsdatum' },
  { kop: 'Einde onderzoek' },
  { kop: 'Termijn' },
  { kop: 'Status' },
  { kop: 'Team' },
  { kop: 'Toegewezen' },
  { kop: 'Actie', verborgen: true },
];

/** De eigen teams: nog niet binnen, binnen, of niet op te halen. */
type Teams = { soort: 'laden' } | { soort: 'binnen'; teams: MijnTeams } | { soort: 'fout' };

/** Wat het scherm zegt na een handeling buiten het formulier. */
type Bericht = { soort: 'bevestiging' | 'fout'; tekst: string } | undefined;

/** Het ID van de knop van een regel, voor de focus na het formulier. */
const knopId = (melding: string) => `herverdelen-${melding}`;

/**
 * Zet na de volgende render de focus op het element met dit ID, zoals de knop van een regel die na het opnieuw
 * ophalen weer in de lijst staat (WCAG 2.4.3).
 */
function useFocusNa(): (elementId: string) => void {
  const [doel, zetDoel] = useState<{ elementId: string } | null>(null);
  useEffect(() => {
    if (doel) document.getElementById(doel.elementId)?.focus();
  }, [doel]);
  return useCallback((elementId: string) => zetDoel({ elementId }), []);
}

export function TeamwerkvoorraadScherm({ peildatum }: { peildatum: string | undefined }) {
  const [teamwerkvoorraad, zetTeamwerkvoorraad] = useState<Teamwerkvoorraad | undefined>();
  const [fout, zetFout] = useState(false);
  const [teams, zetTeams] = useState<Teams>({ soort: 'laden' });
  const [open, zetOpen] = useState<string | undefined>();
  const [bericht, zetBericht] = useState<Bericht>();
  const focusNa = useFocusNa();

  const laad = useCallback(async () => {
    try {
      zetTeamwerkvoorraad(await haalTeamwerkvoorraad(peildatum));
      zetFout(false);
    } catch {
      zetFout(true);
    }
  }, [peildatum]);

  useEffect(() => {
    void laad();
  }, [laad]);

  useEffect(() => {
    haalMijnTeams().then(
      (gevonden) => zetTeams({ soort: 'binnen', teams: gevonden }),
      () => zetTeams({ soort: 'fout' }),
    );
  }, []);

  const namen = teams.soort === 'binnen' ? teamnamen(teams.teams) : undefined;

  async function afloop(melding: string, gedaan: string, uitkomst: Afloop) {
    zetOpen(undefined);
    if (uitkomst.soort === 'geannuleerd') {
      focusNa(knopId(melding));
      return;
    }
    if (uitkomst.soort === 'herverdeeld') {
      zetBericht({
        soort: 'bevestiging',
        tekst: `Melding ${melding} is toegewezen aan ${namen?.consulent(uitkomst.consulent) ?? 'een consulent'}.`,
      });
    } else if (uitkomst.soort === 'niet gevonden') {
      zetBericht({
        soort: 'fout',
        tekst:
          `${gedaan === 'toegewezen' ? 'Toewijzen' : 'Herverdelen'} van melding ${melding} is geweigerd: de melding ` +
          'ligt niet (meer) bij een team waarvan je teamleider bent, of de gekozen consulent is geen consulent in ' +
          'dat team. De lijst is opnieuw opgehaald.',
      });
    } else {
      zetBericht({
        soort: 'fout',
        tekst:
          `Het is niet zeker of melding ${melding} is ${gedaan}: er kwam geen duidelijk antwoord. De lijst is ` +
          'opnieuw opgehaald; kijk daar eerst voordat je het opnieuw probeert.',
      });
    }
    await laad();
    if (uitkomst.soort === 'herverdeeld') focusNa(knopId(melding));
  }

  function openFormulier(melding: string) {
    zetBericht(undefined);
    zetOpen((huidig) => (huidig === melding ? undefined : melding));
  }

  return (
    <>
      <Heading level={1}>Teamwerkvoorraad</Heading>
      {teamwerkvoorraad && <Paragraph>Peildatum {datum(teamwerkvoorraad.peildatum)}.</Paragraph>}
      <div role="status">
        {bericht?.soort === 'bevestiging' && <Mededeling soort="info">{bericht.tekst}</Mededeling>}
      </div>
      {bericht?.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          {bericht.tekst}
        </Mededeling>
      )}
      {fout && (
        <Mededeling soort="fout" rol="alert">
          De teamwerkvoorraad kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {teams.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De consulenten van jouw teams konden niet worden opgehaald. De lijst staat er, maar toewijzen en herverdelen
          kan nu niet. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {teamwerkvoorraad && teamwerkvoorraad.meldingen.length === 0 && (
        <Paragraph>Er liggen geen meldingen bij jouw teams.</Paragraph>
      )}
      {teamwerkvoorraad && teamwerkvoorraad.meldingen.length > 0 && (
        <Tabel
          bijschrift="Teamwerkvoorraad: meldingen van jouw teams op volgorde van het einde van de onderzoekstermijn"
          kolommen={KOLOMMEN}
          rijen={teamwerkvoorraad.meldingen.map((m) => {
            const handeling = handelingVoor(m);
            return {
              sleutel: m.id,
              cellen: [
                m.id,
                datum(m.meldingsdatum),
                m.einddatum ? datum(m.einddatum) : 'onbekend',
                <Termijn key="termijn" melding={m} />,
                m.status,
                // Zonder de eigen teams het ID van het team, zoals in T1: geen persoonsgegeven.
                namen?.team(m.team) ?? m.team,
                (namen ?? zonderNamen).toegewezen(m.toegewezenAan),
                namen && (
                  <Button
                    key="herverdelen"
                    id={knopId(m.id)}
                    purpose="secondary"
                    aria-label={`${handeling.naam} melding ${m.id}`}
                    aria-expanded={open === m.id}
                    onClick={() => openFormulier(m.id)}
                  >
                    {handeling.naam}
                  </Button>
                ),
              ],
              onder: namen && open === m.id && (
                <HerverdeelFormulier
                  melding={m}
                  namen={namen}
                  onAfloop={(uitkomst) => void afloop(m.id, handeling.gedaan, uitkomst)}
                />
              ),
            };
          })}
        />
      )}
    </>
  );
}
