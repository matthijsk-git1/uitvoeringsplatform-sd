import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
// Een mededeling, zoals een fout; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { Schermkop } from './Schermkop';
import {
  geefAkkoord,
  haalUitgezonderdeZaken,
  haalVernietigingslijst,
  type Lijstregel,
  type Oordeeluitkomst,
  type UitgezonderdeZaak,
  type Vernietigingslijst,
  zonderUit,
} from './bff/vernietigingslijst';
import { useFocusNa } from './focus-na';
import { datum } from './opmaak';
import { Uitgezonderd, type Uitzonderingswoorden } from './Uitgezonderd';
import { isVeldfout, ZaakUitzonderen } from './ZaakUitzonderen';
import './verslag.css';

// De vernietigingslijst (R-035, ADR-0041): de afgeronde zaken van jouw teams die voorbij de vroegste dag van
// vernietigen zijn en niet zijn uitgezonderd, uit één verzoek (`GET /api/vernietigingslijst`), in de volgorde van de
// API (de vroegste dag eerst). Per zaak alleen de vaste velden: het nummer, de categorie uit het selectiebesluit, de
// grondslag, de laatste wijziging, de vroegste dag, het einde van de toekenning en de stand van de controle; geen inhoud
// en geen link naar de zaak, want het doel `bewaartermijn bewaken` geeft de teamleider geen toegang tot de zaak zelf. Per zaak geef je
// akkoord, met één klik [P], of zonder je haar uit: dan vraagt een formulier onder de tabel om de reden en de
// einddatum (beide verplicht). Eronder staat wat is uitgezonderd (`GET /api/vernietigingslijst/uitgezonderd`, GC-267), met een
// andere einddatum als dat nodig is (GC-268). De werkplek vernietigt niets (R-036): dat doet beheer, alleen voor zaken met akkoord.
// Een oordeel geldt altijd op de dag van vandaag; met een peildatum in het adres (ADR-0015) is de lijst daarom
// alleen-lezen.

