import { type AnswersQuestions, Interaction, Question, type UsesAbilities } from '@serenity-js/core';
import { WACHT_OP_DE_KENNISGEVER_MS } from './berichten.ts';
import {
  type AndereOuderUitkomst,
  BeheerJeugdtestgegevens,
  type Gezag,
  type Geweigerd,
  type JeugdaanvraagBevestigd,
  type Jeugdketengedrag,
  type JeugdtoewijzingInDeWachtrij,
  TEKSTEN,
  VraagJeugdhulpInHetPortaal,
  WerkMetJeugd,
} from './poorten-jeugd.ts';
import { BeheerTestgegevens } from './poorten.ts';
import { dagErna, hoortBij } from './portaal.ts';
import { vandaag } from './raadplegingen.ts';
import { WACHT_OP_DE_VERZENDER_MS } from './toewijzing.ts';

// Taken en vragen voor jeugdhulp-aanvragen.feature (R-037 tot en met R-049 van jeugd; ADR-0042 tot en met ADR-0044), in
// domeintaal (screenplay). Een scenario gaat over één aanvraag; die onthoudt dit bestand, met wie wat probeerde. Geen
// HTTP-, browser- of databasedetails (.claude/rules/testen.md).

interface Aangevraagd extends JeugdaanvraagBevestigd {
  readonly ouder: string;
  readonly kind: string;
  /** De dag in Nederland vlak voor en vlak na het aanvragen: de dag van ontvangst is een van de twee. */
  readonly dagen: readonly string[];
}

/** Een nummer dat niet bestaat, om een weigering mee te vergelijken. */
const ONBEKEND_NUMMER = 'JA-00000000-0000-4000-8000-000000000000';

// Per scenario.
let aanvraag: Aangevraagd | undefined;
let document: string | undefined;
let consulent: string | undefined;
let aanvragenVooraf: number | undefined;
let eerdereToewijzing: JeugdtoewijzingInDeWachtrij | undefined;
let vastgesteld: { readonly bezwaarTot: string | null } | undefined;
let berichtenViaHetPortaal = true;
let verstuurd: { readonly dag: string; readonly brief: string } | undefined;
let ingetrokken: string | undefined;
let eerdereAanvraag: string | undefined;
/** Een zaak die met een verzoek van een aanbieder begon (R-111), en de referentie van dat verzoek. */
let zaakNaVerwijzing: string | undefined;
let referentieVanHetVerzoek: string | undefined;
let brievenAanDeOuders: Readonly<Record<string, string>> = {};
let nummerBijHetSluiten: string | undefined;
let weigering: (Geweigerd & { readonly openstaand?: readonly string[] }) | undefined;
export function nieuwScenario(): void {
  aanvraag = undefined;
  document = undefined;
  consulent = undefined;
  aanvragenVooraf = undefined;
  eerdereToewijzing = undefined;
  vastgesteld = undefined;
  berichtenViaHetPortaal = true;
  verstuurd = undefined;
  ingetrokken = undefined;
  eerdereAanvraag = undefined;
  zaakNaVerwijzing = undefined;
  referentieVanHetVerzoek = undefined;
  brievenAanDeOuders = {};
  nummerBijHetSluiten = undefined;
  weigering = undefined;
}

function uitEenEerdereStap<T>(waarde: T | undefined, wat: string): T {
  if (waarde === undefined) throw new Error(`Geen ${wat} uit een eerdere stap`);
  return waarde;
}
const deAanvraag = (): Aangevraagd => uitEenEerdereStap(aanvraag, 'aanvraag jeugdhulp');

/** Het nummer van de aanvraag van dit scenario. */
export const nummerVanDeAanvraag = (): string => zaakNaVerwijzing ?? deAanvraag().aanvraag;

/** De dag van ontvangst van de aanvraag van dit scenario, zoals "Wie zag mijn gegevens" hem bij de regel zet (R-037). */
export const datumVanDeJeugdaanvraag = (): string => deAanvraag().ontvangenOp;

/** Een wachtende vraag: herhaalt tot het antwoord klopt of de tijd op is. */
async function wachtTot<T>(vraag: () => Promise<T>, klaar: (antwoord: T) => boolean, wachtMs: number): Promise<T> {
  const einde = Date.now() + wachtMs;
  for (;;) {
    const antwoord = await vraag();
    if (klaar(antwoord) || Date.now() >= einde) return antwoord;
    await new Promise((verder) => setTimeout(verder, 250));
  }
}

// Testgegevens

export const ZetHetJeugdteam = (gemeente: string, teamleider: string, consulenten: readonly string[]) =>
  Interaction.where(`#actor zet het Jeugdteam van ${gemeente} klaar`, (actor) =>
    BeheerJeugdtestgegevens.as(actor).zetJeugdteam(gemeente, teamleider, consulenten),
  );

export const LaatDeGezagsbronZeggen = (kind: string, gezag: Gezag) =>
  Interaction.where(`#actor laat de nagebootste gezagsbron over ${kind} zeggen: ${gezag.soort}`, (actor) =>
    BeheerJeugdtestgegevens.as(actor).laatDeGezagsbronZeggen(kind, gezag),
  );

/** Het kind wordt vandaag zo oud: dezelfde dag, zoveel jaar terug (12 jaar terug kent 29 februari ook). */
export const LaatVandaagJarigZijn = (kind: string, jaren: number) =>
  Interaction.where(`#actor laat ${kind} vandaag ${jaren} worden`, (actor) => {
    const dag = vandaag();
    return BeheerJeugdtestgegevens.as(actor).geefGeboortedatum(
      kind,
      `${Number(dag.slice(0, 4)) - jaren}${dag.slice(4)}`,
    );
  });

export const WijsDeAanvraagJeugdhulpToe = (gemeente: string, aan: string) =>
  Interaction.where(`#actor wijst de aanvraag jeugdhulp toe aan ${aan}`, async (actor) => {
    await BeheerJeugdtestgegevens.as(actor).wijsToe(gemeente, nummerVanDeAanvraag(), aan);
    consulent = aan;
  });

