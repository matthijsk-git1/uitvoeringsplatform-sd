import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useCallback, useEffect, useId, useState } from 'react';
import { Datumveld, GEEN_DAG } from './Invoervelden';
import { Schermkop } from './Schermkop';
import { BffFout } from './bff/basis';
import type { Domein } from './bff/beheer';
import {
  type GeplandeOndertekening,
  haalOndertekening,
  type NieuweOndertekening,
  type Ondertekeningsoverzicht,
  type Ondertekeningswijziging,
  trekOndertekeningIn,
  wijzigOndertekening,
} from './bff/ondertekening';
import {
  doorWie,
  foutBijVeld,
  Foutmelding,
  type Handelprops,
  type Onderwerp,
  useBeheerhandeling,
  WOORDEN_BIJ_REDEN,
} from './beheerhandeling';
import { useFocusNa } from './focus-na';
import { datum, tijdstip } from './opmaak';

// Wie een besluit ondertekent (`/beheer/inrichting/ondertekening/:domein`; R-074, ADR-0052): wat er nu geldt, wat er gepland staat, een
// wijziging met een ingangsdag, en wat er veranderde. Eén beheerder kan dit wijzigen, dus staat er vóór het opslaan wat er verandert en wat dat
// voor aangeboden besluiten betekent. Terugzetten vult het formulier met wat er eerder stond: ook dat is een nieuwe wijziging.

type Gegevens =
  | { soort: 'laden' }
  | { soort: 'binnen'; stand: Ondertekeningsoverzicht }
  | { soort: 'geweigerd' }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

const FOUTEN: Partial<Record<number, Gegevens['soort']>> = { 400: 'niet gevonden', 403: 'geweigerd' };

const GEEN_BEHEERDER = 'Alleen een beheerder kan de ondertekening beheren.';
const WAAROM_NIET: Partial<Record<Gegevens['soort'], string>> = {
  geweigerd: GEEN_BEHEERDER,
  'niet gevonden': 'Dit domein bestaat niet.',
  fout: 'De ondertekening kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.',
};
const ONDERWERP: Onderwerp = {
  geenBeheerder: GEEN_BEHEERDER,
  nietGevonden: 'dit domein',
  bezet: 'De ondertekening',
};

const VAN: Record<Domein, string> = { wmo: 'van de Wmo', jeugd: 'van Jeugd', inkomen: 'van Inkomen' };
const NIET_INGESTELD = 'Nog niet ingesteld';

