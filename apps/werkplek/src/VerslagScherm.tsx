import type { Zaakkop } from './bff/werkvoorraad';
import { type WmozaakInDeKop, WmoZaakkop } from './Zaakkop';
import { ConceptVergelijken, sessieVerlopen, toegangVerloren } from './ConceptVergelijken';
import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import { correctieverzoekAnker } from './anker';
import { BffFout } from './bff/basis';
import {
  type Delen,
  deelVerslag,
  haalVerslag,
  type Letter,
  neemCorrectieNietOver,
  type NietOvernemen,
  type Onderwerp,
  type OnderwerpInvoer,
  slaConceptOp,
  type Verslag,
  type Verstrekt,
  type Verwerken,
  verwerkCorrectie,
} from './bff/verslag';
import { dagInNederland, tijdstip } from './opmaak';
import { Opslagbalk, Schrijfindeling } from './Schrijfscherm';
import {
  type Afhandeling,
  Correcties,
  heeftOpenVerzoek,
  knopBevestigNietOvernemen,
  knopNietOvernemen,
  knopVerwerken,
  kopVanVerzoek,
  MetDeInwoner,
  naNietOvernemen,
  naVerwerken,
  veldUitleg,
  verzoekenVan,
} from './VerslagCorrecties';
import { telt } from './gebruik';
import './verslag.css';

// Het verslag van het onderzoek (W4; R-012, R-014, ADR-0028): het concept lezen en opslaan, en delen met de inwoner
// (plan-werkplek-zaak-en-verslag.md, stap 2 en 3). De zeven onderwerpen heten "Onderwerp a" tot en met "g", met de
// wettekst uit de API als uitleg (besluit 2). Opslaan is een knop, geen automatisch opslaan: elke keer opslaan is
// één auditregel. Het scherm stuurt wat er staat en toetst zelf niets: of een onderwerp klopt (inhoud, of niet van
// toepassing met een reden, nooit beide; de grenzen), zegt de API met een 422.
// Delen verstrekt wat is opgeslagen (R-014), na een bevestiging, want het kan niet terug [P]. Staat er iets op het
// scherm dat nog niet is opgeslagen, dan zegt het scherm dat eerst opslaan nodig is en stuurt het niets: zo is één
// klik één aanroep. Een weigering toont het scherm aan de hand van het veld `reden`, nooit van de zin (besluit 1).
// Na het delen (stap 4): de versies met de reactie, en de correctieverzoeken (`VerslagCorrecties.tsx`). Staat er een
// verzoek open, dan gaat het formulier weer open; verwerken stuurt de onderwerpen zoals ze op het scherm staan en maakt
// er een nieuwe versie van, niet overnemen vraagt een uitleg (R-017). Eén klik is één aanroep; na een gelukte
// afhandeling haalt het scherm het verslag niet opnieuw op, na 409 en geen duidelijk antwoord wel.
// Wie wegklikt terwijl er wijzigingen op het scherm staan die nog niet zijn opgeslagen, krijgt eerst de vraag van de
// browser of hij de pagina wil verlaten (#272).

/** Een onderwerp zoals het in het formulier staat. */
interface Invoer {
  inhoud: string;
  nietVanToepassing: boolean;
  reden: string;
  herkomst: string;
}

type Stand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; verslag: Verslag; invoer: Record<Letter, Invoer> }
  | { soort: 'gesloten' }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

type Bericht = { soort: 'opgeslagen' } | { soort: 'fout'; tekst: ReactNode } | null;

/** Wat het scherm na delen zegt: een bevestiging in het live-gebied, of een fout. */
type Deelbericht = { soort: 'gelukt'; tekst: string } | { soort: 'fout'; tekst: ReactNode } | null;

/** Waar delen staat: de knop, of de vraag of je het zeker weet. */
type Delenstap = 'knop' | 'bevestigen';

/** Wat het scherm na het afhandelen van een correctieverzoek zegt. */
type Correctiebericht = { soort: 'gelukt'; tekst: string } | { soort: 'fout'; tekst: ReactNode } | null;

const DELEN_KNOP = 'verslag-delen';
const GELUKT = 'verslag-gedeeld';
const AFGEHANDELD = 'correctie-afgehandeld';
/**
 * De kop van het scherm: de vaste plek voor de focus als het element waar die heen moest, er niet (meer) is. Zo valt
 * de focus nooit op de pagina, ook niet als het scherm na opnieuw ophalen anders is dan verwacht (review #247, M2).
 */
const KOP = 'verslag-kop';

const lijst = new Intl.ListFormat('nl-NL', { type: 'conjunction' });
function invoerVan(onderwerpen: readonly Onderwerp[]): Record<Letter, Invoer> {
  return Object.fromEntries(
    onderwerpen.map((o) => [
      o.letter,
      {
        inhoud: o.inhoud ?? '',
        nietVanToepassing: o.nietVanToepassingReden !== null,
        reden: o.nietVanToepassingReden ?? '',
        herkomst: o.herkomst ?? '',
      },
    ]),
  ) as Record<Letter, Invoer>;
}

/** Wat er op het scherm staat, voor `PUT`: de reden alleen als "niet van toepassing" aan staat. */
function verzoekVan(letter: Letter, { inhoud, nietVanToepassing, reden, herkomst }: Invoer): OnderwerpInvoer {
  return nietVanToepassing ? { letter, inhoud, nietVanToepassing: { reden }, herkomst } : { letter, inhoud, herkomst };
}

/**
 * Of er iets op het scherm staat dat nog niet is opgeslagen: wat opslaan zou sturen, tegen wat de API het laatst gaf.
 * Niet van toepassing aan en weer uit met dezelfde reden is dus geen wijziging.
 */
function nietOpgeslagen(verslag: Verslag, invoer: Record<Letter, Invoer>): boolean {
  const opgeslagen = invoerVan(verslag.onderwerpen);
  return verslag.onderwerpen.some(
    ({ letter }) =>
      JSON.stringify(verzoekVan(letter, invoer[letter])) !== JSON.stringify(verzoekVan(letter, opgeslagen[letter])),
  );
}

/** Het verslag na delen, zonder het opnieuw op te halen: dat zou een tweede auditregel zijn. */
function naDelen(verslag: Verslag, verstrekt: Verstrekt): Verslag {
  return {
    ...verslag,
    verslag: verstrekt.verslag,
    status: 'verstrekt',
    versies: [
      ...verslag.versies.map((v) => ({ ...v, status: 'vervangen' as const })),
      {
        versie: verstrekt.versie,
        verstrektOp: verstrekt.verstrektOp,
        verstrektAan: verstrekt.verstrektAan,
        reactie: null,
        correctieverzoeken: [],
        status: 'verstrekt',
      },
    ],
  };
}

