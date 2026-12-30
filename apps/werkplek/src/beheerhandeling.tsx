import { Link } from '@nl-design-system-candidate/link-react/css';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { type ReactNode, useId, useState } from 'react';
import type { BeheerMedewerker, Domein, Teamrol, Wijziging } from './bff/beheer';
import { useFocusNa } from './focus-na';

// Wat de schermen van het beheer delen (R-023, ADR-0035): de lijst met teams en medewerkers (`BeheerScherm.tsx`) en de pagina van één team
// (`BeheerTeamScherm.tsx`). Een scherm toetst niets zelf: de API weigert met een vaste reden (422) of 404, met een auditregel, en het
// scherm zegt dat in woorden bij het formulier waar het misging, met de focus op het veld dat niet klopt, of anders op de melding
// (AUD-075). Wat lukte, staat op één vaste plek bovenaan. Na elke wijziging haalt het scherm opnieuw op wat er staat.

/** De vaste zin bij een 403: zonder de rol beheerder. */
export const GEEN_BEHEERDER = 'Alleen een beheerder kan teams en medewerkers beheren.';

/** Waar een handeling over gaat, in de woorden van een weigering. */
export interface Onderwerp {
  geenBeheerder: string;
  /** Het begin van de zin: "... bestaat niet (meer)." */
  nietGevonden: string;
  /** Het begin van de zin: "... is even bezet." */
  bezet: string;
  /** Wat er bij `intussen gewijzigd` staat, als de gewone zin niet klopt. */
  intussenGewijzigd?: string;
}
const TEAMS_EN_MEDEWERKERS: Onderwerp = {
  geenBeheerder: GEEN_BEHEERDER,
  nietGevonden: 'het team of de medewerker',
  bezet: 'Het team of de medewerker',
};

export const ROLWOORD: Record<Teamrol, string> = {
  consulent: 'consulent',
  teamleider: 'teamleider',
  jeugdconsulent: 'jeugdconsulent',
  jeugdteamleider: 'jeugdteamleider',
  inkomensconsulent: 'inkomensconsulent',
  inkomensteamleider: 'inkomensteamleider',
};

export const DOMEINWOORD: Record<Domein, string> = { wmo: 'Wmo', jeugd: 'Jeugd', inkomen: 'Inkomen' };

/** Hoe de zaken van een domein heten. */
export const ZAKEN: Record<Domein, string> = { wmo: 'meldingen', jeugd: 'aanvragen', inkomen: 'aanvragen' };

export const metHoofdletter = (woord: string): string => woord.charAt(0).toUpperCase() + woord.slice(1);

