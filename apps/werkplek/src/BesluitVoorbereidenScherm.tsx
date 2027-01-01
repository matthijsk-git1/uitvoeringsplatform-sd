import { type WmozaakInDeKop, WmoZaakkop } from './Zaakkop';
import { Datumcontrole } from './Datumcontrole';
import { useFocusNa } from './focus-na';
import {
  AANVULLING,
  AANVULLING_ONTVANGEN,
  Aanvulregels,
  NIET_BEHANDELEN_KAN_NIET,
  NietBehandelenUitleg,
  puntBijDeAanvulling,
  VerstuurUiterlijk,
} from './Aanvulkaart';
import {
  isAangeboden,
  magOmAanvullingVragen,
  WMO_AANVULLING,
  WmoAanvulkaart,
  WmoAanvullingVragen,
} from './WmoAanvulling';
import { ConceptVergelijken, sessieVerlopen, toegangVerloren } from './ConceptVergelijken';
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
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import { BffFout } from './bff/basis';
import {
  type Afwijzingsgrond,
  type Beschikking,
  type BeschikkingMetAanvraag,
  type Besluituitkomst,
  biedAan,
  type Concept,
  type Conceptinvoer,
  EENHEDEN,
  FREQUENTIES,
  haalBeschikking,
  registreerAanvraag,
  slaConceptOp,
  type Toewijzing,
  type Uitkomst,
  UITKOMSTEN,
  type Voorziening,
  type Weg,
  WEGEN,
} from './bff/besluit';
import { EerstNodig, type Punt } from './EerstNodig';
import { Opslagbalk, Schrijfindeling, Veldenrij } from './Schrijfscherm';
import { AanvraagIntrekken, Intrekkingsbrief } from './AanvraagIntrekken';
import {
  AFWIJZINGVELD_ID,
  type Afwijzingveld,
  type Afwijzingformulier,
  Afwijzingsregels,
  Afwijzingvelden,
  WMO_AFWIJZING,
} from './Afwijzingvelden';
import { REACTIE, Reactieverzoeken } from './Reactiekaart';
import { uitstelInWoorden } from './Uitstelformulier';
import { WMO_REACTIE, WmoReactiekaart, WmoUitstelformulier } from './WmoReactie';
import { intrekwegInWoorden } from './Intrekformulier';
import { Aanbodregels, Beschikkingdelen, DEELNAMEN } from './Beschikkingdelen';
import { BesluitVersturen } from './BesluitVersturen';
import { datum, datumOfOnbekend, pogingZonderUitkomst, tijdstip, uitersteBeslisdatum } from './opmaak';
import { Uitkomstplek } from './Uitkomstplek';
import './verslag.css';
import { TOEWIJZINGFOUTEN } from './toewijzingfouten';
import { telt } from './gebruik';

// Besluit voorbereiden (W6; R-025 en R-028, ADR-0037): de consulent van de melding registreert een aanvraag die niet
// via het portaal kwam, vult de conceptbeschikking in en biedt haar aan. Eén verzoek bij het openen
// (`GET /api/meldingen/:id/beschikking`), dus één auditregel; de zaak vraagt dit niet op. Het scherm rekent niets uit:
// de stand, de uiterste beslisdatum, de vaste delen van het sjabloon en wat ontbreekt komen uit de API.
// De consulent kiest of de gemeente toekent, afwijst of de aanvraag niet behandelt (R-088 en R-090, ADR-0055); het scherm kiest niets vooraf. Toekennen kan alleen in natura, en alleen
// de aangevraagde voorziening (besluit 7; ADR-0037, optie 1A).

type Stand =
  | { soort: 'gesloten' }
  | { soort: 'laden' }
  | { soort: 'gevonden'; beschikking: Beschikking }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

/** Bovenaan: wat er gebeurde als daarna een ander scherm staat, zoals na registreren, intrekken of versturen. */
const UITKOMST = 'besluit-uitkomst';
/** Bij de knoppen onder het concept: daar blijft de consulent werken. */
const CONCEPTUITKOMST = 'concept-uitkomst';

const WEGNAMEN: Record<Weg, string> = { post: 'Per post', 'e-mail': 'Per e-mail', balie: 'Aan de balie' };

const bezet = (opnieuwNa: number | null): string =>
  opnieuwNa === null
    ? 'De melding is even bezet. Probeer het zo opnieuw.'
    : `De melding is even bezet. Probeer het over ${opnieuwNa} seconden opnieuw.`;

/** Een weigering van registreren in een zin; het scherm leest de vaste reden, nooit de zin van de API. */
function registreerfout(u: Exclude<Uitkomst<unknown>, { gelukt: unknown }>): string {
  if (u.status === 409)
    return u.reden === 'doorgestuurd'
      ? 'De zaak is doorgestuurd. De aanvraag is niet geregistreerd; de inwoner kan een nieuwe melding doen.'
      : 'Er is al een aanvraag bij deze melding.';
  if (u.status === 404) return 'Deze melding is niet gevonden of niet (meer) aan jou toegewezen.';
  if (u.status === 503) return `${bezet(u.opnieuwNa)} De aanvraag is niet geregistreerd.`;
  if (u.status === 422) {
    switch (u.reden) {
      case 'dag van ontvangst in de toekomst':
        return 'De dag van ontvangst ligt in de toekomst. Kies vandaag of een eerdere dag.';
      case 'aanvragen nog niet mogelijk':
        return (
          'Een aanvraag kan nog niet: het onderzoek is niet uitgevoerd en de zes weken na de melding zijn niet ' +
          'voorbij (Wmo 2015, art. 2.3.2 lid 9).'
        );
      case 'onbekende voorziening':
        return 'Deze voorziening staat niet (meer) in de lijst van de gemeente. Vernieuw de pagina en kies opnieuw.';
      case 'geen cliënt bij de melding':
        return 'Bij deze melding staat geen cliënt. De aanvraag is niet geregistreerd.';
      default:
        return 'De aanvraag is niet geregistreerd: de invoer klopt niet. Controleer de voorziening, de weg en de dag.';
    }
  }
  return 'De aanvraag is niet geregistreerd. Probeer het opnieuw.';
}