export const TelDeAanvragenVoor = (kind: string) =>
  Interaction.where(`#actor telt de aanvragen jeugdhulp voor ${kind}`, async (actor) => {
    aanvragenVooraf = await BeheerJeugdtestgegevens.as(actor).aantalAanvragenVoor(kind);
  });

export const LaatDeJeugdhulpaanbieder = (gemeente: string, gedrag: Jeugdketengedrag) =>
  Interaction.where(`#actor laat de nagebootste keten bij de aanvraag jeugdhulp: ${gedrag}`, (actor) =>
    BeheerJeugdtestgegevens.as(actor).stuurDeNagebootsteKeten(gemeente, nummerVanDeAanvraag(), gedrag),
  );

/** Wacht tot bericht nummer `aantal` een retourbericht heeft, en onthoudt daarna de toewijzing. */
export const WachtOpHetRetourbericht = (gemeente: string, aantal: number) =>
  Interaction.where(`#actor wacht op het retourbericht bij bericht ${aantal}`, async (actor) => {
    const beheer = BeheerJeugdtestgegevens.as(actor);
    if (!(await beheer.wachtOpHetRetourbericht(gemeente, nummerVanDeAanvraag(), aantal, WACHT_OP_DE_VERZENDER_MS))) {
      throw new Error(`De ketenverzender verwerkte geen retourbericht bij bericht ${aantal}`);
    }
  });

export const OnthoudDeJeugdtoewijzing = (gemeente: string) =>
  Interaction.where(`#actor onthoudt de toewijzing van jeugdhulp`, async (actor) => {
    eerdereToewijzing = await toewijzingVan(actor, gemeente);
  });

export const RondDeEmailsAf = (gemeente: string) =>
  Interaction.where(`#actor laat geen e-mail over de aanvraag jeugdhulp open staan`, (actor) =>
    BeheerJeugdtestgegevens.as(actor).rondDeEmailsAf(gemeente, nummerVanDeAanvraag()),
  );

// De ouder

/** Geldt voor de aanvraag die de ouder hierna doet: het vakje over het portaal blijft leeg. */
export const WilGeenBerichtenInHetPortaal = () =>
  Interaction.where(`#actor wil geen berichten over de aanvraag jeugdhulp in het portaal`, () => {
    berichtenViaHetPortaal = false;
  });

export const KiesAlsnogVoorBerichtenInHetPortaal = () =>
  Interaction.where(`#actor kiest alsnog voor berichten over de aanvraag jeugdhulp in het portaal`, (actor) =>
    VraagJeugdhulpInHetPortaal.as(actor).stemAlsnogIn(nummerVanDeAanvraag()),
  );

export const VraagJeugdhulpAan = (kind: string) =>
  Interaction.where(`#actor vraagt jeugdhulp aan voor ${kind}`, async (actor) => {
    const voor = vandaag();
    const bevestigd = await VraagJeugdhulpInHetPortaal.as(actor).vraagAan(kind, berichtenViaHetPortaal);
    aanvraag = { ...bevestigd, ouder: actor.name, kind, dagen: [voor, vandaag()] };
  });

/** Een aanvraag vóór die van het scenario; die van het scenario komt hierna. */
export const VraagEerderDezelfdeJeugdhulpAan = (kind: string) =>
  Interaction.where(`#actor vraagt jeugdhulp aan voor ${kind}, en doet dat later nog een keer`, async (actor) => {
    eerdereAanvraag = (await VraagJeugdhulpInHetPortaal.as(actor).vraagAan(kind, true)).aanvraag;
  });

export const WilJeugdhulpAanvragen = (kind: string) =>
  Interaction.where(`#actor wil jeugdhulp aanvragen voor ${kind}`, async (actor) => {
    const kinderen = await VraagJeugdhulpInHetPortaal.as(actor).kinderen();
    if (!kinderen.includes(kind)) throw new Error(`Het portaal biedt ${actor.name} geen aanvraag voor ${kind} aan`);
  });

export const BekijkDeAanvraagJeugdhulp = () =>
  Interaction.where(`#actor bekijkt de aanvraag jeugdhulp`, async (actor) => {
    const portaal = VraagJeugdhulpInHetPortaal.as(actor);
    const [deze, onbekend] = [
      await portaal.antwoordOpAanvraag(nummerVanDeAanvraag()),
      await portaal.antwoordOpAanvraag(ONBEKEND_NUMMER),
    ];
    if (deze === onbekend) throw new Error(`${actor.name} kon de aanvraag niet openen`);
  });

export const ZieHetGedeeldeDocument = () =>
  Interaction.where(`#actor ziet het gedeelde document`, async (actor) => {
    const portaal = VraagJeugdhulpInHetPortaal.as(actor);
    const gedeeld = uitEenEerdereStap(document, 'gedeeld document');
    if (!(await portaal.gedeeldeDocumenten(nummerVanDeAanvraag())).includes(gedeeld)) {
      throw new Error(`${actor.name} ziet het gedeelde document niet`);
    }
    if ((await portaal.haalDocumentOp(nummerVanDeAanvraag(), gedeeld)) !== 'opgehaald') {
      throw new Error(`${actor.name} kon het gedeelde document niet ophalen`);
    }
  });

// De medewerkers

export const PakDeAanvraagJeugdhulpOp = () =>
  Interaction.where(`#actor pakt de aanvraag jeugdhulp op`, (actor) =>
    WerkMetJeugd.as(actor).pakOp(nummerVanDeAanvraag()),
  );

export const DeelEenDocument = () =>
  Interaction.where(`#actor deelt een document bij de aanvraag jeugdhulp`, async (actor) => {
    document = await WerkMetJeugd.as(actor).deelDocument(nummerVanDeAanvraag());
  });

export const LegUitkomstAndereOuderVast = (andereOuder: string, uitkomst: AndereOuderUitkomst) =>
  Interaction.where(`#actor legt over de andere ouder, ${andereOuder}, vast: ${uitkomst}`, (actor) =>
    WerkMetJeugd.as(actor).legUitkomstAndereOuderVast(nummerVanDeAanvraag(), uitkomst, vandaag()),
  );