/** De redenen van een 422 in woorden (`BEHEERFOUTEN` in apps/api/src/beheer/domain/beheer.ts). */
export const WOORDEN_BIJ_REDEN: Record<string, string> = {
  'naam ongeldig': 'Vul een naam in van 1 tot 200 tekens.',
  'al lid': 'Deze medewerker heeft die rol al in dit team.',
  'geen lid': 'Deze medewerker heeft die rol niet (meer) in dit team. Vernieuw de pagina.',
  'medewerker bestaat al': 'Er is al een medewerker met dit ID. Wijzig zo nodig de naam.',
  'nog werk in dit team':
    'Deze consulent heeft in dit team nog meldingen of aanvragen die niet zijn afgerond. Vraag de teamleider dat werk eerst over ' +
    'te dragen.',
  'laatste teamleider': 'Dit is de laatste teamleider van het team. Maak eerst iemand anders teamleider.',
  'rol past niet bij het team': 'Deze rol hoort bij een ander domein dan dit team. Kies een andere rol.',
  'team zonder teamleider':
    'Dit team heeft geen teamleider, dus niemand kan het werk verdelen. Voeg eerst een teamleider toe.',
  'domein staat uit': 'Jeugd staat bij deze gemeente nog niet aan. Dat regelt de leverancier.',
  'functie ongeldig': 'Vul een functie in van 1 tot 200 tekens.',
  'mandaatbesluit ongeldig': 'Vul een mandaatbesluit in van 1 tot 200 tekens.',
  'dag in het verleden': 'Kies vandaag of een latere dag.',
  'niets veranderd': 'Dit is al wat er op die dag geldt.',
  'geen geplande wijziging': 'Deze wijziging staat niet (meer) gepland. Vernieuw de pagina.',
  'agb-code ongeldig': 'Vul een AGB-code in van acht cijfers.',
  'agb-code bestaat al': 'Er is al een aanbieder met deze AGB-code.',
  'naam bestaat al': 'Er is al een voorziening met deze naam.',
  'voorziening al aangevraagd': 'Iemand vroeg deze voorziening al aan. Haar naam ligt daarom vast.',
  'productcategorie ongeldig': 'Kies een productcategorie.',
  'productcode ongeldig': 'Vul een productcode in van 1 tot 5 letters en cijfers.',
  'intussen gewijzigd':
    'Een collega wijzigde dit intussen. Op deze pagina staat nu wat er geldt. Kijk of je wijziging nog klopt, en leg haar dan opnieuw vast.',
  'geen product': 'Vandaag geldt hier geen product, dus er is niets om te stoppen. Vernieuw de pagina.',
  'wijziging eerder gepland':
    'Er staat een wijziging gepland die op die dag al is ingegaan. Kies een eerdere dag, of trek die wijziging eerst in.',
  'dagen buiten de grenzen': 'Kies een aantal dagen uit de lijst.',
  'reden ongeldig': 'Vul een reden in van 1 tot 1000 tekens.',
  'goedkeuring nodig': 'Dit kan alleen als een goedkeurder het goedkeurt. Doe een voorstel.',
  'geen goedkeuring nodig': 'Hier is geen goedkeuring voor nodig: dit kun je zelf intrekken.',
  'al een voorstel': 'Er staat al een voorstel open. Op deze pagina staat het nu.',
  'al afgehandeld': 'Een collega handelde dit voorstel intussen af. Op deze pagina staat nu wat ermee gebeurde.',
  'eigen voorstel': 'Je deed dit voorstel zelf. Een andere goedkeurder beoordeelt het.',
  'voorstel verlopen': 'De ingangsdag van dit voorstel is voorbij. Er is een nieuw voorstel nodig.',
  'periode ongeldig':
    'Nieuw beleid begint op de eerste dag van een maand en eindigt op de laatste dag van een maand, hoogstens vijf jaar later.',
  'beleid ongeldig':
    'Een waarde kan niet: de draagkracht is hoogstens 100%, het vrijgestelde inkomen hoogstens 1.000%, en een aantal maanden ligt tussen 1 en 60.',
  'bron ongeldig': 'Vul een bron in van 1 tot 500 tekens.',
  'eigen drempelbedrag te hoog': 'Een eigen drempelbedrag mag niet hoger zijn dan het landelijke.',
  'wijk vervallen': 'Deze wijk staat niet meer in de tabel. Ze kan daarom geen team meer krijgen.',
  'aanbieder gestopt': 'Deze aanbieder is op die dag al gestopt. Kies een andere aanbieder of een eerdere dag.',
};

/** Bij deze redenen klopt niet meer wat er op het scherm staat. */
const COLLEGA_WAS_EERDER = ['intussen gewijzigd', 'al een voorstel', 'al afgehandeld', 'voorstel verlopen'];

/** Wat niet lukte: bij welk formulier (`plek`), en bij welk veld als het aan een veld ligt. */
export type Fout = { plek: string; inhoud: ReactNode; veld?: string | undefined; veldfout?: string } | undefined;

/** Waar een fout thuishoort: het formulier, wat een vormfout (400) betekent, en het veld per reden (422) of vormfout. */
export interface Plek {
  plek: string;
  vormfout: string;
  veldBij?: (reden: string) => string | undefined;
}

