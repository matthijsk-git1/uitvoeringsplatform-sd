import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Keuzelijst } from '@uitvoeringsplatform/design-system/keuzelijst';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useCallback, useEffect, useId, useState } from 'react';
import { Schermkop } from './Schermkop';
import { BffFout } from './bff/basis';
import {
  type BeheerMedewerker,
  type BeheerTeam,
  type Domein,
  haalBeheerMedewerkers,
  haalBeheerTeams,
  maakTeam,
  TEAMROLLEN,
  voegMedewerkerToe,
  wijzigNaam,
} from './bff/beheer';
import {
  CONTROLEER_ID,
  DOMEINWOORD,
  foutBijVeld,
  Foutmelding,
  GEEN_BEHEERDER,
  type Handelprops,
  inlogwoord,
  medewerkerLabel,
  naamVan,
  useBeheerhandeling,
} from './beheerhandeling';

// Beheer van teams en medewerkers (R-023, ADR-0035; plan-beheer-teams-en-medewerkers.md, stap 5). Alleen voor de rol
// `beheerder`. De lijst met teams, met een zoekveld en een link naar de pagina van elk team (`BeheerTeamScherm.tsx`, AUD-075), een team
// aanmaken, medewerkers toevoegen met het ID van hun account (BH4) en een naam, en die naam wijzigen. Een medewerker staat in een
// keuzelijst met naam en ID: twee medewerkers met dezelfde naam zijn zo te onderscheiden, en na het toevoegen ziet de beheerder de naam
// bij het ID dat hij intypte (BE-T4). Een team hoort bij één domein, de Wmo of Jeugd (ADR-0042): dat kiest de beheerder bij het aanmaken.

type Gegevens =
  | { soort: 'laden' }
  | { soort: 'binnen'; teams: readonly BeheerTeam[]; medewerkers: readonly BeheerMedewerker[] }
  | { soort: 'geweigerd' }
  | { soort: 'fout' };