export const BeoordeelDeAanvraag = () =>
  Interaction.where(`#actor slaat de beoordeling op`, async (actor) => {
    if ((await WerkMetJeugd.as(actor).beoordeel(nummerVanDeAanvraag())) !== 'opgeslagen') {
      throw new Error(`${actor.name} kon de beoordeling niet opslaan`);
    }
  });

export const BiedEenToekenningVanJeugdhulpAan = () =>
  Interaction.where(`#actor bereidt een toekenning van jeugdhulp voor en biedt haar aan`, (actor) =>
    WerkMetJeugd.as(actor).bereidToekenningVoorEnBiedAan(nummerVanDeAanvraag()),
  );

/** Omdat het gezin het zelf of met anderen kan oplossen (R-093). */
export const BereidEenAfwijzingVanJeugdhulpVoor = (steuntOpAfwijkendeGegevens: boolean) =>
  Interaction.where(`#actor bereidt een afwijzing van jeugdhulp voor`, (actor) =>
    WerkMetJeugd.as(actor).bereidAfwijzingVoor(nummerVanDeAanvraag(), steuntOpAfwijkendeGegevens),
  );

export const BiedDeAfwijzingVanJeugdhulpAan = () =>
  Interaction.where(`#actor biedt de afwijzing van jeugdhulp aan`, async (actor) => {
    const uitkomst = await WerkMetJeugd.as(actor).biedBesluitAan(nummerVanDeAanvraag());
    if (uitkomst !== 'aangeboden') throw new Error(`Aanbieden is geweigerd: ${uitkomst.geweigerd}`);
  });

export const ProbeerDeAfwijzingVanJeugdhulpAanTeBieden = () =>
  Interaction.where(`#actor probeert de afwijzing van jeugdhulp aan te bieden`, async (actor) => {
    const uitkomst = await WerkMetJeugd.as(actor).biedBesluitAan(nummerVanDeAanvraag());
    weigering = uitkomst === 'aangeboden' ? { geweigerd: '(niet geweigerd)' } : uitkomst;
  });

/** De ouder krijgt tot en met morgen (R-094: na vandaag). */
const reactievraag = () => ({ afwijking: TEKSTEN.afwijking, uiterlijk: dagErna(vandaag(), 1) });

export const VraagDeOuderOmEenReactie = () =>
  Interaction.where(`#actor vraagt de ouder om uiterlijk morgen te reageren`, async (actor) => {
    const uitkomst = await WerkMetJeugd.as(actor).vraagReactie(nummerVanDeAanvraag(), reactievraag());
    if (uitkomst !== 'gevraagd') throw new Error(`De vraag is niet gesteld: ${uitkomst.geweigerd}`);
  });

export const ProbeerDeOuderOmEenReactieTeVragen = () =>
  Interaction.where(`#actor probeert de ouder om een reactie te vragen`, async (actor) => {
    const uitkomst = await WerkMetJeugd.as(actor).vraagReactie(nummerVanDeAanvraag(), reactievraag());
    weigering = uitkomst === 'gevraagd' ? { geweigerd: '(niet geweigerd)' } : uitkomst;
  });

/** Zoals de ouder haar hoort te lezen. */
export const deReactievraag = reactievraag;

export const DeReactievraagOverJeugdhulp = () =>
  Question.about('de vraag om een reactie over de aanvraag jeugdhulp', (actor) =>
    VraagJeugdhulpInHetPortaal.as(actor).reactievraagBij(nummerVanDeAanvraag()),
  );

export const LegDeReactieVanDeOuderVast = () =>
  Interaction.where(`#actor legt vast wat de ouder vandaag per telefoon zei`, (actor) =>
    WerkMetJeugd.as(actor).legReactieVast(nummerVanDeAanvraag(), vandaag(), TEKSTEN.reactie),
  );

/** De zeven dagen vanaf vandaag tellen niet mee in de beslistermijn (R-094). */
export const LegEenWeekUitstelBijJeugdhulpVast = () =>
  Interaction.where(`#actor legt vast dat de ouder instemde met een week uitstel`, async (actor) => {
    const eersteDag = vandaag();
    await WerkMetJeugd.as(actor).legUitstelVast(nummerVanDeAanvraag(), eersteDag, dagErna(eersteDag, 6));
  });

/** De ouder krijgt een week (R-094). Ook zoals de ouder haar hoort te lezen. */
export const deAanvulvraag = () => ({ stukken: [TEKSTEN.stuk], uiterlijk: dagErna(vandaag(), 7) });

export const VraagDeOuderOmEenAanvulling = () =>
  Interaction.where(`#actor vraagt de ouder om de aanvraag binnen een week aan te vullen`, (actor) =>
    WerkMetJeugd.as(actor).vraagAanvulling(nummerVanDeAanvraag(), deAanvulvraag()),
  );

export const DeAanvulvraagOverJeugdhulp = () =>
  Question.about('de vraag om een aanvulling over de aanvraag jeugdhulp', (actor) =>
    VraagJeugdhulpInHetPortaal.as(actor).aanvulvraagBij(nummerVanDeAanvraag()),
  );

/** Testgegeven: de laatste dag om aan te vullen was gisteren (R-094). */
export const LaatDeTijdOmAanTeVullenVerstrijken = (gemeente: string) =>
  Interaction.where(`#actor laat de tijd om aan te vullen van de ouder verstrijken`, (actor) =>
    BeheerJeugdtestgegevens.as(actor).laatAanvultermijnVerstrijken(gemeente, nummerVanDeAanvraag()),
  );

export const LegDeAanvullingVanDeOuderVast = () =>
  Interaction.where(`#actor legt vast dat de aanvulling van de ouder vandaag binnenkwam`, (actor) =>
    WerkMetJeugd.as(actor).legAanvullingVast(nummerVanDeAanvraag(), vandaag()),
  );

export const BereidVoorOmJeugdhulpNietTeBehandelen = () =>
  Interaction.where(`#actor bereidt voor om de aanvraag jeugdhulp niet te behandelen`, (actor) =>
    WerkMetJeugd.as(actor).bereidNietBehandelenVoor(nummerVanDeAanvraag()),
  );