const CONCEPTFOUTEN: Record<string, string> = {
  'niet behandelen past niet': NIET_BEHANDELEN_KAN_NIET,
  'motivering te lang': 'De motivering is te lang: hoogstens 10.000 tekens.',
  'ingangsdatum is geen datum': 'De ingangsdatum is geen datum.',
  'einddatum is geen datum': 'De einddatum is geen datum.',
  'ingangsdatum voor 2015':
    'De ingangsdatum ligt vóór 2015, en toen gold de Wmo 2015 nog niet. Controleer het jaartal.',
  'einddatum voor 2015': 'De einddatum ligt vóór 2015, en toen gold de Wmo 2015 nog niet. Controleer het jaartal.',
  'einddatum voor de ingangsdatum': 'De einddatum ligt vóór de ingangsdatum.',
  'volume is geen positief geheel getal': 'Het volume is geen heel getal boven nul.',
  'eenheid staat niet in de lijst': 'Kies een eenheid uit de lijst.',
  'frequentie staat niet in de lijst': 'Kies een frequentie uit de lijst.',
  'product beëindigd': 'De ingangsdatum ligt na de laatste dag van het product. Kies een eerdere ingangsdatum.',
  'product nog niet ingegaan':
    'De ingangsdatum ligt vóór de eerste dag waarop dit product kan ingaan. Kies een latere ingangsdatum.',
  'grond kan niet bij opvang of beschermd wonen':
    'Opvang en beschermd wonen zijn er voor elke ingezetene van Nederland. Kies een andere grond dan de andere gemeente.',
  'wat er gevraagd is te lang': 'De tekst is te lang: hoogstens 2.000 tekens.',
  'te veel dagen': 'Vul hoogstens 20 dagen in.',
  'dag van vragen is geen datum': 'Een van de dagen is geen datum.',
  'dag van vragen voor de melding': 'Een van de dagen ligt vóór de melding. Controleer de dagen.',
  'dag van vragen in de toekomst': 'Een van de dagen ligt in de toekomst. Controleer de dagen.',
};

type Foutveld = 'uitkomst' | 'ingangsdatum' | 'einddatum' | Afwijzingveld;

/** Bij welk veld een fout hoort: daar staat de uitleg ook, en daar gaat de focus heen. */
const FOUTVELDEN: Readonly<Record<string, Foutveld>> = {
  'onbekende uitkomst': 'uitkomst',
  'niet behandelen past niet': 'uitkomst',
  'grond staat niet in de lijst': 'gronden',
  'grond dubbel': 'gronden',
  'grond kan niet bij opvang of beschermd wonen': 'gronden',
  'wat er gevraagd is te lang': 'gevraagd',
  'te veel dagen': 'vraagdag',
  'dag van vragen is geen datum': 'vraagdag',
  'dag van vragen voor de melding': 'vraagdag',
  'dag van vragen in de toekomst': 'vraagdag',
  'ingangsdatum is geen datum': 'ingangsdatum',
  'ingangsdatum voor 2015': 'ingangsdatum',
  'product beëindigd': 'ingangsdatum',
  'product nog niet ingegaan': 'ingangsdatum',
  'einddatum is geen datum': 'einddatum',
  'einddatum voor 2015': 'einddatum',
  'einddatum voor de ingangsdatum': 'einddatum',
};

/** Hoe je weer inlogt, staat boven het scherm (`Sessiemelding` in App.tsx). */
const sessieVerlopenBij = (handeling: 'opgeslagen' | 'aangeboden'): string =>
  `Je sessie is verlopen. Het concept is niet ${handeling}. Wat je invulde, staat nog op dit scherm.`;

function conceptfout(
  u: Exclude<Uitkomst<unknown>, { gelukt: unknown }>,
  handeling: 'opgeslagen' | 'aangeboden',
): string {
  const niet = `Het concept is niet ${handeling}.`;
  if (u.status === 401) return sessieVerlopenBij(handeling);
  if (u.status === 404) return `Deze melding is niet gevonden of niet (meer) aan jou toegewezen. ${niet}`;
  if (u.status === 503) return `${bezet(u.opnieuwNa)} ${niet}`;
  if (u.status === 409) {
    if (u.reden === 'al bekendgemaakt') return `De beschikking is al vastgesteld en bekendgemaakt. ${niet}`;
    if (u.reden === 'al vastgesteld') return `De beschikking is al vastgesteld. ${niet} Vernieuw de pagina.`;
    if (u.reden === 'ingetrokken') return `De aanvraag is ingetrokken. ${niet} Vernieuw de pagina.`;
    if (u.reden === 'doorgestuurd') return `De aanvraag is doorgestuurd. ${niet} Vernieuw de pagina.`;
    if (u.reden === 'zaak gesloten') return `De zaak is gesloten. ${niet} Vernieuw de pagina.`;
    if (u.reden === 'al aangeboden') return 'Deze versie is al aangeboden.';
    if (u.reden === 'concept veranderd')
      return 'Het concept is intussen veranderd. Vernieuw de pagina om de laatste versie te zien; daarna kun je aanbieden.';
    if (u.reden === 'verslag veranderd')
      return `Er is een nieuwe versie van het verslag. ${niet} Vernieuw de pagina, lees het verslag en controleer het concept; daarna kun je aanbieden.`;
    if (u.reden === 'aanbod veranderd')
      return `De gemeente wijzigde intussen de aanbieder of het product van deze voorziening. ${niet} Vernieuw de pagina om te zien wie de hulp nu levert; daarna kun je aanbieden.`;
    return niet;
  }
  if (u.status === 422) {
    if (u.reden === 'onvolledig') {
      const delen = u.ontbreekt.map((d) => DEELNAMEN[d]).join(', ');
      return `Aanbieden kan nog niet. Nog niet ingevuld: ${delen}.`;
    }
    if (u.reden === 'reactie nog niet gevraagd')
      return 'Aanbieden kan nog niet: de afwijzing steunt op gegevens die afwijken van wat de inwoner zelf gaf. Vraag de inwoner eerst om een reactie.';
    if (u.reden === 'reactie afwachten')
      return 'Aanbieden kan nog niet: de inwoner kan nog reageren. Leg de reactie vast, of wacht tot de laatste dag voorbij is.';
    if (u.reden === 'geen concept') return 'Er is nog geen concept opgeslagen. Sla het concept eerst op.';
    return `${CONCEPTFOUTEN[u.reden] ?? TOEWIJZINGFOUTEN[u.reden] ?? 'De invoer klopt niet.'} ${niet}`;
  }
  return `${niet} Probeer het opnieuw.`;
}

export function BesluitVoorbereidenScherm({ id, peildatum }: { id: string; peildatum: string | undefined }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  /** De kop van de zaak zoals ze bij het laatste ophalen was; opslaan en aanbieden veranderen hem niet. */
  const [zaak, zetZaak] = useState<WmozaakInDeKop>();
  const [bericht, zetBericht] = useState('');
  const focusNa = useFocusNa();

  function meld(tekst: string): void {
    zetBericht(tekst);
    focusNa(UITKOMST);
  }

  const laad = useCallback(async () => {
    try {
      const gevonden = await haalBeschikking(id, peildatum);
      zetZaak(gevonden);
      zetStand(gevonden ? { soort: 'gevonden', beschikking: gevonden } : { soort: 'niet gevonden' });
    } catch (fout) {
      zetStand(fout instanceof BffFout && fout.status === 404 ? { soort: 'niet gevonden' } : { soort: 'fout' });
    }
  }, [id, peildatum]);

  useEffect(() => {
    void laad();
  }, [laad]);

  return (
    <>
      <WmoZaakkop
        id={id}
        peildatum={peildatum}
        deel="Besluit"
        geenToegang={stand.soort === 'niet gevonden' || stand.soort === 'gesloten'}
        zaak={stand.soort === 'gevonden' ? zaak : undefined}
      />
      <Uitkomstplek id={UITKOMST} bericht={bericht}>
        {stand.soort === 'gesloten' && (
          <Mededeling soort="fout" rol="alert">
            Je hebt geen toegang meer tot deze melding. Het concept is niet opgeslagen.
          </Mededeling>
        )}
      </Uitkomstplek>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze melding is niet gevonden of niet aan jou toegewezen.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De aanvraag en het besluit konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && stand.beschikking.aanvraag === null && (
        <AanvraagRegistreren
          melding={id}
          voorzieningen={stand.beschikking.voorzieningen}
          status={zaak?.zaakkop.status}
          onGeregistreerd={async (tekst) => {
            await laad();
            meld(tekst);
          }}
        />
      )}
      {stand.soort === 'gevonden' && stand.beschikking.aanvraag !== null && (
        <Voorbereiden
          melding={id}
          beschikking={stand.beschikking}
          onSluiten={() => {
            zetStand({ soort: 'gesloten' });
            meld('');
          }}
          onVeranderd={(beschikking) => {
            zetBericht('');
            zetStand({ soort: 'gevonden', beschikking });
          }}
          onAfgerond={async (tekst) => {
            await laad();
            meld(tekst);
          }}
        />
      )}
    </>
  );
}

