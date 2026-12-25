import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Keuzelijst } from '@uitvoeringsplatform/design-system/keuzelijst';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react';
import { BffFout } from './bff/basis';
import {
  beeindigLid,
  type BeheerMedewerker,
  type BeheerTeam,
  type Domein,
  haalBeheerMedewerkers,
  haalBeheerTeams,
  hernoemTeam,
  maakTeam,
  type Teamrol,
  TEAMROLLEN,
  voegLidToe,
  voegMedewerkerToe,
  type Wijziging,
  wijzigNaam,
} from './bff/beheer';

// Beheer van teams en medewerkers (R-023, ADR-0035; plan-beheer-teams-en-medewerkers.md, stap 5). Alleen voor de rol
// `beheerder`. Teams aanmaken en hernoemen, medewerkers toevoegen met het ID van hun account (BH4) en een naam, de naam
// wijzigen, en lidmaatschappen toevoegen en beëindigen. Het scherm toetst niets zelf: de API weigert met een vaste
// reden (422) of 404, met een auditregel, en het scherm zegt dat in woorden op één vaste plek bovenaan, met de focus
// erop. Na elke wijziging haalt het scherm teams en medewerkers opnieuw op, zodat het toont wat er nu staat. Een
// medewerker staat in een keuzelijst met naam en ID: twee medewerkers met dezelfde naam zijn zo te onderscheiden, en
// na het toevoegen ziet de beheerder de naam bij het ID dat hij intypte (BE-T4).
// Een team hoort bij één domein, de Wmo of Jeugd, en een lid heeft een rol van dat domein (ADR-0042): het domein kiest de
// beheerder bij het aanmaken, en de keuzelijst met rollen toont alleen die van het team.

/** De vaste zin bij een 403: zonder de rol beheerder. */
const GEEN_BEHEERDER = 'Alleen een beheerder kan teams en medewerkers beheren.';

const ROLWOORD: Record<Teamrol, string> = {
  consulent: 'consulent',
  teamleider: 'teamleider',
  jeugdconsulent: 'jeugdconsulent',
  jeugdteamleider: 'jeugdteamleider',
};

const DOMEINWOORD: Record<Domein, string> = { wmo: 'Wmo', jeugd: 'Jeugd' };

const metHoofdletter = (woord: string): string => woord.charAt(0).toUpperCase() + woord.slice(1);

/** De redenen van een 422 in woorden (`BEHEERFOUTEN` in apps/api/src/beheer/domain/beheer.ts). */
export const WOORDEN_BIJ_REDEN: Record<string, string> = {
  'naam ongeldig': 'Vul een naam in van 1 tot 200 tekens.',
  'al lid': 'Deze medewerker heeft die rol al in dit team.',
  'geen lid': 'Deze medewerker heeft die rol niet (meer) in dit team. Vernieuw de pagina.',
  'medewerker bestaat al': 'Er is al een medewerker met dit ID. Wijzig zo nodig de naam.',
  'nog werk in dit team':
    'Deze consulent heeft in dit team nog meldingen of aanvragen die niet zijn afgerond. Vraag de teamleider dat werk eerst over ' +
    'te dragen.',
  'laatste teamleider': 'Dit is de laatste teamleider van het team. Maak eerst iemand anders teamleider.',
  'rol past niet bij het team': 'Deze rol hoort bij een ander domein dan dit team. Kies een andere rol.',
};

type Gegevens =
  | { soort: 'laden' }
  | { soort: 'binnen'; teams: readonly BeheerTeam[]; medewerkers: readonly BeheerMedewerker[] }
  | { soort: 'geweigerd' }
  | { soort: 'fout' };

type Uitkomst = { soort: 'bevestiging' | 'fout'; inhoud: ReactNode } | undefined;

const naamVan = (naam: string | null): string => naam ?? '(geen naam)';

/** Wat een wijziging die niet lukte, betekent, in woorden. */
function foutBij(wijziging: Exclude<Wijziging, { soort: 'gelukt' }>, vormfout: string): ReactNode {
  switch (wijziging.soort) {
    case 'geen beheerder':
      return GEEN_BEHEERDER;
    case 'niet gevonden':
      return 'Niet gevonden: het team of de medewerker bestaat niet (meer). Er is niets veranderd. Vernieuw de pagina.';
    case 'ongeldig':
      return `Er is niets veranderd. ${WOORDEN_BIJ_REDEN[wijziging.reden] ?? 'Probeer het opnieuw.'}`;
    case 'vormfout':
      return `Er is niets veranderd. ${vormfout}`;
    case 'sessie verlopen':
      return (
        <>
          Je sessie is verlopen; er is niets veranderd. Laat deze pagina open,{' '}
          <Link href="/" target="_blank" rel="noopener">
            log opnieuw in in een nieuw tabblad
          </Link>{' '}
          en probeer het daarna hier opnieuw.
        </>
      );
    case 'bezet': {
      const over = wijziging.opnieuwNa;
      return `Het team of de medewerker is even bezet. Er is niets veranderd; probeer het ${
        over === null ? 'zo' : `over ${over} ${over === 1 ? 'seconde' : 'seconden'}`
      } opnieuw.`;
    }
    case 'onzeker':
      return 'Het is niet zeker of de wijziging is gelukt: er kwam geen duidelijk antwoord. Vernieuw de pagina en kijk wat er nu staat, voordat je het opnieuw probeert.';
  }
}