/** De laatste dag zoals de eigen aanvraag hem noemt (JJJJ-MM-DD), of null zolang die niet bekend is. */
export const DeUitersteBeslisdatumVolgensDeOuder = () =>
  Question.about('de uiterste beslisdatum bij de eigen aanvraag', (actor) =>
    VraagJeugdhulpInHetPortaal.as(actor).beslissingUiterlijk(nummerVanDeAanvraag()),
  );

/** Wat de bevestiging bij het aanvragen noemde. */
export const beslisdatumBijHetAanvragen = (): string => deAanvraag().beslissingUiterlijk;

/** Negen weken na de ontvangst, of de eerste werkdag daarna; de vaste dagen staan in GC-315. */
export const DeOuderLeestEenWeekLater = () =>
  Question.about('of de eigen aanvraag een uiterste beslisdatum van een week later noemt', async (actor) => {
    const uiterlijk = await VraagJeugdhulpInHetPortaal.as(actor).beslissingUiterlijk(nummerVanDeAanvraag());
    return uiterlijk !== null && hoortBij(deAanvraag().ontvangenOp, uiterlijk, 63);
  });

export const HetAangebodenBesluitOverJeugdhulp = () =>
  Question.about('wat de besluitvormer bij het besluit over jeugdhulp leest', (actor) =>
    WerkMetJeugd.as(actor).besluitTerVaststelling(nummerVanDeAanvraag()),
  );

export const LigtHetBesluitOverJeugdhulpTerVaststelling = () =>
  Question.about('of het besluit over jeugdhulp bij de besluiten om vast te stellen staat', async (actor) =>
    (await WerkMetJeugd.as(actor).aanvragenTerVaststelling()).includes(nummerVanDeAanvraag()),
  );

export const DeTekstVanHetBesluitOverJeugdhulp = () =>
  Question.about('de tekst van het besluit bij de berichten', async (actor) => {
    return (await VraagJeugdhulpInHetPortaal.as(actor).besluitBij(nummerVanDeAanvraag()))?.tekst ?? '';
  });

export const StelDeToekenningVanJeugdhulpVast = () =>
  Interaction.where(`#actor stelt de toekenning van jeugdhulp vast`, async (actor) => {
    const uitkomst = await WerkMetJeugd.as(actor).stelVast(nummerVanDeAanvraag());
    if ('geweigerd' in uitkomst) throw new Error(`Vaststellen is geweigerd: ${uitkomst.geweigerd}`);
    vastgesteld = uitkomst;
  });

export const ProbeerDeToekenningVanJeugdhulpVastTeStellen = () =>
  Interaction.where(`#actor probeert de toekenning van jeugdhulp vast te stellen`, async (actor) => {
    const uitkomst = await WerkMetJeugd.as(actor).stelVast(nummerVanDeAanvraag());
    weigering = 'geweigerd' in uitkomst ? uitkomst : { geweigerd: '(niet geweigerd)' };
  });

/** De dag vóór elke ingangsdatum die de drivers gebruiken: het aangeboden besluit gaat over hulp van daarna. */
const LAATSTE_DAG = '2027-01-31';

export const LaatDeJeugdhulpaanbiederStoppen = (gemeente: string) =>
  Interaction.where(`#actor legt de laatste dag van de jeugdhulpaanbieders van ${gemeente} vast`, (actor) =>
    BeheerJeugdtestgegevens.as(actor).laatAanbiedersStoppen(gemeente, LAATSTE_DAG),
  );

export const StuurDeToekenningVanJeugdhulpTerug = (reden: string) =>
  Interaction.where(`#actor stuurt de toekenning van jeugdhulp terug met de reden ${reden}`, (actor) =>
    WerkMetJeugd.as(actor).stuurBesluitTerug(nummerVanDeAanvraag(), reden),
  );

export const VerstuurHetBesluitPerPost = () =>
  Interaction.where(`#actor opent de brief met het besluit en legt vast dat hij is verstuurd`, async (actor) => {
    const dag = vandaag();
    verstuurd = { dag, ...(await WerkMetJeugd.as(actor).verstuurBesluitPerPost(nummerVanDeAanvraag(), dag)) };
  });

/** De ouder belde vandaag; onthoudt de dag, want die staat in de bevestiging. */
export const LegIntrekkenVanJeugdhulpVast = (ouder: string) =>
  Interaction.where(`#actor legt vast dat ${ouder} de aanvraag jeugdhulp introk`, async (actor) => {
    const dag = vandaag();
    const uitkomst = await WerkMetJeugd.as(actor).legIntrekkenVast(nummerVanDeAanvraag(), dag);
    if (uitkomst !== 'ingetrokken') throw new Error(`Intrekken is geweigerd: ${uitkomst.geweigerd}`);
    ingetrokken = dag;
  });

export const ProbeerIntrekkenVanJeugdhulpVastTeLeggen = (ouder: string) =>
  Interaction.where(`#actor probeert vast te leggen dat ${ouder} de aanvraag jeugdhulp introk`, async (actor) => {
    const uitkomst = await WerkMetJeugd.as(actor).legIntrekkenVast(nummerVanDeAanvraag(), vandaag());
    weigering = uitkomst === 'ingetrokken' ? { geweigerd: '(niet geweigerd)' } : uitkomst;
  });

// Doorsturen, sluiten en weer openen (R-095 en R-096)

export const LegWoonplaatsInEenAndereGemeenteVast = (kind: string) =>
  Interaction.where(`#actor legt vast dat ${kind} in een andere gemeente woont`, (actor) =>
    WerkMetJeugd.as(actor).legWoonplaatsElders(nummerVanDeAanvraag()),
  );

/** Wat de consulent vandaag vastlegt, en de ouder hoort te lezen. */
export const deJeugddoorsturing = () => ({
  naar: 'Gemeente Duinrade (synthetisch)',
  op: vandaag(),
  reden: TEKSTEN.waaromDoorgestuurd,
});

