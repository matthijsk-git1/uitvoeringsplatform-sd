import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Keuzelijst } from '@uitvoeringsplatform/design-system/keuzelijst';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useCallback, useEffect, useId, useState } from 'react';
import { BffFout } from './bff/basis';
import {
  beeindigLid,
  type BeheerMedewerker,
  type BeheerTeam,
  type Domein,
  haalBeheerMedewerkers,
  haalBeheerTeams,
  hernoemTeam,
  laatOntvangen,
  maakTeam,
  type Teamrol,
  TEAMROLLEN,
  voegLidToe,
  voegMedewerkerToe,
  type Wijziging,
  wijzigNaam,
} from './bff/beheer';
import { useFocusNa } from './focus-na';

// Beheer van teams en medewerkers (R-023, ADR-0035; plan-beheer-teams-en-medewerkers.md, stap 5). Alleen voor de rol
// `beheerder`. Teams aanmaken en hernoemen, medewerkers toevoegen met het ID van hun account (BH4) en een naam, de naam
// wijzigen, en lidmaatschappen toevoegen en beëindigen. Het scherm toetst niets zelf: de API weigert met een vaste
// reden (422) of 404, met een auditregel, en het scherm zegt dat in woorden bij het formulier waar het misging, met de
// focus op het veld dat niet klopt, of anders op de melding (AUD-075). Wat lukte, staat op één vaste plek bovenaan. Na elke wijziging haalt het scherm teams en medewerkers opnieuw op, zodat het toont wat er nu staat. Een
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

/** Hoe de zaken van een domein heten. */
const ZAKEN: Record<Domein, string> = { wmo: 'meldingen', jeugd: 'aanvragen' };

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
  'team zonder teamleider':
    'Dit team heeft geen teamleider, dus niemand kan het werk verdelen. Voeg eerst een teamleider toe.',
  'domein staat uit': 'Jeugd staat bij deze gemeente nog niet aan. Dat regelt de leverancier.',
};

type Gegevens =
  | { soort: 'laden' }
  | { soort: 'binnen'; teams: readonly BeheerTeam[]; medewerkers: readonly BeheerMedewerker[] }
  | { soort: 'geweigerd' }
  | { soort: 'fout' };

/** Wat niet lukte: bij welk formulier (`plek`), en bij welk veld als het aan een veld ligt. */
type Fout = { plek: string; inhoud: ReactNode; veld?: string | undefined; veldfout?: string } | undefined;

/** Waar een fout thuishoort: het formulier, wat een vormfout (400) betekent, en het veld per reden (422) of vormfout. */
interface Plek {
  plek: string;
  vormfout: string;
  veldBij?: (reden: string) => string | undefined;
}

const VORMFOUT = 'vormfout';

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
  const [gelukt, zetGelukt] = useState<string>();
  const [fout, zetFout] = useState<Fout>();
  const [bezig, zetBezig] = useState(false);
  const uitkomstplek = useId();
  const focusNa = useFocusNa();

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

  /**
   * Voert een wijziging uit; gelukt: de bevestiging bovenaan en alles opnieuw ophalen. Anders de fout bij het formulier.
   * De focus gaat mee (WCAG 2.4.3). Geeft terug of het lukte.
   */
  async function voerUit(werk: () => Promise<Wijziging>, bevestiging: string, waar: Plek): Promise<boolean> {
    if (bezig) return false;
    zetBezig(true);
    zetGelukt(undefined);
    zetFout(undefined);
    const wijziging = await werk().catch((): Wijziging => ({ soort: 'onzeker' }));
    if (wijziging.soort === 'gelukt') {
      await haal();
      zetGelukt(bevestiging);
      focusNa(uitkomstplek);
    } else {
      const inhoud = foutBij(wijziging, waar.vormfout);
      const reden =
        wijziging.soort === 'ongeldig' ? wijziging.reden : wijziging.soort === 'vormfout' ? VORMFOUT : undefined;
      const veld = reden === undefined ? undefined : waar.veldBij?.(reden);
      const veldfout = (reden === VORMFOUT ? undefined : WOORDEN_BIJ_REDEN[reden ?? '']) ?? waar.vormfout;
      zetFout({ plek: waar.plek, inhoud, veld, veldfout });
      focusNa(veld ?? foutplek(waar.plek));
    }
    zetBezig(false);
    return wijziging.soort === 'gelukt';
  }

  return (
    <>
      <Heading level={1}>Teams en medewerkers</Heading>
      <Paragraph>
        Richt de teams van de gemeente in: wie er in welk team zit, en met welke rol. Elke wijziging komt in de
        geschiedenis en in de audittrail.
      </Paragraph>
      <div id={uitkomstplek} tabIndex={-1}>
        <div role="status">{gelukt !== undefined && <Mededeling soort="info">{gelukt}</Mededeling>}</div>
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
              <Teamkaart
                key={team.id}
                team={team}
                medewerkers={gegevens.medewerkers}
                bezig={bezig}
                fout={fout}
                voerUit={voerUit}
              />
            ))}
            <TeamAanmaken bezig={bezig} fout={fout} voerUit={voerUit} />
          </Kaart>
          <Medewerkers medewerkers={gegevens.medewerkers} bezig={bezig} fout={fout} voerUit={voerUit} />
        </>
      )}
    </>
  );
}