/**
 * Met het delen is het onderzoek uitgevoerd (R-013); loopt de beslistermijn al, dan blijft die staan. Op een peildatum
 * van vóór die dag is het dat nog niet, net als in de API (R-002).
 */
const kopNaDelen = (kop: Zaakkop, verstrektOp: string, peildatum: string | undefined): Zaakkop =>
  kop.termijn === 'onderzoekstermijn' && (peildatum === undefined || dagInNederland(verstrektOp) <= peildatum)
    ? { ...kop, termijnstatus: 'onderzoek uitgevoerd' }
    : kop;

/**
 * Zet na de volgende render de focus op het eerste element dat er is, van de ID's in deze volgorde: een knop die dan
 * weer aan staat, of een veld met een fout. Is er geen van alle, dan op de kop van het scherm. Een knop die weggaat
 * terwijl hij de focus heeft, laat de focus anders op de pagina vallen (WCAG 2.4.3).
 */
function useFocusNa(): (...elementIds: string[]) => void {
  const [doel, zetDoel] = useState<{ elementIds: readonly string[] } | null>(null);
  useEffect(() => {
    if (!doel) return;
    const gevonden = [...doel.elementIds, KOP].map((id) => document.getElementById(id)).find((e) => e !== null);
    gevonden?.focus();
  }, [doel]);
  return useCallback((...elementIds: string[]) => zetDoel({ elementIds }), []);
}