export const StuurDeAanvraagJeugdhulpDoor = () =>
  Interaction.where(`#actor legt vast dat de aanvraag jeugdhulp vandaag is doorgestuurd`, async (actor) => {
    const uitkomst = await WerkMetJeugd.as(actor).stuurDoor(nummerVanDeAanvraag(), deJeugddoorsturing());
    if (uitkomst !== 'doorgestuurd') throw new Error(`Doorsturen is geweigerd: ${uitkomst.geweigerd}`);
  });

export const ProbeerDeAanvraagJeugdhulpDoorTeSturen = () =>
  Interaction.where(`#actor probeert de aanvraag jeugdhulp door te sturen`, async (actor) => {
    const uitkomst = await WerkMetJeugd.as(actor).stuurDoor(nummerVanDeAanvraag(), deJeugddoorsturing());
    weigering = uitkomst === 'doorgestuurd' ? { geweigerd: '(niet geweigerd)' } : uitkomst;
  });

export const SluitDeDubbeleJeugdzaak = () =>
  Interaction.where(`#actor sluit de zaak over jeugdhulp, want de eerdere aanvraag loopt door`, async (actor) => {
    const aanvraagDieDoorloopt = uitEenEerdereStap(eerdereAanvraag, 'eerdere aanvraag jeugdhulp');
    const nummer = await WerkMetJeugd.as(actor).sluitZaak(nummerVanDeAanvraag(), {
      reden: 'dubbel',
      aanvraagDieDoorloopt,
    });
    nummerBijHetSluiten = nummer ?? undefined;
  });

export const SluitDeJeugdzaakNaOverlijden = (kind: string) =>
  Interaction.where(`#actor sluit de zaak over jeugdhulp, want ${kind} is overleden`, async (actor) => {
    await WerkMetJeugd.as(actor).sluitZaak(nummerVanDeAanvraag(), { reden: 'overleden' });
  });

export const OpenDeJeugdzaakWeer = () =>
  Interaction.where(`#actor opent de zaak over jeugdhulp weer`, (actor) =>
    WerkMetJeugd.as(actor).heropenZaak(nummerVanDeAanvraag()),
  );

/** Het zaaknummer van de eerdere aanvraag, zoals de consulent het bij het sluiten opgaf. */
export const nummerVanDeEerdereAanvraag = (): string =>
  uitEenEerdereStap(nummerBijHetSluiten, 'zaaknummer bij het sluiten');

export const VerstuurDeJeugdtoewijzingOpnieuw = () =>
  Interaction.where(`#actor verstuurt de toewijzing van jeugdhulp opnieuw`, (actor) =>
    WerkMetJeugd.as(actor).verstuurToewijzingOpnieuw(nummerVanDeAanvraag()),
  );

/** Wacht tot de consulent deze taak heeft; de verzender maakt haar als hij het bericht niet mag versturen. */
export const WachtOpDeTaakBijDeAanvraagJeugdhulp = (taak: string) =>
  Interaction.where(`#actor wacht op de taak ${taak}`, async (actor) => {
    const { taken } = await wachtTot(
      () => WerkMetJeugd.as(actor).zaak(nummerVanDeAanvraag()),
      (zaak) => zaak.taken.includes(taak),
      WACHT_OP_DE_VERZENDER_MS,
    );
    if (!taken.includes(taak)) throw new Error(`Geen taak ${taak}; wel: ${taken.join(', ') || 'geen'}`);
  });

export const RondDeJeugdtoewijzingZelfAf = (uitkomst: string) =>
  Interaction.where(`#actor rondt de toewijzing van jeugdhulp zelf af: ${uitkomst}`, (actor) =>
    WerkMetJeugd.as(actor).rondToewijzingZelfAf(nummerVanDeAanvraag(), { uitkomst, toelichting: TEKSTEN.toelichting }),
  );

export const ProbeerDeToewijzingstaakAfTeSluitenZonderUitkomst = () =>
  Interaction.where(`#actor probeert de taak over de toewijzing af te sluiten zonder uitkomst`, async (actor) => {
    const invoer = { uitkomst: '', toelichting: TEKSTEN.toelichting };
    const uitkomst = await WerkMetJeugd.as(actor).sluitToewijzingstaakAf(nummerVanDeAanvraag(), invoer);
    weigering = uitkomst === 'afgesloten' ? { geweigerd: '(niet geweigerd)' } : uitkomst;
  });

export const SluitHetJeugddossier = () =>
  Interaction.where(`#actor sluit het jeugddossier`, async (actor) => {
    const uitkomst = await WerkMetJeugd.as(actor).sluitDossier(nummerVanDeAanvraag());
    if (uitkomst !== 'gesloten') {
      throw new Error(`Sluiten is geweigerd: ${uitkomst.geweigerd} (${uitkomst.openstaand.join(', ')})`);
    }
  });

export const ProbeerHetJeugddossierTeSluiten = () =>
  Interaction.where(`#actor probeert het jeugddossier te sluiten`, async (actor) => {
    const uitkomst = await WerkMetJeugd.as(actor).sluitDossier(nummerVanDeAanvraag());
    weigering = uitkomst === 'gesloten' ? { geweigerd: '(niet geweigerd)' } : uitkomst;
  });

export const HerverdeelDeAanvraagJeugdhulp = (van: string, naar: string) =>
  Interaction.where(`#actor geeft de aanvraag jeugdhulp van ${van} aan ${naar}`, async (actor) => {
    await WerkMetJeugd.as(actor).herverdeel(nummerVanDeAanvraag(), van, naar);
    consulent = naar;
  });

/** Wat de teamleider bij de aanvraag ziet als hij deze stap opent (R-084); null als ze er niet in ligt. */
export const DeAanvraagJeugdhulpInDeStap = (stap: string) =>
  Question.about(`de aanvraag jeugdhulp in de stap ${stap}`, (actor) =>
    WerkMetJeugd.as(actor).inDeStap(nummerVanDeAanvraag(), stap),
  );

// Vragen over de aanvraag

export const DagVanOntvangstIsVandaag = () =>
  Question.about('of de bevestiging vandaag als dag van ontvangst noemt', () =>
    deAanvraag().dagen.includes(deAanvraag().ontvangenOp),
  );

