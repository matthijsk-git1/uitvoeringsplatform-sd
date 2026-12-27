import { Interaction, Question } from '@serenity-js/core';
import {
  BehandelBijstand,
  BeheerInkomenstestgegevens,
  type Bijstandskeuzes,
  type BijstandBevestigd,
  type Bijstandsstuk,
  VraagBijstandInHetPortaal,
} from './poorten-inkomen.ts';
import { hoortBij } from './portaal.ts';
import { vandaag } from './raadplegingen.ts';

// Taken en vragen voor bijzondere-bijstand-*.feature (R-060 tot en met R-063, R-068 en R-072 van inkomen), in domeintaal (screenplay). Een scenario
// gaat over één aanvraag; die onthoudt dit bestand. Geen HTTP-, browser- of databasedetails (.claude/rules/testen.md).

interface Aangevraagd extends BijstandBevestigd {
  /** De dag in Nederland vlak voor en vlak na het aanvragen: de dag van ontvangst is een van de twee. */
  readonly dagen: readonly string[];
}

/** Een nummer dat niet bestaat, om een weigering mee te vergelijken. */
const ONBEKEND_NUMMER = 'IA-00000000-0000-4000-8000-000000000000';

// Per scenario.
let aanvraag: Aangevraagd | undefined;
export function nieuwScenario(): void {
  aanvraag = undefined;
}
function deAanvraag(): Aangevraagd {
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

export const VoegBesluitVanDeRaadToe = () =>
  Interaction.where(`#actor voegt het besluit van de Raad toe`, (actor) =>
    VraagBijstandInHetPortaal.as(actor).voegBesluitVanDeRaadToe(deAanvraag().aanvraag),
  );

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

/** Twee weken; hoogstens acht mag (R-063). */
const laatsteDag = (): string => {
  const dag = new Date(`${vandaag()}T00:00:00Z`);
  dag.setUTCDate(dag.getUTCDate() + 14);
  return dag.toISOString().slice(0, 10);
};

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
      bericht.tekst.includes(MOTIVERING) &&
      bericht.bezwaarTot === (await portaal.besluitBij(nummer))?.bezwaarTot
    );
  });

export const HetAntwoordAanEenMedewerker = (nummer: 'die aanvraag' | 'een onbekende') =>
  Question.about(`het antwoord aan een medewerker op ${nummer}`, (actor) =>
    BehandelBijstand.as(actor).antwoordOpAanvraag(nummer === 'die aanvraag' ? deAanvraag().aanvraag : ONBEKEND_NUMMER),
  );