/** De API beslist of je het verslag mag zien; niet toegewezen is hetzelfde als niet gevonden (ADR-0020). */
export function VerslagScherm({ id, peildatum }: { id: string; peildatum: string | undefined }) {
  const [nieuw, zetNieuw] = useState<Verslag>();
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState<Bericht>(null);
  const [bezig, zetBezig] = useState(false);
  const [delenstap, zetDelenstap] = useState<Delenstap>('knop');
  const [deelbericht, zetDeelbericht] = useState<Deelbericht>(null);
  /** De onderwerpen die bij de laatste keer delen leeg waren; elk krijgt een fout aan het veld. */
  const [leeg, zetLeeg] = useState<readonly Letter[]>([]);
  /** Het onderwerp dat bij de laatste keer verwerken niet klopte (`onderwerp` in de 422): de fout aan dat veld. */
  const [ongeldig, zetOngeldig] = useState<Letter | null>(null);
  const [afhandeling, zetAfhandeling] = useState<Afhandeling | null>(null);
  const [correctiebericht, zetCorrectiebericht] = useState<Correctiebericht>(null);
  const focusNa = useFocusNa();

  /** De kop van de zaak zoals ze bij het laatste ophalen was; opslaan en verwerken veranderen hem niet. */
  const [zaak, zetZaak] = useState<WmozaakInDeKop>();
  const haal = useCallback(async () => {
    const verslag = await haalVerslag(id, peildatum);
    if (verslag) zetZaak(verslag);
    return verslag;
  }, [id, peildatum]);

  /** Haalt het verslag (opnieuw) op en zet het formulier; geeft wat de API gaf, of undefined als dat niet lukte. */
  const laad = useCallback(async (): Promise<Verslag | undefined> => {
    try {
      const verslag = await haal();
      zetStand(
        verslag ? { soort: 'gevonden', verslag, invoer: invoerVan(verslag.onderwerpen) } : { soort: 'niet gevonden' },
      );
      return verslag;
    } catch (fout) {
      zetStand(fout instanceof BffFout && fout.status === 404 ? { soort: 'niet gevonden' } : { soort: 'fout' });
      return undefined;
    }
  }, [haal]);

  useEffect(() => {
    void laad();
  }, [laad]);

  // Opent iemand het verslag met het anker van een correctieverzoek (de link van de taak op de zaak), dan gaat de focus
  // naar dat verzoek, één keer, als het er staat.
  const naarAnker = useRef(true);
  useEffect(() => {
    if (stand.soort === 'laden' || !naarAnker.current) return;
    naarAnker.current = false;
    const anker = decodeURIComponent(window.location.hash.slice(1));
    const verzoek =
      stand.soort === 'gevonden'
        ? verzoekenVan(stand.verslag).find(({ verzoek: v }) => correctieverzoekAnker(v.id) === anker)
        : undefined;
    if (verzoek) focusNa(kopVanVerzoek(verzoek.verzoek.id));
  }, [stand, focusNa]);

  // Tijdens het opslaan staan de velden op alleen-lezen: het antwoord van de API vervangt daarna het formulier, en
  // wat je intussen typte, ging anders stil verloren (dreigingsmodel verslag T2).
  const opSlot = stand.soort === 'gevonden' && naHetDelen(stand.verslag) && !heeftOpenVerzoek(stand.verslag);
  const alleenLezen = bezig || opSlot;

  const wijzigingen = stand.soort === 'gevonden' && !opSlot && nietOpgeslagen(stand.verslag, stand.invoer);
  useWaarschuwBijVertrek(wijzigingen || nieuw !== undefined || Boolean(afhandeling?.uitleg));

  function wijzig(letter: Letter, wijziging: Partial<Invoer>) {
    if (alleenLezen) return;
    zetStand((huidig) =>
      huidig.soort === 'gevonden'
        ? { ...huidig, invoer: { ...huidig.invoer, [letter]: { ...huidig.invoer[letter], ...wijziging } } }
        : huidig,
    );
  }

  function sluitFormulier() {
    zetAfhandeling(null);
    zetStand({ soort: 'gesloten' });
  }

  async function opslaan(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (stand.soort !== 'gevonden' || alleenLezen || nieuw) return;
    zetBezig(true);
    zetBericht(null);
    zetDeelbericht(null);
    zetCorrectiebericht(null);
    const uitkomst = await slaConceptOp(
      id,
      stand.verslag.onderwerpen.map(({ letter }) => verzoekVan(letter, stand.invoer[letter])),
      stand.verslag.conceptversie,
    );
    if (uitkomst.uitkomst === 'opgeslagen') {
      // Wat de API bewaarde, zonder spaties aan begin en eind.
      const verslag = uitkomst.verslag;
      zetStand({ soort: 'gevonden', verslag, invoer: invoerVan(verslag.onderwerpen) });
      zetBericht({ soort: 'opgeslagen' });
      // Wat bij delen leeg was, zegt het volgende delen opnieuw; na opslaan klopt het misschien niet meer.
      zetLeeg([]);
      zetOngeldig(null);
    } else if (uitkomst.uitkomst === 'concept veranderd') {
      try {
        const actueel = await haal();
        if (actueel) zetNieuw(actueel);
        else sluitFormulier();
      } catch (fout) {
        if (sessieVerlopen(fout)) zetBericht({ soort: 'fout', tekst: foutbij({ uitkomst: 'sessie verlopen' }) });
        else if (toegangVerloren(fout)) sluitFormulier();
        else
          zetBericht({
            soort: 'fout',
            tekst:
              'Het concept is gewijzigd. Vergelijken lukt nu niet. Je invoer is niet opgeslagen. Probeer het opnieuw.',
          });
      }
    } else if (uitkomst.uitkomst === 'niet gevonden') {
      sluitFormulier();
    } else {
      zetBericht({ soort: 'fout', tekst: foutbij(uitkomst) });
    }
    zetBezig(false);
  }

  function gaVerder(actueel: Verslag, behoud: boolean) {
    if (stand.soort !== 'gevonden') return;
    zetStand({ soort: 'gevonden', verslag: actueel, invoer: behoud ? stand.invoer : invoerVan(actueel.onderwerpen) });
    zetNieuw(undefined);
    zetCorrectiebericht(null);
    zetDelenstap('knop');
    zetLeeg([]);
    zetOngeldig(null);
    focusNa('inhoud-a');
  }

  /** De knop Delen: eerst de vraag, of eerst opslaan als er iets op het scherm staat dat nog niet is opgeslagen. */
  function vraagOmTeDelen() {
    if (stand.soort !== 'gevonden' || bezig) return;
    zetBericht(null);
    if (nietOpgeslagen(stand.verslag, stand.invoer)) {
      zetDeelbericht({ soort: 'fout', tekst: EERST_OPSLAAN });
      return;
    }
    zetDeelbericht(null);
    zetDelenstap('bevestigen');
  }

  function annuleer() {
    zetDelenstap('knop');
    focusNa(DELEN_KNOP);
  }

  /** Ja, delen: één aanroep. Wat de API deelt, is wat is opgeslagen; daarom eerst nog eens kijken of dat zo is. */
  async function deel() {
    if (stand.soort !== 'gevonden' || bezig) return;
    zetBericht(null);
    if (nietOpgeslagen(stand.verslag, stand.invoer)) {
      zetDelenstap('knop');
      zetDeelbericht({ soort: 'fout', tekst: EERST_OPSLAAN });
      focusNa(DELEN_KNOP);
      return;
    }
    zetBezig(true);
    zetDeelbericht(null);
    const uitkomst = await deelVerslag(id, stand.verslag.bijgewerkt);
    zetDelenstap('knop');
    zetLeeg(uitkomst.uitkomst === 'leeg onderwerp' ? uitkomst.leeg : []);
    zetOngeldig(null);
    if (uitkomst.uitkomst === 'gedeeld') {
      const { versie, verstrektOp } = uitkomst.verstrekt;
      zetStand((huidig) =>
        huidig.soort === 'gevonden' ? { ...huidig, verslag: naDelen(huidig.verslag, uitkomst.verstrekt) } : huidig,
      );
      zetZaak((huidig) => huidig && { ...huidig, zaakkop: kopNaDelen(huidig.zaakkop, verstrektOp, peildatum) });
      zetDeelbericht({
        soort: 'gelukt',
        tekst: `Het verslag is gedeeld met de inwoner: versie ${versie}, op ${tijdstip(verstrektOp)}.`,
      });
      focusNa(GELUKT);
    } else if (uitkomst.uitkomst === 'al gedeeld') {
      // Wat er gedeeld is, weet alleen de API: opnieuw ophalen, zoals de documenten na een 409.
      zetDeelbericht({
        soort: 'gelukt',
        tekst: 'Het verslag was al gedeeld met de inwoner; het is opnieuw opgehaald.',
      });
      await laad();
      focusNa(GELUKT);
    } else if (uitkomst.uitkomst === 'concept veranderd') {
      // Besluit B5 (#257): een ander tabblad of een collega sloeg intussen op. Opnieuw ophalen, zodat op het scherm staat
      // wat delen zou delen; de consulent beslist daarna opnieuw (dreigingsmodel verslag T2).
      const opnieuw = await laad();
      zetDeelbericht({ soort: 'fout', tekst: opnieuw ? CONCEPT_VERANDERD_DELEN : nietGedeeld(uitkomst) });
      focusNa(DELEN_KNOP);
    } else if (uitkomst.uitkomst === 'onzeker') {
      // Geen duidelijk antwoord: opnieuw ophalen. Is het toch gedeeld, dan is dat hetzelfde als al gedeeld: de
      // bevestiging, en het scherm op slot. Anders zegt het scherm dat het niet gedeeld is (review #247, M2).
      const opnieuw = await laad();
      if (opnieuw?.status === 'verstrekt') {
        zetDeelbericht({
          soort: 'gelukt',
          tekst:
            'Er kwam geen duidelijk antwoord, maar het verslag is gedeeld met de inwoner; het is opnieuw opgehaald.',
        });
        focusNa(GELUKT);
      } else {
        zetDeelbericht({ soort: 'fout', tekst: opnieuw ? NA_ONZEKER_NIET_GEDEELD : nietGedeeld(uitkomst) });
        focusNa(DELEN_KNOP);
      }
    } else {
      zetDeelbericht({ soort: 'fout', tekst: nietGedeeld(uitkomst) });
      // Bij lege onderwerpen naar het eerste lege veld; anders terug naar de knop.
      focusNa(uitkomst.uitkomst === 'leeg onderwerp' ? `inhoud-${uitkomst.leeg[0] ?? 'a'}` : DELEN_KNOP);
    }
    zetBezig(false);
  }

  /** Verwerken of niet overnemen beginnen: de vraag, of het veld voor de uitleg. */
  function beginAfhandeling(verzoek: string, stap: Afhandeling['stap']) {
    // Een knop die uit staat, blijft klikbaar (aria-disabled): tijdens het vergelijken begint er niets nieuws.
    if (bezig || nieuw) return;
    zetCorrectiebericht(null);
    zetAfhandeling({ verzoek, stap, uitleg: '', uitlegFout: false });
  }

  function annuleerAfhandeling() {
    if (!afhandeling) return;
    const { verzoek, stap } = afhandeling;
    zetAfhandeling(null);
    focusNa(stap === 'verwerken' ? knopVerwerken(verzoek) : knopNietOvernemen(verzoek));
  }

  /**
   * Haalt het verslag opnieuw op na 409 of geen duidelijk antwoord. Staat er dan nog een verzoek open, dan blijft wat
   * de consulent typte op het scherm staan; anders is het formulier op slot en staat er wat de API gaf. Lukt ophalen
   * niet (een fout, of 404), dan blijft het scherm zoals het was, met de invoer: anders ging die verloren, terwijl
   * verwerken juist stuurt wat op het scherm staat (review #251, M1). Geeft undefined als ophalen niet lukte.
   *
   * Is het concept intussen elders opgeslagen en wijkt de invoer daarvan af, dan vergelijkt de consulent eerst, zoals
   * bij opslaan (AUD-021). Nam het scherm de nieuwe versie stil over, dan overschreef een gewone klik op Opslaan de
   * tekst van de collega zonder dat die in beeld was geweest.
   */
  async function herlaad(): Promise<{ verslag: Verslag; vergelijken: boolean } | undefined> {
    if (stand.soort !== 'gevonden') return undefined;
    const { verslag: vorige, invoer } = stand;
    const opnieuw = await haal().catch(() => undefined);
    if (opnieuw === undefined) return undefined;
    if (opnieuw.conceptversie !== vorige.conceptversie && nietOpgeslagen(opnieuw, invoer)) {
      // De versies en de verzoeken zoals ze nu zijn; het concept zelf pas na de keuze van de consulent (`gaVerder`).
      const { conceptversie, bijgewerkt, onderwerpen } = vorige;
      zetStand({ soort: 'gevonden', verslag: { ...opnieuw, conceptversie, bijgewerkt, onderwerpen }, invoer });
      zetNieuw(opnieuw);
      return { verslag: opnieuw, vergelijken: true };
    }
    zetStand({
      soort: 'gevonden',
      verslag: opnieuw,
      invoer: heeftOpenVerzoek(opnieuw) ? invoer : invoerVan(opnieuw.onderwerpen),
    });
    return { verslag: opnieuw, vergelijken: false };
  }

  /** Ja, verwerken: één aanroep met de zeven onderwerpen zoals ze op het scherm staan (R-017). */
  async function verwerk(verzoek: string) {
    if (stand.soort !== 'gevonden' || bezig || nieuw) return;
    zetBezig(true);
    zetBericht(null);
    zetCorrectiebericht(null);
    const uitkomst = await verwerkCorrectie(
      id,
      verzoek,
      stand.verslag.onderwerpen.map(({ letter }) => verzoekVan(letter, stand.invoer[letter])),
      stand.verslag.bijgewerkt,
    );
    zetLeeg(uitkomst.uitkomst === 'leeg onderwerp' ? uitkomst.leeg : []);
    zetOngeldig(uitkomst.uitkomst === 'ongeldig onderwerp' ? uitkomst.onderwerp : null);
    if (uitkomst.uitkomst === 'verwerkt') {
      const { versie, verstrektOp } = uitkomst.verwerkt;
      zetAfhandeling(null);
      zetStand((huidig) =>
        huidig.soort === 'gevonden' ? { ...huidig, verslag: naVerwerken(huidig.verslag, uitkomst.verwerkt) } : huidig,
      );
      zetCorrectiebericht({
        soort: 'gelukt',
        tekst: `Het correctieverzoek is verwerkt: versie ${versie} is gedeeld met de inwoner op ${tijdstip(verstrektOp)}.`,
      });
      focusNa(AFGEHANDELD);
    } else {
      // Terug naar de knoppen; bij lege onderwerpen de focus naar het eerste lege veld, bij een onderwerp dat niet
      // klopt naar dat onderwerp.
      zetAfhandeling(null);
      await nietAfgehandeld(
        verzoek,
        uitkomst,
        uitkomst.uitkomst === 'leeg onderwerp'
          ? `inhoud-${uitkomst.leeg[0] ?? 'a'}`
          : uitkomst.uitkomst === 'ongeldig onderwerp' && uitkomst.onderwerp !== null
            ? `inhoud-${uitkomst.onderwerp}`
            : knopVerwerken(verzoek),
      );
    }
    zetBezig(false);
  }

  /** Niet overnemen, met deze uitleg: één aanroep. De API toetst de uitleg. */
  async function neemNietOver(verzoek: string) {
    if (stand.soort !== 'gevonden' || bezig || nieuw || afhandeling?.verzoek !== verzoek) return;
    zetBezig(true);
    zetBericht(null);
    zetCorrectiebericht(null);
    const uitkomst = await neemCorrectieNietOver(id, verzoek, afhandeling.uitleg);
    if (uitkomst.uitkomst === 'niet overgenomen') {
      zetAfhandeling(null);
      zetStand((huidig) =>
        huidig.soort === 'gevonden'
          ? { ...huidig, verslag: naNietOvernemen(huidig.verslag, uitkomst.nietOvergenomen) }
          : huidig,
      );
      zetCorrectiebericht({
        soort: 'gelukt',
        tekst: 'Het correctieverzoek is niet overgenomen; de inwoner leest je uitleg in het portaal.',
      });
      focusNa(AFGEHANDELD);
    } else if (
      uitkomst.uitkomst === 'ongeldige uitleg' ||
      uitkomst.uitkomst === 'niet aangenomen' ||
      uitkomst.uitkomst === 'te groot'
    ) {
      // De uitleg is leeg of te lang (422, of boven de grens van het verzoek): de fout aan het veld.
      zetAfhandeling((huidig) => huidig && { ...huidig, uitlegFout: true });
      focusNa(veldUitleg(verzoek));
    } else {
      // De uitleg blijft staan, zodat opnieuw proberen geen nieuw typen vraagt.
      await nietAfgehandeld(verzoek, uitkomst, knopBevestigNietOvernemen(verzoek), knopNietOvernemen(verzoek));
    }
    zetBezig(false);
  }

  /** Wat het scherm na een afhandeling zegt die niet lukte, en waar de focus heen gaat. */
  async function nietAfgehandeld(
    verzoek: string,
    uitkomst: Exclude<Verwerken | NietOvernemen, { uitkomst: 'verwerkt' | 'niet overgenomen' }>,
    ...focus: string[]
  ) {
    if (uitkomst.uitkomst === 'concept veranderd') {
      // Besluit B5 (#257): het concept is intussen elders opgeslagen. Opnieuw ophalen en vergelijken (`herlaad`); de
      // vergelijking neemt zelf de focus.
      const opnieuw = await herlaad();
      zetCorrectiebericht({
        soort: 'fout',
        tekst: opnieuw
          ? opnieuw.vergelijken
            ? CONCEPT_VERANDERD_VERGELIJKEN
            : CONCEPT_VERANDERD_VERWERKEN
          : nietAfgehandeldTekst(uitkomst),
      });
      if (!opnieuw?.vergelijken) focusNa(...focus);
      return;
    }
    if (uitkomst.uitkomst === 'al afgehandeld' || uitkomst.uitkomst === 'onzeker') {
      // Wat er is afgehandeld, weet alleen de API: opnieuw ophalen, zoals na een 409 bij delen. Is het verzoek daarna
      // niet meer open, dan zegt het scherm dat in het live-gebied, met de focus erop; zo niet, dan blijft het een fout.
      const opnieuw = await herlaad();
      const nogOpen =
        opnieuw !== undefined &&
        verzoekenVan(opnieuw.verslag).some(({ verzoek: v }) => v.id === verzoek && v.status === 'open');
      if (opnieuw !== undefined && (uitkomst.uitkomst === 'al afgehandeld' || !nogOpen)) {
        if (!nogOpen) zetAfhandeling(null);
        zetCorrectiebericht({
          soort: 'gelukt',
          tekst:
            uitkomst.uitkomst === 'al afgehandeld'
              ? 'Dit correctieverzoek was al afgehandeld; het verslag is opnieuw opgehaald.'
              : 'Er kwam geen duidelijk antwoord, maar het correctieverzoek is afgehandeld; het verslag is opnieuw opgehaald.',
        });
        if (!opnieuw.vergelijken) focusNa(AFGEHANDELD);
        return;
      }
      // Lukte opnieuw ophalen niet, dan staat het scherm er nog zoals het was, met de invoer (`herlaad`). Opnieuw
      // proberen is veilig: was het toch afgehandeld, dan zegt de API 409 en het scherm dat.
      zetCorrectiebericht({
        soort: 'fout',
        tekst: opnieuw
          ? 'Er kwam geen duidelijk antwoord. Het verslag is opnieuw opgehaald en het correctieverzoek is niet afgehandeld; probeer het opnieuw.'
          : uitkomst.uitkomst === 'al afgehandeld'
            ? 'Dit correctieverzoek was al afgehandeld, maar het verslag kon niet opnieuw worden opgehaald. Vernieuw de pagina om te zien hoe het is afgehandeld.'
            : 'Het is niet zeker of het correctieverzoek is afgehandeld: er kwam geen duidelijk antwoord, en het verslag kon niet opnieuw worden opgehaald. Je invoer staat nog op het scherm. Probeer het zo opnieuw: was het al afgehandeld, dan zegt het scherm dat.',
      });
      if (!opnieuw?.vergelijken) focusNa(...focus);
      return;
    }
    zetCorrectiebericht({ soort: 'fout', tekst: nietAfgehandeldTekst(uitkomst) });
    focusNa(...focus);
  }

  const opslaguitkomst = (
    <>
      {bericht?.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          {bericht.tekst}
        </Mededeling>
      )}
      <div role="status">
        {bericht?.soort === 'opgeslagen' && <Mededeling soort="info">Het concept is opgeslagen.</Mededeling>}
      </div>
    </>
  );
  const deeluitkomst = <Uitkomst bericht={deelbericht} id={GELUKT} />;
  const correctieuitkomst = <Uitkomst bericht={correctiebericht} id={AFGEHANDELD} />;

  return (
    <>
      <WmoZaakkop
        id={id}
        peildatum={peildatum}
        deel="Verslag"
        geenToegang={stand.soort === 'niet gevonden' || stand.soort === 'gesloten'}
        kopId={KOP}
        zaak={stand.soort === 'gevonden' ? zaak : undefined}
      />
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'gesloten' && (
        <Mededeling soort="fout" rol="alert">
          Je hebt geen toegang meer tot deze melding. Het concept is niet opgeslagen.
        </Mededeling>
      )}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze melding is niet gevonden of niet aan jou toegewezen.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Het verslag kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && (
        <Schrijfindeling
          ernaast={
            <>
              <Verslagstand verslag={stand.verslag} />
              {/* Delen alleen zolang het een concept is; daarna komt een nieuwe versie alleen met een correctie (R-014). */}
              {!nieuw && stand.verslag.status === 'concept' && (
                <Kaart titel="Delen met de inwoner">
                  <Paragraph>
                    Delen verstrekt het opgeslagen verslag aan de inwoner: die leest het daarna in het portaal. Delen
                    kan niet worden teruggedraaid; een nieuwe versie komt er alleen met een correctieverzoek van de
                    inwoner.
                  </Paragraph>
                  {delenstap === 'bevestigen' ? (
                    <Bevestiging
                      kop="Het opgeslagen verslag delen?"
                      niveau={3}
                      ja="Ja, delen"
                      bezig={bezig}
                      onJa={() => void deel()}
                      onAnnuleren={annuleer}
                    >
                      De inwoner leest het daarna in het portaal. Delen kan niet worden teruggedraaid; wat nog niet is
                      opgeslagen, gaat niet mee.
                    </Bevestiging>
                  ) : (
                    <Paragraph>
                      <Button id={DELEN_KNOP} purpose="secondary" disabled={bezig} onClick={vraagOmTeDelen}>
                        Delen met de inwoner
                      </Button>
                    </Paragraph>
                  )}
                </Kaart>
              )}
              {deeluitkomst}
            </>
          }
        >
          <form {...telt('verslag')} onSubmit={(e) => void opslaan(e)} noValidate>
            <Inleiding verslag={stand.verslag} opSlot={opSlot} />
            {stand.verslag.onderwerpen.map((o) => (
              <OnderwerpVelden
                key={o.letter}
                onderwerp={o}
                invoer={stand.invoer[o.letter]}
                alleenLezen={alleenLezen}
                opSlot={opSlot}
                leeg={leeg.includes(o.letter)}
                ongeldig={ongeldig === o.letter}
                onWijzig={(wijziging) => wijzig(o.letter, wijziging)}
              />
            ))}
            {nieuw && (
              <ConceptVergelijken
                velden={nieuw.onderwerpen.flatMap((o) => {
                  const eigen = stand.invoer[o.letter];
                  const naam = 'Onderwerp ' + o.letter;
                  return [
                    { naam: naam + ' – inhoud', eigen: eigen.inhoud, actueel: o.inhoud ?? '' },
                    {
                      naam: naam + ' – niet van toepassing',
                      eigen: eigen.nietVanToepassing ? 'Ja' : 'Nee',
                      actueel: o.nietVanToepassingReden === null ? 'Nee' : 'Ja',
                    },
                    {
                      naam: naam + ' – reden',
                      eigen: eigen.nietVanToepassing ? eigen.reden : '',
                      actueel: o.nietVanToepassingReden ?? '',
                    },
                    { naam: naam + ' – herkomst', eigen: eigen.herkomst, actueel: o.herkomst ?? '' },
                  ];
                })}
                hervat={naHetDelen(nieuw) && !heeftOpenVerzoek(nieuw) ? undefined : () => gaVerder(nieuw, true)}
                overnemen={() => gaVerder(nieuw, false)}
              />
            )}
            {opSlot ? (
              opslaguitkomst
            ) : (
              <Opslagbalk opgeslagenOp={stand.verslag.bijgewerkt} gewijzigd={wijzigingen} uitkomst={opslaguitkomst}>
                <Button purpose="primary" type="submit" disabled={bezig || !!nieuw}>
                  Opslaan
                </Button>
              </Opslagbalk>
            )}
          </form>
        </Schrijfindeling>
      )}
      {/* Over de volle breedte: een tabel met versies past niet naast de stand. */}
      {stand.soort === 'gevonden' && (
        <>
          {stand.verslag.versies.length > 0 && <MetDeInwoner melding={id} verslag={stand.verslag} />}
          {verzoekenVan(stand.verslag).length > 0 && (
            <Correcties
              verslag={stand.verslag}
              afhandeling={afhandeling}
              bezig={bezig || !!nieuw}
              onBegin={beginAfhandeling}
              onAnnuleren={annuleerAfhandeling}
              onVerwerken={(verzoek) => void verwerk(verzoek)}
              onUitleg={(uitleg) => zetAfhandeling((huidig) => huidig && { ...huidig, uitleg })}
              onNietOvernemen={(verzoek) => void neemNietOver(verzoek)}
            />
          )}
        </>
      )}
      {/* Lukt het opnieuw ophalen niet, dan staat het verslag er niet meer, maar wat er gebeurde wel. */}
      {stand.soort !== 'gevonden' && deeluitkomst}
      {correctieuitkomst}
    </>
  );
}

