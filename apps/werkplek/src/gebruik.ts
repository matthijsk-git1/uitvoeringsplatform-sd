import { useEffect, useState } from 'react';
import { z } from 'zod';
import type { Ik } from './bff/ik';
import { CSRF, redenVan422 } from './bff/basis';
import { haalStil, volgVerzoeken } from './sessie';

// Tellen of schermen en formulieren gebruikt worden (R-087, ADR-0054): welk scherm opende, aan welk formulier iemand begon, of opslaan lukte, en bij welk
// veld iemand stopte. Alleen namen uit de vaste lijst hieronder. Nooit wat er in een veld staat, bij welke zaak, van wie of hoe laat; er staat niets van in de
// browser. Zet de gemeente het niet aan, dan gaat er niets weg. Alles gebeurt hier, met luisteraars op het document: een scherm merkt er niets van, en
// mislukt het tellen, dan ziet niemand dat.
//
// Een formulier telt mee met `data-formulier="<naam>"` op het `<form>`. De API houdt dezelfde lijst (`apps/api/src/gebruik/domain/gebruik.ts`).

/** De rollen waarvan de schermen meetellen: die uit een team (R-010). */
export const TELROLLEN: readonly string[] = [
  'consulent',
  'teamleider',
  'jeugdconsulent',
  'jeugdteamleider',
  'inkomensconsulent',
  'inkomensteamleider',
];

interface Formulier {
  /** Het verzoek dat opslaat: de methode en het pad, met `*` op de plek van een ID. */
  readonly opslaan: readonly string[];
  /** Een verzoek van hetzelfde formulier dat nog niets opslaat. */
  readonly tussenstap?: string;
  /** Het begin van het `id` of de `name` van een veld, en welk onderdeel dat is. */
  readonly velden: Readonly<Record<string, string>>;
}

// Deze formulieren hebben bij de Wmo en bij Jeugd dezelfde velden.
const REACTIE_VRAGEN = { 'reactie-afwijking': 'wat er afwijkt', 'reactie-uiterlijk': 'laatste dag' };
const REACTIE_VASTLEGGEN = { 'reactie-dag': 'dag', 'reactie-weg': 'manier', 'reactie-inhoud': 'reactie' };
const AANVULLING_VRAGEN = { 'aanvulling-ontbreekt-': 'wat er ontbreekt', 'aanvulling-uiterlijk': 'laatste dag' };
const AANVULLING_VASTLEGGEN = { 'aanvulling-stuk': 'stuk', 'aanvulling-dag': 'dag', 'aanvulling-weg': 'manier' };
const UITSTEL = {
  'uitstel-ingestemd': 'dag van instemmen',
  'uitstel-weg': 'manier',
  'uitstel-eerste-dag': 'eerste dag',
  'uitstel-laatste-dag': 'laatste dag',
};

