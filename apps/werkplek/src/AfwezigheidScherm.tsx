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
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { type Afwezigheidveld, foutBijAfwezigheid, weigeringBijAfwezigheid } from './afwezigheidfouten';
import { metPeildatum } from './adres';
import {
  type Afwezigheid,
  haalAfwezigheid,
  legAfwezigheidVast,
  verwijderAfwezigheid,
  zetEinddatum,
} from './bff/afwezigheid';
import { BffFout } from './bff/basis';
import type { Handeling } from './bff/handeling';
import { haalMijnTeams, type MijnTeams } from './bff/mijn-teams';
import { useFocusNa } from './focus-na';
import './herverdelen.css';
import { datum } from './opmaak';
import './overzicht.css';
import { teamkeuzes, teamnamen } from './teamnamen';
import { Uitkomstplek } from './Uitkomstplek';

// Afwezigheid (R-009, AUD-069): de teamleider legt van een consulent in een eigen team de eerste en de laatste dag vast. In die periode
// wijst het systeem niets toe. Er is geen veld voor een reden. De API toetst alles; het scherm zet de fout bij het veld, met de focus erop.

const UITKOMST = 'afwezigheid-uitkomst';
const veldId = (veld: Afwezigheidveld) => `afwezigheid-${veld}`;
const einddatumId = (id: string) => `afwezigheid-einddatum-${id}`;
const wijzigknopId = (id: string) => `afwezigheid-wijzigen-${id}`;
const verwijderknopId = (id: string) => `afwezigheid-verwijderen-${id}`;