function AanvraagRegistreren({
  melding,
  voorzieningen,
  status,
  onGeregistreerd,
}: {
  melding: string;
  voorzieningen: readonly Voorziening[];
  status: WmozaakInDeKop['zaakkop']['status'] | undefined;
  onGeregistreerd: (tekst: string) => Promise<void>;
}) {
  const [voorziening, zetVoorziening] = useState<string | undefined>();
  const [weg, zetWeg] = useState<Weg | undefined>();
  const [dag, zetDag] = useState('');
  const [fouten, zetFouten] = useState<{ voorziening?: string; weg?: string; dag?: string }>({});
  const [fout, zetFout] = useState<string | null>(null);
  const [bezig, zetBezig] = useState(false);

  async function registreer(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (bezig) return;
    const nieuw: typeof fouten = {};
    if (voorziening === undefined) nieuw.voorziening = 'Kies de voorziening.';
    if (weg === undefined) nieuw.weg = 'Kies hoe de aanvraag binnenkwam.';
    if (dag === '') nieuw.dag = 'Vul de dag van ontvangst in.';
    zetFouten(nieuw);
    if (voorziening === undefined || weg === undefined || dag === '') return;

    zetBezig(true);
    zetFout(null);
    const uitkomst = await registreerAanvraag(melding, { voorziening, weg, dagVanOntvangst: dag });
    if ('gelukt' in uitkomst) {
      await onGeregistreerd('De aanvraag is geregistreerd. De inwoner krijgt de ontvangstbevestiging als bericht.');
    } else if (uitkomst.status === 409) {
      // Er is intussen een aanvraag: toon haar.
      await onGeregistreerd(registreerfout(uitkomst));
    } else {
      zetFout(registreerfout(uitkomst));
    }
    zetBezig(false);
  }

  // Zonder aanvraag is een zaak alleen afgerond als de consulent haar doorstuurde (R-091).
  if (status === 'afgerond') {
    return (
      <Paragraph>
        Deze zaak is doorgestuurd. Een aanvraag kan hier niet meer. Wil de inwoner toch ondersteuning van de gemeente,
        dan is een nieuwe melding nodig.
      </Paragraph>
    );
  }
  return (
    <>
      {status === 'gesloten' && (
        <Mededeling soort="info">
          Deze zaak is gesloten. Registreer je een aanvraag, dan gaat ze vanzelf weer open.
        </Mededeling>
      )}
      <Paragraph>
        Er is nog geen aanvraag bij deze melding. De inwoner kan de aanvraag zelf doen in Mijn Wmo. Kwam ze per post,
        per e-mail of aan de balie binnen, registreer haar dan hier (R-025).
      </Paragraph>
      <Kaart titel="Aanvraag registreren">
        {voorzieningen.length === 0 ? (
          <Paragraph>
            De gemeente heeft nog geen voorzieningen ingesteld. Een aanvraag registreren kan nu niet.
          </Paragraph>
        ) : (
          <form {...telt('aanvraag registreren')} noValidate onSubmit={(e) => void registreer(e)}>
            <Keuzegroep
              id="aanvraag-voorziening"
              legenda="Voorziening"
              uitleg="Wat vraagt de inwoner aan? Eén voorziening per aanvraag."
              fout={fouten.voorziening}
              opties={voorzieningen.map((v) => ({ waarde: v.id, label: v.naam }))}
              gekozen={voorziening}
              onKies={zetVoorziening}
            />
            <Keuzegroep
              id="aanvraag-weg"
              legenda="Hoe kwam de aanvraag binnen?"
              fout={fouten.weg}
              opties={WEGEN.map((w) => ({ waarde: w, label: WEGNAMEN[w] }))}
              gekozen={weg}
              onKies={zetWeg}
            />
            <Veld
              id="aanvraag-dag"
              label="Dag van ontvangst"
              uitleg="De dag waarop de gemeente de aanvraag ontving. Dit is de aanvraagdatum: de beslistermijn van twee weken begint hier (Wmo 2015, art. 2.3.5 lid 2)."
              fout={fouten.dag}
            >
              {(koppeling) => (
                <input
                  type="date"
                  className="uitvoeringsplatform-veld__kort"
                  value={dag}
                  {...koppeling}
                  onChange={(e) => zetDag(e.target.value)}
                />
              )}
            </Veld>
            {fout && (
              <Mededeling soort="fout" rol="alert">
                {fout}
              </Mededeling>
            )}
            <Paragraph>
              <Button type="submit" purpose="primary" disabled={bezig}>
                Aanvraag registreren
              </Button>
            </Paragraph>
          </form>
        )}
      </Kaart>
    </>
  );
}

interface Formulier extends Afwijzingformulier {
  /** Leeg zolang de consulent niet koos (R-088). */
  uitkomst: Besluituitkomst | '';
  motivering: string;
  ingangsdatum: string;
  einddatum: string;
  volume: string;
  eenheid: string;
  frequentie: string;
  /** Leeg: de toewijzing gaat als bericht naar de aanbieder. Gevuld: niet via het berichtenverkeer (R-031, OP003). */
  redenNietVia: string;
}

const JA_NEE = { true: 'ja', false: 'nee', null: '' } as const;

const formulierVan = (concept: Concept | null): Formulier => ({
  uitkomst: concept?.uitkomst ?? '',
  gronden: concept?.afwijzing?.gronden ?? [],
  gevraagd: concept?.afwijzing?.gevraagd ?? '',
  gevraagdOp: concept?.afwijzing?.gevraagdOp ?? [],
  steuntOpAfwijkendeGegevens: JA_NEE[`${concept?.afwijzing?.steuntOpAfwijkendeGegevens ?? null}`],
  motivering: concept?.motivering ?? '',
  ingangsdatum: concept?.ingangsdatum ?? '',
  einddatum: concept?.einddatum ?? '',
  volume: concept?.omvang.volume === null || concept === null ? '' : String(concept.omvang.volume),
  eenheid: concept?.omvang.eenheid ?? '',
  frequentie: concept?.omvang.frequentie ?? '',
  redenNietVia: concept?.redenNietViaBerichtenverkeer ?? '',
});

