import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzelijst } from '@uitvoeringsplatform/design-system/keuzelijst';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useCallback, useEffect, useId, useState } from 'react';
import { Schermkop } from './Schermkop';
import { BffFout } from './bff/basis';
import {
  beeindigLid,
  type BeheerLid,
  type BeheerMedewerker,
  type BeheerTeam,
  type BeheerTeamMetWijzigingen,
  haalBeheerMedewerkers,
  haalBeheerTeam,
  hernoemTeam,
  laatOntvangen,
  type Teamrol,
  TEAMROLLEN,
  type Teamwijziging,
  voegLidToe,
} from './bff/beheer';
import {
  CONTROLEER_ID,
  DOMEINWOORD,
  doorWie,
  foutBijVeld,
  Foutmelding,
  GEEN_BEHEERDER,
  type Handelprops,
  inlogwoord,
  medewerkerLabel,
  metHoofdletter,
  naamVan,
  ROLWOORD,
  useBeheerhandeling,
  VORMFOUT,
  wie,
  ZAKEN,
} from './beheerhandeling';
import { useFocusNa } from './focus-na';
import { tijdstip } from './opmaak';

// Eén team (`/beheer/teams/:team`; R-023, ADR-0035, AUD-075): de leden, een lid toevoegen of het lidmaatschap beëindigen, of nieuwe zaken
// hier binnenkomen (AUD-017), de naam, en de laatste wijzigingen: wie wat wanneer deed. De keuzelijst met rollen toont alleen die van het
// domein van het team (ADR-0042).

type Gegevens =
  | { soort: 'laden' }
  | { soort: 'binnen'; stand: BeheerTeamMetWijzigingen }
  | { soort: 'geweigerd' }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

const FOUTEN: Partial<Record<number, Gegevens['soort']>> = {
  400: 'niet gevonden',
  403: 'geweigerd',
  404: 'niet gevonden',
};

const WAAROM_NIET: Partial<Record<Gegevens['soort'], string>> = {
  geweigerd: GEEN_BEHEERDER,
  'niet gevonden': 'Dit team bestaat niet (meer).',
  fout: 'Het team kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.',
};