export const FORMULIEREN = {
  verslag: {
    opslaan: ['PUT /api/meldingen/*/verslag', 'POST /api/meldingen/*/verslag/correcties/*/verwerken'],
    velden: {
      'inhoud-': 'inhoud',
      'niet-van-toepassing-': 'niet van toepassing',
      'reden-': 'reden',
      'herkomst-': 'herkomst',
    },
  },
  'aanvraag registreren': {
    opslaan: ['POST /api/meldingen/*/aanvraag'],
    velden: { 'aanvraag-voorziening': 'voorziening', 'aanvraag-weg': 'manier', 'aanvraag-dag': 'dag van ontvangst' },
  },
  besluit: {
    opslaan: ['PUT /api/meldingen/*/beschikking/concept'],
    velden: {
      'concept-besluit': 'uitkomst',
      'concept-gronden': 'gronden',
      'concept-gevraagd': 'wat er gevraagd is',
      'concept-vraagdag': 'dagen van vragen',
      'concept-afwijkend': 'afwijkende gegevens',
      'concept-motivering': 'motivering',
      'concept-ingangsdatum': 'ingangsdatum',
      'concept-einddatum': 'einddatum',
      'concept-volume': 'omvang',
      'concept-eenheid': 'omvang',
      'concept-frequentie': 'omvang',
      'concept-niet-via-berichtenverkeer': 'reden buiten berichtenverkeer',
    },
  },
  'reactie vragen': {
    opslaan: ['POST /api/meldingen/*/beschikking/reactieverzoek'],
    velden: REACTIE_VRAGEN,
  },
  'reactie vastleggen': {
    opslaan: ['POST /api/meldingen/*/beschikking/reactie'],
    velden: REACTIE_VASTLEGGEN,
  },
  'aanvulling vragen': {
    opslaan: ['POST /api/meldingen/*/beschikking/aanvulverzoek'],
    velden: AANVULLING_VRAGEN,
  },
  'aanvulling vastleggen': {
    opslaan: ['POST /api/meldingen/*/beschikking/aanvulling'],
    velden: AANVULLING_VASTLEGGEN,
  },
  uitstel: { opslaan: ['POST /api/meldingen/*/beschikking/uitstel'], velden: UITSTEL },
  document: {
    opslaan: ['POST /api/meldingen/*/documenten'],
    velden: {
      'document-bestand': 'bestand',
      'document-soort': 'soort',
      'document-herkomst': 'herkomst',
      'document-omschrijving': 'omschrijving',
    },
  },
  contactmoment: {
    opslaan: ['POST /api/contactmomenten'],
    velden: {
      'contactmoment-kanaal': 'kanaal',
      'contactmoment-onderwerp': 'onderwerp',
      'contactmoment-bsn': 'bsn',
    },
  },
  jeugdbeoordeling: {
    opslaan: ['PUT /api/jeugd/aanvragen/*/beoordeling'],
    velden: {
      'beoordeling-hulpvraag': 'hulpvraag',
      'beoordeling-problemen': 'problemen',
      'beoordeling-nodigeHulp': 'nodige hulp',
      'beoordeling-eigenMogelijkheden': 'eigen mogelijkheden',
      'beoordeling-andereWet': 'andere wet',
      'beoordeling-betrokkenheidKind': 'betrokkenheid van het kind',
      'beoordeling-verantwoordelijke': 'verantwoordelijke',
    },
  },
  jeugdverwijzing: {
    opslaan: ['PUT /api/jeugd/aanvragen/*/verwijzing'],
    velden: {
      'toets-woonplaats': 'woonplaats',
      'toets-grond': 'grond',
      'toets-verwijzing': 'verwijzing',
      'toets-contract': 'contract',
      'toelichting-': 'toelichting',
    },
  },
  jeugdbesluit: {
    opslaan: ['PUT /api/jeugd/aanvragen/*/besluit'],
    velden: {
      'jeugdbesluit-uitkomst': 'uitkomst',
      'concept-gronden': 'gronden',
      'concept-gevraagd': 'wat er gevraagd is',
      'concept-vraagdag': 'dagen van vragen',
      'concept-afwijkend': 'afwijkende gegevens',
      'jeugdbesluit-aanbieder': 'aanbieder',
      'jeugdbesluit-ingangsdatum': 'ingangsdatum',
      'jeugdbesluit-einddatum': 'einddatum',
      'jeugdbesluit-volume': 'omvang',
      'jeugdbesluit-eenheid': 'omvang',
      'jeugdbesluit-frequentie': 'omvang',
      'jeugdbesluit-motivering': 'motivering',
      'jeugdbesluit-gezagsdrager': 'gezagsdrager',
      'jeugdbesluit-telefoonOuder': 'telefoonnummer van de ouder',
      'jeugdbesluit-redenNietViaBerichtenverkeer': 'reden buiten berichtenverkeer',
    },
  },
  'jeugdreactie vragen': {
    opslaan: ['POST /api/jeugd/aanvragen/*/besluit/reactieverzoek'],
    velden: REACTIE_VRAGEN,
  },
  'jeugdreactie vastleggen': {
    opslaan: ['POST /api/jeugd/aanvragen/*/besluit/reactie'],
    velden: REACTIE_VASTLEGGEN,
  },
  'jeugdaanvulling vragen': {
    opslaan: ['POST /api/jeugd/aanvragen/*/besluit/aanvulverzoek'],
    velden: AANVULLING_VRAGEN,
  },
  'jeugdaanvulling vastleggen': {
    opslaan: ['POST /api/jeugd/aanvragen/*/besluit/aanvulling'],
    velden: AANVULLING_VASTLEGGEN,
  },
  jeugduitstel: { opslaan: ['POST /api/jeugd/aanvragen/*/besluit/uitstel'], velden: UITSTEL },
  jeugddocument: {
    opslaan: ['POST /api/jeugd/aanvragen/*/documenten'],
    velden: { 'jeugddocument-bestand': 'bestand', 'jeugddocument-soort': 'soort' },
  },
  'papieren aanvraag': {
    opslaan: ['POST /api/inkomen/papieren-aanvragen'],
    velden: {
      'papier-scan': 'scan',
      'papier-weg': 'manier',
      'papier-dag': 'dag van ontvangst',
      'papier-leefvorm': 'leefvorm',
      'papier-inkomen': 'inkomen',
      'papier-bedrag-inkomen': 'inkomen',
      'papier-vermogen': 'vermogen',
      'papier-bedrag-vermogen': 'vermogen',
      'papier-rekening': 'rekeningnummer',
      'papier-afzender': 'afzender',
      'papier-kantoor': 'afzender',
      'papier-betaling': 'afzender',
    },
  },
  bijstandsbeoordeling: {
    opslaan: ['PUT /api/inkomen/aanvragen/*/beoordeling'],
    velden: {
      'vraag-kosten': 'kosten',
      'vraag-noodzaak': 'noodzaak',
      'vraag-omstandigheden': 'omstandigheden',
      'vraag-uitzondering': 'uitzondering',
      'toelichting-kosten': 'kosten',
      'toelichting-noodzaak': 'noodzaak',
      'toelichting-omstandigheden': 'omstandigheden',
      'toelichting-uitzondering': 'uitzondering',
    },
  },
  bijstandsfeit: {
    opslaan: ['POST /api/inkomen/aanvragen/*/feiten'],
    velden: {
      'feit-leefvorm-keuze': 'leefvorm',
      'feit-keuze': 'keuze',
      'feit-bedrag': 'bedrag',
      'feit-bekend': 'dag bekend',
    },
  },
  bijstandsberekening: {
    opslaan: ['POST /api/inkomen/aanvragen/*/berekening'],
    tussenstap: 'POST /api/inkomen/aanvragen/*/proefberekening',
    velden: { 'andere-': 'andere kosten', 'eerdere-': 'eerdere kosten', verlaging: 'lagere draagkracht' },
  },
  bijstandsbesluit: {
    opslaan: ['PUT /api/inkomen/aanvragen/*/besluit'],
    velden: {
      'niet-behandelen': 'niet behandelen',
      drempelkeuze: 'drempelbedrag',
      afwijken: 'afwijken',
      afwijkbedrag: 'afwijken',
      afwijkreden: 'afwijken',
      motivering: 'motivering',
    },
  },
  bijstandsvervolgbesluit: {
    opslaan: ['PUT /api/inkomen/aanvragen/*/vervolgbesluit'],
    velden: {
      'vervolgbesluit-keuze': 'keuze',
      'vervolgbesluit-bedrag': 'bedrag',
      'vervolgbesluit-motivering': 'motivering',
    },
  },
} as const satisfies Readonly<Record<string, Formulier>>;