const leeg = (tekst: string): string | null => (tekst.trim() === '' ? null : tekst.trim());

/** Wat bij de andere uitkomst hoort, gaat niet mee: de API weigert het (R-088). */
function invoerVan(f: Formulier, uitkomst: Besluituitkomst): Conceptinvoer | 'geen volume' {
  if (uitkomst === 'afwijzing') {
    const nietMee = f.gronden.includes('werkt niet mee');
    return {
      uitkomst,
      motivering: leeg(f.motivering),
      afwijzing: {
        gronden: [...f.gronden],
        ...(nietMee ? { gevraagd: leeg(f.gevraagd), gevraagdOp: f.gevraagdOp.filter((dag) => dag !== '') } : {}),
        steuntOpAfwijkendeGegevens: f.steuntOpAfwijkendeGegevens === '' ? null : f.steuntOpAfwijkendeGegevens === 'ja',
      },
    };
  }
  if (uitkomst === 'niet behandelen') return { uitkomst, motivering: leeg(f.motivering) };
  // "Niet via het berichtenverkeer" (R-031, B-002 OP003): een ingevulde reden zet het aan, een lege reden zet het uit.
  const reden = leeg(f.redenNietVia);
  const volume = f.volume.trim() === '' ? null : Number(f.volume.trim());
  if (volume !== null && !Number.isFinite(volume)) return 'geen volume';
  return {
    uitkomst,
    motivering: leeg(f.motivering),
    ingangsdatum: leeg(f.ingangsdatum),
    einddatum: leeg(f.einddatum),
    omvang: { volume, eenheid: leeg(f.eenheid), frequentie: leeg(f.frequentie) },
    ...(reden === null ? {} : { nietViaBerichtenverkeer: true, redenNietViaBerichtenverkeer: reden }),
  };
}

const grondenInWoorden = (gronden: readonly Afwijzingsgrond[]): string =>
  gronden.map((g) => WMO_AFWIJZING.naam[g]).join('\n');
const dagenInWoorden = (dagen: readonly string[]): string =>
  dagen
    .filter((dag) => dag !== '')
    .map(datum)
    .join('\n');

const UITKOMSTNAAM: Record<Besluituitkomst, string> = {
  toekenning: 'Toekennen',
  afwijzing: 'Afwijzen',
  'niet behandelen': 'Niet behandelen',
};

/** Elk veld als tekst, om te vergelijken en om verschillen te tonen. */
const alsTekst = (f: Formulier): Record<keyof Formulier, string> => ({
  uitkomst: f.uitkomst === '' ? '' : UITKOMSTNAAM[f.uitkomst],
  motivering: f.motivering.trim(),
  ingangsdatum: f.ingangsdatum,
  einddatum: f.einddatum,
  volume: f.volume.trim(),
  eenheid: f.eenheid,
  frequentie: f.frequentie,
  redenNietVia: f.redenNietVia.trim(),
  gronden: grondenInWoorden(f.gronden),
  gevraagd: f.gevraagd.trim(),
  gevraagdOp: dagenInWoorden(f.gevraagdOp),
  steuntOpAfwijkendeGegevens: f.steuntOpAfwijkendeGegevens,
});

function zelfde(a: Formulier, b: Formulier): boolean {
  const [links, rechts] = [alsTekst(a), alsTekst(b)];
  return (Object.keys(links) as (keyof Formulier)[]).every((k) => links[k] === rechts[k]);
}

function standInWoorden(b: BeschikkingMetAanvraag): string {
  const versie = b.concept ? `versie ${b.concept.versie}, opgeslagen op ${tijdstip(b.concept.opgeslagenOp)}` : '';
  switch (b.stand) {
    case 'ingetrokken':
      return `De aanvraag is ingetrokken${b.intrekking ? ` op ${datum(b.intrekking.ingetrokkenOp)}, ${intrekwegInWoorden(b.intrekking.weg)}` : ''}. Er komt geen besluit. ${b.kanaal === 'portaal' ? 'De inwoner kreeg de bevestiging als bericht in Mijn Wmo.' : 'De inwoner krijgt de bevestiging per post.'}`;
    case 'doorgestuurd':
      return 'De aanvraag is doorgestuurd. Er komt geen besluit.';
    case 'gesloten':
      return 'De zaak is gesloten. Er komt geen besluit, tenzij je de zaak weer opent.';
    case null:
      return 'Er is nog geen concept opgeslagen.';
    case 'concept':
      return `Concept (${versie}). Nog niet aangeboden.`;
    case 'wacht op toets':
      return `Aangeboden (${versie}). De conceptbeschikking wacht op de toets.`;
    case 'teruggestuurd':
      return `Teruggestuurd na de toets${b.teruggestuurd ? `, op ${tijdstip(b.teruggestuurd.op)}` : ''}.`;
    case 'wacht op vaststellen':
      return b.toets === 'altijd'
        ? `Goedgekeurd bij de toets (${versie}). De conceptbeschikking wacht op vaststellen.`
        : `Aangeboden (${versie}). De conceptbeschikking wacht op vaststellen; deze gemeente toetst niet vooraf.`;
    case 'aanbieding vervallen':
      return `Aanbieding vervallen (${versie}).`;
    case 'vastgesteld, nog te versturen':
      return `De beschikking is vastgesteld op ${datumOfOnbekend(b.vastgesteld?.dagtekening ?? null)}, en moet nog per post naar de inwoner. Tot die dag is ze niet bekendgemaakt, en loopt de beslistermijn door.`;
    case 'bekendgemaakt':
      if (b.kanaal !== 'post' || b.vastgesteld === null)
        return 'De beschikking is vastgesteld en bekendgemaakt aan de inwoner.';
      return `De beschikking is vastgesteld op ${datum(b.vastgesteld.dagtekening)} en per post verstuurd op ${datumOfOnbekend(b.vastgesteld.bekendgemaaktOp)}. Bezwaar kan tot en met ${datumOfOnbekend(b.vastgesteld.bezwaarTot)}.`;
  }
}

const MOTIVERING_VELD = 'concept-motivering';
const INGANGSDATUM_VELD = 'concept-ingangsdatum';
const VELD_ID: Record<Foutveld, string> = {
  uitkomst: 'concept-besluit-keuze',
  ingangsdatum: INGANGSDATUM_VELD,
  einddatum: 'concept-einddatum',
  ...AFWIJZINGVELD_ID,
};