interface Handelprops {
  bezig: boolean;
  fout: Fout;
  voerUit: (werk: () => Promise<Wijziging>, bevestiging: string, waar: Plek) => Promise<boolean>;
}

const foutplek = (plek: string): string => `${plek}-melding`;

/** De fout bij dit formulier, als die er is. */
function Foutmelding({ plek, fout }: { plek: string; fout: Fout }) {
  if (fout?.plek !== plek) return null;
  return (
    <div id={foutplek(plek)} tabIndex={-1}>
      <Mededeling soort="fout" rol="alert">
        {fout.inhoud}
      </Mededeling>
    </div>
  );
}

const foutBijVeld = (fout: Fout, veld: string): string | undefined => (fout?.veld === veld ? fout.veldfout : undefined);

// AUD-018: een verkeerd overgetypt ID geeft een medewerker zonder account. Dat valt pas op doordat er nooit mee is ingelogd.
const inlogwoord = (ingelogd: boolean): string => (ingelogd ? 'Ja' : 'Nog nooit');
const CONTROLEER_ID = 'Controleer bij wie nog nooit inlogde of het ID van het account klopt.';

const medewerkerLabel = (m: BeheerMedewerker) => `${m.naam} (${m.id})`;

type Lid = BeheerTeam['leden'][number];