export type Formuliernaam = keyof typeof FORMULIEREN;

/** Voor `<form {...telt('besluit')}>`: een verkeerde naam faalt al bij de typecheck. */
export const telt = (naam: Formuliernaam) => ({ 'data-formulier': naam });

/** Welk formulier en welk onderdeel bij dit veld hoort; undefined als het nergens bij hoort. */
export function plekVan(veld: EventTarget | null): { formulier: Formuliernaam; onderdeel?: string } | undefined {
  if (!(veld instanceof Element)) return undefined;
  const naam = veld.closest('form[data-formulier]')?.getAttribute('data-formulier') ?? '';
  if (!Object.hasOwn(FORMULIEREN, naam)) return undefined;
  const formulier = naam as Formuliernaam;
  const namen = [veld.id, veld.getAttribute('name') ?? ''];
  const onderdeel = Object.entries(FORMULIEREN[formulier].velden).find(([begin]) =>
    namen.some((n) => n.startsWith(begin)),
  )?.[1];
  return onderdeel === undefined ? { formulier } : { formulier, onderdeel };
}

const past = (vorm: string, verzoek: string) => {
  const delen = verzoek.split('/');
  const verwacht = vorm.split('/');
  return delen.length === verwacht.length && verwacht.every((deel, i) => deel === '*' || deel === delen[i]);
};

const standSchema = z.object({ tellen: z.boolean() });

type Gebeurtenis =
  | { soort: 'geopend'; scherm: string }
  | { soort: 'begonnen' | 'opgeslagen'; formulier: Formuliernaam }
  | { soort: 'gestopt' | 'tegengehouden'; formulier: Formuliernaam; bij: string };

function stuur(gebeurtenis: Gebeurtenis): void {
  void haalStil('/api/gebruik', {
    method: 'POST',
    headers: { ...CSRF, 'Content-Type': 'application/json' },
    body: JSON.stringify(gebeurtenis),
    // Ook als het scherm net dichtgaat.
    keepalive: true,
  });
}

/** Waarom opslaan niet lukte, als vaste waarde; de API maakt van een onbekende reden `anders`. */
async function waarom(antwoord: Response | undefined): Promise<string> {
  if (antwoord === undefined) return 'storing';
  if (antwoord.status === 503) return 'even bezet';
  if (antwoord.status >= 500) return 'storing';
  if (antwoord.status !== 409 && antwoord.status !== 422) return 'anders';
  // Langer dan de API aanneemt, is geen vaste reden.
  const reden = await redenVan422(antwoord);
  return reden === '' || reden.length > 100 ? 'anders' : reden;
}

/** Eén keer beginnen aan een formulier, tot opslaan lukt, het formulier van het scherm verdwijnt of het scherm dichtgaat. */
interface Poging {
  readonly formulier: Formuliernaam;
  laatste?: string;
  /** Er is op opslaan gedrukt, en er ging nog geen verzoek weg. */
  gedrukt: boolean;
}