export function BeheerOndertekeningScherm({ domein }: { domein: string }) {
  const [gegevens, zetGegevens] = useState<Gegevens>({ soort: 'laden' });

  const haal = useCallback(async () => {
    try {
      zetGegevens({ soort: 'binnen', stand: await haalOndertekening(domein) });
    } catch (fout) {
      const soort = (fout instanceof BffFout && FOUTEN[fout.status]) || 'fout';
      zetGegevens({ soort } as Gegevens);
    }
  }, [domein]);
  const { bevestiging, handel } = useBeheerhandeling(haal, ONDERWERP);
  useEffect(() => void haal(), [haal]);

  const waaromNiet = WAAROM_NIET[gegevens.soort];
  return (
    <>
      <Paragraph>
        <Link href="/beheer/inrichting">Terug naar de inrichting</Link>
      </Paragraph>
      <Schermkop
        titel={
          gegevens.soort === 'binnen' ? `Ondertekening van besluiten ${VAN[gegevens.stand.domein]}` : 'Ondertekening'
        }
      />
      {bevestiging}
      {gegevens.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {waaromNiet !== undefined && (
        <Mededeling soort="fout" rol="alert">
          {waaromNiet}
        </Mededeling>
      )}
      {gegevens.soort === 'binnen' && <Onderdelen {...gegevens.stand} {...handel} />}
    </>
  );
}

type Standprops = Ondertekeningsoverzicht & Handelprops;

const LEEG: NieuweOndertekening = { functie: '', mandaatbesluit: '', ingangsdag: '' };

function Onderdelen(props: Standprops) {
  const { nu, domein } = props;
  const formulier = useId();
  const focusNa = useFocusNa();
  const invoerVanNu = { ...LEEG, functie: nu.functie ?? '', mandaatbesluit: nu.mandaatbesluit ?? '' };
  const [invoer, zetInvoer] = useState(invoerVanNu);
  return (
    <>
      <Kaart titel="Geldt nu">
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Functie onder het besluit</dt>
          <dd>{nu.functie ?? NIET_INGESTELD}</dd>
          <dt>Mandaatbesluit</dt>
          <dd>{nu.mandaatbesluit ?? NIET_INGESTELD}</dd>
        </dl>
        {(nu.functie === null || nu.mandaatbesluit === null) && (
          <Paragraph>Zonder functie en mandaatbesluit kan niemand een besluit {VAN[domein]} vaststellen.</Paragraph>
        )}
      </Kaart>
      {props.gepland.length > 0 && <Gepland {...props} />}
      <Wijzigen {...props} id={formulier} invoer={invoer} zetInvoer={zetInvoer} />
      <Wijzigingen
        {...props}
        onTerugzetten={({ functie, mandaatbesluit }) => {
          zetInvoer({ ...LEEG, functie: functie ?? '', mandaatbesluit: mandaatbesluit ?? '' });
          focusNa(`${formulier}-functie`);
        }}
      />
    </>
  );
}

function Gepland({ domein, gepland, bezig, fout, voerUit }: Standprops) {
  const id = useId();
  const focusNa = useFocusNa();
  const [teStoppen, zetTeStoppen] = useState<GeplandeOndertekening>();
  const knopVan = (g: GeplandeOndertekening) => `${id}-${g.ingangsdag}`;

  async function trekIn({ ingangsdag }: GeplandeOndertekening) {
    await voerUit(
      () => trekOndertekeningIn(domein, ingangsdag),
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
          { kop: 'Functie onder het besluit' },
          { kop: 'Mandaatbesluit' },
          { kop: 'Wijzigen', verborgen: true, smal: 'acties' },
        ]}
        rijen={gepland.map((g) => ({
          sleutel: g.ingangsdag,
          cellen: [
            datum(g.ingangsdag),
            g.functie ?? NIET_INGESTELD,
            g.mandaatbesluit ?? NIET_INGESTELD,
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

type Veldnaam = keyof NieuweOndertekening;
const LEEGFOUT: Record<Veldnaam, string> = {
  functie: WOORDEN_BIJ_REDEN['functie ongeldig'] ?? '',
  mandaatbesluit: WOORDEN_BIJ_REDEN['mandaatbesluit ongeldig'] ?? '',
  ingangsdag: GEEN_DAG,
};
const VELD_BIJ_REDEN: Partial<Record<string, Veldnaam>> = {
  'functie ongeldig': 'functie',
  'mandaatbesluit ongeldig': 'mandaatbesluit',
  'dag in het verleden': 'ingangsdag',
  'niets veranderd': 'functie',
};

function Wijzigen({
  id,
  domein,
  nu,
  gepland,
  aangeboden,
  invoer,
  zetInvoer,
  bezig,
  fout,
  voerUit,
}: Standprops & { id: string; invoer: NieuweOndertekening; zetInvoer: (invoer: NieuweOndertekening) => void }) {
  const focusNa = useFocusNa();
  /** De invoer die is nagekeken. Verandert de invoer daarna, ook door Terugzetten, dan gaat de vraag dicht. */
  const [nagekeken, zetNagekeken] = useState<NieuweOndertekening>();
  const vraag = nagekeken === invoer;
  /** De velden die leeg waren bij het nakijken: zonder kan het scherm niet laten zien wat er verandert. De rest toetst de API. */
  const [leeg, zetLeeg] = useState<readonly Veldnaam[]>([]);
  const veld = (naam: Veldnaam) => `${id}-${naam}`;
  const isLeeg = (naam: Veldnaam) => invoer[naam].trim() === '';
  const foutVan = (naam: Veldnaam) =>
    leeg.includes(naam) && isLeeg(naam) ? LEEGFOUT[naam] : foutBijVeld(fout, veld(naam));
  const zet = (naam: Veldnaam) => (waarde: string) => {
    if (bezig) return;
    zetInvoer({ ...invoer, [naam]: waarde });
  };

  function kijkNa(e: FormEvent) {
    e.preventDefault();
    if (bezig) return;
    const zonder = (['functie', 'mandaatbesluit', 'ingangsdag'] as const).filter(isLeeg);
    zetLeeg(zonder);
    zetNagekeken(zonder.length === 0 ? invoer : undefined);
    if (zonder[0] !== undefined) focusNa(veld(zonder[0]));
  }

  async function legVast() {
    const dag = datum(invoer.ingangsdag);
    const gelukt = await voerUit(() => wijzigOndertekening(domein, invoer), `Vastgelegd: dit gaat in op ${dag}.`, {
      plek: id,
      vormfout: 'Controleer wat je hebt ingevuld.',
      veldBij: (reden) => {
        const naam = VELD_BIJ_REDEN[reden];
        return naam && veld(naam);
      },
    });
    zetNagekeken(undefined);
    if (gelukt) {
      zetInvoer({ functie: invoer.functie.trim(), mandaatbesluit: invoer.mandaatbesluit.trim(), ingangsdag: '' });
    }
  }

  const later = gepland.find((g) => g.ingangsdag > invoer.ingangsdag);
  return (
    <Kaart titel="Wijzigen">
      <form aria-label="Ondertekening wijzigen" onSubmit={kijkNa} noValidate>
        <Veld id={veld('functie')} label="Functie onder het besluit" fout={foutVan('functie')}>
          {(koppeling) => (
            <input {...koppeling} type="text" value={invoer.functie} onChange={(e) => zet('functie')(e.target.value)} />
          )}
        </Veld>
        <Veld
          id={veld('mandaatbesluit')}
          label="Mandaatbesluit"
          uitleg="De naam van het besluit waarmee de gemeente deze functie laat ondertekenen."
          fout={foutVan('mandaatbesluit')}
        >
          {(koppeling) => (
            <input
              {...koppeling}
              type="text"
              value={invoer.mandaatbesluit}
              onChange={(e) => zet('mandaatbesluit')(e.target.value)}
            />
          )}
        </Veld>
        <Datumveld
          id={veld('ingangsdag')}
          label="Gaat in op"
          uitleg="Vandaag of een latere dag."
          fout={foutVan('ingangsdag')}
          waarde={invoer.ingangsdag}
          onWijzig={zet('ingangsdag')}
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
          kop={`Ondertekening wijzigen vanaf ${datum(invoer.ingangsdag)}?`}
          niveau={3}
          ja="Ja, wijzigen"
          bezig={bezig}
          onJa={() => void legVast()}
          onAnnuleren={() => {
            zetNagekeken(undefined);
            focusNa(veld('functie'));
          }}
        >
          Functie: {wasEnWordt(nu.functie, invoer.functie.trim())}.
          <br />
          Mandaatbesluit: {wasEnWordt(nu.mandaatbesluit, invoer.mandaatbesluit.trim())}.
          <br />
          {aangebodenInWoorden(aangeboden)}
          {gepland.some((g) => g.ingangsdag === invoer.ingangsdag) &&
            ' Wat er al voor deze dag gepland staat, vervalt.'}
          {later && ` Op ${datum(later.ingangsdag)} gaat daarna in wat er al gepland staat.`}
        </Bevestiging>
      )}
    </Kaart>
  );
}

const wasEnWordt = (was: string | null, wordt: string): string =>
  was === wordt ? `blijft “${wordt}”` : `${was === null ? 'nog niet ingesteld' : `“${was}”`} wordt “${wordt}”`;

/** Een aangeboden besluit met een andere ondertekening dan die van de dag zelf kan niemand meer vaststellen (R-030 van wmo-aanvraag). */
function aangebodenInWoorden(aantal: number): string {
  if (aantal === 0) return 'Er wacht nu geen aangeboden besluit op een antwoord.';
  const [wat, die] =
    aantal === 1
      ? ['Er wacht nu 1 aangeboden besluit', 'Is dat op die dag nog niet vastgesteld, dan moet de consulent het']
      : [`Er wachten nu ${aantal} aangeboden besluiten`, 'Wat op die dag nog niet is vastgesteld, moet de consulent'];
  return `${wat} op een antwoord. ${die} opnieuw aanbieden.`;
}

/** Wat er is vastgelegd, in woorden. */
function wat({ soort, functie, mandaatbesluit }: Ondertekeningswijziging): string {
  if (soort === 'ingetrokken') return 'Geplande wijziging ingetrokken';
  return `${functie ?? 'Geen functie'}, ${mandaatbesluit ?? 'geen mandaatbesluit'}`;
}

function Wijzigingen({
  nu,
  gepland,
  wijzigingen,
  meer,
  bezig,
  onTerugzetten,
}: Standprops & { onTerugzetten: (wijziging: Ondertekeningswijziging) => void }) {
  // Terug te zetten is wat compleet is, en niet nu al geldt of nog ingaat.
  const isAnders = (w: Ondertekeningswijziging) =>
    w.functie !== null &&
    w.mandaatbesluit !== null &&
    ![nu, ...gepland].some((o) => o.functie === w.functie && o.mandaatbesluit === w.mandaatbesluit);
  return (
    <Kaart titel="Laatste wijzigingen">
      {wijzigingen.length === 0 ? (
        <Paragraph>Er is nog niets vastgelegd.</Paragraph>
      ) : (
        <Tabel
          variant="overzicht"
          bijschrift="Laatste wijzigingen"
          bijschriftVerborgen
          kolommen={[
            { kop: 'Wat', smal: 'vrij' },
            { kop: 'Gaat in op' },
            { kop: 'Vastgelegd' },
            { kop: 'Door' },
            { kop: 'Terugzetten', verborgen: true, smal: 'acties' },
          ]}
          rijen={wijzigingen.map((w, i) => ({
            // De lijst is een momentopname en verandert als geheel: de plek is de sleutel.
            sleutel: String(i),
            cellen: [
              wat(w),
              w.tijdstip === null ? 'Stond er al' : datum(w.ingangsdag),
              w.tijdstip === null ? 'Voordat het platform dit bijhield' : tijdstip(w.tijdstip),
              w.tijdstip === null ? 'Niet bekend' : doorWie(w.door),
              isAnders(w) ? (
                <Button
                  key="terugzetten"
                  purpose="secondary"
                  disabled={bezig}
                  aria-label={`Terugzetten: ${wat(w)}`}
                  onClick={bezig ? undefined : () => onTerugzetten(w)}
                >
                  Terugzetten
                </Button>
              ) : (
                ''
              ),
            ],
          }))}
        />
      )}
      {wijzigingen.some(isAnders) && (
        <Paragraph>
          Terugzetten vult het formulier hierboven in. Er verandert pas iets als je een dag kiest en het bevestigt.
        </Paragraph>
      )}
      {meer && <Paragraph>Dit zijn de laatste {wijzigingen.length} wijzigingen. Oudere staan hier niet.</Paragraph>}
    </Kaart>
  );
}