function Teamkaart({
  team,
  medewerkers,
  bezig,
  fout,
  voerUit,
}: Handelprops & { team: BeheerTeam; medewerkers: readonly BeheerMedewerker[] }) {
  const id = useId();
  const plek = {
    leden: `${id}-leden`,
    lid: `${id}-lid`,
    hernoem: `${id}-hernoem`,
    nieuweZaken: `${id}-nieuwe-zaken`,
  };
  const focusNa = useFocusNa();
  /** Het lid over wie de vraag openstaat of zijn lidmaatschap eindigt. */
  const [teBeeindigen, zetTeBeeindigen] = useState<Lid>();
  /** Of de vraag openstaat of nieuwe zaken naar dit team gaan. */
  const [vraagtOntvangen, zetVraagtOntvangen] = useState(false);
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
      {
        plek: plek.lid,
        vormfout: 'Kies een medewerker en een rol.',
        veldBij: (reden) => (reden === VORMFOUT && medewerker === '' ? `${id}-medewerker` : `${id}-rol`),
      },
    );
    if (gelukt) {
      zetMedewerker('');
      zetRol('');
    }
  }

  async function hernoem(e: FormEvent) {
    e.preventDefault();
    const gelukt = await voerUit(() => hernoemTeam(team.id, naam), `${team.naam} heet nu ${naam.trim()}.`, {
      plek: plek.hernoem,
      vormfout: 'Een naam is hoogstens 200 tekens.',
      veldBij: () => `${id}-naam`,
    });
    if (gelukt) zetNaam('');
  }

  const knopVan = (lid: Lid) => `${id}-${lid.medewerker}-${lid.rol}`;

  async function beeindig(lid: Lid) {
    await voerUit(
      () => beeindigLid(team.id, lid.medewerker, lid.rol),
      `${naamVan(lid.naam)} is geen ${ROLWOORD[lid.rol]} meer in ${team.naam}.`,
      { plek: plek.leden, vormfout: 'Vernieuw de pagina.' },
    );
    zetTeBeeindigen(undefined);
  }

  const zaken = ZAKEN[team.domein];
  const ontvangknop = `${id}-ontvang`;

  async function ontvang() {
    await voerUit(() => laatOntvangen(team.id), `Nieuwe ${zaken} komen vanaf nu bij ${team.naam} binnen.`, {
      plek: plek.nieuweZaken,
      vormfout: 'Vernieuw de pagina.',
    });
    zetVraagtOntvangen(false);
  }

  return (
    <Kaart titel={team.naam} kopniveau={3}>
      <Paragraph>Domein: {DOMEINWOORD[team.domein]}.</Paragraph>
      {team.ontvangtNieuweZaken ? (
        <Paragraph>Nieuwe {zaken} komen bij dit team binnen.</Paragraph>
      ) : (
        <>
          <Paragraph>Nieuwe {zaken} komen niet bij dit team binnen.</Paragraph>
          {vraagtOntvangen ? (
            <Bevestiging
              kop={`Nieuwe ${zaken} bij ${team.naam} laten binnenkomen?`}
              niveau={4}
              ja="Ja, wijzigen"
              bezig={bezig}
              onJa={() => void ontvang()}
              onAnnuleren={() => {
                zetVraagtOntvangen(false);
                focusNa(ontvangknop);
              }}
            >
              Dat gaat meteen in, en het geldt voor één team tegelijk: het team dat ze nu krijgt, krijgt ze dan niet
              meer. {metHoofdletter(zaken)} die er al zijn, blijven waar ze zijn.
            </Bevestiging>
          ) : (
            <Button
              id={ontvangknop}
              purpose="secondary"
              disabled={bezig}
              aria-label={`Laat nieuwe ${zaken} bij ${team.naam} binnenkomen`}
              onClick={bezig ? undefined : () => zetVraagtOntvangen(true)}
            >
              Laat nieuwe {zaken} hier binnenkomen
            </Button>
          )}
          <Foutmelding plek={plek.nieuweZaken} fout={fout} />
        </>
      )}
      {team.leden.some((lid) => !lid.ingelogd) && (
        <Paragraph>
          {team.domein === 'wmo'
            ? 'Wie nog nooit inlogde, krijgt niet automatisch meldingen. Controleer of het ID van het account klopt.'
            : CONTROLEER_ID}
        </Paragraph>
      )}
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
            { kop: 'Ingelogd' },
            { kop: 'Wijzigen', verborgen: true, smal: 'acties' },
          ]}
          rijen={team.leden.map((lid) => ({
            sleutel: `${lid.medewerker}-${lid.rol}`,
            cellen: [
              naamVan(lid.naam),
              <code key="id">{lid.medewerker}</code>,
              ROLWOORD[lid.rol],
              inlogwoord(lid.ingelogd),
              <Button
                key="beeindigen"
                id={knopVan(lid)}
                purpose="secondary"
                disabled={bezig}
                aria-label={`Lidmaatschap beëindigen van ${naamVan(lid.naam)} (${lid.medewerker}) als ${ROLWOORD[lid.rol]} in ${team.naam}`}
                onClick={bezig ? undefined : () => zetTeBeeindigen(lid)}
              >
                Lidmaatschap beëindigen
              </Button>,
            ],
          }))}
        />
      )}
      {teBeeindigen && (
        <Bevestiging
          key={knopVan(teBeeindigen)}
          kop={`Lidmaatschap van ${naamVan(teBeeindigen.naam)} beëindigen?`}
          niveau={4}
          ja="Ja, beëindigen"
          bezig={bezig}
          onJa={() => void beeindig(teBeeindigen)}
          onAnnuleren={() => {
            zetTeBeeindigen(undefined);
            focusNa(knopVan(teBeeindigen));
          }}
        >
          {naamVan(teBeeindigen.naam)} ({teBeeindigen.medewerker}) is dan geen {ROLWOORD[teBeeindigen.rol]} meer in{' '}
          {team.naam}. Dat gaat meteen in. Je kunt het lidmaatschap later opnieuw toevoegen.
        </Bevestiging>
      )}
      <Foutmelding plek={plek.leden} fout={fout} />
      <Heading level={4}>Lid toevoegen</Heading>
      <form aria-label={`Lid toevoegen aan ${team.naam}`} onSubmit={(e) => void lidToevoegen(e)} noValidate>
        <Veld id={`${id}-medewerker`} label="Medewerker" fout={foutBijVeld(fout, `${id}-medewerker`)}>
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
        <Veld id={`${id}-rol`} label="Rol in het team" fout={foutBijVeld(fout, `${id}-rol`)}>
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
        <Foutmelding plek={plek.lid} fout={fout} />
        <Button type="submit" purpose="secondary" disabled={bezig}>
          Lid toevoegen
        </Button>
      </form>
      <Heading level={4}>Naam van het team wijzigen</Heading>
      <form aria-label={`Naam van ${team.naam} wijzigen`} onSubmit={(e) => void hernoem(e)} noValidate>
        <Veld id={`${id}-naam`} label="Nieuwe naam van het team" fout={foutBijVeld(fout, `${id}-naam`)}>
          {(koppeling) => <input {...koppeling} type="text" value={naam} onChange={(e) => zetNaam(e.target.value)} />}
        </Veld>
        <Foutmelding plek={plek.hernoem} fout={fout} />
        <Button type="submit" purpose="secondary" disabled={bezig}>
          Naam wijzigen
        </Button>
      </form>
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
    <Kaart titel="Team aanmaken" kopniveau={3}>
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
          opties={(['wmo', 'jeugd'] as const).map((d) => ({ waarde: d, label: DOMEINWOORD[d] }))}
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
