import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { type FormEvent, useCallback, useEffect, useId, useState } from 'react';
import { Datumveld, GEEN_DAG } from './Invoervelden';
import { Schermkop } from './Schermkop';
import { BffFout } from './bff/basis';
import {
  type Controlegevolgen,
  type Controlestand,
  haalControles,
  kijkControleNa,
  trekControleIn,
  zetControleAan,
} from './bff/controles';
import {
  doorWie,
  foutBijVeld,
  Foutmelding,
  type Handelprops,
  type Onderwerp,
  useBeheerhandeling,
} from './beheerhandeling';
import { Voorstelformulier, Voorstelstand } from './Controlevoorstel';
import { aanOfUit, CONTROLE } from './controlewoorden';
import { useFocusNa } from './focus-na';
import { datum, tijdstip } from './opmaak';

// Welke controles er aan staan (`/beheer/inrichting/controles`; R-078, ADR-0052): per controle wat er nu geldt en wat er gepland staat, en onderaan wat
// er veranderde. De beheerder zet een controle zelf aan, en trekt een geplande "uit" zelf in. Wat een controle losser maakt, gaat met een voorstel dat een
// goedkeurder beoordeelt (R-079, `Controlevoorstel.tsx`). Welke van de twee het is, zegt de API. Bij het nakijken telt de API hoeveel besluiten er
// vervallen, zonder iets vast te leggen.

type Gegevens =
  | { soort: 'laden' }
  | { soort: 'binnen'; controles: readonly Controlestand[] }
  | { soort: 'geweigerd' }
  | { soort: 'fout' };

const GEEN_BEHEERDER = 'Alleen een beheerder kan de controles beheren.';
const WAAROM_NIET: Partial<Record<Gegevens['soort'], string>> = {
  geweigerd: GEEN_BEHEERDER,
  fout: 'De controles konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.',
};
const ONDERWERP: Onderwerp = {
  geenBeheerder: GEEN_BEHEERDER,
  nietGevonden: 'deze controle',
  bezet: 'De controle',
};

export function BeheerControlesScherm() {
  const [gegevens, zetGegevens] = useState<Gegevens>({ soort: 'laden' });

  const haal = useCallback(async () => {
    try {
      zetGegevens({ soort: 'binnen', controles: (await haalControles()).controles });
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
      <Schermkop titel="Controles" />
      <Paragraph>
        Een controle die uit staat, zet je hier zelf aan. Een controle uitzetten vraagt een tweede persoon: je doet een
        voorstel, en een goedkeurder keurt het goed of wijst het af. Er gaat geen bericht naar de goedkeurder; laat het
        dus zelf weten.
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
          {gegevens.controles.map((controle) => (
            <Controlekaart key={controle.controle} {...controle} {...handel} />
          ))}
          <Wijzigingen controles={gegevens.controles} />
        </>
      )}
    </>
  );
}

type Controleprops = Controlestand & Handelprops;

