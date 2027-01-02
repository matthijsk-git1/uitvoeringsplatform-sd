import { Interaction, Question } from '@serenity-js/core';
import {
  BehandelBijstand,
  BeheerInkomenstestgegevens,
  type Bijstandskeuzes,
  type BijstandBevestigd,
  type Bijstandsbrief,
  type Bijstandsstuk,
  type Toestemming,
  VraagBijstandInHetPortaal,
  type UitzonderingVanVernietigen,
} from './poorten-inkomen.ts';
import { BeheerTestgegevens, type Vernietigingsrun } from './poorten.ts';
import { hoortBij } from './portaal.ts';
import { vandaag } from './raadplegingen.ts';

// Taken en vragen voor bijzondere-bijstand-*.feature (R-060 tot en met R-063, R-068, R-072 en R-073 van inkomen), in domeintaal (screenplay). Een scenario
// gaat over één aanvraag; die onthoudt dit bestand. Geen HTTP-, browser- of databasedetails (.claude/rules/testen.md).

interface Aangevraagd extends BijstandBevestigd {
  /** De dag in Nederland vlak voor en vlak na het aanvragen: de dag van ontvangst is een van de twee. */
  readonly dagen: readonly string[];
}

/** Een nummer dat niet bestaat, om een weigering mee te vergelijken. */
const ONBEKEND_NUMMER = 'IA-00000000-0000-4000-8000-000000000000';

// Per scenario.
let aanvraag: Aangevraagd | undefined;
let brief: Bijstandsbrief | undefined;
let oudDossier: string | undefined;
let run: Vernietigingsrun | undefined;
/** De motivering van het eerste besluit in dit scenario. */
let motivering: string;
/** Voor een scenario met een ander eerste besluit dan de afwijzing hieronder. */
export const onthoudMotivering = (tekst: string): void => {
  motivering = tekst;
};
export function nieuwScenario(): void {
  aanvraag = undefined;
  brief = undefined;
  oudDossier = undefined;
  run = undefined;
  motivering = MOTIVERING;
}
export function deAanvraag(): Aangevraagd {
  if (aanvraag === undefined) throw new Error('Geen aanvraag bijzondere bijstand uit een eerdere stap');
  return aanvraag;
}

export const LaatAanvragenVoorBijstandToe = (gemeente: string) =>
  Interaction.where(`#actor laat gemeente ${gemeente} aanvragen voor bijzondere bijstand aannemen`, (actor) =>
    BeheerInkomenstestgegevens.as(actor).laatAanvragenToe(gemeente),
  );

export const VraagBijstandAan = (keuzes: Partial<Bijstandskeuzes> = {}) =>
  Interaction.where(`#actor vraagt bijzondere bijstand aan`, async (actor) => {
    const voor = vandaag();
    const bevestigd = await VraagBijstandInHetPortaal.as(actor).vraagAan({
      metPartner: false,
      berichtenViaHetPortaal: false,
      ...keuzes,
    });
    aanvraag = { ...bevestigd, dagen: [voor, vandaag()] };
  });

// bijzondere-bijstand-met-partner.feature (R-098)

/** Een poging met gegevens van de partner die niet bij elkaar horen. */
export const WaaromAanvragenNietKanMet = (partner: string) =>
  Question.about(`waarom aanvragen niet kan met een verkeerde geboortedatum van ${partner}`, async (actor) => {
    const portaal = VraagBijstandInHetPortaal.as(actor);
    const aantal = await portaal.aantalAanvragen();
    const reden = await portaal.redenVanWeigeren({
      metPartner: true,
      berichtenViaHetPortaal: true,
      partner: { naam: partner, geboortedatumKlopt: false },
    });
    return { reden, erbij: (await portaal.aantalAanvragen()) - aantal };
  });

export const AntwoordAlsPartner = (toestemming: Toestemming) =>
  Interaction.where(`#actor antwoordt als partner ${toestemming}`, (actor) =>
    VraagBijstandInHetPortaal.as(actor).antwoordAlsPartner(deAanvraag().aanvraag, toestemming),
  );

