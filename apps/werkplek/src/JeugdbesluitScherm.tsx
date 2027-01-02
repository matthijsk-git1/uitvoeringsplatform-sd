import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Keuzelijst } from '@uitvoeringsplatform/design-system/keuzelijst';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld, type Veldkoppeling } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from 'react';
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
  JEUGD_AANVULLING,
  JeugdAanvulkaart,
  JeugdaanvullingVragen,
  magOmJeugdaanvullingVragen,
} from './JeugdAanvulling';
import { type Afwijzingformulier, type Afwijzingveld, Afwijzingvelden, AFWIJZINGVELD_ID } from './Afwijzingvelden';
import { type Besluituitkomst, UITKOMSTEN } from './bff/besluit';
import { JEUGD_AFWIJZING, JEUGD_REACTIE, JeugdReactiekaart, JeugdUitstelformulier } from './JeugdReactie';
import { REACTIE, Reactieverzoeken } from './Reactiekaart';
import { uitstelInWoorden } from './Uitstelformulier';
import { type JeugdzaakInDeKop, JeugdZaakkop } from './Zaakkop';
import { type Besluitstand, jeugdaanvraagscherm } from './bff/jeugd';
import {
  biedBesluitAan,
  type Besluitinvoer,
  EENHEDEN,
  FREQUENTIES,
  haalBesluitVoorbereiden,
  type JeugdbesluitVoorbereiden,
  MOTIVERING_MAX,
  REDEN_MAX,
  slaBesluitOp,
} from './bff/jeugdbesluit';
import type { Jeugdhandeling } from './bff/jeugdhandeling';
import { Datumcontrole } from './Datumcontrole';
import { EerstNodig, type Punt } from './EerstNodig';
import { useFocusNa } from './focus-na';
import { Opslagbalk, Schrijfindeling, Veldenrij } from './Schrijfscherm';
import { BekendgemaaktJeugdbesluit, VasteDelen } from './Jeugdbesluitdelen';
import { JEUGDTAAK } from './JeugdTaken';
import { Gevraagdregels, puntenBijDeToets, uiterlijkKop } from './JeugdVerwijzing';
import { JeugdBesluitVersturen } from './JeugdBesluitVersturen';
import { TELEFOON_FOUT, waaromNietVaststellen, watOntbreekt, weigering } from './jeugdeisen';
import { datum, datumOfOnbekend, tijdstip, uitersteBeslisdatum } from './opmaak';
import { telt } from './gebruik';

// Het besluit voorbereiden (R-043 van jeugd): de jeugdconsulent vult het concept in, slaat het op en biedt het aan. Een ander
// stelt het vast (`./JeugdVaststellenScherm.tsx`). Gaat het per post, dan verstuurt de consulent het (`./JeugdBesluitVersturen.tsx`). Een nieuwe versie trekt een eerdere aanbieding in. De API zegt wat ontbreekt
// en wat er in de weg staat; het scherm rekent niets uit. Vrije tekst over een kind: niets in browseropslag of in een log.

type Stand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; zaak: JeugdzaakInDeKop; besluit: JeugdbesluitVoorbereiden }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

const BERICHT = 'jeugdbesluit-bericht';
const VERSTUURD = 'jeugdbesluit-verstuurd';

const STANDEN: Record<Besluitstand, string> = {
  'geen concept': 'Er is nog niets opgeslagen.',
  concept: 'Het concept is opgeslagen en nog niet aangeboden.',
  'wacht op vaststellen':
    'Het besluit is aangeboden en wacht op vaststellen. Sla je iets anders op, dan bied je het daarna opnieuw aan.',
  teruggestuurd: 'De jeugdbesluitvormer stuurde het besluit terug.',
  'vastgesteld, nog te versturen': 'Het besluit is vastgesteld, en moet nog per post naar de ouder.',
  bekendgemaakt: 'Het besluit is vastgesteld en bekendgemaakt.',
  ingetrokken: 'De ouder heeft de aanvraag ingetrokken. Er komt geen besluit.',
  doorgestuurd: 'De aanvraag is doorgestuurd. Er komt geen besluit.',
  gesloten: 'De zaak is gesloten. Er komt geen besluit, tenzij je de zaak weer opent.',
};

const standInWoorden = (b: JeugdbesluitVoorbereiden): string =>
  b.productBeeindigd || b.aanbodVeranderd || b.inrichtingVeranderd || b.aanvullingOntvangen || b.nietBehandelenVoorbij
    ? 'Het concept wacht niet meer op vaststellen.'
    : STANDEN[b.stand];

/** Wat het gezag na een verwijzing tegenhoudt (R-114): opvragen en uitzoeken gaat op het overzicht. */
function puntBijHetGezag(reden: string, zaak: string): Punt {
  return {
    sleutel: 'gezag',
    soort: 'houdt tegen',
    houdt: 'het besluit',
    naam: reden === 'blokkade bij een ouder' ? reden : 'gezag vaststellen',
    tekst:
      reden === 'blokkade bij een ouder'
        ? 'Voor een ouder met gezag geldt een blokkade. Zolang die er is, gaat er geen brief naar een van de ouders. Zo kan het besluit niet worden aangeboden.'
        : 'Elke ouder met gezag krijgt een brief, en het staat nog niet vast wie dat zijn. Zo kan het besluit niet worden aangeboden.',
    actie: <Link href={zaak}>Naar het overzicht</Link>,
  };
}