function Controlekaart(props: Controleprops) {
  const { controle, aan, gepland, versie, voorstel, bezig, fout, voerUit } = props;
  const id = useId();
  const focusNa = useFocusNa();
  const woorden = CONTROLE[controle];
  /** De geplande dag waarvan is gevraagd haar in te trekken. */
  const [teStoppen, zetTeStoppen] = useState<string>();
  /** Het open formulier voor een voorstel: uitzetten, of deze geplande dag niet laten ingaan. */
  const [vorm, zetVorm] = useState<{ dag: string | undefined }>();
  const magVoorstellen = voorstel?.status !== 'open';
  const knopVan = (dag = 'uitzetten') => `${id}-${dag}`;

  async function stop(dag: string) {
    await voerUit(
      () => trekControleIn(controle, dag, versie),
      `De controle “${woorden.titel}” gaat op ${datum(dag)} niet uit.`,
      { plek: id, vormfout: 'Vernieuw de pagina.' },
    );
    zetTeStoppen(undefined);
  }

  function intrekknop({ ingangsdag, intrekken }: Controlestand['gepland'][number]) {
    if (intrekken === null || (intrekken === 'voorstel' && !magVoorstellen)) return '';
    const wat = intrekken === 'direct' ? 'Intrekken' : 'Intrekken voorstellen';
    return (
      <Button
        key="intrekken"
        id={knopVan(ingangsdag)}
        purpose="secondary"
        disabled={bezig}
        aria-label={`${wat}: ${woorden.titel} op ${datum(ingangsdag)}`}
        onClick={
          bezig
            ? undefined
            : () => {
                zetTeStoppen(intrekken === 'direct' ? ingangsdag : undefined);
                zetVorm(intrekken === 'direct' ? undefined : { dag: ingangsdag });
              }
        }
      >
        {wat}
      </Button>
    );
  }
  return (
    <Kaart titel={woorden.titel}>
      <Paragraph>
        Staat nu {aan ? 'aan' : 'uit'}. {aan ? woorden.aan : woorden.uit}
      </Paragraph>
      {gepland.length > 0 && (
        <Tabel
          variant="overzicht"
          bijschrift={`Gepland: ${woorden.titel}`}
          kolommen={[
            { kop: 'Gaat in op', smal: 'vrij' },
            { kop: 'Aan of uit' },
            { kop: 'Wijzigen', verborgen: true, smal: 'acties' },
          ]}
          rijen={gepland.map((g) => ({
            sleutel: g.ingangsdag,
            cellen: [datum(g.ingangsdag), aanOfUit(g.aan), intrekknop(g)],
          }))}
        />
      )}
      {teStoppen !== undefined && (
        <Bevestiging
          key={teStoppen}
          kop={`${woorden.titel}: niet uitzetten op ${datum(teStoppen)}?`}
          niveau={3}
          ja="Ja, intrekken"
          bezig={bezig}
          onJa={() => void stop(teStoppen)}
          onAnnuleren={() => {
            zetTeStoppen(undefined);
            focusNa(knopVan(teStoppen));
          }}
        >
          Op die dag verandert er dan niets: de controle blijft aan. Wil je haar later toch uitzetten, dan is er een
          nieuw voorstel nodig.
        </Bevestiging>
      )}
      {voorstel && <Voorstelstand voorstel={voorstel} plek={id} bezig={bezig} voerUit={voerUit} />}
      <Foutmelding plek={id} fout={fout} />
      {/* Staat de controle vanaf vandaag altijd aan, dan valt er niets aan te zetten. */}
      {(!aan || gepland.some((g) => !g.aan)) && <Aanzetten {...props} />}
      {magVoorstellen && vorm && (
        <Voorstelformulier
          key={vorm.dag}
          {...props}
          soort={vorm.dag === undefined ? 'uitzetten' : 'intrekken'}
          dag={vorm.dag}
          plek={id}
          onDicht={(gelukt) => {
            zetVorm(undefined);
            if (!gelukt) focusNa(knopVan(vorm.dag));
          }}
        />
      )}
      {magVoorstellen && !vorm && (aan || gepland.some((g) => g.aan)) && (
        <Button
          id={knopVan()}
          purpose="secondary"
          disabled={bezig}
          aria-label={`${woorden.titel}: uitzetten voorstellen`}
          onClick={bezig ? undefined : () => zetVorm({ dag: undefined })}
        >
          Uitzetten voorstellen
        </Button>
      )}
    </Kaart>
  );
}

function Aanzetten({ controle, gepland, versie, bezig, fout, voerUit, kijkNa }: Controleprops) {
  const id = useId();
  const focusNa = useFocusNa();
  const { titel } = CONTROLE[controle];
  const [ingangsdag, zetIngangsdag] = useState('');
  /** Of er is nagekeken zonder dag. */
  const [onvolledig, zetOnvolledig] = useState(false);
  /** Wat er is nagekeken. Verandert de dag daarna, of de stand van deze controle, dan gaat de vraag dicht. */
  const [nagekeken, zetNagekeken] = useState<{ ingangsdag: string; versie: number; gevolgen: Controlegevolgen }>();
  const vraag = nagekeken?.ingangsdag === ingangsdag && nagekeken.versie === versie ? nagekeken : undefined;
  const veld = `${id}-ingangsdag`;
  const waar = {
    plek: id,
    vormfout: 'Controleer wat je hebt ingevuld.',
    veldBij: (reden: string) => (reden === 'dag in het verleden' || reden === 'niets veranderd' ? veld : undefined),
  };

  async function nakijken(e: FormEvent) {
    e.preventDefault();
    if (bezig) return;
    zetNagekeken(undefined);
    zetOnvolledig(ingangsdag === '');
    if (ingangsdag === '') return focusNa(veld);
    const antwoord = await kijkNa(() => kijkControleNa(controle, ingangsdag), waar);
    if (antwoord) zetNagekeken({ ingangsdag, versie, gevolgen: antwoord.gevolgen });
  }

  async function legVast() {
    const gelukt = await voerUit(
      () => zetControleAan(controle, ingangsdag, versie),
      `Vastgelegd: vanaf ${datum(ingangsdag)} staat de controle “${titel}” aan.`,
      waar,
    );
    zetNagekeken(undefined);
    if (gelukt) zetIngangsdag('');
  }

  return (
    <>
      <form aria-label={`${titel} aanzetten`} onSubmit={(e) => void nakijken(e)} noValidate>
        <Datumveld
          id={veld}
          label="Gaat aan op"
          uitleg="Vandaag of een latere dag."
          fout={onvolledig && ingangsdag === '' ? GEEN_DAG : foutBijVeld(fout, veld)}
          waarde={ingangsdag}
          onWijzig={(dag) => {
            if (!bezig) zetIngangsdag(dag);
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
          kop={`${titel}: aanzetten vanaf ${datum(vraag.ingangsdag)}?`}
          niveau={3}
          ja="Ja, aanzetten"
          bezig={bezig}
          onJa={() => void legVast()}
          onAnnuleren={() => {
            zetNagekeken(undefined);
            focusNa(veld);
          }}
        >
          {watVerandert({ controle, gepland }, vraag)}
          <br />
          Terugdraaien kan daarna alleen als een goedkeurder dat goedkeurt.
        </Bevestiging>
      )}
    </>
  );
}