export function BeheerScherm() {
  const [gegevens, zetGegevens] = useState<Gegevens>({ soort: 'laden' });

  const haal = useCallback(async () => {
    try {
      const [teams, medewerkers] = await Promise.all([haalBeheerTeams(), haalBeheerMedewerkers()]);
      zetGegevens({ soort: 'binnen', teams: teams.teams, medewerkers: medewerkers.medewerkers });
    } catch (fout) {
      zetGegevens({ soort: fout instanceof BffFout && fout.status === 403 ? 'geweigerd' : 'fout' });
    }
  }, []);
  const { bevestiging, handel } = useBeheerhandeling(haal);

  useEffect(() => {
    void haal();
  }, [haal]);

  return (
    <>
      <Schermkop titel="Teams en medewerkers" />
      <Paragraph>
        Richt de teams van de gemeente in: wie er in welk team zit, en met welke rol. Elke wijziging komt in de
        geschiedenis en in de audittrail.
      </Paragraph>
      {bevestiging}
      {gegevens.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {gegevens.soort === 'geweigerd' && (
        <Mededeling soort="fout" rol="alert">
          {GEEN_BEHEERDER}
        </Mededeling>
      )}
      {gegevens.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De teams en medewerkers konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {gegevens.soort === 'binnen' && (
        <>
          <Teams teams={gegevens.teams} />
          <TeamAanmaken {...handel} />
          <Medewerkers medewerkers={gegevens.medewerkers} {...handel} />
        </>
      )}
    </>
  );
}

/** Zoals iemand het intypt: zonder verschil tussen hoofdletters en kleine letters, en zonder accenten. */
const alsZoektekst = (tekst: string): string =>
  tekst
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('nl')
    .trim();

/** Past het team bij de zoektekst: op de naam van het team, of van iemand die erin zit? */
const past = (team: BeheerTeam, zoek: string): boolean =>
  [team.naam, ...team.leden.map((l) => l.naam ?? '')].some((naam) => alsZoektekst(naam).includes(zoek));

const teamleiders = (team: BeheerTeam): string =>
  team.leden
    .filter((l) => l.rol === TEAMROLLEN[team.domein][1])
    .map((l) => naamVan(l.naam))
    .join(', ') || 'Geen';

function Teams({ teams }: { teams: readonly BeheerTeam[] }) {
  const id = useId();
  const [zoek, zetZoek] = useState('');
  const gevonden = teams.filter((team) => past(team, alsZoektekst(zoek)));
  if (teams.length === 0) {
    return (
      <Kaart titel="Teams">
        <Paragraph>Er zijn nog geen teams.</Paragraph>
      </Kaart>
    );
  }
  return (
    <Kaart titel="Teams">
      <Veld id={`${id}-zoek`} label="Zoek een team" uitleg="Op de naam van het team, of van iemand die erin zit.">
        {(koppeling) => <input {...koppeling} type="search" value={zoek} onChange={(e) => zetZoek(e.target.value)} />}
      </Veld>
      <div role="status">
        {zoek.trim() !== '' && (
          <Paragraph>
            {gevonden.length === 0 ? 'Geen team gevonden.' : `${gevonden.length} van de ${teams.length} teams.`}
          </Paragraph>
        )}
      </div>
      {gevonden.length > 0 && (
        <Tabel
          variant="overzicht"
          bijschrift="Teams"
          bijschriftVerborgen
          kolommen={[
            { kop: 'Team', smal: 'vrij' },
            { kop: 'Domein' },
            { kop: 'Teamleider' },
            { kop: 'Leden' },
            { kop: 'Krijgt nieuwe zaken' },
          ]}
          rijen={gevonden.map((team) => ({
            sleutel: team.id,
            cellen: [
              <Link key="team" href={`/beheer/teams/${encodeURIComponent(team.id)}`}>
                {team.naam}
              </Link>,
              DOMEINWOORD[team.domein],
              teamleiders(team),
              new Set(team.leden.map((l) => l.medewerker)).size,
              team.ontvangtNieuweZaken ? 'Ja' : 'Nee',
            ],
          }))}
        />
      )}
    </Kaart>
  );
}

function TeamAanmaken({ bezig, fout, voerUit }: Handelprops) {
  const id = useId();
  const [naam, zetNaam] = useState('');
  const [domein, zetDomein] = useState<Domein>('wmo');

  async function maak(e: FormEvent) {
    e.preventDefault();
    const gelukt = await voerUit(() => maakTeam(naam, domein), `${naam.trim()} is aangemaakt, nog zonder leden.`, {
      plek: id,
      vormfout: 'Een naam is hoogstens 200 tekens.',
      veldBij: () => `${id}-naam`,
    });
    if (gelukt) zetNaam('');
  }

  return (
    <Kaart titel="Team aanmaken">
      <Paragraph>
        Een nieuw team krijgt nog geen zaken. Voeg eerst een teamleider toe. Daarna kun je nieuwe meldingen of aanvragen
        bij het team laten binnenkomen, en kan een teamleider er zaken naartoe brengen.
      </Paragraph>
      <form aria-label="Team aanmaken" onSubmit={(e) => void maak(e)} noValidate>
        <Veld id={`${id}-naam`} label="Naam van het nieuwe team" fout={foutBijVeld(fout, `${id}-naam`)}>
          {(koppeling) => <input {...koppeling} type="text" value={naam} onChange={(e) => zetNaam(e.target.value)} />}
        </Veld>
        <Keuzegroep
          id={`${id}-domein`}
          legenda="Domein van het nieuwe team"
          uitleg="Het domein bepaalt welke rollen er in het team zijn, en kan later niet veranderen."
          opties={(Object.keys(DOMEINWOORD) as Domein[]).map((d) => ({ waarde: d, label: DOMEINWOORD[d] }))}
          gekozen={domein}
          onKies={zetDomein}
        />
        <Foutmelding plek={id} fout={fout} />
        <Button type="submit" purpose="primary" disabled={bezig}>
          Team aanmaken
        </Button>
      </form>
    </Kaart>
  );
}

function Medewerkers({
  medewerkers,
  bezig,
  fout,
  voerUit,
}: Handelprops & { medewerkers: readonly BeheerMedewerker[] }) {
  const id = useId();
  const plek = { voegToe: `${id}-voeg-toe`, hernoem: `${id}-hernoem` };
  const [account, zetAccount] = useState('');
  const [naam, zetNaam] = useState('');
  const [wie, zetWie] = useState('');
  const [nieuweNaam, zetNieuweNaam] = useState('');

  async function voegToe(e: FormEvent) {
    e.preventDefault();
    const gelukt = await voerUit(
      () => voegMedewerkerToe(account.trim(), naam),
      `${naam.trim()} is toegevoegd met het ID ${account.trim()}.`,
      {
        plek: plek.voegToe,
        vormfout:
          'Het ID heeft niet de vorm van een account-ID, zoals 0f8fad5b-d9cb-469f-a165-70867728950e (kleine letters).',
        veldBij: (reden) => (reden === 'naam ongeldig' ? `${id}-naam` : `${id}-account`),
      },
    );
    if (gelukt) {
      zetAccount('');
      zetNaam('');
    }
  }

  async function hernoem(e: FormEvent) {
    e.preventDefault();
    const oud = medewerkers.find((m) => m.id === wie);
    const gelukt = await voerUit(
      () => wijzigNaam(wie, nieuweNaam),
      `${oud?.naam ?? 'De medewerker'} heet nu ${nieuweNaam.trim()}.`,
      {
        plek: plek.hernoem,
        vormfout: 'Kies een medewerker; een naam is hoogstens 200 tekens.',
        veldBij: () => (wie === '' ? `${id}-wie` : `${id}-nieuwe-naam`),
      },
    );
    if (gelukt) {
      zetWie('');
      zetNieuweNaam('');
    }
  }

  return (
    <Kaart titel="Medewerkers">
      {medewerkers.some((m) => !m.ingelogd) && <Paragraph>{CONTROLEER_ID}</Paragraph>}
      {medewerkers.length === 0 ? (
        <Paragraph>Er zijn nog geen medewerkers met een naam.</Paragraph>
      ) : (
        <Tabel
          variant="overzicht"
          bijschrift="Medewerkers"
          bijschriftVerborgen
          kolommen={[{ kop: 'Naam', smal: 'vrij' }, { kop: 'ID van het account' }, { kop: 'Ingelogd' }]}
          rijen={medewerkers.map((m) => ({
            sleutel: m.id,
            cellen: [m.naam, <code key="id">{m.id}</code>, inlogwoord(m.ingelogd)],
          }))}
        />
      )}
      <Heading level={3}>Medewerker toevoegen</Heading>
      <form aria-label="Medewerker toevoegen" onSubmit={(e) => void voegToe(e)} noValidate>
        <Veld
          id={`${id}-account`}
          label="ID van het account"
          uitleg="Het ID van het account in Keycloak, zoals 0f8fad5b-d9cb-469f-a165-70867728950e. Typ het precies over: een verkeerd ID geeft een medewerker zonder account."
          fout={foutBijVeld(fout, `${id}-account`)}
        >
          {(koppeling) => (
            <input {...koppeling} type="text" value={account} onChange={(e) => zetAccount(e.target.value)} />
          )}
        </Veld>
        <Veld id={`${id}-naam`} label="Naam" fout={foutBijVeld(fout, `${id}-naam`)}>
          {(koppeling) => <input {...koppeling} type="text" value={naam} onChange={(e) => zetNaam(e.target.value)} />}
        </Veld>
        <Foutmelding plek={plek.voegToe} fout={fout} />
        <Button type="submit" purpose="primary" disabled={bezig}>
          Medewerker toevoegen
        </Button>
      </form>
      {medewerkers.length > 0 && (
        <>
          <Heading level={3}>Naam van een medewerker wijzigen</Heading>
          <form aria-label="Naam van een medewerker wijzigen" onSubmit={(e) => void hernoem(e)} noValidate>
            <Veld id={`${id}-wie`} label="Medewerker" fout={foutBijVeld(fout, `${id}-wie`)}>
              {(koppeling) => (
                <Keuzelijst
                  koppeling={koppeling}
                  leeg="Kies een medewerker"
                  opties={medewerkers.map((m) => ({ waarde: m.id, label: medewerkerLabel(m) }))}
                  gekozen={wie}
                  onKies={zetWie}
                />
              )}
            </Veld>
            <Veld id={`${id}-nieuwe-naam`} label="Nieuwe naam" fout={foutBijVeld(fout, `${id}-nieuwe-naam`)}>
              {(koppeling) => (
                <input {...koppeling} type="text" value={nieuweNaam} onChange={(e) => zetNieuweNaam(e.target.value)} />
              )}
            </Veld>
            <Foutmelding plek={plek.hernoem} fout={fout} />
            <Button type="submit" purpose="secondary" disabled={bezig}>
              Naam wijzigen
            </Button>
          </form>
        </>
      )}
    </Kaart>
  );
}