/** Wat er eerst moet gebeuren voordat het besluit verder kan (R-043), met de weg erheen. */
function watEerstMoet(b: JeugdbesluitVoorbereiden, ga: (id: string) => void): Punt[] {
  const houdtTegen = { soort: 'houdt tegen', houdt: 'het besluit' } as const;
  const naar = (id: string, tekst: string) => (
    <Button purpose="secondary" onClick={() => ga(id)}>
      {tekst}
    </Button>
  );
  const zaak = jeugdaanvraagscherm(b.aanvraag);
  const punten: Punt[] = [];
  if (b.teruggestuurd) {
    punten.push({
      sleutel: 'teruggestuurd',
      ...houdtTegen,
      naam: `teruggestuurd op ${tijdstip(b.teruggestuurd.tijdstip)}`,
      tekst: (
        <>
          <span className="uitvoeringsplatform-vrije-tekst">{b.teruggestuurd.reden}</span> Pas het concept aan en bied
          het opnieuw aan.
        </>
      ),
      actie: naar(veldId('motivering'), 'Naar de motivering'),
    });
  }
  if (b.nietBehandelenVoorbij) {
    // Aangeboden was om de aanvraag niet te behandelen; intussen is alles er, of zijn de vier weken voorbij.
    punten.push({
      sleutel: 'niet behandelen',
      ...houdtTegen,
      naam: 'aanbieding vervallen',
      tekst: `${NIET_BEHANDELEN_KAN_NIET} Kies een ander besluit, sla het concept op en bied het opnieuw aan.`,
      actie: naar(veldId('uitkomst'), 'Naar de keuze'),
    });
  } else if (b.aanvullingOntvangen) {
    punten.push({
      sleutel: 'aanvulling kwam',
      ...houdtTegen,
      naam: 'aanbieding vervallen',
      tekst: AANVULLING_ONTVANGEN,
    });
  } else if (b.productBeeindigd) {
    // Aangeboden, en daarna legde de gemeente een laatste dag vast voor het product of de aanbieder.
    punten.push({
      sleutel: 'product',
      ...houdtTegen,
      naam: 'aanbieding vervallen',
      tekst:
        'De aanbieder of het product stopt vóór de ingangsdatum. Kies een eerdere ingangsdatum of een andere aanbieder, sla het concept op en bied het opnieuw aan.',
      actie: naar(veldId('aanbieder'), 'Naar de aanbieder'),
    });
  } else if (b.aanbodVeranderd) {
    // Aangeboden, en daarna wijzigde de gemeente de productcode van de gekozen aanbieder.
    punten.push({
      sleutel: 'aanbod',
      ...houdtTegen,
      naam: 'aanbieding vervallen',
      tekst:
        'De gemeente wijzigde na het aanbieden het product van deze aanbieder. Controleer het concept en bied het opnieuw aan.',
    });
  } else if (b.inrichtingVeranderd) {
    // Aangeboden, en daarna wijzigde de gemeente wie er ondertekent, of het artikel waar de afwijzing op steunt.
    punten.push({
      sleutel: 'inrichting',
      ...houdtTegen,
      naam: 'aanbieding vervallen',
      tekst:
        b.uitkomst === 'afwijzing'
          ? 'De gemeente wijzigde na het aanbieden wie het besluit ondertekent, of het artikel uit haar verordening. Controleer het concept en bied het opnieuw aan.'
          : 'De gemeente wijzigde na het aanbieden wie het besluit ondertekent. Controleer het concept en bied het opnieuw aan.',
    });
  }
  if (b.verwijzing) {
    // De toets komt in de plaats van de beoordeling en de vastgelegde woonplaats (R-113).
    const { onbeantwoord, toetsHoudtTegen, gezagHoudtTegen } = b.verwijzing;
    punten.push(
      ...puntenBijDeToets(b.aanvraag, { onbeantwoord, houdtTegen: [b.woonplaatsHoudtTegen, toetsHoudtTegen] }),
      ...(gezagHoudtTegen === null ? [] : [puntBijHetGezag(gezagHoudtTegen, zaak)]),
    );
  }
  if (b.beoordelingOntbreekt.length > 0) {
    punten.push({
      sleutel: 'beoordeling',
      ...houdtTegen,
      naam: 'beoordeling niet volledig',
      tekst: 'Vul eerst de beoordeling aan. Zo kan het besluit niet worden aangeboden.',
      actie: <Link href={`${zaak}/beoordeling`}>Naar de beoordeling</Link>,
    });
  }
  if (b.verwijzing === null && b.woonplaatsHoudtTegen !== null) {
    punten.push({
      sleutel: 'woonplaats',
      ...houdtTegen,
      naam: 'woonplaats van het kind',
      tekst: `${waaromNietVaststellen(b.woonplaatsHoudtTegen)} Zo kan het besluit niet worden aangeboden.`,
      actie:
        b.woonplaatsHoudtTegen === 'grond past niet bij de woonplaats' ? (
          naar(veldId('gronden'), 'Naar de gronden')
        ) : (
          <Link href={zaak}>Naar het overzicht</Link>
        ),
    });
  }
  if (b.eerstReageren !== null) punten.push({ ...houdtTegen, ...eerstReageren(b, b.eerstReageren, naar) });
  punten.push(
    ...puntBijDeAanvulling(
      { taal: JEUGD_AANVULLING, aanvulling: b.aanvulling, staatStil: b.beslissing.staatStil },
      b.stand !== 'wacht op vaststellen',
      naar(AANVULLING, 'Naar de aanvulling'),
    ),
  );
  if (b.vast.namens === null || b.vast.mandaatbesluit === null) {
    punten.push({
      sleutel: 'ondertekening',
      ...houdtTegen,
      naam: 'ondertekening niet ingesteld',
      tekst: `${waaromNietVaststellen('gemeente niet ingesteld')} Zo kan het besluit niet worden aangeboden.`,
    });
  }
  return punten;
}

