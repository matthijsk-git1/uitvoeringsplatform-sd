import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { DataBadge } from '@nl-design-system-candidate/data-badge-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { Schermkop } from './Schermkop';
import { haalMijnTeams, type MijnWmoTeams } from './bff/mijn-teams';
import { herverdeel, naarAnderTeam } from './bff/herverdelen';
import {
  haalTeamwerkvoorraad,
  type Teamwerkvoorraad,
  type Teamwerkvoorraadregel,
  type WaaromBijTeam,
} from './bff/teamwerkvoorraad';
import { WACHT_OP } from './bff/werkvoorraad';
import { Emailsignaal } from './Emailsignaal';
import { type Afloop, HerverdeelFormulier, handelingVoor } from './HerverdeelFormulier';
import { type Bericht, berichtNaAfloop } from './herverdeelbericht';
import './herverdelen.css';
import { Bladeren, Lijstkaart, NummerMetTeam, telling, WachtOp } from './Lijstdelen';
import { datum, uitersteBeslisdatum } from './opmaak';
import { Teamtabs } from './Teamtabs';
import { Teamfilters, TERMIJNKEUZES } from './Teamfilters';
import { useTeamlijst } from './teamlijst';
import { teamnamen, zonderNamen } from './teamnamen';
import { TermijnBadge } from './Termijn';
import { useFocusNa } from './focus-na';
import { VERDELING, VERDELING_UITLEG } from './verdeelwoorden';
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

