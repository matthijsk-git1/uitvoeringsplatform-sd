import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { type FormEvent, useCallback, useEffect, useId, useState } from 'react';
import { Datumveld, GEEN_DAG } from './Invoervelden';
import { Schermkop } from './Schermkop';
import { BffFout } from './bff/basis';
import {
  type GeplandeVerdeling,
  haalVerdeelregel,
  kiesVerdeling,
  kijkVerdelingNa,
  trekVerdelingIn,
  VERDEELKEUZES,
  type Verdeelgevolgen,
  type Verdeelkeuze,
  type Verdeeloverzicht,
  type Verdeelwens,
  type Verdeelwijziging,
} from './bff/verdeelregel';
import {
  doorWie,
  foutBijVeld,
  Foutmelding,
  type Handelprops,
  metHoofdletter,
  type Onderwerp,
  useBeheerhandeling,
} from './beheerhandeling';
import { useFocusNa } from './focus-na';
import { datum, tijdstip } from './opmaak';
import { VERDELING, VERDELING_UITLEG } from './verdeelwoorden';

// Hoe een team nieuwe meldingen verdeelt (`/beheer/inrichting/verdeelregel/:team`; R-076, ADR-0052): wat er nu geldt, wat er gepland staat, een
// wijziging met een ingangsdag, en wat er veranderde. Bij het nakijken telt de API wie er meedoet en wat er ligt, zonder iets vast te leggen.
// Wijzigde een collega het team intussen, dan weigert de API en staat hier meteen de nieuwe stand.

type Gegevens =
  | { soort: 'laden' }
  | { soort: 'binnen'; stand: Verdeeloverzicht }
  | { soort: 'geweigerd' }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

const FOUTEN: Partial<Record<number, Gegevens['soort']>> = {
  400: 'niet gevonden',
  403: 'geweigerd',
  404: 'niet gevonden',
};

const GEEN_BEHEERDER = 'Alleen een beheerder kan kiezen hoe een team verdeelt.';
const WAAROM_NIET: Partial<Record<Gegevens['soort'], string>> = {
  geweigerd: GEEN_BEHEERDER,
  'niet gevonden': 'Dit team bestaat niet (meer), of het is geen team van de Wmo.',
  fout: 'De verdeelregel kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.',
};
const ONDERWERP: Onderwerp = { geenBeheerder: GEEN_BEHEERDER, nietGevonden: 'dit team', bezet: 'Het team' };