export const HetAntwoordOpToestemming = (nummer: 'die aanvraag' | 'een onbekende') =>
  Question.about(`het antwoord op toestemming geven voor ${nummer}`, (actor) =>
    VraagBijstandInHetPortaal.as(actor).antwoordOpToestemming(
      nummer === 'die aanvraag' ? deAanvraag().aanvraag : ONBEKEND_NUMMER,
    ),
  );

export const WaaromBuitenDeRoute = () =>
  Question.about('waarom een medewerker de aanvraag buiten het systeem behandelt', (actor) =>
    BehandelBijstand.as(actor).redenenBuitenDeRoute(deAanvraag().aanvraag),
  );

export const WatDeBerekeningMist = () =>
  Question.about('wat er voor de berekening nog niet bekend is', (actor) =>
    BehandelBijstand.as(actor).ontbreektVoorDeBerekening(deAanvraag().aanvraag),
  );

export const LegToestemmingOpPapierVast = () =>
  Interaction.where(`#actor legt vast dat de partner op papier toestemming gaf`, (actor) =>
    BehandelBijstand.as(actor).legToestemmingVast(deAanvraag().aanvraag, 'ja', vandaag()),
  );

export const DeBerekeningIsVanSamen = () =>
  Question.about('of de berekening in het besluit over beide partners gaat', async (actor) => {
    const tekst = (await VraagBijstandInHetPortaal.as(actor).besluitBij(deAanvraag().aanvraag))?.tekst ?? '';
    return tekst.includes('u en uw partner samen');
  });

export const VoegBesluitVanDeRaadToe = () =>
  Interaction.where(`#actor voegt het besluit van de Raad toe`, (actor) =>
    VraagBijstandInHetPortaal.as(actor).voegBesluitVanDeRaadToe(deAanvraag().aanvraag),
  );

/** De dag van ontvangst van de aanvraag van dit scenario, zoals "Wie zag mijn gegevens" haar noemt (R-072). */
export const datumVanDeBijstandsaanvraag = (): string => deAanvraag().ontvangenOp;

export const OntvangstVanBijstandIsVandaag = () =>
  Question.about('of de bevestiging vandaag als dag van ontvangst noemt', () =>
    deAanvraag().dagen.includes(deAanvraag().ontvangenOp),
  );

/** Acht weken na de ontvangst, of de eerste werkdag daarna (R-061); welke dag precies, staat in V-I1. */
export const BeslisdatumVanBijstandHoortBijDeOntvangst = () =>
  Question.about('of de uiterste beslisdatum bij de dag van ontvangst hoort', () =>
    hoortBij(deAanvraag().ontvangenOp, deAanvraag().beslissingUiterlijk, 56),
  );

export const VervolgInDeBevestiging = () =>
  Question.about('wat er volgens de bevestiging nu gebeurt', () => deAanvraag().vervolg);

export const BijstandStaatBijDeEigenZaken = () =>
  Question.about('of de aanvraag bijzondere bijstand bij de eigen zaken staat', (actor) =>
    VraagBijstandInHetPortaal.as(actor).staatBijDeZaken(deAanvraag().aanvraag),
  );

/** Noemt het bericht dezelfde datums als de bevestiging op het scherm? */
export const BerichtNoemtDezelfdeDatums = () =>
  Question.about('of de ontvangstbevestiging met dezelfde datums bij de berichten staat', async (actor) => {
    const { aanvraag: nummer, ontvangenOp, beslissingUiterlijk } = deAanvraag();
    const bericht = await VraagBijstandInHetPortaal.as(actor).ontvangstbevestigingBij(nummer);
    return bericht?.ontvangenOp === ontvangenOp && bericht.beslissingUiterlijk === beslissingUiterlijk;
  });

export const AantalBesluitenVanDeRaad = () =>
  Question.about('hoeveel besluiten van de Raad er bij de aanvraag staan', (actor) =>
    VraagBijstandInHetPortaal.as(actor).aantalBesluitenVanDeRaad(deAanvraag().aanvraag),
  );

export const HetAntwoordOpDeBijstandsaanvraag = () =>
  Question.about('het antwoord op de aanvraag bijzondere bijstand', (actor) =>
    VraagBijstandInHetPortaal.as(actor).antwoordOpAanvraag(deAanvraag().aanvraag),
  );