// Zoeken, filteren en bladeren gaan lokaal over dezelfde geautoriseerde lijst (`./teamlijst.ts`). De API auditeert ook de
// andere pagina's.
const KOLOMMEN = [
  { kop: 'Melding', smal: 'vrij', heel: true },
  { kop: 'Termijn', smal: 'accent' },
  { kop: 'Einde termijn', labelSmal: 'Uiterlijk' },
  { kop: 'Wacht op' },
  { kop: 'Status' },
  { kop: 'Toegewezen', labelSmal: 'Consulent' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

const TERMIJNEN = [
  ...TERMIJNKEUZES,
  { waarde: 'staat stil', label: 'Staat stil' },
  { waarde: 'onderzoek uitgevoerd', label: 'Onderzoek uitgevoerd' },
  { waarde: 'onbekend', label: 'Onbekend' },
  { waarde: 'afgerond', label: 'Afgerond met open taak' },
];

/** De eigen teams: nog niet binnen, binnen, of niet op te halen. */
type Teams = { soort: 'laden' } | { soort: 'binnen'; teams: MijnWmoTeams } | { soort: 'fout' };

/** Het ID van de knop van een regel, voor de focus na het formulier. */
const knopId = (melding: string) => `herverdelen-${melding}`;

/** Het ID van het formulier van een regel, voor `aria-controls` op de knop. */
const formulierId = (melding: string) => `herverdelen-formulier-${melding}`;

/** Het blok met wat het scherm na een handeling zegt; de focus gaat erheen als de regel er niet meer is. */
const BERICHT_ID = 'herverdelen-bericht';

/** Wat er met de termijn gebeurt als deze melding naar een ander gaat. */
function termijnBijVerdelen(melding: Teamwerkvoorraadregel): string {
  if (melding.status === 'afgerond') return 'De melding blijft afgerond.';
  if (melding.termijnstatus === 'onderzoek uitgevoerd') return 'Het onderzoek is al uitgevoerd.';
  if (melding.termijnstatus === 'staat stil') return 'De beslistermijn staat stil.';
  return melding.termijn === 'beslistermijn'
    ? 'De beslistermijn loopt door.'
    : 'De termijn van het onderzoek loopt door.';
}

/** Waarom een melding bij dit team ligt (R-082). Niet welke wijk het is: dat zegt waar de inwoner woont. */
const HERKOMST: Record<WaaromBijTeam, string> = {
  wijk: 'Deze melding kwam bij dit team door de wijk waar de inwoner woont.',
  'geen team bij de wijk':
    'De wijk waar de inwoner woont, had bij de melding geen team. Daarom kwam ze bij het team dat de nieuwe meldingen krijgt.',
  'wijk onbekend':
    'De wijk waar de inwoner woont, is niet gevonden. Daarom kwam deze melding bij het team dat de nieuwe meldingen krijgt.',
  'ander team': 'Deze melding is overgedragen door een ander team.',
};

const alsTeamregel = (melding: Teamwerkvoorraadregel) => ({
  ...melding,
  termijnkeuze: melding.status === 'afgerond' ? 'afgerond' : (melding.termijnstatus ?? 'onbekend'),
});

/** Hoe elk eigen team vandaag verdeelt (R-076), zodat een teamleider weet of er iets toe te wijzen blijft. Alleen de beheerder wijzigt dat. */
function Verdeelregels({ teams }: MijnWmoTeams) {
  if (teams.length === 0) return null;
  return (
    <Paragraph>
      {teams.map(({ id, naam, verdeling }, i) => (
        <Fragment key={id}>
          {i > 0 && <br />}
          <span>
            {naam} verdeelt nieuwe meldingen {VERDELING[verdeling]}. {VERDELING_UITLEG[verdeling]}
          </span>
        </Fragment>
      ))}
    </Paragraph>
  );
}

export function TeamwerkvoorraadScherm({ peildatum }: { peildatum: string | undefined }) {
  const [teamwerkvoorraad, zetTeamwerkvoorraad] = useState<Teamwerkvoorraad | undefined>();
  const [fout, zetFout] = useState(false);
  const [teams, zetTeams] = useState<Teams>({ soort: 'laden' });
  const [open, zetOpen] = useState<string | undefined>();
  const [bericht, zetBericht] = useState<Bericht | undefined>();
  const focusNa = useFocusNa();
  const [metUitleg, zetMetUitleg] = useState(false);
  const [bezig, zetBezig] = useState(false);
  const [metToelichting, zetMetToelichting] = useState(false);
  const geblokkeerd = open !== undefined || bezig;
  const regels = (teamwerkvoorraad?.meldingen ?? []).map(alsTeamregel);
  const namen = teams.soort === 'binnen' ? teamnamen(teams.teams) : undefined;
  const lijst = useTeamlijst(regels, {
    bekend: new Set(namen?.consulenten.map((c) => c.id)),
    knopId,
    onWijzig: () => zetBericht(undefined),
  });
  const { keuze, selectie, pagina } = lijst;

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

  async function afloop({ id: melding, zaaknummer }: Teamwerkvoorraadregel, gedaan: string, uitkomst: Afloop) {
    zetOpen(undefined);
    if (uitkomst.soort === 'geannuleerd') {
      focusNa(knopId(melding));
      return;
    }
    // Eerst de lijst opnieuw, dan pas het bericht: dat zegt alleen "opnieuw opgehaald" als dat ook lukte (review
    // PR #249, punt 1).
    zetBezig(true);
    const nieuw = await laad();
    zetBezig(false);
    const actueel = nieuw?.meldingen.find((m) => m.id === melding);
    zetBericht(
      berichtNaAfloop(
        { woord: 'melding', zaaknummer, gedaan, lijst: 'je teamwerkvoorraad' },
        uitkomst,
        nieuw && { ligtBij: actueel && (namen ?? zonderNamen).toegewezen(actueel.toegewezenAan) },
        namen,
      ),
    );
    const inBeeld = lijst.volg(melding, nieuw?.meldingen.map(alsTeamregel) ?? regels);
    focusNa(inBeeld ? knopId(melding) : BERICHT_ID);
  }

  function openFormulier(melding: string) {
    // Een getypte toelichting verdwijnt alleen met Annuleren (AUD-021).
    if (bezig || metToelichting) return;
    lijst.vergeetBuiten();
    zetBericht(undefined);
    zetOpen((huidig) => (huidig === melding ? undefined : melding));
  }

  return (
    <div className="werkvoorraad teamwerkvoorraad">
      <div className="werkvoorraad__titel">
        <Schermkop titel="Teamwerkvoorraad" />
        {teamwerkvoorraad && <span>Peildatum {datum(teamwerkvoorraad.peildatum)}.</span>}
      </div>
      {teams.soort === 'binnen' && <Verdeelregels {...teams.teams} />}
      {!teamwerkvoorraad && !fout && <p role="status">Teamwerkvoorraad ophalen…</p>}
      <Emailsignaal zaken={teamwerkvoorraad?.emailNietVerstuurd ?? []} woord="melding" />
      {regels.length > 0 && (
        <Teamfilters
          regels={regels}
          keuze={keuze}
          teams={Array.from(new Set(regels.map((m) => m.team)), (id) => ({ waarde: id, label: namen?.team(id) ?? id }))}
          termijnen={TERMIJNEN}
          consulenten={namen?.consulenten.map((c) => ({ waarde: c.id, label: c.label })) ?? []}
          wachtOp={WACHT_OP}
          geblokkeerd={geblokkeerd}
          kies={lijst.kies}
        />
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
        {lijst.buiten && (
          <p>
            De melding valt buiten je selectie.{' '}
            <Button purpose="secondary" onClick={lijst.toonBuiten}>
              Toon {lijst.buiten.zaaknummer} in de lijst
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
      {(teamwerkvoorraad || fout) && (
        <Lijstkaart
          titel={keuze.termijn === 'afgerond' ? 'Afgerond met open taak' : 'Meldingen van mijn teams'}
          tabbladen={<Teamtabs domein="Wmo" huidig="lijst" peildatum={peildatum} />}
          kop={
            selectie.length > 0
              ? `${telling(selectie.length, regels.length, 'melding')}, eerst wat het eerst af moet`
              : undefined
          }
          metUitleg={metUitleg}
          onUitleg={zetMetUitleg}
        >
          {teamwerkvoorraad && regels.length === 0 && <Paragraph>Er liggen geen meldingen bij jouw teams.</Paragraph>}
          {regels.length > 0 && selectie.length === 0 && (
            <p role="status">Geen meldingen met deze filters. Pas je selectie aan of wis de filters.</p>
          )}
          {selectie.length > 0 && (
            <>
              <Tabel
                variant="overzicht"
                bijschriftVerborgen
                bijschrift="Teamwerkvoorraad: meldingen van jouw teams op volgorde van het einde van de lopende termijn"
                kolommen={KOLOMMEN}
                rijen={pagina.regels.map((m) => {
                  const handeling = handelingVoor(m);
                  return {
                    sleutel: m.id,
                    cellen: [
                      <NummerMetTeam key="nummer" zaaknummer={m.zaaknummer} team={namen?.team(m.team) ?? m.team} />,
                      <Fragment key="termijn">
                        {m.status === 'afgerond' ? <DataBadge>Open taak</DataBadge> : <TermijnBadge melding={m} />}
                        {/* Zonder badge zegt alleen de uitleg waarom er geen termijn staat. */}
                        {(metUitleg || (m.status !== 'afgerond' && !m.termijnstatus)) && (
                          <p className="uitvoeringsplatform-uitleg">
                            Gemeld op <time dateTime={m.meldingsdatum}>{datum(m.meldingsdatum)}</time>. {m.uitleg}
                          </p>
                        )}
                      </Fragment>,
                      m.status === 'afgerond' ? (
                        'Geen termijn'
                      ) : m.einddatum ? (
                        <time key="einde" dateTime={m.einddatum}>
                          {datum(m.einddatum)}
                        </time>
                      ) : (
                        uitersteBeslisdatum({ einddatum: null, staatStil: m.termijnstatus === 'staat stil' })
                      ),
                      <WachtOp key="wacht-op" wie={m.wachtOp} />,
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
                          disabled={bezig || metToelichting}
                          purpose="secondary"
                          aria-label={`${handeling.naam} melding ${m.zaaknummer}`}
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
                        zaak={m}
                        woord="melding"
                        verstuur={herverdeel}
                        verstuurNaarTeam={naarAnderTeam}
                        metReden={m.toegewezenAan !== null}
                        herkomst={m.waaromBijTeam === null ? undefined : HERKOMST[m.waaromBijTeam]}
                        gevolg="De consulent krijgt een taak voor de overdracht."
                        termijn={termijnBijVerdelen(m)}
                        namen={namen}
                        bezig={bezig}
                        zetBezig={zetBezig}
                        onToelichting={zetMetToelichting}
                        onAfloop={(uitkomst, gedaan) => void afloop(m, gedaan, uitkomst)}
                      />
                    ),
                  };
                })}
              />
              <Bladeren pagina={pagina} geblokkeerd={geblokkeerd} onBlader={lijst.blader} />
            </>
          )}
        </Lijstkaart>
      )}
    </div>
  );
}