/** Wat het delen of afhandelen opleverde; bij gelukt gaat de focus naar `id`. */
function Uitkomst({ bericht, id }: { bericht: Deelbericht | Correctiebericht; id: string }) {
  return (
    <>
      {bericht?.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          {bericht.tekst}
        </Mededeling>
      )}
      <div role="status">
        {bericht?.soort === 'gelukt' && (
          <Mededeling soort="info">
            <p id={id} tabIndex={-1}>
              {bericht.tekst}
            </p>
          </Mededeling>
        )}
      </div>
    </>
  );
}

/** Geen duidelijk antwoord, en het verslag dat daarna is opgehaald, is niet gedeeld. */
const NA_ONZEKER_NIET_GEDEELD =
  'Er kwam geen duidelijk antwoord. Het verslag is opnieuw opgehaald en is niet gedeeld; probeer het opnieuw.';

/** Wat je doet aan een onderwerp dat niet klopt (R-012): de API zegt niet wat er precies mis is. */
const ONDERWERP_KLOPT_NIET =
  'Vul de inhoud in, of kies niet van toepassing met een reden, niet allebei. Is een tekst erg lang, maak hem dan korter.';

/** Delen geweigerd met 409 `concept veranderd`, en het verslag is opnieuw opgehaald (besluit B5). */
const CONCEPT_VERANDERD_DELEN =
  'Het verslag is niet gedeeld: het is intussen opgeslagen, in een ander tabblad of door een collega. Hierboven staat nu wat er is opgeslagen. Lees het na en deel het opnieuw als het klopt.';

