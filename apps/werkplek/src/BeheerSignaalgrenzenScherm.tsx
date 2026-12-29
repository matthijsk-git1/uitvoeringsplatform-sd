import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzelijst } from '@uitvoeringsplatform/design-system/keuzelijst';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useCallback, useEffect, useId, useState } from 'react';
import { GeplandeWijzigingen } from './GeplandeWijzigingen';
import { Datumveld, GEEN_DAG } from './Invoervelden';
import { Schermkop } from './Schermkop';
import { BffFout } from './bff/basis';
import {
  type Grenswens,
  haalSignaalgrenzen,
  kiesGrens,
  kijkGrensNa,
  type Signaalgevolgen,
  type Signaalgrens,
  trekGrensIn,
} from './bff/signaalgrenzen';
import {
  doorWie,
  foutBijVeld,
  Foutmelding,
  type Handelprops,
  type Onderwerp,
  useBeheerhandeling,
} from './beheerhandeling';
import { useFocusNa } from './focus-na';
import { datum, tijdstip } from './opmaak';
import { ofMinder, TERMIJN } from './signaalwoorden';

// Vanaf hoeveel dagen een termijn op `let op` staat (`/beheer/inrichting/signaalgrenzen`; R-077, ADR-0052): per termijn wat er nu geldt, wat er
// gepland staat en een wijziging met een ingangsdag, en onderaan wat er veranderde. Bij het nakijken telt de API hoeveel zaken er op `let op` zouden
// staan, zonder iets vast te leggen. Wijzigde een collega de grens intussen, dan weigert de API en staat hier meteen de nieuwe stand.

type Gegevens =
  | { soort: 'laden' }
  | { soort: 'binnen'; grenzen: readonly Signaalgrens[] }
  | { soort: 'geweigerd' }
  | { soort: 'fout' };

const GEEN_BEHEERDER = 'Alleen een beheerder kan de signaalgrenzen beheren.';
const WAAROM_NIET: Partial<Record<Gegevens['soort'], string>> = {
  geweigerd: GEEN_BEHEERDER,
  fout: 'De signaalgrenzen konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.',
};
const ONDERWERP: Onderwerp = {
  geenBeheerder: GEEN_BEHEERDER,
  nietGevonden: 'deze signaalgrens',
  bezet: 'De signaalgrens',
};