/** De ouder mag eerst reageren (R-094): wat er nu moet, en waar. */
function eerstReageren(
  b: JeugdbesluitVoorbereiden,
  reden: NonNullable<JeugdbesluitVoorbereiden['eerstReageren']>,
  naar: (id: string, tekst: string) => ReactNode,
): Pick<Punt, 'sleutel' | 'naam' | 'tekst' | 'actie'> {
  const dag = datumOfOnbekend(b.reactieverzoeken.at(-1)?.uiterlijk ?? null);
  const delen = { sleutel: 'eerst reageren', actie: naar(REACTIE, 'Naar de reactie') };
  switch (reden) {
    case 'reactie nog niet gevraagd':
      return {
        ...delen,
        naam: 'de ouder mag eerst reageren',
        tekst: `${waaromNietVaststellen(reden)} (Awb, art. 4:7)`,
      };
    case 'reactiebrief nog niet geopend':
      return {
        ...delen,
        naam: 'de vraag aan de ouder moet nog op de post',
        tekst: `De ouder krijgt de vraag om een reactie per post en kan reageren tot en met ${dag}. Open de brief, druk hem af en verstuur hem. Zolang de brief niet is geopend, telt de vraag niet.`,
      };
    case 'reactie afwachten':
      return {
        ...delen,
        naam: 'de ouder kan nog reageren',
        tekst: `De ouder kan reageren tot en met ${dag}. Leg de reactie vast als ze er is. Aanbieden kan daarna, of vanaf de dag erna. De beslistermijn loopt door.`,
      };
  }
}

type Formulier = Afwijzingformulier &
  Record<
    | 'aanbieder'
    | 'ingangsdatum'
    | 'einddatum'
    | 'volume'
    | 'eenheid'
    | 'frequentie'
    | 'motivering'
    | 'telefoonOuder'
    | 'gezagsdrager'
    | 'redenNietViaBerichtenverkeer',
    string
  > & {
    /** Leeg zolang de consulent niet koos (R-093). */
    uitkomst: Besluituitkomst | '';
  };
type Tekstveld = Exclude<keyof Formulier, 'uitkomst' | keyof Afwijzingformulier>;
type Veldnaam = Tekstveld | 'uitkomst' | Afwijzingveld;

/** Waar de focus heen gaat bij dit veld. */
const veldId = (veld: Veldnaam): string => {
  if (veld === 'uitkomst') return 'jeugdbesluit-uitkomst-keuze';
  return veld === 'gronden' || veld === 'gevraagd' || veld === 'vraagdag'
    ? AFWIJZINGVELD_ID[veld]
    : `jeugdbesluit-${veld}`;
};

const UITKOMSTNAAM: Record<Besluituitkomst, string> = {
  toekenning: 'Toekennen',
  afwijzing: 'Afwijzen',
  'niet behandelen': 'Niet behandelen',
};
const JA_NEE = { true: 'ja', false: 'nee', null: '' } as const;

const formulierVan = (b: JeugdbesluitVoorbereiden): Formulier => ({
  // Na een verwijzing kan hier nog alleen een toekenning (ADR-0058, stap 2).
  uitkomst: b.uitkomst ?? (b.verwijzing ? 'toekenning' : ''),
  gronden: b.afwijzing?.gronden ?? [],
  gevraagd: b.afwijzing?.gevraagd ?? '',
  gevraagdOp: b.afwijzing?.gevraagdOp ?? [],
  steuntOpAfwijkendeGegevens: JA_NEE[`${b.afwijzing?.steuntOpAfwijkendeGegevens ?? null}`],
  aanbieder: b.aanbieder ?? '',
  ingangsdatum: b.ingangsdatum ?? '',
  einddatum: b.einddatum ?? '',
  volume: b.omvang.volume === null ? '' : String(b.omvang.volume),
  eenheid: b.omvang.eenheid ?? '',
  frequentie: b.omvang.frequentie ?? '',
  motivering: b.motivering ?? '',
  telefoonOuder: b.telefoonOuder ?? '',
  gezagsdrager: b.gezagsdrager ?? '',
  redenNietViaBerichtenverkeer: b.redenNietViaBerichtenverkeer ?? '',
});

const ingevuldeDagen = (f: Formulier): string[] => f.gevraagdOp.filter((dag) => dag !== '');
/** Een leeg veld voor nog een dag is geen wijziging. */
const alsTekst = (f: Formulier): string => JSON.stringify({ ...f, gevraagdOp: ingevuldeDagen(f) });

