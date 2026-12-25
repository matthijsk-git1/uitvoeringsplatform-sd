import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Keuzelijst } from '@uitvoeringsplatform/design-system/keuzelijst';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld, type Veldkoppeling } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { metPeildatum } from './adres';
import { BffFout } from './bff/basis';
import { HERVERDEELREDENEN } from './bff/herverdelen';
import { haalMijnJeugdteams } from './bff/jeugd';
import { haalMijnTeams, type MijnTeams } from './bff/mijn-teams';
import { draagOver, type Overdraagdomein, type Overdracht } from './bff/overdragen';
import { MAX_TOELICHTING, WOORDEN_BIJ_REDEN } from './herverdeeleisen';
import { foutBijOverdragen, type Overdrachtveld } from './overdrachtfouten';
import { type Keuze, teamnamen, teamkeuzes } from './teamnamen';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';

// Werk overdragen (T3; R-010, R-022; ADR-0027; plan-werkplek-herverdelen-en-overdragen.md): de teamleider draagt in
// één keer het werk van een consulent over aan een andere consulent in hetzelfde team, met een reden. Alles wat niet
// is afgerond, gaat over, alles of niets (C-R06). Het team (alleen bij meer dan één), van wie en naar wie komen uit
// `GET /api/mijn-teams` (ADR-0034), op naam; de keuze gaat op het interne ID, dat nooit in beeld komt. Bevestigen is
// één aanroep (`POST /api/teams/:team/overdragen`); daarna het aantal overgedragen meldingen en hun nummers.
//
// Het scherm toetst niets zelf (beslispunt D): geen verplichte velden, geen grens op de toelichting. De API zegt met
// 422 wat er mist, met een auditregel `overdragen geweigerd`, en het scherm zet dat bij het veld, met de focus erop.
// Eén uitzondering [P]: zonder team is er geen adres om de API te vragen (het team staat in het pad); dan zegt het
// scherm "Kies een team" bij dat veld, zonder aanroep. Zo'n poging komt niet in de audit, want de API ziet hem niet.
// Hoeveel meldingen er overgaan, staat er pas na het bevestigen: geen route geeft dat vooraf, en de teamwerkvoorraad
// tellen is rekenwerk in de frontend (plan, T3).
//
// Bij Jeugd werkt het hetzelfde, op `/jeugd/team/overdragen` (R-041 van jeugd, AUD-069). Wat verschilt, staat in `DOMEINEN`.

interface Domeinteksten {
  haalTeams: () => Promise<MijnTeams>;
  /** De teamwerkvoorraad van dit domein. */
  lijst: string;
  een: string;
  meer: string;
  /** De vaste zin bij een 403: zonder de rol, zowel bij de teams als bij overdragen. */
  geenTeamleider: string;
  /** Wat er met een zaak gebeurt na het overdragen, en met de termijn. */
  daarna: string;
}

const DOMEINEN: Readonly<Record<Overdraagdomein, Domeinteksten>> = {
  Wmo: {
    haalTeams: haalMijnTeams,
    lijst: '/team',
    een: 'melding',
    meer: 'meldingen',
    geenTeamleider: 'Alleen een teamleider kan werk overdragen.',
    // De taak per melding (`werk-overdragen.ts`, ADR-0029); de termijn loopt door (GC-044).
    daarna: 'Elke melding krijgt een taak voor de overdracht; de termijn van het onderzoek loopt door.',
  },
  Jeugd: {
    haalTeams: haalMijnJeugdteams,
    lijst: '/jeugd/team',
    een: 'aanvraag',
    meer: 'aanvragen',
    geenTeamleider: 'Alleen een teamleider van Jeugd kan werk overdragen.',
    // Bij Jeugd zijn er geen taken voor een overdracht: de nieuwe consulent pakt haar zelf op (R-041).
    daarna:
      'De nieuwe consulent vindt elke aanvraag in de eigen werkvoorraad en pakt haar daar op; de termijn van het besluit loopt door.',
  },
};

type Veldnaam = Overdrachtveld | 'team';

/** De eigen teams: nog niet binnen, binnen, of niet op te halen (403 apart). */
type Teams = { soort: 'laden' } | { soort: 'binnen'; teams: MijnTeams } | { soort: 'geweigerd' } | { soort: 'fout' };

/** Wat er in de uitkomst staat, op de vaste plek boven het formulier. */
type Uitkomst = { soort: 'bevestiging' | 'fout'; inhoud: ReactNode } | undefined;