const KOLOMMEN = [
  { kop: 'Consulent', smal: 'vrij' },
  { kop: 'Eerste dag' },
  { kop: 'Laatste dag' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

const laatsteDag = ({ totEnMet }: Afwezigheid) => (totEnMet === null ? 'nog niet bekend' : datum(totEnMet));

type Teams = { soort: 'laden' | 'geweigerd' | 'fout' } | { soort: 'binnen'; teams: MijnTeams };

export function AfwezigheidScherm({ peildatum }: { peildatum: string | undefined }) {
  const [teams, zetTeams] = useState<Teams>({ soort: 'laden' });
  const [gekozen, zetGekozen] = useState('');

  useEffect(() => {
    haalMijnTeams().then(
      (gevonden) => zetTeams({ soort: 'binnen', teams: gevonden }),
      (fout: unknown) => zetTeams({ soort: fout instanceof BffFout && fout.status === 403 ? 'geweigerd' : 'fout' }),
    );
  }, []);

  const eigen = teams.soort === 'binnen' ? teams.teams.teams : [];
  const team = eigen.length === 1 ? eigen[0]?.id : eigen.find((t) => t.id === gekozen)?.id;
  return (
    <div className="uitvoeringsplatform-thema uitvoeringsplatform-werkplek werkplek-overzicht">
      <Heading level={1}>Afwezigheid</Heading>
      <Paragraph>
        Leg vast wanneer een consulent van jouw team er niet is. In die periode wijst het systeem geen nieuwe meldingen
        aan de consulent toe, daarna vanzelf weer wel. Een reden vragen we niet.
      </Paragraph>
      <Paragraph>
        Meldingen die al op naam staan, blijven daar staan. Die draag je over bij{' '}
        <Link href={metPeildatum('/team/overdragen', peildatum)}>Werk overdragen</Link>.
      </Paragraph>
      {teams.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {teams.soort === 'geweigerd' && (
        <Mededeling soort="fout" rol="alert">
          Alleen een teamleider kan afwezigheid vastleggen.
        </Mededeling>
      )}
      {teams.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De consulenten van jouw teams konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {teams.soort === 'binnen' && eigen.length === 0 && <Paragraph>Je bent van geen team teamleider.</Paragraph>}
      {eigen.length > 1 && (
        <Veld id="afwezigheid-team" label="Team" uitleg="De teams waarvan je teamleider bent.">
          {(koppeling) => (
            <Keuzelijst
              koppeling={koppeling}
              leeg="Kies een team"
              opties={teamkeuzes(eigen).map((k) => ({ waarde: k.id, label: k.label }))}
              gekozen={gekozen}
              onKies={zetGekozen}
            />
          )}
        </Veld>
      )}
      {teams.soort === 'binnen' && team !== undefined && (
        <AfwezigheidVanTeam key={team} team={team} mijnTeams={teams.teams} />
      )}
    </div>
  );
}

/** Wat er bij een rij openstaat: een andere laatste dag, of de vraag om te verwijderen. */
type Open = { id: string; soort: 'einddatum' | 'verwijderen' };
type Uitkomst = { soort: 'bevestiging' | 'fout'; tekst: string };

function AfwezigheidVanTeam({ team, mijnTeams }: { team: string; mijnTeams: MijnTeams }) {
  const [lijst, zetLijst] = useState<readonly Afwezigheid[]>();
  const [nietOpgehaald, zetNietOpgehaald] = useState(false);
  const [open, zetOpen] = useState<Open>();
  const [bezig, zetBezig] = useState(false);
  const [uitkomst, zetUitkomst] = useState<Uitkomst>();
  const [veldfout, zetVeldfout] = useState<{ bij: string; tekst: string }>();
  const focusNa = useFocusNa();

  const namen = teamnamen(mijnTeams);
  const consulenten = namen.keuzes(team, null);
  const naam = (medewerker: string) => consulenten.find((c) => c.id === medewerker)?.label ?? 'Naam onbekend';
  const teamnaam = namen.team(team) ?? 'dit team';

  const laad = useCallback(async () => {
    try {
      const gevonden = await haalAfwezigheid(team);
      zetLijst(gevonden?.afwezigheden);
      zetNietOpgehaald(gevonden === undefined);
    } catch {
      zetNietOpgehaald(true);
    }
  }, [team]);
  useEffect(() => void laad(), [laad]);

  /** Eén handeling tegelijk. `veld` geeft het element bij een fout in de invoer; zonder veld gaat de fout naar de vaste plek. */
  async function doe<T>(
    werk: () => Promise<Handeling<T>>,
    gedaan: (antwoord: T) => string,
    veld: (naam: Afwezigheidveld) => string,
  ): Promise<boolean> {
    if (bezig) return false;
    zetBezig(true);
    zetUitkomst(undefined);
    zetVeldfout(undefined);
    const antwoord = await werk().catch(() => undefined);
    const bijVeld = antwoord?.soort === 'ongeldig' ? foutBijAfwezigheid(antwoord.reden) : undefined;
    if (bijVeld) {
      zetVeldfout({ bij: veld(bijVeld.veld), tekst: bijVeld.tekst });
      focusNa(veld(bijVeld.veld));
      zetBezig(false);
      return false;
    }
    // De lijst eerst, zodat ze klopt als de uitkomst wordt voorgelezen.
    await laad();
    zetBezig(false);
    zetOpen(undefined);
    zetUitkomst(
      antwoord?.soort === 'gedaan'
        ? { soort: 'bevestiging', tekst: gedaan(antwoord.antwoord) }
        : { soort: 'fout', tekst: weigeringBijAfwezigheid(antwoord) },
    );
    focusNa(UITKOMST);
    return antwoord?.soort === 'gedaan';
  }

  function openBij(rij: Open) {
    if (bezig) return;
    zetVeldfout(undefined);
    zetUitkomst(undefined);
    zetOpen(open?.id === rij.id && open.soort === rij.soort ? undefined : rij);
    if (rij.soort === 'einddatum') focusNa(einddatumId(rij.id));
  }

  function sluit(knop: string) {
    zetOpen(undefined);
    zetVeldfout(undefined);
    focusNa(knop);
  }

  return (
    <>
      <Uitkomstplek id={UITKOMST} bericht={uitkomst?.soort === 'bevestiging' ? uitkomst.tekst : ''}>
        {uitkomst?.soort === 'fout' && (
          <Mededeling soort="fout" rol="alert">
            {uitkomst.tekst}
          </Mededeling>
        )}
      </Uitkomstplek>
      <Kaart variant="overzicht" titel={`Afwezig in ${teamnaam}`}>
        {nietOpgehaald && (
          <Mededeling soort="fout" rol="alert">
            De afwezigheid in {teamnaam} kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
          </Mededeling>
        )}
        {lijst === undefined && !nietOpgehaald && <Paragraph>Bezig met laden…</Paragraph>}
        {lijst?.length === 0 && <Paragraph>Er is nu niemand afwezig, en er staat niets gepland.</Paragraph>}
        {lijst !== undefined && lijst.length > 0 && (
          <Tabel
            variant="overzicht"
            bijschriftVerborgen
            bijschrift={`Consulenten van ${teamnaam} die afwezig zijn of dat nog worden, op volgorde van de eerste dag`}
            kolommen={KOLOMMEN}
            rijen={lijst.map((a) => ({
              sleutel: a.id,
              cellen: [
                <strong key="consulent">{naam(a.medewerker)}</strong>,
                datum(a.van),
                laatsteDag(a),
                <div key="acties" className="uitvoeringsplatform-herverdelen__knoppen">
                  <Button
                    id={wijzigknopId(a.id)}
                    purpose="secondary"
                    disabled={bezig}
                    aria-label={`Laatste dag wijzigen van ${naam(a.medewerker)}, afwezig vanaf ${datum(a.van)}`}
                    aria-expanded={open?.id === a.id && open.soort === 'einddatum'}
                    onClick={() => openBij({ id: a.id, soort: 'einddatum' })}
                  >
                    Laatste dag wijzigen
                  </Button>
                  <Button
                    id={verwijderknopId(a.id)}
                    purpose="secondary"
                    disabled={bezig}
                    aria-label={`Verwijderen: ${naam(a.medewerker)}, afwezig vanaf ${datum(a.van)}`}
                    aria-expanded={open?.id === a.id && open.soort === 'verwijderen'}
                    onClick={() => openBij({ id: a.id, soort: 'verwijderen' })}
                  >
                    Verwijderen
                  </Button>
                </div>,
              ],
              onder:
                open?.id !== a.id ? undefined : open.soort === 'einddatum' ? (
                  <Einddatumformulier
                    key={a.id}
                    afwezigheid={a}
                    naam={naam(a.medewerker)}
                    bezig={bezig}
                    fout={veldfout?.bij === einddatumId(a.id) ? veldfout.tekst : undefined}
                    onOpslaan={(dag) =>
                      void doe(
                        () => zetEinddatum(team, a.id, dag),
                        (na) =>
                          na.totEnMet === null
                            ? `De laatste dag van de afwezigheid van ${naam(a.medewerker)} is nog niet bekend.`
                            : `De laatste dag van de afwezigheid van ${naam(a.medewerker)} is ${datum(na.totEnMet)}.`,
                        () => einddatumId(a.id),
                      )
                    }
                    onAnnuleren={() => sluit(wijzigknopId(a.id))}
                  />
                ) : (
                  <Bevestiging
                    kop={`Deze afwezigheid van ${naam(a.medewerker)} verwijderen?`}
                    niveau={3}
                    ja="Ja, verwijderen"
                    bezig={bezig}
                    onJa={() =>
                      void doe(
                        () => verwijderAfwezigheid(team, a.id),
                        () => `De afwezigheid van ${naam(a.medewerker)} vanaf ${datum(a.van)} is verwijderd.`,
                        () => UITKOMST,
                      )
                    }
                    onAnnuleren={() => sluit(verwijderknopId(a.id))}
                  >
                    Doe dit als de afwezigheid niet doorgaat, of als je je hebt vergist. Is de consulent weer terug,
                    wijzig dan de laatste dag. In de audittrail blijft staan dat deze afwezigheid er was.
                  </Bevestiging>
                ),
            }))}
          />
        )}
      </Kaart>
      <Vastlegformulier
        consulenten={consulenten}
        teamnaam={teamnaam}
        bezig={bezig}
        fout={(veld) => (veldfout?.bij === veldId(veld) ? veldfout.tekst : undefined)}
        onVastleggen={(invoer) =>
          doe(
            () => legAfwezigheidVast(team, invoer),
            (a) =>
              `${naam(a.medewerker)} is afwezig van ${datum(a.van)}${
                a.totEnMet === null ? '. De laatste dag is nog niet bekend.' : ` tot en met ${datum(a.totEnMet)}.`
              }`,
            veldId,
          )
        }
      />
    </>
  );
}

function Einddatumformulier({
  afwezigheid,
  naam,
  bezig,
  fout,
  onOpslaan,
  onAnnuleren,
}: {
  afwezigheid: Afwezigheid;
  naam: string;
  bezig: boolean;
  fout: string | undefined;
  onOpslaan: (dag: string) => void;
  onAnnuleren: () => void;
}) {
  const [dag, zetDag] = useState(afwezigheid.totEnMet ?? '');
  return (
    <form
      noValidate
      aria-label={`Laatste dag wijzigen van ${naam}`}
      onSubmit={(e) => {
        e.preventDefault();
        onOpslaan(dag);
      }}
    >
      <Veld
        id={einddatumId(afwezigheid.id)}
        label="Laatste dag"
        uitleg="Is de consulent er vandaag weer, kies dan gisteren. Laat dit leeg als de laatste dag nog niet bekend is."
        fout={fout}
      >
        {(koppeling) => (
          <input
            {...koppeling}
            type="date"
            className="uitvoeringsplatform-veld__kort"
            value={dag}
            readOnly={bezig}
            onChange={(e) => zetDag(e.target.value)}
          />
        )}
      </Veld>
      <div className="uitvoeringsplatform-herverdelen__knoppen">
        <Button type="submit" purpose="primary" disabled={bezig}>
          Opslaan
        </Button>
        <Button type="button" purpose="secondary" disabled={bezig} onClick={() => !bezig && onAnnuleren()}>
          Annuleren
        </Button>
      </div>
    </form>
  );
}

function Vastlegformulier({
  consulenten,
  teamnaam,
  bezig,
  fout,
  onVastleggen,
}: {
  consulenten: readonly { id: string; label: string }[];
  teamnaam: string;
  bezig: boolean;
  fout: (veld: Afwezigheidveld) => string | undefined;
  onVastleggen: (invoer: { medewerker: string; van: string; totEnMet: string }) => Promise<boolean>;
}) {
  const [medewerker, zetMedewerker] = useState('');
  const [van, zetVan] = useState('');
  const [totEnMet, zetTotEnMet] = useState('');

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (!(await onVastleggen({ medewerker, van, totEnMet }))) return;
    zetMedewerker('');
    zetVan('');
    zetTotEnMet('');
  }

  const dagveld = (
    veld: 'van' | 'totEnMet',
    label: string,
    waarde: string,
    zet: (dag: string) => void,
    uitleg?: string,
  ) => (
    <Veld id={veldId(veld)} label={label} uitleg={uitleg} fout={fout(veld)}>
      {(koppeling) => (
        <input
          {...koppeling}
          type="date"
          className="uitvoeringsplatform-veld__kort"
          value={waarde}
          readOnly={bezig}
          onChange={(e) => zet(e.target.value)}
        />
      )}
    </Veld>
  );

  return (
    <Kaart variant="overzicht" titel="Afwezigheid vastleggen">
      <form noValidate aria-label="Afwezigheid vastleggen" onSubmit={(e) => void verstuur(e)}>
        <Veld
          id={veldId('medewerker')}
          label="Consulent"
          uitleg={consulenten.length === 0 ? `${teamnaam} heeft geen consulenten.` : `De consulenten van ${teamnaam}.`}
          fout={fout('medewerker')}
        >
          {(koppeling) => (
            <Keuzelijst
              koppeling={koppeling}
              leeg="Kies een consulent"
              opties={consulenten.map((c) => ({ waarde: c.id, label: c.label }))}
              gekozen={medewerker}
              onKies={zetMedewerker}
            />
          )}
        </Veld>
        {dagveld('van', 'Eerste dag', van, zetVan)}
        {dagveld(
          'totEnMet',
          'Laatste dag',
          totEnMet,
          zetTotEnMet,
          'Nog niet bekend? Laat dit leeg en vul de dag later in.',
        )}
        <Button type="submit" purpose="primary" disabled={bezig}>
          Vastleggen
        </Button>
      </form>
    </Kaart>
  );
}