/** Wat bij de andere uitkomst hoort, gaat niet mee: de API weigert het (R-093). */
function invoerVan(
  f: Formulier,
  uitkomst: Besluituitkomst,
  /** Alleen na een verwijzing kan er een gezagsdrager mee (R-114). */
  naVerwijzing: boolean,
): Besluitinvoer | 'geen volume' {
  const { motivering } = f;
  if (uitkomst === 'afwijzing') {
    const nietMee = f.gronden.includes('werkt niet mee');
    return {
      uitkomst,
      motivering,
      afwijzing: {
        gronden: [...f.gronden],
        ...(nietMee ? { gevraagd: f.gevraagd, gevraagdOp: ingevuldeDagen(f) } : {}),
        steuntOpAfwijkendeGegevens: f.steuntOpAfwijkendeGegevens === '' ? null : f.steuntOpAfwijkendeGegevens === 'ja',
      },
    };
  }
  if (uitkomst === 'niet behandelen') return { uitkomst, motivering };
  const volume = f.volume.trim() === '' ? null : Number(f.volume.trim());
  if (volume !== null && !Number.isFinite(volume)) return 'geen volume';
  const { aanbieder, ingangsdatum, einddatum, eenheid, frequentie, telefoonOuder, redenNietViaBerichtenverkeer } = f;
  return {
    uitkomst,
    motivering,
    aanbieder,
    ingangsdatum,
    einddatum,
    omvang: { volume, eenheid, frequentie },
    telefoonOuder,
    ...(naVerwijzing && { gezagsdrager: f.gezagsdrager }),
    redenNietViaBerichtenverkeer,
    nietViaBerichtenverkeer: redenNietViaBerichtenverkeer.trim() !== '',
  };
}

const VOOR_2015 = 'Deze dag ligt vóór 2015, en toen gold de Jeugdwet nog niet. Controleer het jaartal.';

/** De fouten van de API (`Besluitfout`), bij het veld waar ze over gaan. */
const VELDFOUTEN: Readonly<Record<string, { veld: Veldnaam; tekst: string }>> = {
  'onbekende uitkomst': { veld: 'uitkomst', tekst: 'Kies wat de gemeente besluit.' },
  'niet behandelen past niet': { veld: 'uitkomst', tekst: NIET_BEHANDELEN_KAN_NIET },
  'grond staat niet in de lijst': { veld: 'gronden', tekst: 'Kies een grond uit de lijst.' },
  'grond dubbel': { veld: 'gronden', tekst: 'Kies elke grond één keer.' },
  'artikel verordening ontbreekt': { veld: 'gronden', tekst: waaromNietVaststellen('artikel verordening ontbreekt') },
  'wat er gevraagd is te lang': { veld: 'gevraagd', tekst: 'De tekst is te lang: hoogstens 2.000 tekens.' },
  'te veel dagen': { veld: 'vraagdag', tekst: 'Vul hoogstens 20 dagen in.' },
  'dag van vragen is geen datum': { veld: 'vraagdag', tekst: 'Een van de dagen is geen datum.' },
  'dag van vragen voor de aanvraag': {
    veld: 'vraagdag',
    tekst: 'Een van de dagen ligt vóór de aanvraag. Controleer de dagen.',
  },
  'dag van vragen in de toekomst': {
    veld: 'vraagdag',
    tekst: 'Een van de dagen ligt in de toekomst. Controleer de dagen.',
  },
  'onbekende aanbieder': { veld: 'aanbieder', tekst: 'Kies een aanbieder uit de lijst.' },
  'onbekende gezagsdrager': {
    veld: 'gezagsdrager',
    tekst: 'Deze ouder heeft volgens de gezagsbron nu geen gezag over het kind. Kies een ouder uit de lijst.',
  },
  'motivering te lang': { veld: 'motivering', tekst: `De motivering is langer dan ${MOTIVERING_MAX} tekens.` },
  'ingangsdatum is geen datum': { veld: 'ingangsdatum', tekst: 'Vul een bestaande dag in.' },
  'einddatum is geen datum': { veld: 'einddatum', tekst: 'Vul een bestaande dag in.' },
  'ingangsdatum voor 2015': { veld: 'ingangsdatum', tekst: VOOR_2015 },
  'einddatum voor 2015': { veld: 'einddatum', tekst: VOOR_2015 },
  'product beëindigd': {
    veld: 'ingangsdatum',
    tekst: 'De aanbieder of het product stopt vóór deze dag. Kies een eerdere ingangsdatum of een andere aanbieder.',
  },
  'product nog niet ingegaan': {
    veld: 'ingangsdatum',
    tekst: 'Het product van deze aanbieder gaat pas later in. Kies een latere ingangsdatum of een andere aanbieder.',
  },
  'einddatum voor de ingangsdatum': { veld: 'einddatum', tekst: 'De einddatum ligt voor de ingangsdatum.' },
  'volume is geen positief geheel getal': { veld: 'volume', tekst: 'Vul een heel getal in van 1 tot en met 9999.' },
  'eenheid staat niet in de lijst': { veld: 'eenheid', tekst: 'Kies een eenheid uit de lijst.' },
  'frequentie staat niet in de lijst': { veld: 'frequentie', tekst: 'Kies een frequentie uit de lijst.' },
  'geen Nederlands telefoonnummer': { veld: 'telefoonOuder', tekst: TELEFOON_FOUT },
  'reden te lang': {
    veld: 'redenNietViaBerichtenverkeer',
    tekst: `De reden is langer dan ${REDEN_MAX} tekens.`,
  },
};
const veldfoutVan = (reden: string) => (Object.hasOwn(VELDFOUTEN, reden) ? VELDFOUTEN[reden] : undefined);
const VOLUME_FOUT = 'volume is geen positief geheel getal';