/** Verwerken geweigerd met 409 `concept veranderd`; wat er nu is opgeslagen, wijkt af van de invoer (B5, AUD-021). */
const CONCEPT_VERANDERD_VERGELIJKEN =
  'Het correctieverzoek is niet verwerkt: het verslag is intussen opgeslagen, in een ander tabblad of door een collega. Vergelijk eerst je invoer met wat er is opgeslagen. Ga je verder met je invoer en verwerk je opnieuw, dan wordt wat op het scherm staat de nieuwe versie.';

/** Hetzelfde, maar wat er is opgeslagen is gelijk aan de invoer: er valt niets te vergelijken. */
const CONCEPT_VERANDERD_VERWERKEN =
  'Het correctieverzoek is niet verwerkt: het verslag is intussen opgeslagen, in een ander tabblad of door een collega. Wat er is opgeslagen, is gelijk aan wat op het scherm staat. Verwerk het opnieuw als het klopt.';

const EERST_OPSLAAN =
  'Sla het verslag eerst op. Delen deelt wat is opgeslagen, en op het scherm staan wijzigingen die nog niet zijn opgeslagen.';

/**
 * Waarom een correctieverzoek niet is afgehandeld, in woorden. Bij een 422 van verwerken uit het veld `reden`, nooit uit
 * de zin (besluit 1); 409 en geen duidelijk antwoord handelt `nietAfgehandeld` in het scherm af.
 */