export const VORMFOUT = 'vormfout';

/** Iemand bij een wijziging: de naam van nu, of het ID van het account als die er niet is. */
export const wie = ({ id, naam }: { id: string; naam: string | null }): ReactNode => naam ?? <code>{id}</code>;
/** Wie een wijziging deed, of null als het buiten de werkplek om gebeurde. */
type Door = { id: string; naam: string | null } | null;
export const doorWie = (door: Door): ReactNode =>
  door === null ? 'Technisch beheer, buiten de werkplek om' : wie(door);

/** Met een voorstel zijn het er twee: wie het goedkeurde en wie het voorstelde (R-079 en R-080). */
export const Wie = ({ door, voorstel }: { door: Door; voorstel: { door: NonNullable<Door> } | null }) =>
  voorstel === null ? (
    doorWie(door)
  ) : (
    <>
      {doorWie(door)}, op voorstel van {doorWie(voorstel.door)}
    </>
  );

export const naamVan = (naam: string | null): string => naam ?? '(geen naam)';

type Mislukt = Exclude<Wijziging, { soort: 'gelukt' }>;
const isGelukt = <T extends { soort: 'gelukt' }>(uitkomst: T | Mislukt): uitkomst is T => uitkomst.soort === 'gelukt';

/** Wat een wijziging die niet lukte, betekent, in woorden. */
function foutBij(wijziging: Mislukt, vormfout: string, onderwerp: Onderwerp): ReactNode {
  switch (wijziging.soort) {
    case 'geen beheerder':
      return onderwerp.geenBeheerder;
    case 'niet gevonden':
      return `Niet gevonden: ${onderwerp.nietGevonden} bestaat niet (meer). Er is niets veranderd. Vernieuw de pagina.`;
    case 'ongeldig':
      return `Er is niets veranderd. ${
        (wijziging.reden === 'intussen gewijzigd' ? onderwerp.intussenGewijzigd : undefined) ??
        WOORDEN_BIJ_REDEN[wijziging.reden] ??
        'Probeer het opnieuw.'
      }`;
    case 'vormfout':
      return `Er is niets veranderd. ${vormfout}`;
    case 'sessie verlopen':
      return (
        <>
          Je sessie is verlopen; er is niets veranderd. Laat deze pagina open,{' '}
          <Link href="/" target="_blank" rel="noopener">
            log opnieuw in in een nieuw tabblad
          </Link>{' '}
          en probeer het daarna hier opnieuw.
        </>
      );
    case 'bezet': {
      const over = wijziging.opnieuwNa;
      return `${onderwerp.bezet} is even bezet. Er is niets veranderd; probeer het ${
        over === null ? 'zo' : `over ${over} ${over === 1 ? 'seconde' : 'seconden'}`
      } opnieuw.`;
    }
    case 'onzeker':
      return 'Het is niet zeker of de wijziging is gelukt: er kwam geen duidelijk antwoord. Vernieuw de pagina en kijk wat er nu staat, voordat je het opnieuw probeert.';
    case 'niet nagekeken':
      return 'Nakijken lukte niet. Er is niets veranderd; probeer het opnieuw.';
  }
}

export interface Handelprops {
  bezig: boolean;
  fout: Fout;
  voerUit: (werk: () => Promise<Wijziging>, bevestiging: string, waar: Plek) => Promise<boolean>;
  /** Kijkt een wijziging na zonder iets vast te leggen; undefined als dat niet kon, met de fout bij het formulier. */
  kijkNa: <T extends { soort: 'gelukt' }>(
    werk: () => Promise<T | Exclude<Wijziging, { soort: 'gelukt' }>>,
    waar: Plek,
  ) => Promise<T | undefined>;
}

const foutplek = (plek: string): string => `${plek}-melding`;

/** De fout bij dit formulier, als die er is. */
export function Foutmelding({ plek, fout }: { plek: string; fout: Fout }) {
  if (fout?.plek !== plek) return null;
  return (
    <div id={foutplek(plek)} tabIndex={-1}>
      <Mededeling soort="fout" rol="alert">
        {fout.inhoud}
      </Mededeling>
    </div>
  );
}