export function BeheerScherm() {
  const [gegevens, zetGegevens] = useState<Gegevens>({ soort: 'laden' });
  const [uitkomst, zetUitkomst] = useState<Uitkomst>();
  const [bezig, zetBezig] = useState(false);
  const uitkomstplek = useRef<HTMLDivElement>(null);
  const [focus, zetFocus] = useState(0);

  const haal = useCallback(async () => {
    try {
      const [teams, medewerkers] = await Promise.all([haalBeheerTeams(), haalBeheerMedewerkers()]);
      zetGegevens({ soort: 'binnen', teams: teams.teams, medewerkers: medewerkers.medewerkers });
    } catch (fout) {
      zetGegevens({ soort: fout instanceof BffFout && fout.status === 403 ? 'geweigerd' : 'fout' });
    }
  }, []);

  useEffect(() => {
    void haal();
  }, [haal]);

  // Na een uitkomst de focus op de vaste plek (WCAG 2.4.3); een teller, zodat dezelfde plek twee keer na elkaar werkt.
  useEffect(() => {
    if (focus > 0) uitkomstplek.current?.focus();
  }, [focus]);

  /** Voert een wijziging uit; gelukt: de bevestiging en alles opnieuw ophalen. Geeft terug of het lukte. */
  async function voerUit(werk: () => Promise<Wijziging>, gelukt: string, vormfout: string): Promise<boolean> {
    if (bezig) return false;
    zetBezig(true);
    zetUitkomst(undefined);
    const wijziging = await werk().catch((): Wijziging => ({ soort: 'onzeker' }));
    if (wijziging.soort === 'gelukt') {
      await haal();
      zetUitkomst({ soort: 'bevestiging', inhoud: gelukt });
    } else {
      zetUitkomst({ soort: 'fout', inhoud: foutBij(wijziging, vormfout) });
    }
    zetBezig(false);
    zetFocus((f) => f + 1);
    return wijziging.soort === 'gelukt';
  }

  return (
    <>
      <Heading level={1}>Teams en medewerkers</Heading>
      <Paragraph>
        Richt de teams van de gemeente in: wie er in welk team zit, en met welke rol. Elke wijziging komt in de
        geschiedenis en in de audittrail.
      </Paragraph>
      <div ref={uitkomstplek} tabIndex={-1}>
        <div role="status">
          {uitkomst?.soort === 'bevestiging' && <Mededeling soort="info">{uitkomst.inhoud}</Mededeling>}
        </div>
        {uitkomst?.soort === 'fout' && (
          <Mededeling soort="fout" rol="alert">
            {uitkomst.inhoud}
          </Mededeling>
        )}
      </div>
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
          <Kaart titel="Teams">
            {gegevens.teams.length === 0 && <Paragraph>Er zijn nog geen teams.</Paragraph>}
            {gegevens.teams.map((team) => (
              <Teamkaart key={team.id} team={team} medewerkers={gegevens.medewerkers} bezig={bezig} voerUit={voerUit} />
            ))}
            <TeamAanmaken bezig={bezig} voerUit={voerUit} />
          </Kaart>
          <Medewerkers medewerkers={gegevens.medewerkers} bezig={bezig} voerUit={voerUit} />
        </>
      )}
    </>
  );
}

type VoerUit = (werk: () => Promise<Wijziging>, gelukt: string, vormfout: string) => Promise<boolean>;

const medewerkerLabel = (m: BeheerMedewerker) => `${m.naam} (${m.id})`;

