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
import { type FormEvent, useCallback, useEffect, useId, useState } from 'react';
import { GeplandeWijzigingen } from './GeplandeWijzigingen';
import { Datumveld, GEEN_DAG } from './Invoervelden';
import { Schermkop } from './Schermkop';
import { BffFout } from './bff/basis';
import { haalWijken, koppelWijk, trekWijkIn, type Wijk, type Wijkoverzicht, type Wijkwens } from './bff/wijken';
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
import './verslag.css';

// Welk team de nieuwe meldingen uit een wijk krijgt (`/beheer/inrichting/wijken`; R-082, ADR-0027): per wijk het team van vandaag en wat er gepland
// staat, met een formulier onder de wijk, en onderaan wat er veranderde. Vóór het opslaan staat er wat er verandert; nooit iets over een inwoner.
// Wijzigde een collega de wijk intussen, dan weigert de API en staat hier meteen de nieuwe stand.

type Gegevens =
  { soort: 'laden' } | { soort: 'binnen'; overzicht: Wijkoverzicht } | { soort: 'geweigerd' } | { soort: 'fout' };

const GEEN_BEHEERDER = 'Alleen een beheerder kan wijken aan een team koppelen.';
const WAAROM_NIET: Partial<Record<Gegevens['soort'], string>> = {
  geweigerd: GEEN_BEHEERDER,
  fout: 'De wijken konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.',
};
const ONDERWERP: Onderwerp = { geenBeheerder: GEEN_BEHEERDER, nietGevonden: 'deze wijk of dit team', bezet: 'De wijk' };

const GEEN_TEAM = 'Geen team';
/** De keuze in het formulier: `team:<id>`, of `geen`. */
const GEEN = 'geen';
const TEAM = 'team:';

export function BeheerWijkenScherm() {
  const [gegevens, zetGegevens] = useState<Gegevens>({ soort: 'laden' });

  const haal = useCallback(async () => {
    try {
      zetGegevens({ soort: 'binnen', overzicht: await haalWijken() });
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
      <Schermkop titel="Wijken" />
      <Paragraph>
        Hier kies je per wijk welk team van de Wmo de nieuwe meldingen krijgt. Een team mag meer wijken hebben.
        Meldingen die er al zijn, blijven bij het team waar ze liggen.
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
          <Tabelstand {...gegevens.overzicht} />
          {gegevens.overzicht.wijken.length > 0 && <Wijken overzicht={gegevens.overzicht} {...handel} />}
          {gegevens.overzicht.wijzigingen.length > 0 && <Wijzigingen {...gegevens.overzicht} />}
        </>
      )}
    </>
  );
}

/** Hoe vers de tabel met wijken is (R-081), en waar een melding heen gaat die geen team bij haar wijk heeft. */
function Tabelstand({ peildatum, verouderd, zonderWijk }: Wijkoverzicht) {
  if (peildatum === null) {
    return (
      <Mededeling soort="info">
        Er is nog geen tabel met wijken. Vraag de leverancier om de tabel van het CBS in te lezen.
        {zonderWijk && ` Tot die tijd gaan alle nieuwe meldingen naar ${zonderWijk.naam}.`}
      </Mededeling>
    );
  }
  return (
    <>
      {verouderd && (
        <Mededeling soort="info">
          De tabel met wijken is ouder dan een jaar. Van nieuwe adressen is de wijk dan niet bekend. Vraag de
          leverancier om de nieuwste tabel in te lezen.
        </Mededeling>
      )}
      <Paragraph>De wijken komen uit de tabel van het CBS met peildatum {datum(peildatum)}.</Paragraph>
      {zonderWijk && (
        <Paragraph>
          Heeft een wijk geen team, of is de wijk niet te vinden, dan gaat de melding naar {zonderWijk.naam}.
        </Paragraph>
      )}
    </>
  );
}