/** "M-2", "M-2 en M-5", "M-2, M-5 en M-8". */
function opsomming(nummers: readonly string[]): string {
  if (nummers.length <= 1) return nummers.join('');
  return `${nummers.slice(0, -1).join(', ')} en ${nummers.at(-1) ?? ''}`;
}

export function OverdragenScherm({
  domein = 'Wmo',
  peildatum,
}: {
  domein?: Overdraagdomein;
  peildatum: string | undefined;
}) {
  const { haalTeams, geenTeamleider } = DOMEINEN[domein];
  const [teams, zetTeams] = useState<Teams>({ soort: 'laden' });

  useEffect(() => {
    haalTeams().then(
      (gevonden) => zetTeams({ soort: 'binnen', teams: gevonden }),
      (fout: unknown) => zetTeams({ soort: fout instanceof BffFout && fout.status === 403 ? 'geweigerd' : 'fout' }),
    );
  }, [haalTeams]);

  return (
    <>
      <Heading level={1}>Werk overdragen</Heading>
      <Paragraph>
        Draag in één keer het werk van een consulent over aan een andere consulent in hetzelfde team, bijvoorbeeld bij
        afwezigheid.
      </Paragraph>
      {teams.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {teams.soort === 'geweigerd' && (
        <Mededeling soort="fout" rol="alert">
          {geenTeamleider}
        </Mededeling>
      )}
      {teams.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De consulenten van jouw teams konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {teams.soort === 'binnen' && teams.teams.teams.length === 0 && (
        <Paragraph>Je bent van geen team teamleider. Er is geen werk om over te dragen.</Paragraph>
      )}
      {teams.soort === 'binnen' && teams.teams.teams.length > 0 && (
        <Overdrachtformulier domein={domein} mijnTeams={teams.teams} peildatum={peildatum} />
      )}
    </>
  );
}

function Overdrachtformulier({
  domein,
  mijnTeams,
  peildatum,
}: {
  domein: Overdraagdomein;
  mijnTeams: MijnTeams;
  peildatum: string | undefined;
}) {
  const id = useId();
  const { lijst, een, meer, geenTeamleider, daarna } = DOMEINEN[domein];
  const namen = teamnamen(mijnTeams);
  const eenTeam = mijnTeams.teams.length === 1 ? mijnTeams.teams[0] : undefined;
  const [team, zetTeam] = useState(eenTeam?.id ?? '');
  const [van, zetVan] = useState('');
  const [naar, zetNaar] = useState('');
  const [reden, zetReden] = useState('');
  const [toelichting, zetToelichting] = useState('');
  useWaarschuwBijVertrek(toelichting !== '');
  const [bezig, zetBezig] = useState(false);
  const [fouten, zetFouten] = useState<Partial<Record<Veldnaam, string>>>({});
  const [uitkomst, zetUitkomst] = useState<Uitkomst>();
  const uitkomstplek = useRef<HTMLDivElement>(null);

  // Na een uitkomst de focus op een veld (een fout van de API bij dat veld) of op de vaste plek van de uitkomst
  // (WCAG 2.4.3). Een object per keer, zodat dezelfde plek twee keer na elkaar ook werkt.
  const [focusOp, zetFocusOp] = useState<{ veld: Veldnaam | 'uitkomst' } | null>(null);
  useEffect(() => {
    if (!focusOp) return;
    if (focusOp.veld === 'uitkomst') uitkomstplek.current?.focus();
    else document.getElementById(`${id}-${focusOp.veld}`)?.focus();
  }, [focusOp, id]);

  const teamnaam = namen.team(team) ?? 'het gekozen team';
  const consulenten = team === '' ? [] : namen.keuzes(team, null);
  const uitlegConsulent =
    team === ''
      ? 'Kies eerst een team.'
      : consulenten.length === 0
        ? `${teamnaam} heeft geen consulenten.`
        : `De consulenten van ${teamnaam}.`;
  const teamwerkvoorraad = metPeildatum(lijst, peildatum);

  // Wat er overgaat, in woorden, met de namen zoals in de keuzelijsten (ook "(1 van 2 met deze naam)"); geen ID.
  const label = (keuzes: readonly Keuze[], gekozen: string) => keuzes.find((k) => k.id === gekozen)?.label;
  const vanNaam = label(consulenten, van);
  const naarNaam = label(consulenten, naar);
  const teamLabel = eenTeam ? eenTeam.naam : label(teamkeuzes(mijnTeams.teams), team);
  const gevolg =
    vanNaam && teamLabel
      ? `Alles van ${vanNaam} in ${teamLabel} wat niet is afgerond, gaat over${naarNaam ? ` naar ${naarNaam}` : ''}.`
      : 'Alles van deze consulent in dit team wat niet is afgerond, gaat over.';

  function kiesTeam(nieuw: string) {
    zetTeam(nieuw);
    // Van en naar horen bij het team: bij een ander team opnieuw kiezen.
    zetVan('');
    zetNaar('');
  }

  function fout(inhoud: ReactNode) {
    zetUitkomst({ soort: 'fout', inhoud });
    zetFocusOp({ veld: 'uitkomst' });
  }

  function verwerk(overdracht: Overdracht | undefined, vanId: string) {
    if (overdracht === undefined) {
      fout('Overdragen is niet gelukt. Probeer het opnieuw.');
      return;
    }
    switch (overdracht.soort) {
      case 'overgedragen': {
        const { zaken, consulent } = overdracht;
        const wie = namen.consulent(vanId);
        const waar = namen.team(overdracht.team) ?? 'het team';
        zetUitkomst({
          soort: 'bevestiging',
          inhoud: (
            <>
              {zaken.length === 0
                ? `Er is niets overgedragen: ${wie} heeft in ${waar} geen ${meer} die niet zijn afgerond.`
                : `${zaken.length} ${zaken.length === 1 ? een : meer} van ${wie} in ${waar} ` +
                  `${zaken.length === 1 ? 'is' : 'zijn'} overgedragen aan ${namen.consulent(consulent)}: ` +
                  `${opsomming(zaken)}.`}{' '}
              <Link href={teamwerkvoorraad}>Naar de teamwerkvoorraad</Link>
            </>
          ),
        });
        zetVan('');
        zetNaar('');
        zetReden('');
        zetToelichting('');
        zetFocusOp({ veld: 'uitkomst' });
        return;
      }
      case 'geen teamleider':
        fout(geenTeamleider);
        return;
      case 'niet gevonden':
        fout(
          'Overdragen is geweigerd: je bent geen teamleider (meer) van dit team, of de consulent naar wie het werk ' +
            'zou gaan, is geen consulent (meer) in dit team. Er is niets overgedragen. Vernieuw de pagina om de teams ' +
            'en consulenten opnieuw op te halen.',
        );
        return;
      case 'bezet': {
        const over = overdracht.opnieuwNa;
        // ADR-0033, aanvulling 2026-11-14: een lock_timeout op het team; alles of niets, dus niets overgedragen.
        fout(
          `Het team is even bezet. Er is niets overgedragen; probeer het ${
            over === null ? 'zo' : `over ${over} ${over === 1 ? 'seconde' : 'seconden'}`
          } opnieuw.`,
        );
        return;
      }
      case 'vormfout':
        // Een 400 heeft twee oorzaken bij een teamleider op dit scherm: een toelichting van meer dan 2000 tekens, of
        // een team-ID dat de API niet in het pad leest (dreigingsmodel `verdelen.md`, R3). De zin wijst naar de goede.
        fout(
          overdracht.oorzaak === 'team'
            ? 'Er is niets overgedragen: de API kan dit team niet in het adres lezen, dus kan het werk van dit team ' +
                `niet in één keer over. Herverdeel de ${meer} een voor een op de teamwerkvoorraad.`
            : overdracht.oorzaak === 'invoer'
              ? `Er is niets overgedragen: het verzoek had niet de goede vorm. Een toelichting is hoogstens ${MAX_TOELICHTING} tekens.`
              : 'Er is niets overgedragen: het verzoek had niet de goede vorm.',
        );
        return;
      case 'sessie verlopen':
        // Herladen gooit de invoer weg; inloggen in een ander tabblad zet een nieuwe sessie voor beide.
        fout(
          <>
            Je sessie is verlopen; er is niets overgedragen. Laat deze pagina open,{' '}
            <Link href="/" target="_blank" rel="noopener">
              log opnieuw in in een nieuw tabblad
            </Link>{' '}
            en klik daarna hier opnieuw op Overdragen.
          </>,
        );
        return;
      case 'onzeker':
        fout(
          <>
            Het is niet zeker of het werk is overgedragen: er kwam geen duidelijk antwoord. Kijk in de{' '}
            <Link href={teamwerkvoorraad}>teamwerkvoorraad</Link> bij wie de {meer} nu liggen, voordat je het opnieuw
            probeert.
          </>,
        );
        return;
      case 'ongeldig': {
        const bekend = foutBijOverdragen(overdracht.reden);
        if (bekend) {
          zetFouten({ [bekend.veld]: bekend.tekst });
          zetUitkomst({ soort: 'fout', inhoud: 'Er is niets overgedragen. Kijk bij het veld wat er mist.' });
          zetFocusOp({ veld: bekend.veld });
        } else {
          fout(
            overdracht.reden === ''
              ? 'Overdragen is niet gelukt. Probeer het opnieuw.'
              : `Er is niets overgedragen: ${overdracht.reden}.`,
          );
        }
        return;
      }
    }
  }

  async function bevestig(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (bezig) return;
    zetFouten({});
    zetUitkomst(undefined);
    if (team === '') {
      zetFouten({ team: 'Kies een team.' });
      zetFocusOp({ veld: 'team' });
      return;
    }
    zetBezig(true);
    let overdracht: Overdracht | undefined;
    try {
      overdracht = await draagOver(domein, team, { van, naar, reden, toelichting });
    } catch {
      overdracht = undefined;
    }
    zetBezig(false);
    verwerk(overdracht, van);
  }

  const consulentkeuze = (koppeling: Veldkoppeling, waarde: string, zet: (w: string) => void) => (
    <Keuzelijst
      koppeling={koppeling}
      leeg={team === '' ? 'Kies eerst een team' : 'Kies een consulent'}
      opties={team === '' ? [] : consulenten.map((k) => ({ waarde: k.id, label: k.label }))}
      gekozen={waarde}
      onKies={zet}
    />
  );

  return (
    <>
      <div id="overdragen-uitkomst" ref={uitkomstplek} tabIndex={-1}>
        <div role="status">
          {uitkomst?.soort === 'bevestiging' && <Mededeling soort="info">{uitkomst.inhoud}</Mededeling>}
        </div>
        {uitkomst?.soort === 'fout' && (
          <Mededeling soort="fout" rol="alert">
            {uitkomst.inhoud}
          </Mededeling>
        )}
      </div>
      {/* Het formulier heet zoals de kop van de pagina; een tweede kop met dezelfde woorden zegt niets. */}
      <form aria-label="Werk overdragen" onSubmit={(e) => void bevestig(e)} noValidate>
        {eenTeam ? (
          <Paragraph>Het werk gaat over binnen {eenTeam.naam}.</Paragraph>
        ) : (
          <Veld id={`${id}-team`} label="Team" uitleg="De teams waarvan je teamleider bent." fout={fouten.team}>
            {(koppeling) => (
              <Keuzelijst
                koppeling={koppeling}
                leeg="Kies een team"
                opties={teamkeuzes(mijnTeams.teams).map((k) => ({ waarde: k.id, label: k.label }))}
                gekozen={team}
                onKies={kiesTeam}
              />
            )}
          </Veld>
        )}
        <Veld id={`${id}-van`} label="Van consulent" uitleg={uitlegConsulent} fout={fouten.van}>
          {(koppeling) => consulentkeuze(koppeling, van, zetVan)}
        </Veld>
        <Veld id={`${id}-naar`} label="Naar consulent" uitleg={uitlegConsulent} fout={fouten.naar}>
          {(koppeling) => consulentkeuze(koppeling, naar, zetNaar)}
        </Veld>
        <Veld id={`${id}-reden`} label="Reden" fout={fouten.reden}>
          {(koppeling) => (
            <Keuzelijst
              koppeling={koppeling}
              leeg="Kies een reden"
              opties={HERVERDEELREDENEN.map((r) => ({ waarde: r, label: WOORDEN_BIJ_REDEN[r] }))}
              gekozen={reden}
              onKies={zetReden}
            />
          )}
        </Veld>
        <Veld
          id={`${id}-toelichting`}
          label="Toelichting"
          uitleg={`Nodig bij de reden Anders, hoogstens ${MAX_TOELICHTING} tekens. Schrijf er geen gegevens van een inwoner in, en niets over de gezondheid van een collega.`}
          fout={fouten.toelichting}
        >
          {(koppeling) => (
            <textarea {...koppeling} rows={3} value={toelichting} onChange={(e) => zetToelichting(e.target.value)} />
          )}
        </Veld>
        {/* C-R06 (alles wat niet afgerond is), wat er daarna gebeurt (`DOMEINEN`) en geen terugkeer vanzelf (R-010 4a, GC-048). */}
        {/* De beschrijving van de knop, met de gekozen namen: wie met Tab naar Overdragen gaat, hoort hem ook (review
            #250, 3; dreigingsmodel `verdelen.md`, T7). */}
        <Paragraph id={`${id}-gevolg`}>
          {gevolg} {daarna} Komt de consulent terug, dan gaat het werk niet vanzelf terug.
        </Paragraph>
        <Button type="submit" purpose="primary" disabled={bezig} aria-describedby={`${id}-gevolg`}>
          Overdragen
        </Button>
      </form>
    </>
  );
}