export const foutBijVeld = (fout: Fout, veld: string): string | undefined =>
  fout?.veld === veld ? fout.veldfout : undefined;

// AUD-018: een verkeerd overgetypt ID geeft een medewerker zonder account. Dat valt pas op doordat er nooit mee is ingelogd.
export const inlogwoord = (ingelogd: boolean): string => (ingelogd ? 'Ja' : 'Nog nooit');
export const CONTROLEER_ID = 'Controleer bij wie nog nooit inlogde of het ID van het account klopt.';

export const medewerkerLabel = (m: BeheerMedewerker) => `${m.naam} (${m.id})`;

/**
 * De handelingen van een scherm van het beheer. `haal` haalt op wat er nu staat; na een wijziging die lukte, gebeurt dat opnieuw.
 */
export function useBeheerhandeling(haal: () => Promise<void>, onderwerp: Onderwerp = TEAMS_EN_MEDEWERKERS) {
  const [gelukt, zetGelukt] = useState<string>();
  const [fout, zetFout] = useState<Fout>();
  const [bezig, zetBezig] = useState(false);
  const uitkomstplek = useId();
  const focusNa = useFocusNa();

  /** Doet het werk, en daarna `gelukt`; anders staat de fout bij het formulier, met de focus erop (WCAG 2.4.3). */
  async function probeer<T extends { soort: 'gelukt' }>(
    werk: () => Promise<T | Mislukt>,
    waar: Plek,
    mislukt: Mislukt,
    daarna?: () => Promise<void>,
  ): Promise<T | undefined> {
    if (bezig) return undefined;
    zetBezig(true);
    zetGelukt(undefined);
    zetFout(undefined);
    const uitkomst = await werk().catch(() => mislukt);
    if (isGelukt(uitkomst)) {
      await daarna?.();
      zetBezig(false);
      return uitkomst;
    }
    const inhoud = foutBij(uitkomst, waar.vormfout, onderwerp);
    const reden = uitkomst.soort === 'ongeldig' ? uitkomst.reden : uitkomst.soort === 'vormfout' ? VORMFOUT : undefined;
    // Een collega was eerder (R-076 en R-079): eerst de nieuwe stand, dan pas de fout.
    if (reden !== undefined && COLLEGA_WAS_EERDER.includes(reden)) await haal();
    const veld = reden === undefined ? undefined : waar.veldBij?.(reden);
    const veldfout = (reden === VORMFOUT ? undefined : WOORDEN_BIJ_REDEN[reden ?? '']) ?? waar.vormfout;
    zetFout({ plek: waar.plek, inhoud, veld, veldfout });
    focusNa(veld ?? foutplek(waar.plek));
    zetBezig(false);
    return undefined;
  }

  /** Voert een wijziging uit; gelukt: de bevestiging bovenaan, met de focus, en alles opnieuw ophalen. Geeft terug of het lukte. */
  async function voerUit(werk: () => Promise<Wijziging>, bevestiging: string, waar: Plek): Promise<boolean> {
    const uitkomst = await probeer(werk, waar, { soort: 'onzeker' }, async () => {
      await haal();
      zetGelukt(bevestiging);
      focusNa(uitkomstplek);
    });
    return uitkomst !== undefined;
  }

  const kijkNa: Handelprops['kijkNa'] = (werk, waar) => probeer(werk, waar, { soort: 'niet nagekeken' });

  /** De vaste plek bovenaan voor wat er lukte. */
  const bevestiging = (
    <div id={uitkomstplek} tabIndex={-1}>
      <div role="status">{gelukt !== undefined && <Mededeling soort="info">{gelukt}</Mededeling>}</div>
    </div>
  );
  return { bevestiging, handel: { bezig, fout, voerUit, kijkNa } satisfies Handelprops };
}