function Teamkaart({
  team,
  medewerkers,
  bezig,
  voerUit,
}: {
  team: BeheerTeam;
  medewerkers: readonly BeheerMedewerker[];
  bezig: boolean;
  voerUit: VoerUit;
}) {
  const id = useId();
  const [medewerker, zetMedewerker] = useState('');
  const [rol, zetRol] = useState('');
  const [naam, zetNaam] = useState('');

  async function lidToevoegen(e: FormEvent) {
    e.preventDefault();
    const wie = medewerkers.find((m) => m.id === medewerker);
    // Zonder keuze gaat de lege waarde mee; de API weigert dat als vormfout (400), het scherm toetst niets zelf.
    const gekozenRol = rol as Teamrol;
    const gelukt = await voerUit(
      () => voegLidToe(team.id, medewerker, gekozenRol),
      `${wie?.naam ?? 'De medewerker'} is ${ROLWOORD[gekozenRol] ?? rol} in ${team.naam}.`,
      'Kies een medewerker en een rol.',
    );
    if (gelukt) {
      zetMedewerker('');
      zetRol('');
    }
  }

  async function hernoem(e: FormEvent) {
    e.preventDefault();
    const gelukt = await voerUit(
      () => hernoemTeam(team.id, naam),
      `${team.naam} heet nu ${naam.trim()}.`,
      'Een naam is hoogstens 200 tekens.',
    );
    if (gelukt) zetNaam('');
  }

  return (
    <Kaart titel={team.naam} kopniveau={3}>
      <Paragraph>Domein: {DOMEINWOORD[team.domein]}.</Paragraph>
      {team.leden.length === 0 ? (
        <Paragraph>Dit team heeft nog geen leden.</Paragraph>
      ) : (
        <Tabel
          variant="overzicht"
          bijschrift={`Leden van ${team.naam}`}
          bijschriftVerborgen
          kolommen={[
            { kop: 'Naam', smal: 'vrij' },
            { kop: 'ID van het account' },
            { kop: 'Rol' },
            { kop: 'Wijzigen', verborgen: true, smal: 'acties' },
          ]}
          rijen={team.leden.map((lid) => ({
            sleutel: `${lid.medewerker}-${lid.rol}`,
            cellen: [
              naamVan(lid.naam),
              <code key="id">{lid.medewerker}</code>,
              ROLWOORD[lid.rol],
              <Button
                key="beeindigen"
                purpose="secondary"
                disabled={bezig}
                aria-label={`Lidmaatschap beëindigen van ${naamVan(lid.naam)} (${lid.medewerker}) als ${ROLWOORD[lid.rol]} in ${team.naam}`}
                onClick={() =>
                  void voerUit(
                    () => beeindigLid(team.id, lid.medewerker, lid.rol),
                    `${naamVan(lid.naam)} is geen ${ROLWOORD[lid.rol]} meer in ${team.naam}.`,
                    'Vernieuw de pagina.',
                  )
                }
              >
                Lidmaatschap beëindigen
              </Button>,
            ],
          }))}
        />
      )}
      <Heading level={4}>Lid toevoegen</Heading>
      <form aria-label={`Lid toevoegen aan ${team.naam}`} onSubmit={(e) => void lidToevoegen(e)} noValidate>
        <Veld id={`${id}-medewerker`} label="Medewerker">
          {(koppeling) => (
            <Keuzelijst
              koppeling={koppeling}
              leeg="Kies een medewerker"
              opties={medewerkers.map((m) => ({ waarde: m.id, label: medewerkerLabel(m) }))}
              gekozen={medewerker}
              onKies={zetMedewerker}
            />
          )}
        </Veld>
        <Veld id={`${id}-rol`} label="Rol in het team">
          {(koppeling) => (
            <Keuzelijst
              koppeling={koppeling}
              leeg="Kies een rol"
              opties={TEAMROLLEN[team.domein].map((r) => ({ waarde: r, label: metHoofdletter(ROLWOORD[r]) }))}
              gekozen={rol}
              onKies={zetRol}
            />
          )}
        </Veld>
        <Button type="submit" purpose="secondary" disabled={bezig}>
          Lid toevoegen
        </Button>
      </form>
      <Heading level={4}>Naam van het team wijzigen</Heading>
      <form aria-label={`Naam van ${team.naam} wijzigen`} onSubmit={(e) => void hernoem(e)} noValidate>
        <Veld id={`${id}-naam`} label="Nieuwe naam van het team">
          {(koppeling) => <input {...koppeling} type="text" value={naam} onChange={(e) => zetNaam(e.target.value)} />}
        </Veld>
        <Button type="submit" purpose="secondary" disabled={bezig}>
          Naam wijzigen
        </Button>
      </form>
    </Kaart>
  );
}