const KOLOMMEN = [
  { kop: 'Zaak', smal: 'vrij', heel: true },
  { kop: 'Categorie' },
  { kop: 'Grondslag' },
  { kop: 'Laatste wijziging' },
  { kop: 'Vernietigen vanaf' },
  { kop: 'Toegekend tot en met' },
  { kop: 'Controle' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

const STAND: Record<Lijstregel['stand'], string> = {
  'wacht op controle': 'Wacht op controle',
  akkoord: 'Akkoord',
};

const WOORDEN: Uitzonderingswoorden = {
  kolom: 'Zaak',
  fout: 'De uitgezonderde zaken konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.',
  leeg: 'Er is geen zaak van jouw teams uitgezonderd.',
  bijschrift: 'de zaken van jouw teams, eerst wat het eerst weer op de lijst komt',
  knop: 'Andere einddatum',
  knopBij: 'Andere einddatum kiezen voor zaak',
};

const STATUS_ID = 'vernietigingslijst-bericht';
const uitzonderknop = (zaak: string) => `uitzonderen-${zaak}`;
const einddatumknop = (zaak: string) => `andere-einddatum-${zaak}`;

type Stand = { soort: 'laden' } | { soort: 'gevonden'; lijst: Vernietigingslijst } | { soort: 'fout' };

export function VernietigingslijstScherm({ peildatum }: { peildatum: string | undefined }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState('');
  const [bezig, zetBezig] = useState<string | undefined>();
  const [uitgezonderd, zetUitgezonderd] = useState<readonly UitgezonderdeZaak[] | 'fout' | undefined>();
  // De zaak waarvoor een formulier openstaat; met `huidig` krijgt een uitgezonderde zaak een andere einddatum.
  const [open, zetOpen] = useState<{ zaak: string; zaaknummer: string; huidig?: UitgezonderdeZaak } | undefined>();
  const focusNa = useFocusNa();

  const laad = useCallback(async () => {
    try {
      zetStand({ soort: 'gevonden', lijst: await haalVernietigingslijst(peildatum) });
    } catch {
      zetStand({ soort: 'fout' });
    }
  }, [peildatum]);

  const laadUitgezonderd = useCallback(async () => {
    try {
      zetUitgezonderd((await haalUitgezonderdeZaken(peildatum)).zaken);
    } catch {
      zetUitgezonderd('fout');
    }
  }, [peildatum]);

  useEffect(() => {
    void laad();
    void laadUitgezonderd();
  }, [laad, laadUitgezonderd]);

  // NL Design System schakelt een knop uit met aria-disabled: de klik komt nog binnen. Zolang een verzoek loopt,
  // doet een klik daarom niets; anders zou het antwoord van de ene zaak in het formulier van de andere landen.
  function openFormulier(zaak: NonNullable<typeof open>) {
    if (bezig !== undefined) return;
    zetOpen(zaak);
  }

  function annuleer(knop: string) {
    zetOpen(undefined);
    focusNa(knop);
  }

  async function akkoord(regel: Lijstregel) {
    if (bezig !== undefined) return;
    zetBezig(regel.zaak);
    const uitkomst = await geefAkkoord(regel.zaak).catch(() => MISLUKT);
    zetBericht(berichtNaAkkoord(regel.zaaknummer, uitkomst));
    await laad();
    zetBezig(undefined);
  }

  async function zonderZaakUit(
    { zaak, zaaknummer, huidig }: NonNullable<typeof open>,
    reden: string,
    einddatum: string,
  ): Promise<Oordeeluitkomst> {
    zetBezig(zaak);
    const uitkomst = await zonderUit(zaak, reden, einddatum, huidig?.uitzondering).catch(() => MISLUKT);
    if (!isVeldfout(uitkomst)) {
      zetBericht(berichtNaUitzonderen(zaaknummer, einddatum, uitkomst));
      // Even bezet: het formulier blijft open met de invoer, zodat opnieuw proberen één klik is.
      if (uitkomst.status !== 503) {
        zetOpen(undefined);
        focusNa(STATUS_ID);
      }
      // Na een andere einddatum is de lijst zelf niet veranderd; elke keer ophalen geeft een auditregel per zaak.
      const lijstVeranderd = huidig === undefined || uitkomst.status !== 200;
      await Promise.all([lijstVeranderd && laad(), laadUitgezonderd()]);
    }
    zetBezig(undefined);
    return uitkomst;
  }

  /** Wat je met de zaak kunt: akkoord geven zolang dat er niet is, en uitzonderen. Met een peildatum niets. */
  function actieBij(regel: Lijstregel): ReactNode {
    if (peildatum !== undefined) return false;
    return (
      <div key="actie" className="uitvoeringsplatform-verslag__knoppen">
        {regel.stand === 'wacht op controle' && (
          <Button
            purpose="secondary"
            aria-label={`Akkoord op het vernietigen van zaak ${regel.zaaknummer}`}
            disabled={bezig !== undefined}
            onClick={() => void akkoord(regel)}
          >
            Akkoord
          </Button>
        )}
        <Button
          id={uitzonderknop(regel.zaak)}
          purpose="secondary"
          aria-label={`Uitzonderen: zaak ${regel.zaaknummer} nog niet vernietigen`}
          disabled={bezig !== undefined}
          onClick={() => openFormulier({ zaak: regel.zaak, zaaknummer: regel.zaaknummer })}
        >
          Uitzonderen
        </Button>
      </div>
    );
  }

  return (
    <>
      <Schermkop titel="Vernietigingslijst" />
      <Paragraph>
        Dit zijn de afgeronde zaken van jouw teams waarvan de bewaartermijn en de toekenning voorbij zijn. Geef akkoord
        als een zaak vernietigd mag worden, of zonder haar uit als ze langer bewaard moet blijven. Hier wordt niets
        vernietigd: dat doet beheer, en alleen voor zaken met akkoord.
      </Paragraph>
      {peildatum !== undefined && (
        <Paragraph>
          Je ziet de lijst van {datum(peildatum)}. Een akkoord of een uitzondering geef je op de lijst van vandaag.
        </Paragraph>
      )}
      <div id={STATUS_ID} tabIndex={-1} role="status">
        {bericht && <Mededeling soort="info">{bericht}</Mededeling>}
      </div>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De vernietigingslijst kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && stand.lijst.zaken.length === 0 && (
        <Paragraph>Er staan geen zaken van jouw teams op de vernietigingslijst.</Paragraph>
      )}
      {stand.soort === 'gevonden' && stand.lijst.zaken.length > 0 && (
        <Tabel
          variant="overzicht"
          bijschrift="Vernietigingslijst: de zaken van jouw teams voorbij de bewaartermijn, de vroegste eerst"
          kolommen={KOLOMMEN}
          rijen={stand.lijst.zaken.map((z) => ({
            sleutel: z.zaak,
            cellen: [
              z.zaaknummer,
              `${z.categorie.nummer} ${z.categorie.omschrijving}`,
              z.grondslag,
              datum(z.laatsteWijziging),
              datum(z.vroegsteDagVanVernietigen),
              z.toegekendTot === null ? 'Niet bekend' : datum(z.toegekendTot),
              STAND[z.stand],
              actieBij(z),
            ],
          }))}
        />
      )}
      {open !== undefined && open.huidig === undefined && (
        <ZaakUitzonderen
          key={open.zaak}
          zaaknummer={open.zaaknummer}
          bezig={bezig !== undefined}
          onVerstuur={(reden, einddatum) => zonderZaakUit(open, reden, einddatum)}
          onAnnuleren={() => annuleer(uitzonderknop(open.zaak))}
        />
      )}
      <Uitgezonderd
        stand={uitgezonderd === 'fout' ? 'fout' : uitgezonderd?.map(alsRegel)}
        woorden={WOORDEN}
        open={open?.huidig && open.zaak}
        geblokkeerd={bezig !== undefined}
        knopId={einddatumknop}
        onOpen={
          peildatum === undefined
            ? (zaak) => {
                const huidig = uitgezonderd === 'fout' ? undefined : uitgezonderd?.find((z) => z.zaak === zaak);
                if (huidig) openFormulier({ zaak, zaaknummer: huidig.zaaknummer, huidig });
              }
            : undefined
        }
        formulier={(zaak) =>
          open?.huidig && (
            <ZaakUitzonderen
              key={open.huidig.uitzondering}
              zaaknummer={open.zaaknummer}
              huidig={open.huidig}
              bezig={bezig !== undefined}
              onVerstuur={(reden, einddatum) => zonderZaakUit(open, reden, einddatum)}
              onAnnuleren={() => annuleer(einddatumknop(zaak))}
            />
          )
        }
      />
    </>
  );
}

const MISLUKT: Oordeeluitkomst = { status: 0, reden: null, opnieuwNa: null };

const alsRegel = ({ zaak, laatsteWijziging, ...rest }: UitgezonderdeZaak) => ({
  ...rest,
  id: zaak,
  bijzonderheid: `Laatste wijziging ${datum(laatsteWijziging)}`,
});

/** Een weigering die voor akkoord en uitzonderen hetzelfde is, of undefined. */
function weigering(zaak: string, u: Oordeeluitkomst): string | undefined {
  if (u.status === 409 && u.reden === 'niet op de lijst') {
    return `Zaak ${zaak} staat niet meer op de vernietigingslijst. Er is niets vastgelegd.`;
  }
  if (u.status === 404) return `Zaak ${zaak} is niet (meer) van een van jouw teams. Er is niets vastgelegd.`;
  if (u.status === 503) {
    return u.opnieuwNa === null
      ? `Zaak ${zaak} is even bezet. Probeer het zo opnieuw.`
      : `Zaak ${zaak} is even bezet. Probeer het over ${u.opnieuwNa} seconden opnieuw.`;
  }
  return undefined;
}

/** De zin in de statusregio na een akkoord; de lijst komt daarna opnieuw uit de API. */
function berichtNaAkkoord(zaak: string, u: Oordeeluitkomst): string {
  if (u.status === 200)
    return `Akkoord op het vernietigen van zaak ${zaak} is vastgelegd. Beheer kan de zaak vernietigen.`;
  if (u.status === 409 && u.reden === 'al akkoord') return `Zaak ${zaak} had al akkoord.`;
  return weigering(zaak, u) ?? `Akkoord geven op zaak ${zaak} is niet gelukt. Probeer het opnieuw.`;
}

/** De zin in de statusregio na uitzonderen. */
function berichtNaUitzonderen(zaak: string, einddatum: string, u: Oordeeluitkomst): string {
  if (u.status === 200) return `Zaak ${zaak} is uitgezonderd van vernietigen tot en met ${datum(einddatum)}.`;
  if (u.status === 409 && u.reden === 'uitzondering geldt niet meer') {
    return `De uitzondering van zaak ${zaak} is intussen gewijzigd of voorbij. Er is niets vastgelegd.`;
  }
  return weigering(zaak, u) ?? `Uitzonderen van zaak ${zaak} is niet gelukt. Probeer het opnieuw.`;
}