export function JeugdbesluitScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [verstuurd, zetVerstuurd] = useState<{ soort: 'info' | 'fout'; tekst: string }>();
  const focusNa = useFocusNa();

  const laad = useCallback(
    (nogActief: () => boolean = () => true) =>
      haalBesluitVoorbereiden(id).then(
        (b) => nogActief() && zetStand(b ? { soort: 'gevonden', zaak: b, besluit: b } : { soort: 'niet gevonden' }),
        () => nogActief() && zetStand({ soort: 'fout' }),
      ),
    [id],
  );

  useEffect(() => {
    let actief = true;
    void laad(() => actief);
    return () => {
      actief = false;
    };
  }, [laad]);

  async function naAfloop(bericht: { soort: 'info' | 'fout'; tekst: string }) {
    await laad();
    zetVerstuurd(bericht);
    focusNa(VERSTUURD);
  }

  return (
    <>
      <JeugdZaakkop
        id={id}
        deel="Besluit"
        geenToegang={stand.soort === 'niet gevonden'}
        zaak={stand.soort === 'gevonden' ? stand.zaak : undefined}
      />
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze aanvraag is niet gevonden of niet aan jou toegewezen.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Het besluit kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      <div role="status" id={VERSTUURD} tabIndex={-1}>
        {verstuurd && <Mededeling soort={verstuurd.soort}>{verstuurd.tekst}</Mededeling>}
      </div>
      {stand.soort === 'gevonden' && (
        <Besluit
          besluit={stand.besluit}
          onVeranderd={(besluit) => zetStand({ ...stand, besluit })}
          onAfgerond={naAfloop}
          herlaad={laad}
        />
      )}
    </>
  );
}

function Besluit({
  besluit,
  onVeranderd,
  onAfgerond,
  herlaad,
}: {
  besluit: JeugdbesluitVoorbereiden;
  onVeranderd: (besluit: JeugdbesluitVoorbereiden) => void;
  /** Er is iets vastgelegd: het scherm haalt alles opnieuw op. */
  onAfgerond: (bericht: { soort: 'info' | 'fout'; tekst: string }) => Promise<void>;
  /** Alleen de stand opnieuw, zonder melding. */
  herlaad: () => Promise<unknown>;
}) {
  const metDeOuder = (
    <>
      {besluit.reactieverzoeken.length > 0 && (
        <Kaart titel="Reactie van de ouder">
          <Reactieverzoeken taal={JEUGD_REACTIE} verzoeken={besluit.reactieverzoeken} />
        </Kaart>
      )}
      {besluit.aanvulling && (
        <Kaart titel="Aanvulling van de aanvraag">
          <Aanvulregels taal={JEUGD_AANVULLING} aanvulling={besluit.aanvulling} />
        </Kaart>
      )}
    </>
  );
  if (besluit.besluit) {
    return (
      <>
        <Paragraph>{STANDEN.bekendgemaakt}</Paragraph>
        <BekendgemaaktJeugdbesluit besluit={besluit.besluit} verzondenOp={besluit.verzondenOp} />
        {metDeOuder}
      </>
    );
  }
  if (besluit.stand === 'vastgesteld, nog te versturen') {
    return (
      <>
        <Paragraph>
          {besluit.verwijzing
            ? 'Het besluit is vastgesteld, en moet nog per post naar elke ouder met gezag.'
            : STANDEN[besluit.stand]}
        </Paragraph>
        <VerstuurUiterlijk nietBehandelen={besluit.uitkomst === 'niet behandelen'} aanvulling={besluit.aanvulling} />
        <JeugdBesluitVersturen
          aanvraag={besluit.aanvraag}
          zonderAanbieder={besluit.uitkomst !== 'toekenning'}
          ouders={besluit.verwijzing?.gezagsdragers ?? null}
          onBriefGeopend={() => void herlaad()}
          onAfloop={(bericht) => void onAfgerond(bericht)}
        />
        {metDeOuder}
      </>
    );
  }
  if (besluit.stand === 'ingetrokken') return <Paragraph>{STANDEN.ingetrokken}</Paragraph>;
  if (besluit.stand === 'doorgestuurd' || besluit.stand === 'gesloten') {
    return (
      <>
        <Paragraph>{STANDEN[besluit.stand]}</Paragraph>
        <Paragraph>
          <Link href={`${jeugdaanvraagscherm(besluit.aanvraag)}/einde`}>
            {besluit.stand === 'gesloten' ? 'Bekijk waarom, of open de zaak weer' : 'Bekijk waarheen en waarom'}
          </Link>
        </Paragraph>
      </>
    );
  }
  if (besluit.verwijzing && besluit.verwijzing.buitenDezeRonde !== null) {
    return (
      <Kaart titel={JEUGDTAAK['buiten het platform afhandelen'].naam}>
        <Paragraph>{JEUGDTAAK['buiten het platform afhandelen'].uitleg}</Paragraph>
      </Kaart>
    );
  }
  return (
    <Voorbereiden
      besluit={besluit}
      onVeranderd={onVeranderd}
      onVastgelegd={(tekst) => onAfgerond({ soort: 'info', tekst })}
      herlaad={herlaad}
    />
  );
}