export function BeheerSignaalgrenzenScherm() {
  const [gegevens, zetGegevens] = useState<Gegevens>({ soort: 'laden' });

  const haal = useCallback(async () => {
    try {
      zetGegevens({ soort: 'binnen', grenzen: (await haalSignaalgrenzen()).signaalgrenzen });
    } catch (fout) {
      zetGegevens({ soort: fout instanceof BffFout && fout.status === 403 ? 'geweigerd' : 'fout' });
    }
  }, []);
  const { bevestiging, handel } = useBeheerhandeling(haal, ONDERWERP);
  useEffect(() => void haal(), [haal]);

  const waaromNiet = WAAROM_NIET[gegevens.soort];
  return (
    <>
      <Paragraph>
        <Link href="/beheer/inrichting">Terug naar de inrichting</Link>
      </Paragraph>
      <Schermkop titel="Signaalgrenzen" />
      <Paragraph>
        Een zaak krijgt in de werkvoorraad de stand “Let op” als haar termijn bijna voorbij is. Hier kies je per termijn
        vanaf hoeveel dagen dat is. De termijn zelf en de volgorde van de werkvoorraad veranderen niet.
      </Paragraph>
      {bevestiging}
      {gegevens.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {waaromNiet !== undefined && (
        <Mededeling soort="fout" rol="alert">
          {waaromNiet}
        </Mededeling>
      )}
      {gegevens.soort === 'binnen' && (
        <>
          {gegevens.grenzen.map((grens) => (
            <Grenskaart key={grens.termijn} {...grens} {...handel} />
          ))}
          <Wijzigingen grenzen={gegevens.grenzen} />
        </>
      )}
    </>
  );
}

type Grensprops = Signaalgrens & Handelprops;

function Grenskaart(props: Grensprops) {
  const { termijn, nu, gepland, versie, bezig, fout, voerUit } = props;
  const { titel, onderwerp } = TERMIJN[termijn];
  return (
    <Kaart titel={titel}>
      <Paragraph>Nu “Let op” bij {ofMinder(nu)}.</Paragraph>
      <GeplandeWijzigingen
        {...{ onderwerp, gepland, bezig, fout, voerUit }}
        kolommen={['“Let op” bij']}
        cellen={(g) => [ofMinder(g.dagen)]}
        trekIn={(ingangsdag) => trekGrensIn(termijn, ingangsdag, versie)}
      />
      <Wijzigen {...props} />
    </Kaart>
  );
}

function Wijzigen({ termijn, nu, gepland, versie, laagste, hoogste, bezig, fout, voerUit, kijkNa }: Grensprops) {
  const id = useId();
  const focusNa = useFocusNa();
  const { titel, onderwerp } = TERMIJN[termijn];
  const [invoer, zetInvoer] = useState({ dagen: String(nu), ingangsdag: '' });
  /** Of er is nagekeken terwijl er nog iets leeg was. */
  const [onvolledig, zetOnvolledig] = useState(false);
  /** Wat er is nagekeken. Verandert de invoer daarna, of de stand van deze grens, dan gaat de vraag dicht. */
  const [nagekeken, zetNagekeken] = useState<{
    invoer: typeof invoer;
    versie: number;
    wens: Grenswens;
    gevolgen: Signaalgevolgen;
  }>();
  const vraag = nagekeken?.invoer === invoer && nagekeken.versie === versie ? nagekeken : undefined;
  const veld = { dagen: `${id}-dagen`, ingangsdag: `${id}-ingangsdag` };
  const waar = {
    plek: id,
    vormfout: 'Controleer wat je hebt ingevuld.',
    veldBij: (reden: string) =>
      reden === 'dag in het verleden'
        ? veld.ingangsdag
        : reden === 'dagen buiten de grenzen' || reden === 'niets veranderd'
          ? veld.dagen
          : undefined,
  };
  const zet = (naam: keyof typeof invoer) => (waarde: string) => {
    if (!bezig) zetInvoer({ ...invoer, [naam]: waarde });
  };
  const foutVan = (naam: keyof typeof invoer, leeg: string) =>
    onvolledig && invoer[naam] === '' ? leeg : foutBijVeld(fout, veld[naam]);

  async function nakijken(e: FormEvent) {
    e.preventDefault();
    if (bezig) return;
    zetNagekeken(undefined);
    const leeg = (['dagen', 'ingangsdag'] as const).find((naam) => invoer[naam] === '');
    zetOnvolledig(leeg !== undefined);
    if (leeg !== undefined) return focusNa(veld[leeg]);
    const wens = { dagen: Number(invoer.dagen), ingangsdag: invoer.ingangsdag };
    const antwoord = await kijkNa(() => kijkGrensNa(termijn, wens), waar);
    if (antwoord) zetNagekeken({ invoer, versie, wens, gevolgen: antwoord.gevolgen });
  }

  async function legVast(wens: Grenswens) {
    const gelukt = await voerUit(
      () => kiesGrens(termijn, wens, versie),
      `Vastgelegd: vanaf ${datum(wens.ingangsdag)} staat ${onderwerp} op “Let op” bij ${ofMinder(wens.dagen)}.`,
      waar,
    );
    zetNagekeken(undefined);
    if (gelukt) zetInvoer({ dagen: String(wens.dagen), ingangsdag: '' });
  }

  return (
    <>
      <form aria-label={`${titel} wijzigen`} onSubmit={(e) => void nakijken(e)} noValidate>
        <Veld
          id={veld.dagen}
          label="“Let op” bij"
          uitleg={`Van ${laagste} tot en met ${hoogste} dagen.`}
          fout={foutVan('dagen', 'Kies een aantal dagen.')}
        >
          {(koppeling) => (
            <Keuzelijst
              koppeling={koppeling}
              leeg="Kies een aantal dagen"
              opties={Array.from({ length: hoogste - laagste + 1 }, (_, i) => ({
                waarde: String(laagste + i),
                label: ofMinder(laagste + i),
              }))}
              gekozen={invoer.dagen}
              onKies={zet('dagen')}
            />
          )}
        </Veld>
        <Datumveld
          id={veld.ingangsdag}
          label="Gaat in op"
          uitleg="Vandaag of een latere dag."
          fout={foutVan('ingangsdag', GEEN_DAG)}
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
          kop={`${titel}: “Let op” bij ${ofMinder(vraag.wens.dagen)} vanaf ${datum(vraag.wens.ingangsdag)}?`}
          niveau={3}
          ja="Ja, wijzigen"
          bezig={bezig}
          onJa={() => void legVast(vraag.wens)}
          onAnnuleren={() => {
            zetNagekeken(undefined);
            focusNa(veld.dagen);
          }}
        >
          {watVerandert({ nu, gepland }, vraag.wens)}
          <br />
          {gevolgenInWoorden(termijn, vraag.gevolgen)}
        </Bevestiging>
      )}
    </>
  );
}