export const HetAntwoordOpEenOnbekendeBijstandsaanvraag = () =>
  Question.about('het antwoord op een aanvraag die niet bestaat', (actor) =>
    VraagBijstandInHetPortaal.as(actor).antwoordOpAanvraag(ONBEKEND_NUMMER),
  );

export const AuditOverDeBijstandsaanvraag = (gemeente: string, wie: string) =>
  Question.about(`de audittrail van ${wie} over de aanvraag bijzondere bijstand`, (actor) =>
    BeheerInkomenstestgegevens.as(actor).auditOver(gemeente, deAanvraag().aanvraag, wie),
  );

/** Het team waar aanvragen terechtkomen; wie al lid is, blijft het. */
export const ZetInHetTeamVanInkomen = (gemeente: string, teamleider: string, consulent: string) =>
  Interaction.where(`#actor zet ${teamleider} en ${consulent} in het team van Inkomen van ${gemeente}`, (actor) =>
    BeheerInkomenstestgegevens.as(actor).maakLid(gemeente, {
      [teamleider]: 'inkomensteamleider',
      [consulent]: 'inkomensconsulent',
    }),
  );

export const GeefBijstandsaanvraagAan = (consulent: string) =>
  Interaction.where(`#actor geeft de aanvraag bijzondere bijstand aan ${consulent}`, (actor) =>
    BehandelBijstand.as(actor).geefAan(deAanvraag().aanvraag, consulent),
  );

export const PakBijstandsaanvraagOp = () =>
  Interaction.where(`#actor pakt de aanvraag bijzondere bijstand op`, (actor) =>
    BehandelBijstand.as(actor).pakOp(deAanvraag().aanvraag),
  );

/** Wat de teamleider bij de aanvraag ziet als hij deze stap opent (R-085); null als ze er niet in ligt. */
export const DeBijstandsaanvraagInDeStap = (stap: string) =>
  Question.about(`de aanvraag bijzondere bijstand in de stap ${stap}`, (actor) =>
    BehandelBijstand.as(actor).inDeStap(deAanvraag().aanvraag, stap),
  );

const overDagen = (dagen: number): string => {
  const dag = new Date(`${vandaag()}T00:00:00Z`);
  dag.setUTCDate(dag.getUTCDate() + dagen);
  return dag.toISOString().slice(0, 10);
};
/** Twee weken; hoogstens acht mag (R-063). */
const laatsteDag = (): string => overDagen(14);

// bijzondere-bijstand-op-papier.feature (R-097)

function deBrief(): Bijstandsbrief {
  if (brief === undefined) throw new Error('Geen brief uit een eerdere stap');
  return brief;
}

/** Nog geen handeling in het systeem: de brief ligt op een bureau. */
export const ErKwamGisterenEenBrief = (inwoner: string, partner?: string) =>
  Interaction.where(`#actor weet dat er gisteren een brief van ${inwoner} kwam`, () => {
    brief = { inwoner, ontvangenOp: overDagen(-1), ...(partner !== undefined && { partner }) };
  });

export const NeemDeBriefOver = () =>
  Interaction.where(`#actor neemt de brief met een aanvraag voor bijzondere bijstand over`, async (actor) => {
    const uitkomst = await BehandelBijstand.as(actor).neemBriefOver(deBrief());
    if (uitkomst === 'geweigerd') throw new Error(`${actor.name} mag de brief niet overnemen`);
    // Er is geen bevestiging voor de inwoner op een scherm; de datums leest de consulent bij de aanvraag.
    aanvraag = { ...uitkomst, ontvangenOp: deBrief().ontvangenOp, beslissingUiterlijk: '', vervolg: '', dagen: [] };
  });

/** Een poging. */
export const DeBriefOvernemen = () =>
  Question.about('wat er gebeurt bij het overnemen van de brief', async (actor) => {
    const uitkomst = await BehandelBijstand.as(actor).neemBriefOver(deBrief());
    return uitkomst === 'geweigerd' ? uitkomst : 'aangenomen';
  });

