import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { DataBadge } from '@nl-design-system-candidate/data-badge-react/css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useCallback, useEffect, useState } from 'react';
import { haalMijnTeams, type MijnTeams } from './bff/mijn-teams';
import { haalTeamwerkvoorraad, type Teamwerkvoorraad } from './bff/teamwerkvoorraad';
import { type Afloop, HerverdeelFormulier, handelingVoor } from './HerverdeelFormulier';
import './herverdelen.css';
import { datum } from './opmaak';
import { alles, selecteer, Teamfilters } from './Teamfilters';
import { teamnamen, zonderNamen } from './teamnamen';
import { TermijnBadge } from './Termijn';
import './overzicht.css';
import './werkvoorraad.css';
import './teamwerkvoorraad.css';

// De teamwerkvoorraad van de teamleider (T1; ADR-0020; plan-werkplek-teamwerkvoorraad.md): de meldingen van de
// teams waarvan je teamleider bent, toegewezen of niet. `GET /api/teamwerkvoorraad`, met een auditregel per opgehaalde
// melding (doel `termijnen bewaken`). De teamleider ziet termijn en status, niet de inhoud (T4): geen link naar een
// melding en geen oppakken. Het scherm rekent niets uit en sorteert niet: volgorde, termijn en termijnstatus komen
// uit de API (R-001 t/m R-003).
//
// Toewijzen en herverdelen (T2; R-010; plan-werkplek-herverdelen-en-overdragen.md): per regel een handeling die
// onder de regel het formulier opent (`./HerverdeelFormulier.tsx`). De namen van de teams en de consulenten komen
// uit `GET /api/mijn-teams` (ADR-0034), met een auditregel per team (doel `werk verdelen`), ook in de kolom
// Toegewezen (beslispunt C); geen extra veld in de teamwerkvoorraad. Na het herverdelen haalt het scherm de lijst
// opnieuw op, niet de teams: de consulenten van een team veranderen er niet door.