/** Telt de formulieren op dit scherm. Geeft terug hoe het weer stopt. */
function volgFormulieren(): () => void {
  // Per formulier dat er staat, niet per naam: wie annuleert en op hetzelfde scherm opnieuw begint, doet een nieuwe poging.
  const pogingen = new Map<Element, Poging>();

  /** Het vorige drukken op opslaan leverde geen verzoek op: het scherm hield het zelf tegen. */
  function sluitDrukkenAf(poging: Poging) {
    if (poging.gedrukt) stuur({ soort: 'tegengehouden', formulier: poging.formulier, bij: 'niet compleet' });
    poging.gedrukt = false;
  }

  function stopPoging(form: Element, poging: Poging) {
    sluitDrukkenAf(poging);
    if (poging.laatste !== undefined) {
      stuur({ soort: 'gestopt', formulier: poging.formulier, bij: poging.laatste });
    }
    pogingen.delete(form);
  }

  function bijInvoer({ target }: Event) {
    const plek = plekVan(target);
    const form = target instanceof Element && target.closest('form');
    if (!plek || !form) return;
    for (const [ander, poging] of pogingen) if (!ander.isConnected) stopPoging(ander, poging);
    let poging = pogingen.get(form);
    if (poging) sluitDrukkenAf(poging);
    else {
      poging = { formulier: plek.formulier, gedrukt: false };
      pogingen.set(form, poging);
      stuur({ soort: 'begonnen', formulier: plek.formulier });
    }
    if (plek.onderdeel !== undefined) poging.laatste = plek.onderdeel;
  }

  function bijOpslaan({ target }: Event) {
    const poging = target instanceof Element && pogingen.get(target);
    if (!poging) return;
    sluitDrukkenAf(poging);
    poging.gedrukt = true;
  }

  function bijSluiten() {
    for (const [form, poging] of pogingen) stopPoging(form, poging);
  }

  const stopVolgen = volgVerzoeken((methode, adres) => {
    const verzoek = `${methode} ${adres.split('?')[0]}`;
    // Staat hetzelfde formulier er twee keer, dan hoort het verzoek bij het formulier waar op opslaan is gedrukt.
    const opVolgorde = [...pogingen].sort(([, a], [, b]) => Number(b.gedrukt) - Number(a.gedrukt));
    for (const [form, poging] of opVolgorde) {
      const { formulier } = poging;
      const { opslaan, ...rest }: Formulier = FORMULIEREN[formulier];
      const slaatOp = opslaan.some((vorm) => past(vorm, verzoek));
      if (!slaatOp && !(rest.tussenstap && past(rest.tussenstap, verzoek))) continue;
      poging.gedrukt = false;
      return (antwoord) => {
        if (!antwoord?.ok) {
          void waarom(antwoord?.clone()).then((bij) => stuur({ soort: 'tegengehouden', formulier, bij }));
        } else if (slaatOp) {
          pogingen.delete(form);
          stuur({ soort: 'opgeslagen', formulier });
        }
      };
    }
    return undefined;
  });

  // Bij het vangen, dus vóór het scherm zelf: het verzoek van opslaan vertrekt daarna.
  const luisteraars = [
    ['input', bijInvoer],
    ['change', bijInvoer],
    ['submit', bijOpslaan],
  ] as const;
  for (const [soort, luisteraar] of luisteraars) document.addEventListener(soort, luisteraar, true);
  window.addEventListener('pagehide', bijSluiten);
  return () => {
    stopVolgen();
    for (const [soort, luisteraar] of luisteraars) document.removeEventListener(soort, luisteraar, true);
    window.removeEventListener('pagehide', bijSluiten);
  };
}

/** Telt dit scherm (het pad uit `App.tsx`) en de formulieren erop, als de gemeente dat aanzette. Geeft terug of er geteld wordt: dat staat bij de uitleg. */
export function useGebruik(ik: Ik, scherm: string | undefined): boolean {
  const [geteld, zetGeteld] = useState<string>();
  const magTellen = ik.rollen.some((rol) => TELROLLEN.includes(rol));
  useEffect(() => {
    if (scherm === undefined || !magTellen) return undefined;
    let stop: (() => void) | undefined;
    let weg = false;
    void haalStil('/api/gebruik')
      .then(async (antwoord) => antwoord?.ok && standSchema.parse(await antwoord.json()).tellen)
      .catch(() => false)
      .then((aan) => {
        if (weg) return;
        zetGeteld(aan ? scherm : undefined);
        if (!aan) return;
        stuur({ soort: 'geopend', scherm });
        stop = volgFormulieren();
      });
    return () => {
      weg = true;
      stop?.();
    };
  }, [scherm, magTellen]);
  return scherm !== undefined && geteld === scherm;
}