function nietAfgehandeldTekst(
  uitkomst: Exclude<
    Verwerken | NietOvernemen,
    { uitkomst: 'verwerkt' | 'niet overgenomen' | 'al afgehandeld' | 'onzeker' }
  >,
): ReactNode {
  switch (uitkomst.uitkomst) {
    case 'leeg onderwerp':
      return `Het correctieverzoek is niet verwerkt: onderwerp ${lijst.format(uitkomst.leeg)} ${
        uitkomst.leeg.length === 1 ? 'is' : 'zijn'
      } leeg. Vul bij elk onderwerp de inhoud in, of kies niet van toepassing met een reden.`;
    case 'geen wijziging':
      // R-017: een verzoek dat niets verandert, neem je niet over, met een uitleg.
      return 'Het correctieverzoek is niet verwerkt: het verslag is niet veranderd sinds de laatste versie. Pas het verslag aan, of neem de correctie niet over, met een uitleg.';
    case 'ongeldig onderwerp':
      // De 422 noemt het onderwerp in het veld `onderwerp` (ADR-0028, aanvulling 2026-12-04, #256); de fout staat dan
      // ook bij dat onderwerp. Noemt de API het niet, dan zegt Opslaan welk het is: dat toetst hetzelfde en toont de
      // zin, en met dezelfde fout bewaart het niets (review #251, K2).
      return uitkomst.onderwerp === null
        ? 'Het correctieverzoek is niet verwerkt: een onderwerp klopt niet. Vul per onderwerp de inhoud in, of kies niet van toepassing met een reden, niet allebei. Klik op Opslaan: dan zegt het scherm welk onderwerp het is.'
        : `Het correctieverzoek is niet verwerkt: onderwerp ${uitkomst.onderwerp} klopt niet. ${ONDERWERP_KLOPT_NIET}`;
    case 'geen instemming':
      // B-007 art. 2:8: elektronisch alleen met uitdrukkelijke instemming; per post bestaat nog niet (R-014).
      return 'Het correctieverzoek is niet verwerkt: de inwoner heeft niet ingestemd met berichten via het portaal. Delen per post kan nog niet.';
    case 'niet verwerkt':
      return 'Het correctieverzoek is niet verwerkt. Controleer of elk onderwerp klopt en probeer het opnieuw.';
    case 'concept veranderd':
      // Alleen als ook opnieuw ophalen niet lukte; anders zegt `nietAfgehandeld` het (CONCEPT_VERANDERD_VERGELIJKEN).
      return 'Het correctieverzoek is niet verwerkt: het verslag is intussen opgeslagen, in een ander tabblad of door een collega, en kon niet opnieuw worden opgehaald. Vernieuw de pagina om te zien wat er is opgeslagen.';
    case 'ongeldige uitleg':
      return 'Het correctieverzoek is niet afgehandeld: schrijf een uitleg voor de inwoner, van hoogstens 2.000 tekens.';
    case 'niet gevonden':
      return 'Het correctieverzoek is niet afgehandeld: deze melding of dit verzoek is niet gevonden, of niet (meer) aan jou toegewezen.';
    case 'bezet':
      // ADR-0033, aanvulling 2026-11-14: een lock_timeout is 503 met Retry-After; er is niets afgehandeld.
      return `De melding is even bezet. Het correctieverzoek is niet afgehandeld; probeer het ${
        uitkomst.opnieuwNa === null
          ? 'zo'
          : `over ${uitkomst.opnieuwNa} ${uitkomst.opnieuwNa === 1 ? 'seconde' : 'seconden'}`
      } opnieuw.`;
    case 'sessie verlopen':
      return (
        <>
          Je sessie is verlopen; het correctieverzoek is niet afgehandeld. Je invoer staat nog op dit scherm. Laat deze
          pagina open,{' '}
          <Link href="/" target="_blank" rel="noopener">
            log opnieuw in in een nieuw tabblad
          </Link>{' '}
          en probeer het daarna hier opnieuw.
        </>
      );
    case 'niet aangenomen':
    case 'te groot':
      return 'Het correctieverzoek is niet afgehandeld: het verslag is te groot of een tekst is te lang. Je invoer staat nog op het scherm; maak lange teksten korter en probeer het opnieuw.';
    case 'fout':
      return 'Het correctieverzoek kon niet worden afgehandeld. Probeer het opnieuw.';
  }
}