function Wijken({ overzicht, ...handel }: { overzicht: Wijkoverzicht } & Handelprops) {
  const id = useId();
  const focusNa = useFocusNa();
  /** De wijk waarvan het formulier open staat. */
  const [open, zetOpen] = useState<string>();
  const sluit = () => zetOpen(undefined);
  return (
    <Kaart titel="Wijken">
      <Tabel
        variant="overzicht"
        bijschrift="Wijken"
        bijschriftVerborgen
        kolommen={[
          { kop: 'Wijk', smal: 'vrij' },
          { kop: 'Team' },
          { kop: 'Wijzigen', verborgen: true, smal: 'acties' },
        ]}
        rijen={overzicht.wijken.map((wijk) => {
          const { wijkcode, naam, vervallen, team, gepland } = wijk;
          const knopId = `${id}-${wijkcode}`;
          const formulierId = `${knopId}-formulier`;
          return {
            sleutel: wijkcode,
            cellen: [
              <div key="wijk" className="uitvoeringsplatform-hele-woorden">
                {naam}
                {vervallen && <div>Staat niet meer in de tabel</div>}
              </div>,
              <div key="team">
                {team?.naam ?? GEEN_TEAM}
                {gepland.map((g) => (
                  <div key={g.ingangsdag}>
                    Vanaf {datum(g.ingangsdag)}: {g.team?.naam ?? GEEN_TEAM}
                  </div>
                ))}
              </div>,
              <Button
                key="wijzigen"
                id={knopId}
                purpose="secondary"
                disabled={handel.bezig}
                aria-label={`Team van ${naam} wijzigen`}
                aria-expanded={open === wijkcode}
                aria-controls={open === wijkcode ? formulierId : undefined}
                onClick={
                  handel.bezig
                    ? undefined
                    : () => {
                        zetOpen(wijkcode);
                        focusNa(`${formulierId}-kop`);
                      }
                }
              >
                Wijzigen
              </Button>,
            ],
            onder: open === wijkcode && (
              <Wijkformulier
                id={formulierId}
                wijk={wijk}
                overzicht={overzicht}
                {...handel}
                onKlaar={sluit}
                onSluit={() => {
                  sluit();
                  focusNa(knopId);
                }}
              />
            ),
          };
        })}
      />
    </Kaart>
  );
}

function Wijkformulier({
  id,
  wijk,
  overzicht: { teams, zonderWijk },
  onKlaar,
  onSluit,
  bezig,
  fout,
  voerUit,
}: Handelprops & {
  id: string;
  wijk: Wijk;
  overzicht: Wijkoverzicht;
  /** De wijziging is vastgelegd; de bevestiging staat dan bovenaan het scherm. */
  onKlaar: () => void;
  onSluit: () => void;
}) {
  const { wijkcode, naam, vervallen, gepland, versie } = wijk;
  const focusNa = useFocusNa();
  const [invoer, zetInvoer] = useState({ team: '', ingangsdag: '' });
  /** Of er is nagekeken terwijl er nog iets leeg was. */
  const [onvolledig, zetOnvolledig] = useState(false);
  /** Wat er is nagekeken. Verandert de invoer daarna, of de stand van deze wijk, dan gaat de vraag dicht. */
  const [nagekeken, zetNagekeken] = useState<{ invoer: typeof invoer; versie: number }>();
  const vraag = nagekeken?.invoer === invoer && nagekeken.versie === versie;
  const veld = { team: `${id}-team`, ingangsdag: `${id}-ingangsdag` };
  const gekozen = teams.find((t) => `${TEAM}${t.id}` === invoer.team);
  const waarheen = gekozen ?? zonderWijk;
  const vanaf = () => `vanaf ${datum(invoer.ingangsdag)}`;
  const titel = `Team van ${naam} wijzigen`;

  const zet = (welk: keyof typeof invoer) => (waarde: string) => {
    if (!bezig) zetInvoer({ ...invoer, [welk]: waarde });
  };
  const foutVan = (welk: keyof typeof invoer, leeg: string) =>
    onvolledig && invoer[welk] === '' ? leeg : foutBijVeld(fout, veld[welk]);

  function nakijken(e: FormEvent) {
    e.preventDefault();
    if (bezig) return;
    const leeg = (['team', 'ingangsdag'] as const).find((welk) => invoer[welk] === '');
    zetOnvolledig(leeg !== undefined);
    if (leeg !== undefined) return focusNa(veld[leeg]);
    zetNagekeken({ invoer, versie });
  }

  async function legVast() {
    const wens: Wijkwens = { team: gekozen?.id ?? null, ingangsdag: invoer.ingangsdag };
    const gelukt = await voerUit(
      () => koppelWijk(wijkcode, wens, versie),
      gekozen
        ? `Vastgelegd: nieuwe meldingen uit ${naam} gaan ${vanaf()} naar ${gekozen.naam}.`
        : `Vastgelegd: ${naam} hoort ${vanaf()} bij geen team.`,
      {
        plek: id,
        vormfout: 'Controleer wat je hebt ingevuld.',
        veldBij: (reden) =>
          reden === 'dag in het verleden'
            ? veld.ingangsdag
            : ['niets veranderd', 'team zonder teamleider', 'wijk vervallen'].includes(reden)
              ? veld.team
              : undefined,
      },
    );
    zetNagekeken(undefined);
    if (gelukt) onKlaar();
  }

  return (
    <section aria-labelledby={`${id}-kop`} id={id}>
      <Heading level={3} id={`${id}-kop`} tabIndex={-1}>
        {titel}
      </Heading>
      <GeplandeWijzigingen
        {...{ gepland, bezig, fout, voerUit }}
        onderwerp={naam}
        kolommen={['Team']}
        cellen={(g) => [g.team?.naam ?? GEEN_TEAM]}
        trekIn={(ingangsdag) => trekWijkIn(wijkcode, ingangsdag, versie)}
      />
      <form aria-label={titel} onSubmit={nakijken} noValidate>
        <Veld
          id={veld.team}
          label="Team"
          uitleg={
            vervallen
              ? 'Deze wijk staat niet meer in de tabel. Ze kan daarom geen ander team meer krijgen.'
              : 'De teams van de Wmo met een teamleider.'
          }
          fout={foutVan('team', `Kies een team, of kies “${GEEN_TEAM}”.`)}
        >
          {(koppeling) => (
            <Keuzelijst
              koppeling={koppeling}
              leeg="Kies een team"
              opties={[
                ...(vervallen ? [] : teams.map((t) => ({ waarde: `${TEAM}${t.id}`, label: t.naam }))),
                { waarde: GEEN, label: GEEN_TEAM },
              ]}
              gekozen={invoer.team}
              onKies={zet('team')}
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
          <div className="uitvoeringsplatform-verslag__knoppen">
            <Button type="submit" purpose="primary" disabled={bezig}>
              Wijziging nakijken
            </Button>
            <Button type="button" purpose="secondary" disabled={bezig} onClick={bezig ? undefined : onSluit}>
              Annuleren
            </Button>
          </div>
        )}
      </form>
      {vraag && (
        <Bevestiging
          kop={gekozen ? `${naam} naar ${gekozen.naam} ${vanaf()}?` : `${naam} bij geen team ${vanaf()}?`}
          niveau={4}
          ja="Ja, wijzigen"
          bezig={bezig}
          onJa={() => void legVast()}
          onAnnuleren={() => {
            zetNagekeken(undefined);
            focusNa(veld.team);
          }}
        >
          {[
            waarheen && `Nieuwe meldingen uit deze wijk gaan vanaf die dag naar ${waarheen.naam}.`,
            'Meldingen die er al zijn, blijven bij het team waar ze liggen.',
            gekozen?.verdeling === 'geen' &&
              `${gekozen.naam} verdeelt nu niet automatisch: de teamleider wijst elke melding toe.`,
            ...watErGeplandStaat(gepland, invoer.ingangsdag),
          ]
            .filter(Boolean)
            .join(' ')}
        </Bevestiging>
      )}
    </section>
  );
}