/** Wat er op de ingangsdag verandert, en wat dat doet met wat er al gepland staat. */
function watVerandert({ nu, gepland }: Pick<Signaalgrens, 'nu' | 'gepland'>, { dagen, ingangsdag }: Grenswens) {
  const ervoor = gepland.filter((g) => g.ingangsdag < ingangsdag).at(-1)?.dagen ?? nu;
  const erna = gepland.find((g) => g.ingangsdag > ingangsdag);
  return [
    ervoor === dagen ? `Het blijft ${ofMinder(dagen)}.` : `Tot die dag is het ${ofMinder(ervoor)}.`,
    gepland.some((g) => g.ingangsdag === ingangsdag) && 'Wat er al voor deze dag gepland staat, vervalt.',
    erna && `Op ${datum(erna.ingangsdag)} gaat daarna in wat er al gepland staat.`,
  ]
    .filter(Boolean)
    .join(' ');
}

/** Aantallen van vandaag, zodat te zien is wat alleen de grens verandert. */
function gevolgenInWoorden(
  termijn: Signaalgrens['termijn'],
  { lopend, letOpNu, letOpStraks }: Signaalgevolgen,
): string {
  const { zaak, zaken } = TERMIJN[termijn];
  if (lopend === 0) return `Er loopt nu geen ${zaak} met deze termijn.`;
  const lopen = lopend === 1 ? `Er loopt nu 1 ${zaak}` : `Er lopen nu ${lopend} ${zaken}`;
  return `${lopen} met deze termijn. Daarvan op “Let op”: nu ${letOpNu}, met de nieuwe grens ${letOpStraks}.`;
}

/** De wijzigingen van alle termijnen samen, de laatste eerst. */
function Wijzigingen({ grenzen }: { grenzen: readonly Signaalgrens[] }) {
  const wijzigingen = grenzen
    .flatMap(({ termijn, wijzigingen: van }) => van.map((w) => ({ ...w, termijn })))
    .sort((a, b) => Date.parse(b.tijdstip) - Date.parse(a.tijdstip));
  const perTermijn = Math.max(0, ...grenzen.filter((g) => g.meer).map((g) => g.wijzigingen.length));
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
            { kop: 'Termijn', smal: 'vrij' },
            { kop: 'Wat' },
            { kop: 'Gaat in op' },
            { kop: 'Vastgelegd' },
            { kop: 'Door' },
          ]}
          rijen={wijzigingen.map((w, i) => ({
            // De lijst is een momentopname en verandert als geheel: de plek is de sleutel.
            sleutel: String(i),
            cellen: [
              TERMIJN[w.termijn].titel,
              w.dagen === null ? 'Geplande wijziging ingetrokken' : `“Let op” bij ${ofMinder(w.dagen)}`,
              datum(w.ingangsdag),
              tijdstip(w.tijdstip),
              doorWie(w.door),
            ],
          }))}
        />
      )}
      {perTermijn > 0 && (
        <Paragraph>Per termijn staan hier de laatste {perTermijn} wijzigingen. Oudere staan hier niet.</Paragraph>
      )}
    </Kaart>
  );
}