// Filter en blader lokaal over dezelfde geautoriseerde lijst. De API auditeert ook de andere pagina's.
const PAGINAGROOTTE = 15;
const KOLOMMEN = [
  { kop: 'Melding', smal: 'vrij' },
  { kop: 'Team' },
  { kop: 'Termijn', smal: 'accent' },
  { kop: 'Einde termijn', labelSmal: 'Uiterlijk' },
  { kop: 'Status' },
  { kop: 'Toegewezen', labelSmal: 'Consulent' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

/** De eigen teams: nog niet binnen, binnen, of niet op te halen. */
type Teams = { soort: 'laden' } | { soort: 'binnen'; teams: MijnTeams } | { soort: 'fout' };

/** Wat het scherm zegt na een handeling buiten het formulier. */
type Bericht = { soort: 'bevestiging' | 'fout'; tekst: string } | undefined;

/** Het ID van de knop van een regel, voor de focus na het formulier. */
const knopId = (melding: string) => `herverdelen-${melding}`;

/** Het ID van het formulier van een regel, voor `aria-controls` op de knop. */
const formulierId = (melding: string) => `herverdelen-formulier-${melding}`;

/** Het blok met wat het scherm na een handeling zegt; de focus gaat erheen als de regel er niet meer is. */
const BERICHT_ID = 'herverdelen-bericht';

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
  const [keuze, zetKeuze] = useState(alles);
  const [pagina, zetPagina] = useState(0);
  const [terug, zetTerug] = useState<string>();
  const [bezig, zetBezig] = useState(false);
  const regels = teamwerkvoorraad?.meldingen ?? [];
  const selectie = selecteer(regels, keuze);
  const zichtbaar = selectie.slice(pagina * PAGINAGROOTTE, (pagina + 1) * PAGINAGROOTTE);
  const geblokkeerd = open !== undefined || bezig;

  function kies(nieuw: typeof alles, nummer = 0) {
    zetKeuze(nieuw);
    zetPagina(nummer);
    zetBericht(undefined);
    zetTerug(undefined);
  }

  function blader(nummer: number) {
    if (geblokkeerd || nummer < 0 || nummer * PAGINAGROOTTE >= selectie.length) return;
    kies(keuze, nummer);
    focusNa('teamlijst');
  }

  /** Haalt de lijst (opnieuw) op; geeft hem terug, of undefined als dat niet lukte. */
  const laad = useCallback(async (): Promise<Teamwerkvoorraad | undefined> => {
    try {
      const gevonden = await haalTeamwerkvoorraad(peildatum);
      zetTeamwerkvoorraad(gevonden);
      zetFout(false);
      return gevonden;
    } catch {
      zetFout(true);
      return undefined;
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
    // Eerst de lijst opnieuw, dan pas het bericht: dat zegt alleen "opnieuw opgehaald" als dat ook lukte (review
    // PR #249, punt 1).
    zetBezig(true);
    const lijst = await laad();
    zetBezig(false);
    const actueel = lijst?.meldingen.find((m) => m.id === melding);
    const filters =
      lijst && keuze.team && !lijst.meldingen.some((m) => m.team === keuze.team) ? { ...keuze, team: '' } : keuze;
    zetKeuze(filters);

    const opgehaald = lijst !== undefined;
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
          (opgehaald
            ? 'dat team. De lijst is opnieuw opgehaald.'
            : 'dat team. De lijst kon niet opnieuw worden opgehaald; wat er staat, kan verouderd zijn.'),
      });
    } else if (uitkomst.soort === 'veranderd') {
      // Besluit 11: de lijst was verouderd. Er is niets gewijzigd; de nieuwe lijst laat zien bij wie ze nu ligt.
      zetBericht({
        soort: 'fout',
        tekst:
          `${gedaan === 'toegewezen' ? 'Toewijzen' : 'Herverdelen'} van melding ${melding} is niet gedaan: de melding ` +
          'ligt intussen bij een andere consulent. ' +
          (opgehaald
            ? actueel
              ? 'De lijst is opnieuw opgehaald. Huidige toewijzing: ' +
                (namen ?? zonderNamen).toegewezen(actueel.toegewezenAan) +
                '.'
              : 'De melding staat niet meer in je teamwerkvoorraad.'
            : 'De lijst kon niet opnieuw worden opgehaald; vernieuw de pagina voordat je het opnieuw probeert.'),
      });
    } else {
      zetBericht({
        soort: 'fout',
        tekst:
          `Het is niet zeker of melding ${melding} is ${gedaan}: er kwam geen duidelijk antwoord. ` +
          (opgehaald
            ? 'De lijst is opnieuw opgehaald; kijk daar eerst voordat je het opnieuw probeert.'
            : 'De lijst kon ook niet opnieuw worden opgehaald; vernieuw de pagina voordat je het opnieuw probeert.'),
      });
    }
    // Behoud de selectie. Volg de regel als die door de nieuwe volgorde op een andere pagina staat.
    const nieuw = selecteer(lijst?.meldingen ?? regels, filters);
    const index = nieuw.findIndex((m) => m.id === melding);
    zetPagina(
      index >= 0
        ? Math.floor(index / PAGINAGROOTTE)
        : Math.min(pagina, Math.max(0, Math.ceil(nieuw.length / PAGINAGROOTTE) - 1)),
    );
    if (index < 0 && actueel) zetTerug(melding);
    focusNa(index >= 0 ? knopId(melding) : BERICHT_ID);
  }

  function openFormulier(melding: string) {
    if (bezig) return;
    zetTerug(undefined);
    zetBericht(undefined);
    zetOpen((huidig) => (huidig === melding ? undefined : melding));
  }

  return (
    <div className="uitvoeringsplatform-thema uitvoeringsplatform-werkplek werkplek-overzicht werkvoorraad teamwerkvoorraad">
      <div className="werkvoorraad__titel">
        <Heading level={1}>Teamwerkvoorraad</Heading>
        {teamwerkvoorraad && <span>Peildatum {datum(teamwerkvoorraad.peildatum)}.</span>}
      </div>
      {!teamwerkvoorraad && !fout && <p role="status">Teamwerkvoorraad ophalen…</p>}
      {regels.length > 0 && (
        <Teamfilters regels={regels} namen={namen} keuze={keuze} geblokkeerd={geblokkeerd} kies={kies} />
      )}
      {/* Eén blok voor de bevestiging en de fout, zodat de focus erheen kan als de regel weg is. */}
      <div id={BERICHT_ID} tabIndex={-1}>
        <div role="status">
          {bericht?.soort === 'bevestiging' && <Mededeling soort="info">{bericht.tekst}</Mededeling>}
        </div>
        {bericht?.soort === 'fout' && (
          <Mededeling soort="fout" rol="alert">
            {bericht.tekst}
          </Mededeling>
        )}
        {terug && (
          <p>
            De melding valt buiten je selectie.{' '}
            <Button
              purpose="secondary"
              onClick={() => {
                kies(alles, Math.floor(regels.findIndex((m) => m.id === terug) / PAGINAGROOTTE));
                focusNa(knopId(terug));
              }}
            >
              Toon {terug} in de lijst
            </Button>
          </p>
        )}
      </div>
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
        <div id="teamlijst" tabIndex={-1}>
          <Kaart
            variant="overzicht"
            titel={keuze.termijn === 'afgerond' ? 'Afgerond met open taak' : 'Meldingen van mijn teams'}
          >
            {!zichtbaar.length ? (
              <p role="status">Geen meldingen met deze filters. Pas je selectie aan of wis de filters.</p>
            ) : (
              <>
                <p className="werkvoorraad__volgorde">
                  {keuze.termijn === 'afgerond'
                    ? 'Deze meldingen zijn afgerond. Er staat nog een taak open.'
                    : 'Op volgorde van de einddatum. Afgeronde meldingen met een open taak hebben geen lopende termijn.'}
                </p>
                <Tabel
                  variant="overzicht"
                  bijschriftVerborgen
                  bijschrift="Teamwerkvoorraad: meldingen van jouw teams op volgorde van het einde van de lopende termijn"
                  kolommen={KOLOMMEN}
                  rijen={zichtbaar.map((m) => {
                    const handeling = handelingVoor(m);
                    return {
                      sleutel: m.id,
                      cellen: [
                        <strong key="nummer">{m.id}</strong>,
                        <div key="team" className="teamnaam">
                          {namen?.team(m.team) ?? m.team}
                        </div>,
                        <div key="termijn">
                          {m.status === 'afgerond' ? <DataBadge>Open taak</DataBadge> : <TermijnBadge melding={m} />}
                          <details>
                            <summary>
                              Datums en uitleg<span className="uitvoeringsplatform-verborgen"> bij {m.id}</span>
                            </summary>
                            Gemeld op <time dateTime={m.meldingsdatum}>{datum(m.meldingsdatum)}</time>.{' '}
                            <p>{m.uitleg}</p>
                          </details>
                        </div>,
                        m.status === 'afgerond' ? (
                          'Geen termijn'
                        ) : m.einddatum ? (
                          <time key="einde" dateTime={m.einddatum}>
                            {datum(m.einddatum)}
                          </time>
                        ) : (
                          'onbekend'
                        ),
                        <span key="status" className="werkvoorraad__status">
                          {m.status}
                        </span>,
                        <div key="consulent" className="teamconsulent">
                          {(namen ?? zonderNamen).toegewezen(m.toegewezenAan)}
                        </div>,
                        namen && (
                          <Button
                            key="herverdelen"
                            id={knopId(m.id)}
                            disabled={bezig}
                            purpose="secondary"
                            aria-label={`${handeling.naam} melding ${m.id}`}
                            aria-expanded={open === m.id}
                            aria-controls={open === m.id ? formulierId(m.id) : undefined}
                            onClick={() => openFormulier(m.id)}
                          >
                            {handeling.naam}
                          </Button>
                        ),
                      ],
                      onder: namen && open === m.id && (
                        <HerverdeelFormulier
                          id={formulierId(m.id)}
                          melding={m}
                          namen={namen}
                          bezig={bezig}
                          zetBezig={zetBezig}
                          onAfloop={(uitkomst) => void afloop(m.id, handeling.gedaan, uitkomst)}
                        />
                      ),
                    };
                  })}
                />
                {selectie.length > PAGINAGROOTTE && (
                  <div className="teambladeren">
                    <Button
                      purpose="secondary"
                      disabled={geblokkeerd || pagina === 0}
                      onClick={() => blader(pagina - 1)}
                    >
                      Vorige
                    </Button>
                    <span role="status">
                      Pagina {pagina + 1} van {Math.ceil(selectie.length / PAGINAGROOTTE)}
                    </span>
                    <Button
                      purpose="secondary"
                      disabled={geblokkeerd || (pagina + 1) * PAGINAGROOTTE >= selectie.length}
                      onClick={() => blader(pagina + 1)}
                    >
                      Volgende
                    </Button>
                  </div>
                )}
              </>
            )}
          </Kaart>
        </div>
      )}
    </div>
  );
}