/** Wat een wijziging op deze dag doet met wat er al gepland staat. */
function watErGeplandStaat(gepland: Wijk['gepland'], ingangsdag: string): (string | false | undefined)[] {
  const erna = gepland.find((g) => g.ingangsdag > ingangsdag);
  return [
    gepland.some((g) => g.ingangsdag === ingangsdag) && 'Wat er al voor deze dag gepland staat, vervalt.',
    erna && `Op ${datum(erna.ingangsdag)} gaat daarna in wat er al gepland staat: ${erna.team?.naam ?? 'geen team'}.`,
  ];
}

function Wijzigingen({ wijken, wijzigingen, meer }: Wijkoverzicht) {
  const namen = new Map(wijken.map((w) => [w.wijkcode, w.naam]));
  return (
    <Kaart titel="Laatste wijzigingen">
      <Tabel
        variant="overzicht"
        bijschrift="Laatste wijzigingen"
        bijschriftVerborgen
        kolommen={[
          { kop: 'Wijk', smal: 'vrij' },
          { kop: 'Wat' },
          { kop: 'Gaat in op' },
          { kop: 'Vastgelegd' },
          { kop: 'Door' },
        ]}
        rijen={wijzigingen.map((w, i) => ({
          // De lijst is een momentopname en verandert als geheel: de plek is de sleutel.
          sleutel: String(i),
          cellen: [
            // Een wijk die niet meer in de tabel staat en geen team meer heeft, staat niet in de lijst hierboven.
            <span key="wijk" className="uitvoeringsplatform-hele-woorden">
              {namen.get(w.wijkcode) ?? w.wijkcode}
            </span>,
            w.soort === 'ingetrokken'
              ? 'Geplande wijziging ingetrokken'
              : w.team === null
                ? GEEN_TEAM
                : `Naar ${w.team.naam}`,
            datum(w.ingangsdag),
            tijdstip(w.tijdstip),
            doorWie(w.door),
          ],
        }))}
      />
      {meer && <Paragraph>Dit zijn de laatste {wijzigingen.length} wijzigingen. Oudere staan hier niet.</Paragraph>}
    </Kaart>
  );
}