/** Wat er eerst moet gebeuren voordat het besluit verder kan (R-028, R-029), met de weg erheen. */
function watEerstMoet(b: BeschikkingMetAanvraag, ga: (veld: string) => void): Punt[] {
  const houdtTegen = { soort: 'houdt tegen', houdt: 'het besluit' } as const;
  const naar = (veld: string, tekst: string) => (
    <Button purpose="secondary" onClick={() => ga(veld)}>
      {tekst}
    </Button>
  );
  const punten: Punt[] = [];
  if (b.stand === 'teruggestuurd' && b.teruggestuurd) {
    punten.push({
      sleutel: 'teruggestuurd',
      ...houdtTegen,
      naam: 'teruggestuurd na de toets',
      tekst: (
        <>
          <span className="uitvoeringsplatform-vrije-tekst">{b.teruggestuurd.reden}</span> Pas het concept aan, sla het
          op en bied het opnieuw aan.
        </>
      ),
      actie: naar(MOTIVERING_VELD, 'Naar de motivering'),
    });
  }
  if (b.stand === 'aanbieding vervallen') {
    const product = b.vervallenDoor === 'product beëindigd';
    punten.push({
      sleutel: 'vervallen',
      ...houdtTegen,
      naam: 'aanbieding vervallen',
      tekst: product
        ? `De gemeente legde na het aanbieden een laatste dag vast voor dit product: ${datumOfOnbekend(b.laatsteDag)}. De ingangsdatum ligt daarna. Pas de ingangsdatum aan, sla het concept op en bied het opnieuw aan. Kan dat niet, neem dan contact op met beheer.`
        : b.vervallenDoor === 'aanbod veranderd'
          ? `Na het aanbieden wijzigde de gemeente de aanbieder of het product van deze voorziening. ${b.aanbod ? `De hulp komt nu van ${b.aanbod.naam}. ` : ''}Controleer het concept en bied het opnieuw aan.`
          : b.vervallenDoor === 'inrichting veranderd'
            ? 'Na het aanbieden wijzigde de gemeente de toets of wie het besluit ondertekent. Controleer het concept en bied het opnieuw aan.'
            : b.vervallenDoor === 'aanvulling ontvangen'
              ? AANVULLING_ONTVANGEN
              : b.vervallenDoor === 'niet behandelen kan niet meer'
                ? `${NIET_BEHANDELEN_KAN_NIET} Kies een ander besluit, sla het concept op en bied het opnieuw aan.`
                : 'Na het aanbieden is een nieuwe versie van het verslag verstrekt. Lees het verslag, controleer het concept en bied het opnieuw aan.',
      ...(product ? { actie: naar(INGANGSDATUM_VELD, 'Naar de ingangsdatum') } : {}),
      ...(b.vervallenDoor === 'niet behandelen kan niet meer'
        ? { actie: naar(VELD_ID.uitkomst, 'Naar de keuze') }
        : {}),
    });
  }
  if (b.eerstReageren !== null) {
    const laatste = b.reactieverzoeken.at(-1);
    punten.push({
      sleutel: 'eerst reageren',
      ...houdtTegen,
      naam: b.eerstReageren === 'reactie afwachten' ? 'de inwoner kan nog reageren' : 'de inwoner mag eerst reageren',
      tekst:
        b.eerstReageren === 'reactie afwachten'
          ? `De inwoner kan reageren tot en met ${datumOfOnbekend(laatste?.uiterlijk ?? null)}. Leg de reactie vast als ze er is. Aanbieden kan daarna, of vanaf de dag erna. De beslistermijn loopt door.`
          : 'De afwijzing steunt op gegevens die afwijken van wat de inwoner zelf gaf. Vraag de inwoner eerst om een reactie (Awb, art. 4:7).',
      actie: naar(REACTIE, 'Naar de reactie'),
    });
  }
  punten.push(
    ...puntBijDeAanvulling(
      { taal: WMO_AANVULLING, aanvulling: b.aanvulling, staatStil: b.aanvraag.beslistermijn.staatStil },
      !isAangeboden(b),
      naar(AANVULLING, 'Naar de aanvulling'),
    ),
  );
  if (b.vast.namens === null || b.vast.mandaatbesluit === null) {
    punten.push({
      sleutel: 'inrichting',
      ...houdtTegen,
      naam: 'ondertekening niet ingesteld',
      tekst:
        'De gemeente heeft nog niet vastgelegd wie het besluit ondertekent, of met welk mandaatbesluit. Neem contact op met beheer.',
    });
  }
  return punten;
}

/** Vanaf en tot wanneer het product kan ingaan, als de gemeente daar een dag voor vastlegde (R-028; R-075 van wmo-melding). */
function ingangsdatumuitleg({ eersteDag, laatsteDag }: Pick<BeschikkingMetAanvraag, 'eersteDag' | 'laatsteDag'>) {
  const delen = [
    eersteDag && `Op zijn vroegst ${datum(eersteDag)}. Dat is de eerste dag van dit product in deze gemeente.`,
    laatsteDag && `Uiterlijk ${datum(laatsteDag)}. Dat is de laatste dag van dit product in deze gemeente.`,
  ].filter(Boolean);
  return delen.length === 0 ? undefined : delen.join(' ');
}