function Voorbereiden({
  besluit,
  onVeranderd,
  onVastgelegd,
  herlaad,
}: {
  besluit: JeugdbesluitVoorbereiden;
  onVeranderd: (besluit: JeugdbesluitVoorbereiden) => void;
  /** Een vraag, een reactie of uitstel: dat verandert het concept niet. */
  onVastgelegd: (tekst: string) => Promise<void>;
  herlaad: () => Promise<unknown>;
}) {
  const { aanvraag, verwijzing } = besluit;
  // De versie waar dit formulier op verder schrijft. Na een reactie of uitstel haalt het scherm alles opnieuw op; sloeg een ander scherm intussen op,
  // dan zegt de API dat bij het opslaan, en gaat die versie niet ongemerkt verloren.
  const [versie, zetVersie] = useState(besluit.versie);
  const [formulier, zetFormulier] = useState(() => formulierVan(besluit));
  const [fout, zetFout] = useState<{ veld: Veldnaam; tekst: string }>();
  const [bericht, zetBericht] = useState<{ soort: 'info' | 'fout'; tekst: string }>();
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();
  const opgeslagen = formulierVan(besluit);
  // Niet behandelen kan alleen na een vraag om een aanvulling; stond het al in het concept, dan blijft de keuze te zien.
  const uitkomsten = UITKOMSTEN.filter(
    (u) =>
      u !== 'niet behandelen' ||
      typeof besluit.aanvulling?.nietBehandelenTotEnMet === 'string' ||
      [formulier.uitkomst, besluit.uitkomst].includes(u),
  );
  const gewijzigd = alsTekst(formulier) !== alsTekst(opgeslagen);
  const nogTeDoen = [...besluit.beoordelingOntbreekt, ...besluit.ontbreekt];

  // Wie wegklikt met wijzigingen op het scherm, krijgt eerst de vraag van de browser, zoals bij de beoordeling.
  useEffect(() => {
    if (!gewijzigd) return undefined;
    const waarschuw = (gebeurtenis: BeforeUnloadEvent) => {
      gebeurtenis.preventDefault();
      gebeurtenis.returnValue = true;
    };
    window.addEventListener('beforeunload', waarschuw);
    return () => window.removeEventListener('beforeunload', waarschuw);
  }, [gewijzigd]);

  function meld(soort: 'info' | 'fout', tekst: string) {
    zetBericht({ soort, tekst });
    focusNa(BERICHT);
  }

  function weiger(uitkomst: Exclude<Jeugdhandeling<unknown>, { soort: 'gedaan' }>, nietGedaan: string) {
    if (uitkomst.soort !== 'ongeldig') return meld('fout', weigering(uitkomst, nietGedaan));
    const bijVeld = veldfoutVan(uitkomst.reden);
    if (bijVeld) {
      zetFout(bijVeld);
      zetBericht({ soort: 'fout', tekst: `${nietGedaan}. Kijk bij het veld wat er mis is.` });
      return focusNa(veldId(bijVeld.veld));
    }
    if (uitkomst.reden === 'onvolledig') {
      return meld('fout', `${nietGedaan}. ${watOntbreekt(uitkomst.ontbreekt)}`);
    }
    return meld('fout', `${nietGedaan}. ${waaromNietVaststellen(uitkomst.reden)}`);
  }

  /** Eén verzoek tegelijk; de knop blijft bij aria-disabled te gebruiken. */
  async function doe(
    werk: () => Promise<Jeugdhandeling<JeugdbesluitVoorbereiden>>,
    gedaan: (nieuw: JeugdbesluitVoorbereiden) => string,
    nietGedaan: string,
  ) {
    if (bezig) return;
    zetBezig(true);
    zetFout(undefined);
    zetBericht(undefined);
    const uitkomst = await werk().catch(() => undefined);
    zetBezig(false);
    if (uitkomst === undefined) return meld('fout', `${nietGedaan}. Probeer het opnieuw.`);
    if (uitkomst.soort !== 'gedaan') return weiger(uitkomst, nietGedaan);
    zetFormulier(formulierVan(uitkomst.antwoord));
    zetVersie(uitkomst.antwoord.versie);
    onVeranderd(uitkomst.antwoord);
    meld('info', gedaan(uitkomst.antwoord));
  }

  function opslaan(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const nietGedaan = 'Het concept is niet opgeslagen';
    const klopt = (reden: string) => weiger({ soort: 'ongeldig', reden, ontbreekt: [] }, nietGedaan);
    if (bezig) return;
    zetFout(undefined);
    if (formulier.uitkomst === '') return klopt('onbekende uitkomst');
    const invoer = invoerVan(formulier, formulier.uitkomst, besluit.verwijzing !== null);
    // Een getal dat geen getal is, kan niet eens naar de API; de rest toetst zij.
    if (invoer === 'geen volume') return klopt(VOLUME_FOUT);
    void doe(
      () => slaBesluitOp(aanvraag, versie, invoer),
      (nieuw) => `Het concept is opgeslagen als versie ${nieuw.versie}.`,
      nietGedaan,
    );
  }

  function aanbieden() {
    const nietGedaan = 'Het besluit is niet aangeboden';
    if (gewijzigd) return meld('fout', `${nietGedaan}: je hebt iets veranderd. Sla het concept eerst op.`);
    void doe(
      () => biedBesluitAan(aanvraag, versie),
      () => 'Het besluit is aangeboden. Een ander stelt het vast en maakt het bekend.',
      nietGedaan,
    );
  }

  const zet = (veld: Tekstveld) => (waarde: string) => {
    if (!bezig) zetFormulier((f) => ({ ...f, [veld]: waarde }));
  };
  const veld = (
    naam: Tekstveld,
    label: string,
    invoer: (koppeling: Veldkoppeling) => ReactNode,
    uitleg?: string,
  ): ReactNode => (
    <Veld
      id={veldId(naam)}
      label={label}
      {...(uitleg === undefined ? {} : { uitleg })}
      fout={fout?.veld === naam ? fout.tekst : undefined}
    >
      {invoer}
    </Veld>
  );
  const kort = (naam: Tekstveld, type: 'date' | 'text' | 'tel') => (koppeling: Veldkoppeling) => (
    <input
      type={type}
      {...(type === 'text' ? { inputMode: 'numeric' } : {})}
      {...(type === 'date' ? {} : { autoComplete: 'off' })}
      className="uitvoeringsplatform-veld__kort"
      {...koppeling}
      value={formulier[naam]}
      readOnly={bezig}
      onChange={(e) => zet(naam)(e.target.value)}
    />
  );
  const tekstvak = (naam: Tekstveld, regels: number) => (koppeling: Veldkoppeling) => (
    <textarea
      {...koppeling}
      rows={regels}
      value={formulier[naam]}
      readOnly={bezig}
      onChange={(e) => zet(naam)(e.target.value)}
    />
  );
  const lijst =
    (naam: Tekstveld, leeg: string, opties: readonly { waarde: string; label: string }[]) =>
    (koppeling: Veldkoppeling) => (
      <Keuzelijst koppeling={koppeling} leeg={leeg} opties={opties} gekozen={formulier[naam]} onKies={zet(naam)} />
    );
  const alsOpties = (waarden: readonly string[]) => waarden.map((w) => ({ waarde: w, label: w }));

  return (
    <>
      <EerstNodig punten={watEerstMoet(besluit, focusNa)} />
      <Schrijfindeling
        ernaast={
          <>
            <Kaart titel="Stand">
              <Paragraph>
                {standInWoorden(besluit)}
                {besluit.opgeslagenOp !== null && ` Versie ${versie}, opgeslagen op ${tijdstip(besluit.opgeslagenOp)}.`}
              </Paragraph>
              <dl className="uitvoeringsplatform-gegevens">
                <dt>{uiterlijkKop(verwijzing !== null)}</dt>
                <dd>{uitersteBeslisdatum(besluit.beslissing)}</dd>
                {besluit.uitstel.length > 0 && (
                  <>
                    <dt>Uitstel</dt>
                    <dd>
                      {besluit.uitstel.map((u) => (
                        <div key={`${u.eersteDag} ${u.laatsteDag} ${u.ingestemdOp}`}>
                          {uitstelInWoorden(u, 'ouder')}
                        </div>
                      ))}
                    </dd>
                  </>
                )}
              </dl>
              {nogTeDoen.length > 0 && <Paragraph>{watOntbreekt(nogTeDoen)}</Paragraph>}
            </Kaart>
            {verwijzing && (
              <Kaart titel="Wat de aanbieder vroeg">
                <dl className="uitvoeringsplatform-gegevens">
                  <Gevraagdregels gevraagd={verwijzing.gevraagd} />
                </dl>
                <Paragraph>
                  Ken je iets anders toe dan gevraagd, dan zet het systeem in het besluit wat de aanbieder vroeg. Leg in
                  de motivering uit waarom.
                </Paragraph>
              </Kaart>
            )}
            <VasteDelen kort vast={besluit.vast} />
          </>
        }
      >
        <Kaart titel="Wat je invult">
          <Paragraph>Je kunt opslaan als nog niet alles is ingevuld. Toekennen kan alleen in natura.</Paragraph>
          <form {...telt('jeugdbesluit')} noValidate onSubmit={opslaan} aria-label="Besluit">
            {verwijzing && (
              <Paragraph>
                Na een verwijzing kun je hier de gevraagde hulp toekennen. Een verzoek afwijzen kan nog niet in dit
                systeem.
              </Paragraph>
            )}
            {verwijzing === null && (
              <div id={veldId('uitkomst')} tabIndex={-1}>
                <Keuzegroep
                  id="jeugdbesluit-uitkomst"
                  legenda="Wat besluit de gemeente?"
                  indeling="horizontaal"
                  fout={fout?.veld === 'uitkomst' ? fout.tekst : undefined}
                  opties={uitkomsten.map((u) => ({ waarde: u, label: UITKOMSTNAAM[u] }))}
                  gekozen={formulier.uitkomst || undefined}
                  onKies={(uitkomst) => {
                    if (!bezig) zetFormulier((f) => ({ ...f, uitkomst }));
                  }}
                />
              </div>
            )}
            {besluit.uitkomst !== null && formulier.uitkomst !== besluit.uitkomst && (
              <Mededeling soort="neutraal">
                {besluit.uitkomst === 'toekenning' &&
                  'Sla je dit op, dan vervallen de aanbieder, de ingangsdatum, de einddatum en de omvang in het concept.'}
                {besluit.uitkomst === 'afwijzing' &&
                  'Sla je dit op, dan vervallen de gronden van de afwijzing in het concept.'}
                {besluit.uitkomst === 'niet behandelen' &&
                  'In het opgeslagen concept staat nog dat de gemeente de aanvraag niet behandelt.'}
              </Mededeling>
            )}
            {formulier.uitkomst === 'afwijzing' && (
              <Afwijzingvelden
                taal={JEUGD_AFWIJZING}
                mogelijk={besluit.afwijzingsgronden}
                formulier={formulier}
                fout={fout}
                onWijzig={(deel) => {
                  if (!bezig) zetFormulier((f) => ({ ...f, ...deel }));
                }}
              />
            )}
            {formulier.uitkomst === 'niet behandelen' && <NietBehandelenUitleg wie="ouder" />}
            {formulier.uitkomst === 'toekenning' && (
              <>
                {veld(
                  'aanbieder',
                  'Aanbieder',
                  lijst(
                    'aanbieder',
                    'Kies een aanbieder',
                    besluit.aanbieders.map((a) => ({
                      waarde: a.id,
                      label: [
                        a.naam,
                        a.eersteDag && `vanaf ${datum(a.eersteDag)}`,
                        a.laatsteDag && `tot en met ${datum(a.laatsteDag)}`,
                      ]
                        .filter(Boolean)
                        .join(', '),
                    })),
                  ),
                )}
                <Veldenrij>
                  {veld('ingangsdatum', 'Ingangsdatum', kort('ingangsdatum', 'date'))}
                  {veld('einddatum', 'Einddatum', kort('einddatum', 'date'))}
                </Veldenrij>
                <Datumcontrole
                  ingangsdatum={formulier.ingangsdatum}
                  einddatum={formulier.einddatum}
                  aanvraagdatum={besluit.datumVanOntvangst}
                />
                <Veldenrij>
                  {veld('volume', 'Omvang: volume', kort('volume', 'text'), 'Een heel getal, zoals 2.')}
                  {veld('eenheid', 'Omvang: eenheid', lijst('eenheid', 'Kies een eenheid', alsOpties(EENHEDEN)))}
                  {veld(
                    'frequentie',
                    'Omvang: frequentie',
                    lijst('frequentie', 'Kies een frequentie', alsOpties(FREQUENTIES)),
                  )}
                </Veldenrij>
              </>
            )}
            {veld(
              'motivering',
              'Motivering',
              tekstvak('motivering', 8),
              verwijzing
                ? 'Waarom de gemeente dit besluit neemt. Elke ouder met gezag leest dezelfde tekst. Schrijf niets op over een van de ouders.'
                : 'Waarom de gemeente dit besluit neemt. De ouder leest dit in het besluit. Schrijf niets op over de andere ouder.',
            )}
            {formulier.uitkomst === 'toekenning' && (
              <>
                {verwijzing &&
                  verwijzing.teKiezenGezagsdragers.length > 0 &&
                  veld(
                    'gezagsdrager',
                    'Welke ouder gaat als gezagsdrager mee naar de aanbieder?',
                    lijst(
                      'gezagsdrager',
                      'Laat het systeem kiezen',
                      verwijzing.teKiezenGezagsdragers.map(({ id, naam }) => ({ waarde: id, label: naam })),
                    ),
                    'De aanbieder kent nog geen ouder met gezag. Woont het kind bij één ouder, dan kiest het systeem die. Woont het bij allebei of bij geen van beiden, dan kies jij.',
                  )}
                {veld(
                  'telefoonOuder',
                  'Telefoonnummer van de ouder voor de aanbieder (optioneel)',
                  kort('telefoonOuder', 'tel'),
                  `Na het besluit krijgt de aanbieder een bericht met ${verwijzing ? 'één ouder' : 'de ouder'} als gezagsdrager${verwijzing ? ', tenzij hij die al kent' : ''}. Deelt de ouder een adres met het kind, dan gaat dat adres mee en is een nummer niet nodig. Vul alleen een nummer in dat nodig en veilig is om te delen.`,
                )}
                {veld(
                  'redenNietViaBerichtenverkeer',
                  'Reden om geen bericht naar de aanbieder te sturen (optioneel)',
                  tekstvak('redenNietViaBerichtenverkeer', 3),
                  'Alleen als een bericht de veiligheid ernstig in gevaar brengt. Vul je een reden in, dan gaat er na het besluit geen bericht en laat je de aanbieder zelf weten welke hulp is toegekend. De ouder leest de reden niet in het besluit.',
                )}
              </>
            )}
            <Opslagbalk
              opgeslagenOp={besluit.opgeslagenOp}
              gewijzigd={gewijzigd}
              uitkomst={
                <div role="status" id={BERICHT} tabIndex={-1}>
                  {bericht && <Mededeling soort={bericht.soort}>{bericht.tekst}</Mededeling>}
                </div>
              }
            >
              <Button type="submit" purpose="secondary" disabled={bezig}>
                Concept opslaan
              </Button>
              {(besluit.stand === 'concept' || besluit.stand === 'teruggestuurd') && (
                <Button type="button" purpose="primary" disabled={bezig} onClick={aanbieden}>
                  Aanbieden om vast te stellen
                </Button>
              )}
            </Opslagbalk>
          </form>
        </Kaart>
        {verwijzing === null && <JeugdReactiekaart besluit={besluit} onVeranderd={onVastgelegd} herlaad={herlaad} />}
        {besluit.aanvulling && (
          <JeugdAanvulkaart
            besluit={besluit}
            aanvulling={besluit.aanvulling}
            onVeranderd={onVastgelegd}
            herlaad={herlaad}
          />
        )}
      </Schrijfindeling>
      {/* Na een verwijzing is er geen ouder die aanvroeg: niemand om een aanvulling te vragen of die met uitstel kan instemmen (R-111). */}
      {verwijzing === null && (
        <Kaart titel="Minder vaak nodig">
          {magOmJeugdaanvullingVragen(besluit) && (
            <details>
              <summary>Om een aanvulling van de aanvraag vragen</summary>
              <JeugdaanvullingVragen besluit={besluit} onVeranderd={onVastgelegd} />
            </details>
          )}
          <details>
            <summary>Uitstel met instemming van de ouder</summary>
            <JeugdUitstelformulier besluit={besluit} onVeranderd={onVastgelegd} />
          </details>
        </Kaart>
      )}
    </>
  );
}