/** De dag waarop de brief kwam telt, niet die van het overnemen; acht weken daarna, of de eerste werkdag (R-061 en R-097). */
export const DatumsHorenBijDeBrief = () =>
  Question.about('of de datums van de aanvraag bij de dag van de brief horen', async (actor) => {
    const { ontvangenOp, beslissingUiterlijk } = await BehandelBijstand.as(actor).datumsVan(deAanvraag().aanvraag);
    return ontvangenOp === deBrief().ontvangenOp && hoortBij(ontvangenOp, beslissingUiterlijk, 56);
  });

export const DeVraagStaatBijDeBerichten = () =>
  Question.about(
    'of de vraag om stukken bij de berichten staat',
    async (actor) => (await VraagBijstandInHetPortaal.as(actor).vraagOmStukkenBij(deAanvraag().aanvraag)) !== null,
  );

export const VraagOmStukken = (stukken: readonly Bijstandsstuk[]) =>
  Interaction.where(`#actor vraagt de inwoner om ${stukken.join(' en ')}`, (actor) =>
    BehandelBijstand.as(actor).vraagOmStukken(deAanvraag().aanvraag, stukken, laatsteDag()),
  );

export const AantalOntbrekendeStukken = () =>
  Question.about('op hoeveel stukken de gemeente wacht', async (actor) => {
    const gevraagd = await VraagBijstandInHetPortaal.as(actor).gevraagdeStukken(deAanvraag().aanvraag);
    return gevraagd?.ontbreken ?? 0;
  });

export const BerichtNoemtDezelfdeLaatsteDag = () =>
  Question.about('of de vraag om stukken met dezelfde laatste dag bij de berichten staat', async (actor) => {
    const { aanvraag: nummer } = deAanvraag();
    const portaal = VraagBijstandInHetPortaal.as(actor);
    const dag = await portaal.vraagOmStukkenBij(nummer);
    return dag !== null && dag === (await portaal.gevraagdeStukken(nummer))?.uiterlijk;
  });

export const OntvangenStukken = () =>
  Question.about('welke gevraagde stukken er zijn', (actor) =>
    BehandelBijstand.as(actor).ontvangenStukken(deAanvraag().aanvraag),
  );

// Besluiten (R-068). Een afwijzing om de kosten vraagt geen berekening.
const TOELICHTING = 'Synthetisch: er is geen besluit van de Raad met een eigen bijdrage.';
const MOTIVERING = 'Synthetische motivering: de Raad voor Rechtsbijstand legde u geen eigen bijdrage op.';
const REDEN_TERUG = 'Synthetische reden: schrijf ook wanneer u het bij de Raad navroeg.';

export const BiedAfwijzingAan = () =>
  Interaction.where(`#actor biedt een afwijzing aan`, (actor) =>
    BehandelBijstand.as(actor).biedAfwijzingAan(deAanvraag().aanvraag, TOELICHTING, MOTIVERING),
  );

const ZONDER_BEWIJS = 'Synthetische motivering: zonder dit bewijs kunnen wij niet bepalen wat u zelf kunt betalen.';

export const LaatDeTermijnVoorHetBewijsVoorbijgaan = (gemeente: string) =>
  Interaction.where(`#actor laat de termijn voor het bewijs van inkomen voorbijgaan`, (actor) =>
    BeheerInkomenstestgegevens.as(actor).laatTermijnVoorbijgaan(gemeente, deAanvraag().aanvraag),
  );

export const BiedNietBehandelenAan = () =>
  Interaction.where(`#actor stelt voor de aanvraag niet te behandelen`, (actor) =>
    BehandelBijstand.as(actor).biedNietBehandelenAan(deAanvraag().aanvraag, ZONDER_BEWIJS),
  );

export const StelBijstandsbesluitVast = () =>
  Interaction.where(`#actor stelt het besluit over bijzondere bijstand vast`, (actor) =>
    BehandelBijstand.as(actor).stelBesluitVast(deAanvraag().aanvraag),
  );

export const StuurBijstandsbesluitTerug = () =>
  Interaction.where(`#actor stuurt het voorstel terug`, (actor) =>
    BehandelBijstand.as(actor).stuurBesluitTerug(deAanvraag().aanvraag, REDEN_TERUG),
  );

export const LegVerzendingVanVandaagVast = () =>
  Interaction.where(`#actor legt vast dat de brief vandaag op de post ging`, (actor) =>
    BehandelBijstand.as(actor).legVerzendingVast(deAanvraag().aanvraag, vandaag()),
  );