function Voorbereiden({
  melding,
  beschikking: b,
  onSluiten,
  onVeranderd,
  onAfgerond,
}: {
  melding: string;
  beschikking: BeschikkingMetAanvraag;
  onSluiten: () => void;
  /** Het concept is opgeslagen, aangeboden of opnieuw opgehaald. */
  onVeranderd: (beschikking: Beschikking) => void;
  onAfgerond: (tekst: string) => Promise<void>;
}) {
  const focusNa = useFocusNa();
  const [nieuw, zetNieuw] = useState<BeschikkingMetAanvraag>();
  const opgeslagen = formulierVan(b.concept);
  const [formulier, zetFormulier] = useState<Formulier>(opgeslagen);
  const [fout, zetFout] = useState<string | null>(null);
  const [veldfout, zetVeldfout] = useState<{ veld: Foutveld; tekst: string | undefined }>();
  const [bericht, zetBericht] = useState('');
  const [bezig, zetBezig] = useState(false);
  const ingetrokken = b.stand === 'ingetrokken';
  /** Doorgestuurd of gesloten: waarom, staat op het scherm daarvan. */
  const einde = b.stand === 'doorgestuurd' || b.stand === 'gesloten';
  const zonderBesluit = ingetrokken || einde;
  const afgerond = b.vastgesteld !== null || zonderBesluit;
  useWaarschuwBijVertrek(!afgerond && !zelfde(formulier, opgeslagen));
  const zet = (veld: Exclude<keyof Formulier, 'uitkomst' | keyof Afwijzingformulier>) => (waarde: string) =>
    zetFormulier((f) => ({ ...f, [veld]: waarde }));
  // Niet behandelen kan alleen na een vraag om een aanvulling; stond het al in het concept, dan blijft de keuze te zien.
  const uitkomsten = UITKOMSTEN.filter(
    (u) =>
      u !== 'niet behandelen' ||
      typeof b.aanvulling?.nietBehandelenTotEnMet === 'string' ||
      [formulier.uitkomst, b.concept?.uitkomst].includes(u),
  );
  const foutBij = (veld: Foutveld) => (veldfout?.veld === veld ? veldfout.tekst : undefined);

  function meld(tekst: string): void {
    zetBericht(tekst);
    focusNa(CONCEPTUITKOMST);
  }

  function wijsVeld(veld: Foutveld, tekst: string | undefined): void {
    zetVeldfout({ veld, tekst });
    focusNa(VELD_ID[veld]);
  }

  /** Gaat de weigering over één veld, dan staat ze ook daar. */
  function bijHetVeld(uitkomst: Exclude<Uitkomst<unknown>, { gelukt: unknown }>): void {
    const veld = uitkomst.status === 422 ? FOUTVELDEN[uitkomst.reden] : undefined;
    if (veld !== undefined) wijsVeld(veld, CONCEPTFOUTEN[uitkomst.reden]);
  }

  async function opslaan(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (bezig || nieuw) return;
    zetBericht('');
    zetVeldfout(undefined);
    if (formulier.uitkomst === '') {
      zetFout(null);
      wijsVeld('uitkomst', 'Kies wat de gemeente besluit. Het concept is nog niet opgeslagen.');
      return;
    }
    const invoer = invoerVan(formulier, formulier.uitkomst);
    if (invoer === 'geen volume') {
      zetFout(`${CONCEPTFOUTEN['volume is geen positief geheel getal']} Het concept is niet opgeslagen.`);
      return;
    }
    zetBezig(true);
    zetFout(null);
    const uitkomst = await slaConceptOp(melding, invoer, b.concept?.versie ?? null);
    if ('gelukt' in uitkomst) {
      if (uitkomst.gelukt.aanvraag !== null) zetFormulier(formulierVan(uitkomst.gelukt.concept));
      onVeranderd(uitkomst.gelukt);
      meld('Het concept is opgeslagen.');
    } else if (uitkomst.status === 403 || uitkomst.status === 404) {
      onSluiten();
    } else if (uitkomst.status === 409 && uitkomst.reden === 'concept veranderd') {
      try {
        const actueel = await haalBeschikking(melding);
        if (!actueel || !actueel.aanvraag) onSluiten();
        else zetNieuw(actueel);
      } catch (fout) {
        if (sessieVerlopen(fout)) zetFout(sessieVerlopenBij('opgeslagen'));
        else if (toegangVerloren(fout)) onSluiten();
        else
          zetFout(
            'Het concept is gewijzigd. Vergelijken lukt nu niet. Je invoer is niet opgeslagen. Probeer het opnieuw.',
          );
      }
    } else {
      zetFout(conceptfout(uitkomst, 'opgeslagen'));
      bijHetVeld(uitkomst);
    }
    zetBezig(false);
  }

  async function aanbieden() {
    if (bezig || nieuw) return;
    zetBericht('');
    zetVeldfout(undefined);
    if (b.concept === null) {
      zetFout('Er is nog geen concept opgeslagen. Sla het concept eerst op.');
      return;
    }
    if (!zelfde(formulier, opgeslagen)) {
      zetFout('Je hebt wijzigingen die nog niet zijn opgeslagen. Sla het concept eerst op; daarna kun je aanbieden.');
      return;
    }
    zetBezig(true);
    zetFout(null);
    const uitkomst = await biedAan(melding, {
      versie: b.concept.versie,
      verslagversie: b.vast.verslag?.versie ?? null,
      aanbod: b.aanbod,
    });
    if ('gelukt' in uitkomst) {
      onVeranderd(uitkomst.gelukt);
      meld(
        b.toets === 'altijd'
          ? 'De conceptbeschikking is aangeboden voor de toets.'
          : 'De conceptbeschikking is aangeboden om vast te stellen.',
      );
    } else {
      zetFout(conceptfout(uitkomst, 'aangeboden'));
      bijHetVeld(uitkomst);
    }
    zetBezig(false);
  }

  function gaVerder(actueel: BeschikkingMetAanvraag, behoud: boolean) {
    if (!behoud) zetFormulier(formulierVan(actueel.concept));
    zetNieuw(undefined);
    onVeranderd(actueel);
    meld(
      behoud
        ? 'Je eigen invoer staat klaar. Controleer de verschillen en sla daarna op.'
        : 'Je ziet het opgeslagen concept.',
    );
  }
  const namen: Record<keyof Formulier, string> = {
    uitkomst: 'Besluit',
    motivering: 'Motivering',
    ingangsdatum: 'Ingangsdatum',
    einddatum: 'Einddatum',
    volume: 'Volume',
    eenheid: 'Eenheid',
    frequentie: 'Frequentie',
    redenNietVia: 'Reden buiten berichtenverkeer',
    gronden: 'Gronden',
    gevraagd: 'Wat de gemeente vroeg',
    gevraagdOp: 'Wanneer de gemeente het vroeg',
    steuntOpAfwijkendeGegevens: 'Steunt op afwijkende gegevens',
  };
  /** Bij een afwijzing en bij niet behandelen krijgt geen aanbieder iets. */
  const zonderAanbieder = b.concept !== null && b.concept.uitkomst !== 'toekenning';
  const stand = (
    <Kaart titel="Stand">
      <Paragraph>{standInWoorden(b)}</Paragraph>
      {einde && (
        <Paragraph>
          <Link href={`/meldingen/${encodeURIComponent(melding)}/einde`}>
            {b.stand === 'gesloten' ? 'Bekijk waarom, of open de zaak weer' : 'Bekijk waarheen en waarom'}
          </Link>
        </Paragraph>
      )}
      {b.concept && b.concept.ontbreekt.length > 0 && !afgerond && (
        <Paragraph>Nog niet ingevuld: {b.concept.ontbreekt.map((d) => DEELNAMEN[d]).join(', ')}.</Paragraph>
      )}
    </Kaart>
  );
  const vastligt = (
    <>
      <Kaart titel="Aanvraag">
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Voorziening</dt>
          <dd>{b.aanvraag.voorziening.naam}</dd>
          {!zonderBesluit && !zonderAanbieder && <Aanbodregels aanbod={b.aanbod} />}
          <dt>Aanvraagdatum</dt>
          <dd>{datum(b.aanvraag.aanvraagdatum)}</dd>
          <dt>Binnengekomen</dt>
          <dd>{b.aanvraag.weg === 'portaal' ? 'Via Mijn Wmo' : (WEGNAMEN[b.aanvraag.weg as Weg] ?? b.aanvraag.weg)}</dd>
          {!zonderBesluit && (
            <>
              <dt>Uiterste beslisdatum</dt>
              <dd>{uitersteBeslisdatum(b.aanvraag.beslistermijn)}</dd>
              {b.uitstel.length > 0 && (
                <>
                  <dt>Uitstel</dt>
                  <dd>
                    {b.uitstel.map((u) => (
                      <div key={`${u.eersteDag} ${u.laatsteDag} ${u.ingestemdOp}`}>
                        {uitstelInWoorden(u, 'inwoner')}
                      </div>
                    ))}
                  </dd>
                </>
              )}
              <dt>Besluit naar de inwoner</dt>
              <dd>
                {b.kanaal === 'portaal'
                  ? 'Als bericht in Mijn Wmo'
                  : 'Per post: de inwoner stemde niet in met berichten via Mijn Wmo'}
              </dd>
            </>
          )}
        </dl>
        {!zonderBesluit && <p className="uitvoeringsplatform-uitleg">{b.aanvraag.beslistermijn.uitleg}</p>}
      </Kaart>

      {!zonderBesluit && <Beschikkingdelen kort vast={b.vast} vastgesteld={b.vastgesteld !== null} />}
    </>
  );
  if (afgerond) {
    return (
      <Schrijfindeling ernaast={vastligt}>
        {stand}
        {b.stand === 'vastgesteld, nog te versturen' && (
          <>
            <VerstuurUiterlijk nietBehandelen={b.concept?.uitkomst === 'niet behandelen'} aanvulling={b.aanvulling} />
            <BesluitVersturen melding={melding} zonderAanbieder={zonderAanbieder} onVerstuurd={onAfgerond} />
          </>
        )}
        {ingetrokken && b.kanaal === 'post' && <Intrekkingsbrief melding={melding} />}
        {b.toewijzing && <ToewijzingAanAanbieder toewijzing={b.toewijzing} />}
        {b.concept && <Conceptinhoud concept={b.concept} />}
        {b.reactieverzoeken.length > 0 && (
          <Kaart titel="Reactie van de inwoner">
            <Reactieverzoeken taal={WMO_REACTIE} verzoeken={b.reactieverzoeken} />
          </Kaart>
        )}
        {b.aanvulling && (
          <Kaart titel="Aanvulling van de aanvraag">
            <Aanvulregels taal={WMO_AANVULLING} aanvulling={b.aanvulling} />
          </Kaart>
        )}
      </Schrijfindeling>
    );
  }
  return (
    <>
      <EerstNodig punten={watEerstMoet(b, focusNa)} />
      <Schrijfindeling
        ernaast={
          <>
            {stand}
            {vastligt}
          </>
        }
      >
        <Kaart titel="Wat je invult">
          <form {...telt('besluit')} noValidate onSubmit={(e) => void opslaan(e)}>
            <div id={VELD_ID.uitkomst} tabIndex={-1}>
              <Keuzegroep
                id="concept-besluit"
                legenda="Wat besluit de gemeente?"
                indeling="horizontaal"
                fout={foutBij('uitkomst')}
                opties={uitkomsten.map((u) => ({ waarde: u, label: UITKOMSTNAAM[u] }))}
                gekozen={formulier.uitkomst || undefined}
                onKies={(uitkomst) => {
                  if (!bezig) zetFormulier((f) => ({ ...f, uitkomst }));
                }}
              />
            </div>
            {b.concept !== null && formulier.uitkomst !== b.concept.uitkomst && (
              <Mededeling soort="neutraal">
                {b.concept.uitkomst === 'toekenning' &&
                  'Sla je dit op, dan vervallen de ingangsdatum, de einddatum, de omvang en de aanbieder in het concept.'}
                {b.concept.uitkomst === 'afwijzing' &&
                  'Sla je dit op, dan vervallen de gronden van de afwijzing in het concept.'}
                {b.concept.uitkomst === 'niet behandelen' &&
                  'In het opgeslagen concept staat nog dat de gemeente de aanvraag niet behandelt.'}
              </Mededeling>
            )}
            {formulier.uitkomst === 'afwijzing' && (
              <Afwijzingvelden
                taal={WMO_AFWIJZING}
                mogelijk={b.afwijzingsgronden}
                formulier={formulier}
                fout={veldfout}
                onWijzig={(deel) => {
                  if (!bezig) zetFormulier((f) => ({ ...f, ...deel }));
                }}
              />
            )}
            {formulier.uitkomst === 'niet behandelen' && <NietBehandelenUitleg wie="inwoner" />}
            <Veld
              id={MOTIVERING_VELD}
              label="Motivering"
              uitleg="Waarom de gemeente dit besluit neemt, voor de inwoner. Gewone tekst; de inwoner leest haar in de beschikking."
            >
              {(koppeling) => (
                <textarea
                  {...koppeling}
                  rows={8}
                  value={formulier.motivering}
                  onChange={(e) => zet('motivering')(e.target.value)}
                  readOnly={bezig}
                />
              )}
            </Veld>
            {formulier.uitkomst === 'toekenning' && (
              <>
                <Veldenrij>
                  <Veld
                    id={INGANGSDATUM_VELD}
                    label="Ingangsdatum"
                    uitleg={ingangsdatumuitleg(b)}
                    fout={foutBij('ingangsdatum')}
                  >
                    {(koppeling) => (
                      <input
                        type="date"
                        className="uitvoeringsplatform-veld__kort"
                        {...koppeling}
                        value={formulier.ingangsdatum}
                        onChange={(e) => zet('ingangsdatum')(e.target.value)}
                        readOnly={bezig}
                      />
                    )}
                  </Veld>
                  <Veld id="concept-einddatum" label="Einddatum" fout={foutBij('einddatum')}>
                    {(koppeling) => (
                      <input
                        type="date"
                        className="uitvoeringsplatform-veld__kort"
                        {...koppeling}
                        value={formulier.einddatum}
                        onChange={(e) => zet('einddatum')(e.target.value)}
                        readOnly={bezig}
                      />
                    )}
                  </Veld>
                </Veldenrij>
                <Datumcontrole
                  ingangsdatum={formulier.ingangsdatum}
                  einddatum={formulier.einddatum}
                  aanvraagdatum={b.aanvraag.aanvraagdatum}
                />
                <Veldenrij>
                  <Veld id="concept-volume" label="Omvang: volume" uitleg="Een heel getal, zoals 3.">
                    {(koppeling) => (
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        className="uitvoeringsplatform-veld__kort"
                        {...koppeling}
                        value={formulier.volume}
                        onChange={(e) => zet('volume')(e.target.value)}
                        readOnly={bezig}
                      />
                    )}
                  </Veld>
                  {/* Uit de lijsten van de standaard (R-031): de toewijzing voor de aanbieder neemt ze over. Een keuzelijst
                    kent geen alleen-lezen; tijdens het opslaan verandert de keuze niet. */}
                  <Veld id="concept-eenheid" label="Omvang: eenheid">
                    {(koppeling) => (
                      <Keuzelijst
                        koppeling={koppeling}
                        leeg="Kies een eenheid"
                        opties={EENHEDEN.map((e) => ({ waarde: e, label: e }))}
                        gekozen={formulier.eenheid}
                        onKies={(waarde) => {
                          if (!bezig) zet('eenheid')(waarde);
                        }}
                      />
                    )}
                  </Veld>
                  <Veld id="concept-frequentie" label="Omvang: frequentie">
                    {(koppeling) => (
                      <Keuzelijst
                        koppeling={koppeling}
                        leeg="Kies een frequentie"
                        opties={FREQUENTIES.map((f) => ({ waarde: f, label: f }))}
                        gekozen={formulier.frequentie}
                        onKies={(waarde) => {
                          if (!bezig) zet('frequentie')(waarde);
                        }}
                      />
                    )}
                  </Veld>
                </Veldenrij>
                <Veld
                  id="concept-niet-via-berichtenverkeer"
                  label="Reden om de toewijzing niet via het berichtenverkeer te sturen (optioneel)"
                  uitleg="Laat dit leeg als de toewijzing na het besluit als bericht naar de aanbieder gaat. Vul je een reden in, dan gaat er geen bericht naar de aanbieder en regel je de opdracht zelf. De reden staat niet in de beschikking."
                >
                  {(koppeling) => (
                    <textarea
                      {...koppeling}
                      rows={3}
                      value={formulier.redenNietVia}
                      onChange={(e) => zet('redenNietVia')(e.target.value)}
                      readOnly={bezig}
                    />
                  )}
                </Veld>
              </>
            )}
            {(b.stand === 'wacht op toets' || b.stand === 'wacht op vaststellen') && (
              <Paragraph>
                De conceptbeschikking is aangeboden. Sla je een andere inhoud op, dan is dat een nieuwe versie: die bied
                je opnieuw aan.
              </Paragraph>
            )}
            {nieuw && (
              <ConceptVergelijken
                velden={(Object.keys(namen) as (keyof Formulier)[]).map((k) => ({
                  naam: namen[k],
                  eigen: alsTekst(formulier)[k],
                  actueel: alsTekst(formulierVan(nieuw.concept))[k],
                }))}
                hervat={nieuw.stand === 'bekendgemaakt' ? undefined : () => gaVerder(nieuw, true)}
                overnemen={() => gaVerder(nieuw, false)}
              />
            )}
            <Opslagbalk
              opgeslagenOp={b.concept?.opgeslagenOp ?? null}
              gewijzigd={!zelfde(formulier, opgeslagen)}
              uitkomst={
                <>
                  {fout && (
                    <Mededeling soort="fout" rol="alert">
                      {fout}
                    </Mededeling>
                  )}
                  <Uitkomstplek id={CONCEPTUITKOMST} bericht={bericht} />
                </>
              }
            >
              <Button type="submit" purpose="secondary" disabled={bezig || !!nieuw}>
                Concept opslaan
              </Button>
              {(b.stand === null || b.stand === 'concept' || b.stand === 'aanbieding vervallen') && (
                <Button type="button" purpose="primary" disabled={bezig || !!nieuw} onClick={() => void aanbieden()}>
                  {b.toets === 'altijd' ? 'Aanbieden voor de toets' : 'Aanbieden om vast te stellen'}
                </Button>
              )}
            </Opslagbalk>
          </form>
        </Kaart>
        <WmoReactiekaart melding={melding} beschikking={b} onVeranderd={onAfgerond} />
        {b.aanvulling && (
          <WmoAanvulkaart melding={melding} beschikking={b} aanvulling={b.aanvulling} onVeranderd={onAfgerond} />
        )}
      </Schrijfindeling>
      <AanvraagIntrekken melding={melding} onVeranderd={onAfgerond}>
        {magOmAanvullingVragen(b) && (
          <details>
            <summary>Om een aanvulling van de aanvraag vragen</summary>
            <WmoAanvullingVragen melding={melding} beschikking={b} onVeranderd={onAfgerond} />
          </details>
        )}
        <details>
          <summary>Uitstel met instemming van de inwoner</summary>
          <WmoUitstelformulier
            melding={melding}
            einddatum={b.aanvraag.beslistermijn.einddatum}
            onVeranderd={onAfgerond}
          />
        </details>
      </AanvraagIntrekken>
    </>
  );
}