/** Acht weken na de ontvangst, of de eerste werkdag daarna (R-038); welke dag precies, staat in V-J1 en V-J2. */
export const UitersteBeslisdatumHoortBijDeOntvangst = () =>
  Question.about('of de uiterste beslisdatum bij de dag van ontvangst hoort', () => {
    const { ontvangenOp, beslissingUiterlijk } = deAanvraag();
    return hoortBij(ontvangenOp, beslissingUiterlijk, 56);
  });

export const VertrouwenspersoonInDeBevestiging = () =>
  Question.about('wat de bevestiging over de vertrouwenspersoon zegt', () => deAanvraag().vertrouwenspersoon);

export const StaatBijDeEigenZaken = () =>
  Question.about('of de aanvraag jeugdhulp bij de eigen zaken staat', (actor) =>
    VraagJeugdhulpInHetPortaal.as(actor).staatBijDeZaken(nummerVanDeAanvraag()),
  );

export const AanvragenLukt = (kind: string) =>
  Question.about(`of aanvragen voor ${kind} lukt`, async (actor) => {
    return (await VraagJeugdhulpInHetPortaal.as(actor).probeerAanTeVragen(kind)) === 'aangevraagd';
  });

export const AantalNieuweAanvragenVoor = (kind: string) =>
  Question.about(`hoeveel aanvragen jeugdhulp er voor ${kind} bij kwamen`, async (actor) => {
    const nu = await BeheerJeugdtestgegevens.as(actor).aantalAanvragenVoor(kind);
    return nu - uitEenEerdereStap(aanvragenVooraf, 'telling van de aanvragen');
  });

type Acteur = AnswersQuestions & UsesAbilities;

/** Een ouder leest in het portaal, een medewerker in de werkplek. */
const antwoordOp = (actor: Acteur, wie: 'ouder' | 'medewerker', nummer: string): Promise<string> =>
  wie === 'ouder'
    ? VraagJeugdhulpInHetPortaal.as(actor).antwoordOpAanvraag(nummer)
    : WerkMetJeugd.as(actor).antwoordOpAanvraag(nummer);

export const HetAntwoordOpDeAanvraag = (wie: 'ouder' | 'medewerker') =>
  Question.about('het antwoord op de aanvraag jeugdhulp', (actor) => antwoordOp(actor, wie, nummerVanDeAanvraag()));

/** Het antwoord op een nummer dat niet bestaat. */
export const HetAntwoordOpEenOnbekendeAanvraag = (wie: 'ouder' | 'medewerker') =>
  Question.about('het antwoord op een aanvraag die niet bestaat', (actor) => antwoordOp(actor, wie, ONBEKEND_NUMMER));

export const HetAntwoordOpDeMelding = (melding: string) =>
  Question.about('het antwoord op de melding voor de Wmo', (actor) =>
    WerkMetJeugd.as(actor).antwoordOpMelding(melding),
  );

export const HetAntwoordOpEenOnbekendeMelding = () =>
  Question.about('het antwoord op een melding die niet bestaat', (actor) =>
    WerkMetJeugd.as(actor).antwoordOpMelding('00000000-0000-4000-8000-000000000000'),
  );

export const EigenWerk = (domein: 'Wmo' | 'Jeugd') =>
  Question.about(`de eigen werkvoorraad en taken (${domein})`, (actor) => WerkMetJeugd.as(actor).eigenWerk(domein));

export const BerichtenOverDeAanvraag = () =>
  Question.about('de berichten over de aanvraag jeugdhulp', (actor) =>
    VraagJeugdhulpInHetPortaal.as(actor).berichtenOver(nummerVanDeAanvraag()),
  );

export const HetGedeeldeDocumentOphalen = () =>
  Question.about('wat er gebeurt bij het ophalen van het gedeelde document', (actor) =>
    VraagJeugdhulpInHetPortaal.as(actor).haalDocumentOp(
      nummerVanDeAanvraag(),
      uitEenEerdereStap(document, 'gedeeld document'),
    ),
  );

export const AuditOverDeAanvraagJeugdhulp = (gemeente: string, wie: string) =>
  Question.about(`de audittrail van ${wie} over de aanvraag jeugdhulp`, (actor) =>
    BeheerJeugdtestgegevens.as(actor).auditOver(gemeente, nummerVanDeAanvraag(), wie),
  );

// Vragen over het besluit

export const RedenVanDeWeigering = () =>
  Question.about('waarom het werd geweigerd', () => uitEenEerdereStap(weigering, 'poging').geweigerd);

export const WatErOpenstaat = () =>
  Question.about('wat er volgens de weigering nog openstaat', () => [
    ...(uitEenEerdereStap(weigering, 'poging').openstaand ?? []),
  ]);

/** Het besluit in het bericht van de ouder: het kind (de voornaam, zoals in de specificatie) en de laatste dag voor bezwaar. */
export const HetBesluitInHetBericht = () =>
  Question.about('het besluit bij de berichten', async (actor) => {
    const besluit = await VraagJeugdhulpInHetPortaal.as(actor).besluitBij(nummerVanDeAanvraag());
    return besluit === null ? null : { kind: besluit.kind.split(' ')[0], bezwaarTot: besluit.bezwaarTot };
  });

/** De bevestiging van het intrekken in het bericht van de ouder: het kind (de voornaam) en de dag. */
export const HetIntrekkenInHetBericht = () =>
  Question.about('het intrekken bij de berichten', async (actor) => {
    const intrekking = await VraagJeugdhulpInHetPortaal.as(actor).intrekkingBij(nummerVanDeAanvraag());
    return intrekking === null
      ? null
      : { kind: intrekking.kind.split(' ')[0], ingetrokkenOp: intrekking.ingetrokkenOp };
  });

export const DagWaaropDeAanvraagIsIngetrokken = () =>
  Question.about('wanneer de aanvraag volgens de eigen aanvraag is ingetrokken', (actor) =>
    VraagJeugdhulpInHetPortaal.as(actor).ingetrokkenOp(nummerVanDeAanvraag()),
  );