export function BeheerVerdeelregelScherm({ team }: { team: string }) {
  const [gegevens, zetGegevens] = useState<Gegevens>({ soort: 'laden' });

  const haal = useCallback(async () => {
    try {
      zetGegevens({ soort: 'binnen', stand: await haalVerdeelregel(team) });
    } catch (fout) {
      const soort = (fout instanceof BffFout && FOUTEN[fout.status]) || 'fout';
      zetGegevens({ soort } as Gegevens);
    }
  }, [team]);
  const { bevestiging, handel } = useBeheerhandeling(haal, ONDERWERP);
  useEffect(() => void haal(), [haal]);

  const waaromNiet = WAAROM_NIET[gegevens.soort];
  return (
    <>
      <Paragraph>
        <Link href="/beheer/inrichting">Terug naar de inrichting</Link>
      </Paragraph>
      <Schermkop
        titel={gegevens.soort === 'binnen' ? `Verdeelregel van ${gegevens.stand.team.naam}` : 'Verdeelregel'}
      />
      {bevestiging}
      {gegevens.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {waaromNiet !== undefined && (
        <Mededeling soort="fout" rol="alert">
          {waaromNiet}
        </Mededeling>
      )}
      {gegevens.soort === 'binnen' && (
        <>
          <Kaart titel="Geldt nu">
            <Paragraph>
              {metHoofdletter(VERDELING[gegevens.stand.nu])}. {VERDELING_UITLEG[gegevens.stand.nu]}
            </Paragraph>
          </Kaart>
          {gegevens.stand.gepland.length > 0 && <Gepland {...gegevens.stand} {...handel} />}
          <Wijzigen {...gegevens.stand} {...handel} />
          <Wijzigingen {...gegevens.stand} />
        </>
      )}
    </>
  );
}

type Standprops = Verdeeloverzicht & Handelprops;

function Gepland({ team, gepland, versie, bezig, fout, voerUit }: Standprops) {
  const id = useId();
  const focusNa = useFocusNa();
  const [teStoppen, zetTeStoppen] = useState<GeplandeVerdeling>();
  const knopVan = (g: GeplandeVerdeling) => `${id}-${g.ingangsdag}`;

  async function trekIn({ ingangsdag }: GeplandeVerdeling) {
    await voerUit(
      () => trekVerdelingIn(team.id, ingangsdag, versie),
      `De wijziging van ${datum(ingangsdag)} gaat niet door.`,
      { plek: id, vormfout: 'Vernieuw de pagina.' },
    );
    zetTeStoppen(undefined);
  }

  return (
    <Kaart titel="Gepland">
      <Tabel
        variant="overzicht"
        bijschrift="Gepland"
        bijschriftVerborgen
        kolommen={[
          { kop: 'Gaat in op', smal: 'vrij' },
          { kop: 'Verdelen' },
          { kop: 'Wijzigen', verborgen: true, smal: 'acties' },
        ]}
        rijen={gepland.map((g) => ({
          sleutel: g.ingangsdag,
          cellen: [
            datum(g.ingangsdag),
            metHoofdletter(VERDELING[g.soort]),
            <Button
              key="intrekken"
              id={knopVan(g)}
              purpose="secondary"
              disabled={bezig}
              aria-label={`Wijziging van ${datum(g.ingangsdag)} intrekken`}
              onClick={bezig ? undefined : () => zetTeStoppen(g)}
            >
              Intrekken
            </Button>,
          ],
        }))}
      />
      {teStoppen && (
        <Bevestiging
          key={teStoppen.ingangsdag}
          kop={`Wijziging van ${datum(teStoppen.ingangsdag)} intrekken?`}
          niveau={3}
          ja="Ja, intrekken"
          bezig={bezig}
          onJa={() => void trekIn(teStoppen)}
          onAnnuleren={() => {
            zetTeStoppen(undefined);
            focusNa(knopVan(teStoppen));
          }}
        >
          Op die dag verandert er dan niets. Wat er daarvoor geldt, blijft gelden. Je kunt de wijziging later opnieuw
          vastleggen.
        </Bevestiging>
      )}
      <Foutmelding plek={id} fout={fout} />
    </Kaart>
  );
}

/** Op wijk is niet te kiezen; dan is er nog niets gekozen. */
const alsKeuze = (soort: Verdeeloverzicht['nu']): Verdeelkeuze | undefined => VERDEELKEUZES.find((k) => k === soort);

function Wijzigen({ team, nu, gepland, versie, bezig, fout, voerUit, kijkNa }: Standprops) {
  const id = useId();
  const focusNa = useFocusNa();
  const [invoer, zetInvoer] = useState({ soort: alsKeuze(nu), ingangsdag: '' });
  /** Of er is nagekeken terwijl er nog iets leeg was. */
  const [onvolledig, zetOnvolledig] = useState(false);
  /** Wat er is nagekeken. Verandert de invoer daarna, of de stand van het team, dan gaat de vraag dicht. */
  const [nagekeken, zetNagekeken] = useState<{
    invoer: typeof invoer;
    versie: number;
    wens: Verdeelwens;
    gevolgen: Verdeelgevolgen;
  }>();
  const vraag = nagekeken?.invoer === invoer && nagekeken.versie === versie ? nagekeken : undefined;
  const veld = { soort: `${id}-soort`, ingangsdag: `${id}-ingangsdag` };
  const waar = {
    plek: id,
    vormfout: 'Controleer wat je hebt ingevuld.',
    veldBij: (reden: string) =>
      reden === 'dag in het verleden' || reden === 'niets veranderd' ? veld.ingangsdag : undefined,
  };

  async function nakijken(e: FormEvent) {
    e.preventDefault();
    if (bezig) return;
    const { soort, ingangsdag } = invoer;
    zetNagekeken(undefined);
    zetOnvolledig(soort === undefined || ingangsdag === '');
    if (soort === undefined) return focusNa(veld.soort);
    if (ingangsdag === '') return focusNa(veld.ingangsdag);
    const wens = { soort, ingangsdag };
    const antwoord = await kijkNa(() => kijkVerdelingNa(team.id, wens), waar);
    if (antwoord) zetNagekeken({ invoer, versie, wens, gevolgen: antwoord.gevolgen });
  }

  async function legVast(wens: Verdeelwens) {
    const gelukt = await voerUit(
      () => kiesVerdeling(team.id, wens, versie),
      `Vastgelegd: ${team.naam} verdeelt vanaf ${datum(wens.ingangsdag)} ${VERDELING[wens.soort]}.`,
      waar,
    );
    zetNagekeken(undefined);
    if (gelukt) zetInvoer({ soort: wens.soort, ingangsdag: '' });
  }

  return (
    <Kaart titel="Wijzigen">
      {nu === 'wijk' && (
        <Paragraph>
          Op wijk kun je hier niet kiezen: een melding uit het portaal heeft nog geen wijkcode. Kies je iets anders, dan
          kan alleen de leverancier dit team weer op wijk zetten.
        </Paragraph>
      )}
      <form aria-label={`Verdeelregel van ${team.naam} wijzigen`} onSubmit={(e) => void nakijken(e)} noValidate>
        <div id={veld.soort} tabIndex={-1}>
          <Keuzegroep
            id={`${veld.soort}-keuze`}
            legenda="Hoe krijgt een nieuwe melding een consulent?"
            uitgeschakeld={bezig}
            fout={onvolledig && invoer.soort === undefined ? 'Kies hoe het team verdeelt.' : undefined}
            opties={VERDEELKEUZES.map((waarde) => ({
              waarde,
              label: `${metHoofdletter(VERDELING[waarde])}. ${VERDELING_UITLEG[waarde]}`,
            }))}
            gekozen={invoer.soort}
            onKies={(soort) => zetInvoer({ ...invoer, soort })}
          />
        </div>
        <Datumveld
          id={veld.ingangsdag}
          label="Gaat in op"
          uitleg="Vandaag of een latere dag."
          fout={onvolledig && invoer.ingangsdag === '' ? GEEN_DAG : foutBijVeld(fout, veld.ingangsdag)}
          waarde={invoer.ingangsdag}
          onWijzig={(ingangsdag) => {
            if (!bezig) zetInvoer({ ...invoer, ingangsdag });
          }}
        />
        <Foutmelding plek={id} fout={fout} />
        {!vraag && (
          <Button type="submit" purpose="primary" disabled={bezig}>
            Wijziging nakijken
          </Button>
        )}
      </form>
      {vraag && (
        <Bevestiging
          kop={`${metHoofdletter(VERDELING[vraag.wens.soort])} verdelen vanaf ${datum(vraag.wens.ingangsdag)}?`}
          niveau={3}
          ja="Ja, wijzigen"
          bezig={bezig}
          onJa={() => void legVast(vraag.wens)}
          onAnnuleren={() => {
            zetNagekeken(undefined);
            focusNa(veld.ingangsdag);
          }}
        >
          {watVerandert({ nu, gepland }, vraag.wens)}
          <br />
          {bezettingInWoorden(vraag.gevolgen.consulenten)}
          {meldingenInWoorden(vraag.gevolgen.meldingen)}
          <br />
          Wat al een consulent heeft, houdt die.
        </Bevestiging>
      )}
    </Kaart>
  );
}

/** Wat er op de ingangsdag verandert, en wat dat doet met wat er al gepland staat. */
function watVerandert({ nu, gepland }: Pick<Verdeeloverzicht, 'nu' | 'gepland'>, { soort, ingangsdag }: Verdeelwens) {
  const ervoor = gepland.filter((g) => g.ingangsdag < ingangsdag).at(-1)?.soort ?? nu;
  const erna = gepland.find((g) => g.ingangsdag > ingangsdag);
  return [
    ervoor === soort
      ? `Het team blijft ${VERDELING[soort]} verdelen.`
      : `Tot die dag verdeelt het team ${VERDELING[ervoor]}, daarna ${VERDELING[soort]}.`,
    gepland.some((g) => g.ingangsdag === ingangsdag) && 'Wat er al voor deze dag gepland staat, vervalt.',
    erna && `Op ${datum(erna.ingangsdag)} gaat daarna in wat er al gepland staat.`,
  ]
    .filter(Boolean)
    .join(' ');
}

const tel = (aantal: number, een: string, meer: string) => `${aantal} ${aantal === 1 ? een : meer}`;

function bezettingInWoorden(consulenten: Verdeelgevolgen['consulenten']): string {
  if (consulenten === null) return '';
  const { doenMee, afwezig, nooitIngelogd } = consulenten;
  const rest = [
    afwezig > 0 && `${tel(afwezig, 'is', 'zijn')} dan afwezig`,
    nooitIngelogd > 0 && `${tel(nooitIngelogd, 'logde', 'logden')} nog nooit in`,
  ].filter(Boolean);
  const wie =
    doenMee === 0
      ? 'Op die dag doet geen consulent mee, dus de teamleider wijst dan alles toe.'
      : `Op die dag ${doenMee === 1 ? 'doet 1 consulent' : `doen ${doenMee} consulenten`} mee.`;
  return rest.length === 0 ? `${wie} ` : `${wie} Van de anderen: ${rest.join(' en ')}. `;
}

function meldingenInWoorden({ krijgenConsulent, blijvenLiggen }: Verdeelgevolgen['meldingen']): string {
  const samen = krijgenConsulent + blijvenLiggen;
  if (samen === 0) return 'Er ligt nu geen nieuwe melding zonder consulent.';
  const liggen =
    samen === 1
      ? 'Er ligt nu 1 nieuwe melding zonder consulent.'
      : `Er liggen nu ${samen} nieuwe meldingen zonder consulent.`;
  if (krijgenConsulent === 0) return `${liggen} Die wijst de teamleider toe.`;
  const verdeeld = 'Ligt die er dan nog, dan krijgt ze op die dag een consulent.';
  if (samen === 1) return `${liggen} ${verdeeld}`;
  const toegewezen = `Wat er op die dag nog ligt, krijgt dan een consulent: nu ${tel(krijgenConsulent, 'melding', 'meldingen')}.`;
  return blijvenLiggen === 0
    ? `${liggen} ${toegewezen}`
    : `${liggen} ${toegewezen} ${tel(blijvenLiggen, 'blijft', 'blijven')} bij de teamleider.`;
}

/** Wat er is vastgelegd, in woorden. */
function wat({ soort, verdeling }: Verdeelwijziging): string {
  if (soort === 'ingetrokken') return 'Geplande wijziging ingetrokken';
  if (soort === 'verwijderd') return `Verwijderd: ${VERDELING[verdeling]}`;
  return metHoofdletter(VERDELING[verdeling]);
}

function Wijzigingen({ wijzigingen, meer }: Verdeeloverzicht) {
  return (
    <Kaart titel="Laatste wijzigingen">
      {wijzigingen.length === 0 ? (
        <Paragraph>Er is nog niets vastgelegd.</Paragraph>
      ) : (
        <Tabel
          variant="overzicht"
          bijschrift="Laatste wijzigingen"
          bijschriftVerborgen
          kolommen={[{ kop: 'Wat', smal: 'vrij' }, { kop: 'Gaat in op' }, { kop: 'Vastgelegd' }, { kop: 'Door' }]}
          rijen={wijzigingen.map((w, i) => ({
            // De lijst is een momentopname en verandert als geheel: de plek is de sleutel.
            sleutel: String(i),
            cellen: [
              wat(w),
              w.tijdstip === null ? 'Stond er al' : w.ingangsdag === null ? 'Meteen' : datum(w.ingangsdag),
              w.tijdstip === null ? 'Voordat het platform dit bijhield' : tijdstip(w.tijdstip),
              w.tijdstip === null ? 'Niet bekend' : doorWie(w.door),
            ],
          }))}
        />
      )}
      {meer && <Paragraph>Dit zijn de laatste {wijzigingen.length} wijzigingen. Oudere staan hier niet.</Paragraph>}
    </Kaart>
  );
}