function TeamAanmaken({ bezig, voerUit }: { bezig: boolean; voerUit: VoerUit }) {
  const id = useId();
  const [naam, zetNaam] = useState('');
  const [domein, zetDomein] = useState<Domein>('wmo');

  async function maak(e: FormEvent) {
    e.preventDefault();
    const gelukt = await voerUit(
      () => maakTeam(naam, domein),
      `${naam.trim()} is aangemaakt, nog zonder leden.`,
      'Een naam is hoogstens 200 tekens.',
    );
    if (gelukt) zetNaam('');
  }

  return (
    <Kaart titel="Team aanmaken" kopniveau={3}>
      {/* AUD-017: het ontvangende team staat vast (`STANDAARDTEAM` bij de Wmo, `jeugdteam` in de instelling bij Jeugd). */}
      <Paragraph>
        Een nieuw team krijgt nog geen zaken. Nieuwe meldingen en aanvragen komen altijd bij het vaste team van de Wmo
        of van Jeugd, en een zaak kan nog niet naar een ander team.
      </Paragraph>
      <form aria-label="Team aanmaken" onSubmit={(e) => void maak(e)} noValidate>
        <Veld id={`${id}-naam`} label="Naam van het nieuwe team">
          {(koppeling) => <input {...koppeling} type="text" value={naam} onChange={(e) => zetNaam(e.target.value)} />}
        </Veld>
        <Keuzegroep
          id={`${id}-domein`}
          legenda="Domein van het nieuwe team"
          uitleg="Het domein bepaalt welke rollen er in het team zijn, en kan later niet veranderen."
          opties={(['wmo', 'jeugd'] as const).map((d) => ({ waarde: d, label: DOMEINWOORD[d] }))}
          gekozen={domein}
          onKies={zetDomein}
        />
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
  voerUit,
}: {
  medewerkers: readonly BeheerMedewerker[];
  bezig: boolean;
  voerUit: VoerUit;
}) {
  const id = useId();
  const [account, zetAccount] = useState('');
  const [naam, zetNaam] = useState('');
  const [wie, zetWie] = useState('');
  const [nieuweNaam, zetNieuweNaam] = useState('');

  async function voegToe(e: FormEvent) {
    e.preventDefault();
    const gelukt = await voerUit(
      () => voegMedewerkerToe(account.trim(), naam),
      `${naam.trim()} is toegevoegd met het ID ${account.trim()}.`,
      'Het ID heeft niet de vorm van een account-ID, zoals 0f8fad5b-d9cb-469f-a165-70867728950e (kleine letters).',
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
      'Kies een medewerker; een naam is hoogstens 200 tekens.',
    );
    if (gelukt) {
      zetWie('');
      zetNieuweNaam('');
    }
  }

  return (
    <Kaart titel="Medewerkers">
      {medewerkers.length === 0 ? (
        <Paragraph>Er zijn nog geen medewerkers met een naam.</Paragraph>
      ) : (
        <Tabel
          variant="overzicht"
          bijschrift="Medewerkers"
          bijschriftVerborgen
          kolommen={[{ kop: 'Naam', smal: 'vrij' }, { kop: 'ID van het account' }]}
          rijen={medewerkers.map((m) => ({ sleutel: m.id, cellen: [m.naam, <code key="id">{m.id}</code>] }))}
        />
      )}
      <Heading level={3}>Medewerker toevoegen</Heading>
      <form aria-label="Medewerker toevoegen" onSubmit={(e) => void voegToe(e)} noValidate>
        <Veld
          id={`${id}-account`}
          label="ID van het account"
          uitleg="Het ID van het account in Keycloak, zoals 0f8fad5b-d9cb-469f-a165-70867728950e. Typ het precies over: een verkeerd ID geeft een medewerker zonder account."
        >
          {(koppeling) => (
            <input {...koppeling} type="text" value={account} onChange={(e) => zetAccount(e.target.value)} />
          )}
        </Veld>
        <Veld id={`${id}-naam`} label="Naam">
          {(koppeling) => <input {...koppeling} type="text" value={naam} onChange={(e) => zetNaam(e.target.value)} />}
        </Veld>
        <Button type="submit" purpose="primary" disabled={bezig}>
          Medewerker toevoegen
        </Button>
      </form>
      {medewerkers.length > 0 && (
        <>
          <Heading level={3}>Naam van een medewerker wijzigen</Heading>
          <form aria-label="Naam van een medewerker wijzigen" onSubmit={(e) => void hernoem(e)} noValidate>
            <Veld id={`${id}-wie`} label="Medewerker">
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
            <Veld id={`${id}-nieuwe-naam`} label="Nieuwe naam">
              {(koppeling) => (
                <input {...koppeling} type="text" value={nieuweNaam} onChange={(e) => zetNieuweNaam(e.target.value)} />
              )}
            </Veld>
            <Button type="submit" purpose="secondary" disabled={bezig}>
              Naam wijzigen
            </Button>
          </form>
        </>
      )}
    </Kaart>
  );
}