/** Waarom delen niet lukte, in woorden. Bij een weigering uit het veld `reden`, nooit uit de zin (besluit 1). */
function nietGedeeld(uitkomst: Exclude<Delen, { uitkomst: 'gedeeld' | 'al gedeeld' }>): ReactNode {
  switch (uitkomst.uitkomst) {
    case 'leeg onderwerp':
      return `Het verslag is niet gedeeld: onderwerp ${lijst.format(uitkomst.leeg)} ${
        uitkomst.leeg.length === 1 ? 'is' : 'zijn'
      } leeg. Vul bij elk onderwerp de inhoud in, of kies niet van toepassing met een reden, en sla het verslag op.`;
    case 'geen instemming':
      // B-007 art. 2:8: elektronisch alleen met uitdrukkelijke instemming; per post bestaat nog niet (R-014).
      return 'Het verslag is niet gedeeld: de inwoner heeft niet ingestemd met berichten via het portaal. Delen per post kan nog niet.';
    case 'geen verslag':
      return 'Het verslag is niet gedeeld: er is nog niets opgeslagen. Vul het verslag in en sla het op.';
    case 'niet gedeeld':
      return 'Het verslag is niet gedeeld. Controleer of elk onderwerp klopt, sla het verslag op en probeer het opnieuw.';
    case 'concept veranderd':
      // Alleen als ook opnieuw ophalen niet lukte; anders zegt `deel` het (CONCEPT_VERANDERD_DELEN).
      return 'Het verslag is niet gedeeld: het is intussen opgeslagen, in een ander tabblad of door een collega, en kon niet opnieuw worden opgehaald. Vernieuw de pagina om te zien wat er is opgeslagen.';
    case 'zaak gesloten':
      return 'Het verslag is niet gedeeld: de zaak is gesloten. Open haar eerst weer, vanaf het overzicht.';
    case 'niet gevonden':
      return 'Het verslag is niet gedeeld: deze melding is niet gevonden of niet (meer) aan jou toegewezen.';
    case 'bezet':
      // ADR-0033, aanvulling 2026-11-14: een lock_timeout is 503 met Retry-After; niets is gedeeld.
      return `De melding is even bezet. Het verslag is niet gedeeld; probeer het ${
        uitkomst.opnieuwNa === null
          ? 'zo'
          : `over ${uitkomst.opnieuwNa} ${uitkomst.opnieuwNa === 1 ? 'seconde' : 'seconden'}`
      } opnieuw.`;
    case 'sessie verlopen':
      return (
        <>
          Je sessie is verlopen; het verslag is niet gedeeld. Laat deze pagina open,{' '}
          <Link href="/" target="_blank" rel="noopener">
            log opnieuw in in een nieuw tabblad
          </Link>{' '}
          en klik daarna hier opnieuw op Delen met de inwoner.
        </>
      );
    case 'onzeker':
      // Alleen als ook opnieuw ophalen niet lukte; anders weet het scherm het wel (`deel`).
      return 'Het is niet zeker of het verslag is gedeeld: er kwam geen duidelijk antwoord, en het verslag kon niet opnieuw worden opgehaald. Vernieuw de pagina om te zien of het gedeeld is.';
    case 'fout':
      return 'Het verslag kon niet worden gedeeld. Probeer het opnieuw.';
  }
}

/**
 * [P] Na het delen gaat het formulier op slot (plan-werkplek-zaak-en-verslag.md, open punt "Het formulier na het
 * delen"): een nieuwe versie komt alleen met een correctieverzoek (R-014, R-017), en wat je na het delen in het concept
 * zou veranderen, kwam anders ongemerkt mee in die versie (dreigingsmodel verslag T4). De API laat het bijwerken toe;
 * dit is een keuze van het scherm. Met een open correctieverzoek gaat het formulier weer open (V4, `heeftOpenVerzoek`).
 */
function naHetDelen(verslag: Verslag): boolean {
  return verslag.status === 'verstrekt';
}