export function BeheerTeamScherm({ id }: { id: string }) {
  const [gegevens, zetGegevens] = useState<Gegevens>({ soort: 'laden' });
  const [medewerkers, zetMedewerkers] = useState<readonly BeheerMedewerker[]>([]);

  const haal = useCallback(async () => {
    try {
      zetGegevens({ soort: 'binnen', stand: await haalBeheerTeam(id) });
    } catch (fout) {
      const soort = (fout instanceof BffFout && FOUTEN[fout.status]) || 'fout';
      zetGegevens({ soort } as Gegevens);
    }
  }, [id]);
  const { bevestiging, handel } = useBeheerhandeling(haal);

  // De medewerkers voor de keuzelijst één keer: hier verandert niemand hun naam, en elke keer ophalen geeft een auditregel per medewerker.
  useEffect(() => {
    void haal();
    void haalBeheerMedewerkers()
      .then((antwoord) => zetMedewerkers(antwoord.medewerkers))
      .catch(() => zetGegevens({ soort: 'fout' }));
  }, [haal]);

  const waaromNiet = WAAROM_NIET[gegevens.soort];
  return (
    <>
      <Paragraph>
        <Link href="/beheer">Terug naar teams en medewerkers</Link>
      </Paragraph>
      <Schermkop titel={gegevens.soort === 'binnen' ? gegevens.stand.team.naam : 'Team'} />
      {bevestiging}
      {gegevens.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {waaromNiet !== undefined && (
        <Mededeling soort="fout" rol="alert">
          {waaromNiet}
        </Mededeling>
      )}
      {gegevens.soort === 'binnen' && (
        <>
          <Leden team={gegevens.stand.team} medewerkers={medewerkers} {...handel} />
          <NieuweZaken team={gegevens.stand.team} {...handel} />
          {gegevens.stand.team.domein === 'wmo' && <Verdelen team={gegevens.stand.team} />}
          <Naam team={gegevens.stand.team} {...handel} />
          <Wijzigingen {...gegevens.stand} />
        </>
      )}
    </>
  );
}

interface Teamprops extends Handelprops {
  team: BeheerTeam;
}

function Leden({ team, medewerkers, bezig, fout, voerUit }: Teamprops & { medewerkers: readonly BeheerMedewerker[] }) {
  const id = useId();
  const plek = { leden: `${id}-leden`, lid: `${id}-lid` };
  const focusNa = useFocusNa();
  /** Het lid over wie de vraag openstaat of zijn lidmaatschap eindigt. */
  const [teBeeindigen, zetTeBeeindigen] = useState<BeheerLid>();
  const [medewerker, zetMedewerker] = useState('');
  const [rol, zetRol] = useState('');

  async function lidToevoegen(e: FormEvent) {
    e.preventDefault();
    const gekozen = medewerkers.find((m) => m.id === medewerker);
    // Zonder keuze gaat de lege waarde mee; de API weigert dat als vormfout (400), het scherm toetst niets zelf.
    const gekozenRol = rol as Teamrol;
    const gelukt = await voerUit(
      () => voegLidToe(team.id, medewerker, gekozenRol),
      `${gekozen?.naam ?? 'De medewerker'} is ${ROLWOORD[gekozenRol] ?? rol} in ${team.naam}.`,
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

  const knopVan = (lid: BeheerLid) => `${id}-${lid.medewerker}-${lid.rol}`;

  async function beeindig(lid: BeheerLid) {
    await voerUit(
      () => beeindigLid(team.id, lid.medewerker, lid.rol),
      `${naamVan(lid.naam)} is geen ${ROLWOORD[lid.rol]} meer in ${team.naam}.`,
      { plek: plek.leden, vormfout: 'Vernieuw de pagina.' },
    );
    zetTeBeeindigen(undefined);
  }

  return (
    <Kaart titel="Leden">
      <Paragraph>Domein: {DOMEINWOORD[team.domein]}.</Paragraph>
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
          niveau={3}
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
      <Heading level={3}>Lid toevoegen</Heading>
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
        <Button type="submit" purpose="primary" disabled={bezig}>
          Lid toevoegen
        </Button>
      </form>
    </Kaart>
  );
}

function NieuweZaken({ team, bezig, fout, voerUit }: Teamprops) {
  const id = useId();
  const focusNa = useFocusNa();
  /** Of de vraag openstaat of nieuwe zaken naar dit team gaan. */
  const [vraagt, zetVraagt] = useState(false);
  const zaken = ZAKEN[team.domein];
  const knop = `${id}-ontvang`;

  async function ontvang() {
    await voerUit(() => laatOntvangen(team.id), `Nieuwe ${zaken} komen vanaf nu bij ${team.naam} binnen.`, {
      plek: id,
      vormfout: 'Vernieuw de pagina.',
    });
    zetVraagt(false);
  }

  return (
    <Kaart titel={`Nieuwe ${zaken}`}>
      {team.ontvangtNieuweZaken ? (
        <Paragraph>Nieuwe {zaken} komen bij dit team binnen.</Paragraph>
      ) : (
        <>
          <Paragraph>Nieuwe {zaken} komen niet bij dit team binnen.</Paragraph>
          {vraagt ? (
            <Bevestiging
              kop={`Nieuwe ${zaken} bij ${team.naam} laten binnenkomen?`}
              niveau={3}
              ja="Ja, wijzigen"
              bezig={bezig}
              onJa={() => void ontvang()}
              onAnnuleren={() => {
                zetVraagt(false);
                focusNa(knop);
              }}
            >
              Dat gaat meteen in, en het geldt voor één team tegelijk: het team dat ze nu krijgt, krijgt ze dan niet
              meer. {metHoofdletter(zaken)} die er al zijn, blijven waar ze zijn.
            </Bevestiging>
          ) : (
            <Button id={knop} purpose="secondary" disabled={bezig} onClick={bezig ? undefined : () => zetVraagt(true)}>
              Laat nieuwe {zaken} bij {team.naam} binnenkomen
            </Button>
          )}
          <Foutmelding plek={id} fout={fout} />
        </>
      )}
    </Kaart>
  );
}

/** Alleen een team van de Wmo verdeelt met een regel (R-009, R-076). */
function Verdelen({ team }: { team: BeheerTeam }) {
  return (
    <Kaart titel="Meldingen verdelen">
      <Paragraph>
        Het team kan nieuwe meldingen automatisch verdelen.{' '}
        <Link href={`/beheer/inrichting/verdeelregel/${encodeURIComponent(team.id)}`}>
          Verdeelregel van {team.naam} bekijken of wijzigen
        </Link>
      </Paragraph>
    </Kaart>
  );
}

function Naam({ team, bezig, fout, voerUit }: Teamprops) {
  const id = useId();
  const [naam, zetNaam] = useState('');

  async function hernoem(e: FormEvent) {
    e.preventDefault();
    const gelukt = await voerUit(() => hernoemTeam(team.id, naam), `${team.naam} heet nu ${naam.trim()}.`, {
      plek: id,
      vormfout: 'Een naam is hoogstens 200 tekens.',
      veldBij: () => `${id}-naam`,
    });
    if (gelukt) zetNaam('');
  }

  return (
    <Kaart titel="Naam van het team">
      <form aria-label={`Naam van ${team.naam} wijzigen`} onSubmit={(e) => void hernoem(e)} noValidate>
        <Veld id={`${id}-naam`} label="Nieuwe naam van het team" fout={foutBijVeld(fout, `${id}-naam`)}>
          {(koppeling) => <input {...koppeling} type="text" value={naam} onChange={(e) => zetNaam(e.target.value)} />}
        </Veld>
        <Foutmelding plek={id} fout={fout} />
        <Button type="submit" purpose="secondary" disabled={bezig}>
          Naam wijzigen
        </Button>
      </form>
    </Kaart>
  );
}

/** Wat er veranderde, in woorden (`SOORTEN_TEAMWIJZIGING` in apps/api/src/beheer/domain/beheer.ts). */
function wat(w: Teamwijziging, zaken: string): ReactNode {
  const rol = w.rol && ROLWOORD[w.rol];
  switch (w.soort) {
    case 'team aangemaakt':
      return `Team aangemaakt met de naam ${naamVan(w.naam)}`;
    case 'naam gewijzigd':
      return `Naam gewijzigd van ${naamVan(w.naamOud)} in ${naamVan(w.naam)}`;
    case 'lid toegevoegd':
      return (
        <>
          {w.lid && wie(w.lid)} toegevoegd als {rol}
        </>
      );
    case 'lidmaatschap beeindigd':
      return (
        <>
          Lidmaatschap van {w.lid && wie(w.lid)} als {rol} beëindigd
        </>
      );
    case 'nieuwe zaken hier':
      return `Nieuwe ${zaken} komen vanaf nu hier binnen`;
    case 'nieuwe zaken elders':
      return `Nieuwe ${zaken} komen vanaf nu bij een ander team binnen`;
  }
}

function Wijzigingen({ team, wijzigingen, meer }: BeheerTeamMetWijzigingen) {
  return (
    <Kaart titel="Laatste wijzigingen">
      {wijzigingen.length === 0 ? (
        <Paragraph>Aan dit team is niets veranderd sinds het platform dat bijhoudt.</Paragraph>
      ) : (
        <Tabel
          variant="overzicht"
          bijschrift={`Laatste wijzigingen van ${team.naam}`}
          bijschriftVerborgen
          kolommen={[{ kop: 'Wat', smal: 'vrij' }, { kop: 'Wanneer' }, { kop: 'Door' }]}
          rijen={wijzigingen.map((w, i) => ({
            // De lijst is een momentopname en verandert als geheel: de plek is de sleutel.
            sleutel: String(i),
            cellen: [wat(w, ZAKEN[team.domein]), tijdstip(w.tijdstip), doorWie(w.door)],
          }))}
        />
      )}
      {meer && <Paragraph>Dit zijn de laatste {wijzigingen.length} wijzigingen. Oudere staan hier niet.</Paragraph>}
    </Kaart>
  );
}