/** De bevestiging van het doorsturen in het bericht van de ouder, met het kind op voornaam. */
export const HetDoorsturenInHetBericht = () =>
  Question.about('het doorsturen bij de berichten', async (actor) => {
    const bericht = await VraagJeugdhulpInHetPortaal.as(actor).doorsturingBij(nummerVanDeAanvraag());
    return bericht === null ? null : { ...bericht, kind: bericht.kind.split(' ')[0] };
  });

export const DagWaaropDeAanvraagIsDoorgestuurd = () =>
  Question.about('wanneer de aanvraag volgens de eigen aanvraag is doorgestuurd', (actor) =>
    VraagJeugdhulpInHetPortaal.as(actor).doorgestuurdOp(nummerVanDeAanvraag()),
  );

export const HetSluitenInHetBericht = () =>
  Question.about('het sluiten van de zaak bij de berichten', (actor) =>
    VraagJeugdhulpInHetPortaal.as(actor).sluitingBij(nummerVanDeAanvraag()),
  );

/** De dag die bij het vastleggen is ingevuld. */
export const deDagVanIntrekken = (): string => uitEenEerdereStap(ingetrokken, 'aanvraag die is ingetrokken');

/** De laatste dag voor bezwaar zoals het vaststellen hem gaf. */
export const laatsteDagVoorBezwaar = (): string =>
  uitEenEerdereStap(vastgesteld?.bezwaarTot ?? undefined, 'besluit dat is bekendgemaakt');

/** Wat er per post is verstuurd: de dag en de tekst van de brief. */
export const deVerstuurdeBrief = () => uitEenEerdereStap(verstuurd, 'besluit dat per post is verstuurd');

export const DagWaaropHetBesluitIsVerstuurd = () =>
  Question.about('wanneer het besluit volgens de eigen aanvraag per post is verstuurd', (actor) =>
    VraagJeugdhulpInHetPortaal.as(actor).besluitVerstuurdOp(nummerVanDeAanvraag()),
  );

/** Zes weken na de dag van versturen, of de eerste werkdag daarna (R-043); welke dag precies, staat in GC-198. */
export const BezwaartermijnHoortBijHetVersturen = () =>
  Question.about('of de laatste dag voor bezwaar bij de dag van versturen hoort', async (actor) => {
    const { bezwaarTot } = await WerkMetJeugd.as(actor).dossier(nummerVanDeAanvraag());
    return bezwaarTot !== null && hoortBij(deVerstuurdeBrief().dag, bezwaarTot, 42);
  });

/** De mails aan het eigen adres van de ouder; wacht tot er een naar het besluit verwijst. */
export const MailsOverDeAanvraag = (ouder: string, verwijzing: string) =>
  Question.about(`de e-mails aan ${ouder}`, (actor) =>
    wachtTot(
      () => BeheerTestgegevens.as(actor).mailsAanHetEigenAdres(ouder),
      (mails) => mails.some((mail) => mail.tekst.includes(verwijzing)),
      WACHT_OP_DE_KENNISGEVER_MS,
    ),
  );

export const VerwijzingNaarHetBesluit = () =>
  Question.about('waar het besluit bij de berichten staat', async (actor) => {
    const besluit = await VraagJeugdhulpInHetPortaal.as(actor).besluitBij(nummerVanDeAanvraag());
    if (besluit === null) throw new Error(`${actor.name} heeft geen besluit bij de berichten`);
    return `/berichten/${besluit.bericht}`;
  });

// Vragen over de zaak, de toewijzing en het dossier

export const TakenBijDeAanvraagJeugdhulp = () =>
  Question.about('de taken bij de aanvraag jeugdhulp', async (actor) => [
    ...(await WerkMetJeugd.as(actor).zaak(nummerVanDeAanvraag())).taken,
  ]);

export const StandVanDeJeugdtoewijzing = () =>
  Question.about('de stand van de toewijzing van jeugdhulp', async (actor) => {
    return (await WerkMetJeugd.as(actor).zaak(nummerVanDeAanvraag())).toewijzing;
  });

/** De uitkomst en de toelichting die de consulent vastlegde, de nieuwste eerst. */
export const HoeHetMetDeJeugdhulpVerderGing = () =>
  Question.about('hoe het met de toegekende jeugdhulp verder ging', async (actor) => {
    const { afrondingen } = await WerkMetJeugd.as(actor).zaak(nummerVanDeAanvraag());
    return afrondingen.map(({ uitkomst, toelichting }) => ({ uitkomst, toelichting }));
  });

export const HetJeugddossier = () =>
  Question.about('het jeugddossier', (actor) => WerkMetJeugd.as(actor).dossier(nummerVanDeAanvraag()));

export const RedenVanHetTerugsturenVanJeugdhulp = () =>
  Question.about('de reden waarom het besluit over jeugdhulp is teruggestuurd', (actor) =>
    WerkMetJeugd.as(actor).redenVanHetTerugsturen(nummerVanDeAanvraag()),
  );

export const OpslaanVanDeBeoordeling = () =>
  Question.about('wat er gebeurt bij het opslaan van de beoordeling', (actor) =>
    WerkMetJeugd.as(actor).beoordeel(nummerVanDeAanvraag()),
  );

async function toewijzingVan(actor: Acteur, gemeente: string): Promise<JeugdtoewijzingInDeWachtrij> {
  const gevonden = await BeheerJeugdtestgegevens.as(actor).toewijzingBij(gemeente, nummerVanDeAanvraag());
  if (gevonden === null) throw new Error('Geen toewijzing bij de aanvraag jeugdhulp');
  return gevonden;
}

export const HeeftEenJeugdtoewijzing = (gemeente: string) =>
  Question.about('of er een toewijzing van jeugdhulp is', async (actor) => {
    return (await BeheerJeugdtestgegevens.as(actor).toewijzingBij(gemeente, nummerVanDeAanvraag())) !== null;
  });

export const DeJeugdtoewijzing = (gemeente: string) =>
  Question.about('de toewijzing van jeugdhulp', (actor) => toewijzingVan(actor, gemeente));

export const eerdereJeugdtoewijzing = (): JeugdtoewijzingInDeWachtrij =>
  uitEenEerdereStap(eerdereToewijzing, 'toewijzing van jeugdhulp');