export const DeRedenVanTerugsturenKlopt = () =>
  Question.about(
    'of de reden van het terugsturen bij het besluit staat',
    async (actor) => (await BehandelBijstand.as(actor).redenVanTerugsturen(deAanvraag().aanvraag)) === REDEN_TERUG,
  );

export const HetAntwoordOpVaststellen = (nummer: 'dat besluit' | 'een onbekend') =>
  Question.about(`het antwoord op het vaststellen van ${nummer}`, (actor) =>
    BehandelBijstand.as(actor).antwoordOpVaststellen(
      nummer === 'dat besluit' ? deAanvraag().aanvraag : ONBEKEND_NUMMER,
    ),
  );

export const ErIsEenBijstandsbesluit = () =>
  Question.about(
    'of er een besluit bij de aanvraag bijzondere bijstand staat',
    async (actor) => (await VraagBijstandInHetPortaal.as(actor).besluitBij(deAanvraag().aanvraag)) !== null,
  );

export const DeAfwijzingMetDeReden = () =>
  Question.about('of het besluit de afwijzing en de motivering noemt', async (actor) => {
    const tekst = (await VraagBijstandInHetPortaal.as(actor).besluitBij(deAanvraag().aanvraag))?.tekst ?? '';
    return tekst.includes('geven wij u geen bijzondere bijstand') && tekst.includes(MOTIVERING);
  });

export const NietBehandeldOmHetBewijs = () =>
  Question.about('of het besluit zegt dat de aanvraag niet wordt behandeld, en welk stuk ontbreekt', async (actor) => {
    const tekst = (await VraagBijstandInHetPortaal.as(actor).besluitBij(deAanvraag().aanvraag))?.tekst ?? '';
    return ['Wij behandelen uw aanvraag', 'uw bewijs van inkomen niet gekregen', ZONDER_BEWIJS].every((deel) =>
      tekst.includes(deel),
    );
  });

/** Zes weken, of de eerste werkdag daarna. */
export const BezwaarKanZesWeken = () =>
  Question.about('of bezwaar kan tot zes weken na vandaag', async (actor) => {
    const besluit = await VraagBijstandInHetPortaal.as(actor).besluitBij(deAanvraag().aanvraag);
    return besluit !== null && hoortBij(vandaag(), besluit.bezwaarTot, 42);
  });

export const HetBesluitStaatOokBijDeBerichten = () =>
  Question.about('of hetzelfde besluit bij de berichten staat', async (actor) => {
    const { aanvraag: nummer } = deAanvraag();
    const portaal = VraagBijstandInHetPortaal.as(actor);
    const bericht = await portaal.besluitberichtBij(nummer);
    return (
      bericht !== null &&
      bericht.tekst.includes(motivering) &&
      bericht.bezwaarTot === (await portaal.besluitBij(nummer))?.bezwaarTot
    );
  });

export const HetAntwoordAanEenMedewerker = (nummer: 'die aanvraag' | 'een onbekende') =>
  Question.about(`het antwoord aan een medewerker op ${nummer}`, (actor) =>
    BehandelBijstand.as(actor).antwoordOpAanvraag(nummer === 'die aanvraag' ? deAanvraag().aanvraag : ONBEKEND_NUMMER),
  );

// bijzondere-bijstand-vernietigen.feature

function hetOudeDossier(): string {
  if (oudDossier === undefined) throw new Error('Geen oud dossier bijzondere bijstand uit een eerdere stap');
  return oudDossier;
}

export const LegEenOudBijstandsdossierVast = (gemeente: string) =>
  Interaction.where(
    `#actor legt een dossier bijzondere bijstand van zes jaar geleden vast in ${gemeente}`,
    async (actor) => {
      oudDossier = await BeheerInkomenstestgegevens.as(actor).dossierVanZesJaarGeleden(gemeente);
    },
  );

export const GeefAkkoordOpVernietigenVanBijstand = () =>
  Interaction.where(`#actor geeft akkoord op het vernietigen van het dossier bijzondere bijstand`, async (actor) => {
    const uitkomst = await BehandelBijstand.as(actor).geefAkkoordOpVernietigen(hetOudeDossier(), true);
    if (uitkomst !== 'vastgelegd') throw new Error(`${actor.name} kon geen akkoord geven op het dossier`);
  });