function foutbij(
  uitkomst: Exclude<
    Awaited<ReturnType<typeof slaConceptOp>>,
    { uitkomst: 'opgeslagen' | 'concept veranderd' | 'niet gevonden' }
  >,
): ReactNode {
  switch (uitkomst.uitkomst) {
    case 'sessie verlopen':
      return (
        <>
          Je sessie is verlopen; het concept is niet opgeslagen. Wat je invulde, staat nog op dit scherm. Laat deze
          pagina open,{' '}
          <Link href="/" target="_blank" rel="noopener">
            log opnieuw in in een nieuw tabblad
          </Link>{' '}
          en sla het daarna hier op.
        </>
      );
    case 'ongeldig':
      return `Het concept is niet opgeslagen: ${uitkomst.reden ?? 'de invoer klopt niet'}.`;
    case 'bezet':
      // ADR-0033, aanvulling 2026-11-14: een lock_timeout is 503 met Retry-After; niets is opgeslagen.
      return 'Even bezet, probeer het zo opnieuw. Het concept is nog niet opgeslagen.';
    case 'niet aangenomen':
      return 'Het concept is niet opgeslagen: de invoer is niet aangenomen, bijvoorbeeld omdat een tekst veel te lang is. Je invoer staat nog op het scherm; maak lange teksten korter en sla opnieuw op.';
    case 'te groot':
      return 'Het concept is niet opgeslagen: het is te groot om op te slaan. Je invoer staat nog op het scherm; maak lange teksten korter en sla opnieuw op.';
    case 'fout':
      return 'Het concept kon niet worden opgeslagen. Probeer het opnieuw.';
  }
}

/** Of het verslag is gedeeld, en wanneer het voor het laatst is opgeslagen. */
function Verslagstand({ verslag }: { verslag: Verslag }) {
  // De laatste versie die de inwoner kreeg; alle versies staan in het blok "Met de inwoner".
  const laatste = verslag.versies.find((v) => v.status === 'verstrekt');
  return (
    <Kaart titel="Stand">
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Status van het verslag</dt>
        <dd>{verslag.status === 'concept' ? 'concept, nog niet gedeeld met de inwoner' : 'gedeeld met de inwoner'}</dd>
        {laatste && (
          <>
            <dt>Versie</dt>
            <dd>{laatste.versie}</dd>
            <dt>Gedeeld op</dt>
            <dd>{tijdstip(laatste.verstrektOp)}</dd>
          </>
        )}
        <dt>Laatst opgeslagen</dt>
        <dd>{verslag.bijgewerkt === null ? 'nog niet' : tijdstip(verslag.bijgewerkt)}</dd>
      </dl>
    </Kaart>
  );
}

function Inleiding({ verslag, opSlot }: { verslag: Verslag; opSlot: boolean }) {
  return (
    <>
      <Paragraph>
        Per onderwerp dat de wet noemt (Wmo 2015, art. 2.3.2 lid 4): wat het onderzoek opleverde, of dat het niet van
        toepassing is en waarom, en waar het vandaan komt. De inwoner ziet het concept niet.
      </Paragraph>
      {naHetDelen(verslag) && opSlot && (
        <Mededeling soort="info">
          Het verslag is met de inwoner gedeeld. Een nieuwe versie komt er alleen met een correctieverzoek van de
          inwoner; tot dan kun je het verslag hier lezen, maar niet wijzigen.
        </Mededeling>
      )}
      {naHetDelen(verslag) && !opSlot && (
        <Mededeling soort="info">
          De inwoner vraagt een correctie. Pas het verslag hier aan en verwerk het verzoek onder Correcties van de
          inwoner in een nieuwe versie, of neem het niet over met een uitleg. Opslaan bewaart het concept; de inwoner
          ziet het pas in een nieuwe versie.
        </Mededeling>
      )}
    </>
  );
}

/** Een onderwerp: de inhoud met de wettekst als uitleg, niet van toepassing met een reden, en de herkomst. */
function OnderwerpVelden({
  onderwerp: { letter, wettekst },
  invoer,
  alleenLezen,
  opSlot,
  leeg,
  ongeldig,
  onWijzig,
}: {
  onderwerp: Onderwerp;
  invoer: Invoer;
  /** Tijdens het opslaan of delen, of op slot: de tekstvelden op alleen-lezen. */
  alleenLezen: boolean;
  /** Op slot na het delen: ook het keuzevakje uit. Tijdens het opslaan negeert `onWijzig` een klik. */
  opSlot: boolean;
  /** Delen werd geweigerd omdat dit onderwerp leeg is (`leeg` in de 422): de fout aan het veld van de inhoud. */
  leeg: boolean;
  /** Verwerken werd geweigerd omdat dit onderwerp niet klopt (`onderwerp` in de 422): de fout aan hetzelfde veld. */
  ongeldig: boolean;
  onWijzig: (wijziging: Partial<Invoer>) => void;
}) {
  // De naam van elk veld noemt het onderwerp, voor wie met een schermlezer van veld naar veld gaat.
  const bij = (
    <>
      {' '}
      <span className="uitvoeringsplatform-verborgen">onderwerp {letter}</span>
    </>
  );
  return (
    <Kaart titel={`Onderwerp ${letter}`}>
      <Veld
        id={`inhoud-${letter}`}
        label={<>Inhoud{bij}</>}
        uitleg={`Het college onderzoekt ${wettekst}`}
        fout={
          (leeg && 'Dit onderwerp is leeg. Vul de inhoud in, of kies niet van toepassing met een reden.') ||
          (ongeldig && `Dit onderwerp klopt niet. ${ONDERWERP_KLOPT_NIET}`)
        }
      >
        {(koppeling) => (
          <textarea
            {...koppeling}
            rows={6}
            readOnly={alleenLezen}
            value={invoer.inhoud}
            onChange={(e) => onWijzig({ inhoud: e.target.value })}
          />
        )}
      </Veld>
      <Veld id={`niet-van-toepassing-${letter}`}>
        {/* Het keuzevakje binnen zijn eigen label. */}
        {({ id }) => (
          <label>
            <input
              id={id}
              type="checkbox"
              checked={invoer.nietVanToepassing}
              disabled={opSlot}
              onChange={(e) => onWijzig({ nietVanToepassing: e.target.checked })}
            />{' '}
            Niet van toepassing{bij}
          </label>
        )}
      </Veld>
      {invoer.nietVanToepassing && (
        <Veld id={`reden-${letter}`} label={<>Reden{bij}</>}>
          {(koppeling) => (
            <textarea
              {...koppeling}
              rows={3}
              readOnly={alleenLezen}
              value={invoer.reden}
              onChange={(e) => onWijzig({ reden: e.target.value })}
            />
          )}
        </Veld>
      )}
      <Veld
        id={`herkomst-${letter}`}
        label={<>Herkomst{bij}</>}
        uitleg="Waar het vandaan komt, zoals het gesprek of de hulpvraag."
      >
        {(koppeling) => (
          <input
            {...koppeling}
            type="text"
            readOnly={alleenLezen}
            value={invoer.herkomst}
            onChange={(e) => onWijzig({ herkomst: e.target.value })}
          />
        )}
      </Veld>
    </Kaart>
  );
}