/** Wat er op de ingangsdag verandert, wat er vervalt, en wat dat doet met wat er al gepland staat. */
function watVerandert(
  { controle, gepland }: Pick<Controlestand, 'controle' | 'gepland'>,
  { ingangsdag, gevolgen }: { ingangsdag: string; gevolgen: Controlegevolgen },
): string {
  const { aan, lopend } = CONTROLE[controle];
  const erna = gepland.find((g) => g.ingangsdag > ingangsdag);
  return [
    `Vanaf die dag geldt: ${aan.charAt(0).toLowerCase()}${aan.slice(1)}`,
    controle === 'toets' ? watVervalt(gevolgen) : lopend,
    gepland.some((g) => g.ingangsdag === ingangsdag) && 'Wat er al voor deze dag gepland staat, vervalt.',
    erna && `Op ${datum(erna.ingangsdag)} gaat daarna in wat er al gepland staat: ${aanOfUit(erna.aan).toLowerCase()}.`,
  ]
    .filter(Boolean)
    .join(' ');
}

/** Een aantal van vandaag; op de ingangsdag kan het anders zijn. */
function watVervalt({ vervalt }: Controlegevolgen): string {
  if (vervalt === 0) return 'Er wacht nu geen besluit op vaststellen dat zonder toets is aangeboden.';
  return vervalt === 1
    ? 'Er wacht nu hoogstens 1 besluit op vaststellen dat zonder toets is aangeboden. Is het op die dag niet vastgesteld, dan vervalt het aanbod en moet het opnieuw worden aangeboden.'
    : `Er wachten nu hoogstens ${vervalt} besluiten op vaststellen die zonder toets zijn aangeboden. Wat op die dag niet is vastgesteld, vervalt en moet opnieuw worden aangeboden.`;
}

/** Met een voorstel zijn het er twee: wie het goedkeurde en wie het voorstelde. */
const Wie = ({ door, voorstel }: Pick<Controlestand['wijzigingen'][number], 'door' | 'voorstel'>) =>
  voorstel === null ? (
    doorWie(door)
  ) : (
    <>
      {doorWie(door)}, op voorstel van {doorWie(voorstel.door)}
    </>
  );

/** Wat er al stond toen het platform dit ging bijhouden, is het oudst. */
const wanneer = ({ tijdstip: t }: Controlestand['wijzigingen'][number]): number => (t === null ? 0 : Date.parse(t));

/** De wijzigingen van alle controles samen, de laatste eerst. */
function Wijzigingen({ controles }: { controles: readonly Controlestand[] }) {
  const wijzigingen = controles
    .flatMap(({ controle, wijzigingen: van }) => van.map((w) => ({ ...w, controle })))
    .sort((a, b) => wanneer(b) - wanneer(a));
  const perControle = Math.max(0, ...controles.filter((c) => c.meer).map((c) => c.wijzigingen.length));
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
            { kop: 'Controle', smal: 'vrij' },
            { kop: 'Wat' },
            { kop: 'Gaat in op' },
            { kop: 'Vastgelegd' },
            { kop: 'Door' },
          ]}
          rijen={wijzigingen.map((w, i) => ({
            // De lijst is een momentopname en verandert als geheel: de plek is de sleutel.
            sleutel: String(i),
            cellen: [
              CONTROLE[w.controle].titel,
              w.aan === null ? 'Geplande wijziging ingetrokken' : aanOfUit(w.aan),
              w.tijdstip === null ? 'Stond er al' : datum(w.ingangsdag),
              w.tijdstip === null ? 'Voordat het platform dit bijhield' : tijdstip(w.tijdstip),
              w.tijdstip === null ? 'Niet bekend' : <Wie key="door" {...w} />,
            ],
          }))}
        />
      )}
      {perControle > 0 && (
        <Paragraph>Per controle staan hier de laatste {perControle} wijzigingen. Oudere staan hier niet.</Paragraph>
      )}
    </Kaart>
  );
}