/** Wat de consulent invulde, om te lezen: voor de toetser, de besluitvormer en na het bekendmaken. */
export function Conceptinhoud({ concept }: { concept: Concept }) {
  const { volume, eenheid, frequentie } = concept.omvang;
  const omvang = [volume === null ? null : String(volume), eenheid, frequentie].filter((d) => d !== null).join(' ');
  return (
    <Kaart titel="Wat de consulent invulde">
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Versie</dt>
        <dd>
          {concept.versie}, opgeslagen op {tijdstip(concept.opgeslagenOp)}
        </dd>
        <dt>Besluit</dt>
        <dd>{UITKOMSTNAAM[concept.uitkomst]}</dd>
        {concept.uitkomst === 'toekenning' && (
          <>
            <dt>Ingangsdatum</dt>
            <dd>{concept.ingangsdatum ? datum(concept.ingangsdatum) : 'niet ingevuld'}</dd>
            <dt>Einddatum</dt>
            <dd>{concept.einddatum ? datum(concept.einddatum) : 'niet ingevuld'}</dd>
            <dt>Omvang</dt>
            <dd>{omvang === '' ? 'niet ingevuld' : omvang}</dd>
          </>
        )}
        {concept.afwijzing && <Afwijzingsregels taal={WMO_AFWIJZING} afwijzing={concept.afwijzing} />}
      </dl>
      <Heading level={3}>Motivering</Heading>
      {concept.motivering === null ? (
        <Paragraph>Niet ingevuld.</Paragraph>
      ) : (
        <Paragraph className="uitvoeringsplatform-vrije-tekst">{concept.motivering}</Paragraph>
      )}
    </Kaart>
  );
}