export const ZonderHetOudeDossierUit = (uitzondering: UitzonderingVanVernietigen) =>
  Interaction.where(`#actor zondert het dossier bijzondere bijstand uit van vernietigen`, (actor) =>
    BehandelBijstand.as(actor).zonderUitVanVernietigen(hetOudeDossier(), uitzondering),
  );

export const KiesEenAndereLaatsteDag = (uitzondering: UitzonderingVanVernietigen) =>
  Interaction.where(`#actor kiest een andere laatste dag voor het uitgezonderde dossier`, (actor) =>
    BehandelBijstand.as(actor).kiesAndereLaatsteDag(hetOudeDossier(), uitzondering),
  );

/** De laatste dag en de reden in het overzicht; null als het dossier niet is uitgezonderd. */
export const DeUitzonderingVanHetOudeDossier = () =>
  Question.about('de uitzondering van het dossier bijzondere bijstand', (actor) =>
    BehandelBijstand.as(actor).uitzonderingVan(hetOudeDossier()),
  );

/** Een poging: hetzelfde akkoord, zonder te verklaren dat er geen bezwaar of beroep loopt. */
export const AkkoordZonderBezwaarNaTeGaan = () =>
  Question.about('wat er gebeurt bij een akkoord zonder na te gaan of er bezwaar loopt', (actor) =>
    BehandelBijstand.as(actor).geefAkkoordOpVernietigen(hetOudeDossier(), false),
  );

/** De stand op de lijst van de teamleider, of `niet op de lijst`. */
export const StandOpDeVernietigingslijst = () =>
  Question.about(
    'hoe het dossier op de vernietigingslijst staat',
    async (actor) => (await BehandelBijstand.as(actor).opDeVernietigingslijst(hetOudeDossier())) ?? 'niet op de lijst',
  );

export const HetAntwoordOpDeVernietigingslijstVanBijstand = () =>
  Question.about('het antwoord op de vernietigingslijst van bijzondere bijstand', (actor) =>
    BehandelBijstand.as(actor).antwoordOpVernietigingslijst(),
  );

/** Alleen voor het dossier van dit scenario: zonder nummer zou elk dossier met akkoord in de gedeelde database weggaan (LES-0011). */
export const VernietigHetOudeBijstandsdossier = (gemeente: string) =>
  Interaction.where(`#actor voert het vernietigen uit voor het dossier bijzondere bijstand`, async (actor) => {
    run = await BeheerTestgegevens.as(actor).vernietig(gemeente, [hetOudeDossier()]);
  });

/** Hoe het commando eindigde, en of het dit dossier om deze reden liet staan. */
export const HetVernietigenLietHetStaanOm = (reden: string) =>
  Question.about(`of het vernietigen het dossier liet staan om "${reden}"`, () => {
    if (run === undefined) throw new Error('Het vernietigen is in dit scenario niet uitgevoerd');
    return run.status === 0 && run.uitvoer.includes(`geweigerd ${hetOudeDossier()}: ${reden}`);
  });

export const HetOudeDossierBestaatNog = (gemeente: string) =>
  Question.about('of het dossier bijzondere bijstand nog bestaat', (actor) =>
    BeheerInkomenstestgegevens.as(actor).bestaatDossier(gemeente, hetOudeDossier()),
  );

/** De categorie en wie akkoord gaf, uit de verklaring van vernietiging; null zonder verklaring. */
export const DeVerklaringVanHetOudeDossier = (gemeente: string) =>
  Question.about('de verklaring van vernietiging van het dossier bijzondere bijstand', async (actor) => {
    const verklaring = await BeheerTestgegevens.as(actor).verklaringVanVernietiging(gemeente, hetOudeDossier());
    return verklaring && { categorie: verklaring.categorie, akkoordDoor: verklaring.akkoordDoor };
  });

export const AuditOverHetOudeDossier = (gemeente: string, wie: string) =>
  Question.about(`de audittrail van ${wie} over het dossier bijzondere bijstand`, (actor) =>
    BeheerInkomenstestgegevens.as(actor).auditOver(gemeente, hetOudeDossier(), wie),
  );