/** Zoals ze in een bericht aan de aanbieder horen te staan. */
export const PersoonInHetBerichtVan = (naam: string) =>
  Question.about(`wie ${naam} is`, (actor) => BeheerJeugdtestgegevens.as(actor).persoon(naam));

/** Wie de aanvraag nu behandelt. */
export const behandelaar = (): string => uitEenEerdereStap(consulent, 'jeugdconsulent van de aanvraag');

// Een zaak na een verwijzing door een arts (jeugdhulp-na-verwijzing.feature; R-110 tot en met R-114)

/** De aanbieder stuurt, de ketenverzender haalt op, en de API maakt er een zaak van. */
export const LaatEenAanbiederOmJeugdhulpVragen = (gemeente: string, kind: string | 'onbekend') =>
  Interaction.where(`#actor laat een aanbieder in ${gemeente} na een verwijzing om hulp vragen`, async (actor) => {
    const beheer = BeheerJeugdtestgegevens.as(actor);
    referentieVanHetVerzoek = await beheer.stuurVerzoekVanEenAanbieder(gemeente, kind);
    const zaak = await beheer.wachtOpDeZaakVan(gemeente, referentieVanHetVerzoek, WACHT_OP_DE_VERZENDER_MS);
    if ((zaak === null) !== (kind === 'onbekend')) throw new Error(`Onverwacht ${zaak === null ? 'geen' : 'een'} zaak`);
    zaakNaVerwijzing = zaak ?? undefined;
  });

export const referentieVanDeAanbieder = (): string => uitEenEerdereStap(referentieVanHetVerzoek, 'verzoek');

export const DeZaakInDeTeamlijst = () =>
  Question.about('de zaak in de lijst van het Jeugdteam', (actor) =>
    WerkMetJeugd.as(actor).inDeTeamlijst(nummerVanDeAanvraag()),
  );

/** Vijf werkdagen na vandaag (R-112). Een feestdag schuift hem op, hoogstens drie in deze dagen; welke dag precies, staat in GC-350. */
export const isBinnenVijfWerkdagen = (uiterlijk: string | null): boolean => {
  if (uiterlijk === null) return false;
  const doordeweeks = (dag: string) => ![0, 6].includes(new Date(`${dag}T00:00:00Z`).getUTCDay());
  let werkdagen = 0;
  for (let dag = dagErna(vandaag(), 1); dag <= uiterlijk; dag = dagErna(dag, 1)) if (doordeweeks(dag)) werkdagen += 1;
  return doordeweeks(uiterlijk) && werkdagen >= 5 && werkdagen <= 8;
};

export const WaaromErGeenZaakVanHetVerzoekKwam = () =>
  Question.about('waarom er van het verzoek geen zaak kwam', (actor) =>
    WerkMetJeugd.as(actor).verzoekZonderZaak(referentieVanDeAanbieder()),
  );

export const ToetsDeVerwijzing = (pastBinnenHetContract: boolean) =>
  Interaction.where(`#actor toetst de verwijzing`, (actor) =>
    WerkMetJeugd.as(actor).toetsVerwijzing(nummerVanDeAanvraag(), pastBinnenHetContract),
  );

export const VraagHetGezagOp = () =>
  Interaction.where(`#actor vraagt op wie het gezag heeft`, (actor) =>
    WerkMetJeugd.as(actor).vraagGezagOp(nummerVanDeAanvraag()),
  );

export const BereidEenToekenningNaVerwijzingVoor = () =>
  Interaction.where(`#actor bereidt een toekenning voor van wat de aanbieder vroeg`, (actor) =>
    WerkMetJeugd.as(actor).bereidToekenningNaVerwijzingVoor(nummerVanDeAanvraag()),
  );

export const BiedDeToekenningNaVerwijzingAan = () =>
  Interaction.where(`#actor biedt de toekenning aan`, async (actor) => {
    const uitkomst = await WerkMetJeugd.as(actor).biedBesluitAan(nummerVanDeAanvraag());
    if (uitkomst !== 'aangeboden') throw new Error(`Aanbieden is geweigerd: ${uitkomst.geweigerd}`);
  });

export const ProbeerDeToekenningNaVerwijzingAanTeBieden = () =>
  Interaction.where(`#actor probeert de toekenning aan te bieden`, async (actor) => {
    const uitkomst = await WerkMetJeugd.as(actor).biedBesluitAan(nummerVanDeAanvraag());
    weigering = uitkomst === 'aangeboden' ? { geweigerd: '(niet geweigerd)' } : uitkomst;
  });

export const OpenDeBriefAan = (ouder: string) =>
  Interaction.where(`#actor opent de brief aan ${ouder}`, async (actor) => {
    const brief = await WerkMetJeugd.as(actor).openBriefAan(nummerVanDeAanvraag(), ouder);
    brievenAanDeOuders = { ...brievenAanDeOuders, [ouder]: brief };
  });

export const ProbeerHetVersturenVanDeBrievenVastTeLeggen = () =>
  Interaction.where(`#actor probeert vast te leggen dat de brieven zijn verstuurd`, async (actor) => {
    const uitkomst = await WerkMetJeugd.as(actor).legVerzendingVast(nummerVanDeAanvraag(), vandaag());
    weigering = uitkomst === 'vastgelegd' ? { geweigerd: '(niet geweigerd)' } : uitkomst;
  });

export const LegHetVersturenVanDeBrievenVast = () =>
  Interaction.where(`#actor legt vast dat alle brieven vandaag zijn verstuurd`, async (actor) => {
    const dag = vandaag();
    const uitkomst = await WerkMetJeugd.as(actor).legVerzendingVast(nummerVanDeAanvraag(), dag);
    if (uitkomst !== 'vastgelegd') throw new Error(`Vastleggen is geweigerd: ${uitkomst.geweigerd}`);
    verstuurd = { dag, brief: Object.values(brievenAanDeOuders).join('\n') };
  });

export const deBriefAan = (ouder: string): string => uitEenEerdereStap(brievenAanDeOuders[ouder], `brief aan ${ouder}`);