const BERICHTSTAND: Record<Toewijzing['berichten'][number]['stand'], string> = {
  'te versturen': 'Staat klaar om te versturen',
  'wacht op retour': 'Verstuurd; wacht op het retourbericht van de aanbieder',
  goedgekeurd: 'Goedgekeurd door de aanbieder',
  afgekeurd: 'Afgekeurd door de aanbieder',
};

/**
 * De toewijzing na het bekendmaken (R-031, R-032; stap C6): het nummer, de aanbieder en per bericht de stand. Geen
 * kenmerk van het bericht en niets van de cliënt. Opnieuw versturen doet de consulent vanuit de taak (Mijn taken).
 */
export function ToewijzingAanAanbieder({ toewijzing }: { toewijzing: Toewijzing }) {
  return (
    <Kaart titel="Toewijzing aan de aanbieder">
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Aanbieder</dt>
        <dd>{toewijzing.aanbieder}</dd>
        <dt>Toewijzingsnummer</dt>
        <dd>{toewijzing.toewijzingsnummer}</dd>
      </dl>
      {toewijzing.redenNietViaBerichtenverkeer !== null ? (
        <>
          <Paragraph>
            Deze toewijzing gaat niet via het berichtenverkeer. Er is geen bericht naar de aanbieder.
          </Paragraph>
          <Paragraph>Reden:</Paragraph>
          <Paragraph className="uitvoeringsplatform-vrije-tekst">{toewijzing.redenNietViaBerichtenverkeer}</Paragraph>
        </>
      ) : (
        <ul aria-label="Berichten naar de aanbieder">
          {toewijzing.berichten.map((b) => (
            <li key={b.gemaaktOp}>
              {b.aanleiding === 'bekendmaking' ? 'Toewijzingsbericht' : 'Opnieuw verstuurd'} van {tijdstip(b.gemaaktOp)}
              : {BERICHTSTAND[b.stand]}
              {b.stand === 'afgekeurd' && b.retourcodes.length > 0 && ` (retourcode ${b.retourcodes.join(', ')})`}.
              {b.stand === 'afgekeurd' && ' Opnieuw versturen kan vanuit de taak in Mijn taken.'}
              {pogingZonderUitkomst(b)}
            </li>
          ))}
        </ul>
      )}
    </Kaart>
  );
}
