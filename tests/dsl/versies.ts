import { Interaction, Question } from '@serenity-js/core';
import { meldingVan } from './portaal.ts';
import {
  BeheerTestgegevens,
  type UitkomstVerwerkenZoalsGeopend,
  type VerschilInEenOnderwerp,
  WerkMetHetPlatform,
} from './poorten.ts';
import { legPogingVast } from './werkvoorraad.ts';
import { correctieVan, onthoudVerstrekt } from './verslag.ts';

// Taken en vragen voor de versies van het verslag (R-014, R-017; besluit B5, #273), in domeintaal (screenplay): wat er
// veranderde in een versie, en verstrekken of verwerken met het concept zoals de consulent het opende. Een verslag hoort
// bij de melding van een inwoner; de taken noemen die inwoner. Geen HTTP- of browserdetails (.claude/rules/testen.md).

/** Het onderwerp dat de consulent aanpast als hij een correctie verwerkt (de drivers, "in een onderwerp"). */
export const ONDERWERP_VAN_DE_CORRECTIE = 'a';

// Per scenario: wat de consulent zag, de reden van de laatste weigering per inwoner, en het aantal raadplegingen van het
// verslag vóór de handeling.
const gezien = new Map<string, readonly VerschilInEenOnderwerp[]>();
const redenen = new Map<string, string>();
let raadplegingenVooraf: number | undefined;
export function nieuwScenario(): void {
  gezien.clear();
  redenen.clear();
  raadplegingenVooraf = undefined;
}

// Taken

export const BekijkWatVeranderde = (inwoner: string, versie: number) =>
  Interaction.where(
    `#actor bekijkt wat er veranderde in versie ${versie} van het verslag van ${inwoner}`,
    async (actor) => {
      const verschillen = await WerkMetHetPlatform.as(actor).verschillenIn(meldingVan(inwoner), versie);
      if (verschillen === 'geweigerd') throw new Error(`${actor.name} kon de verschillen niet bekijken`);
      gezien.set(actor.name, verschillen);
    },
  );

export const ProbeerTeBekijkenWatVeranderde = (inwoner: string, versie: number) =>
  Interaction.where(`#actor probeert te bekijken wat er veranderde in versie ${versie}`, async (actor) => {
    const verschillen = await WerkMetHetPlatform.as(actor).verschillenIn(meldingVan(inwoner), versie);
    legPogingVast(actor, verschillen === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

export const OpenHetVerslag = (inwoner: string) =>
  Interaction.where(`#actor opent het verslag bij de melding van ${inwoner}`, (actor) =>
    WerkMetHetPlatform.as(actor).openVerslag(meldingVan(inwoner)),
  );

export const ProbeerTeVerstrekkenZoalsGeopend = (inwoner: string) =>
  Interaction.where(`#actor probeert het verslag te verstrekken zoals geopend`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).verstrekZoalsGeopend(meldingVan(inwoner));
    if ('geweigerd' in uitkomst) redenen.set(inwoner, uitkomst.geweigerd);
    legPogingVast(actor, 'geweigerd' in uitkomst ? 'geweigerd' : 'getoond');
  });

export const VerstrekZoalsGeopend = (inwoner: string) =>
  Interaction.where(`#actor verstrekt het verslag zoals geopend`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).verstrekZoalsGeopend(meldingVan(inwoner));
    if ('geweigerd' in uitkomst) throw new Error(`Het verslag kon niet worden verstrekt: ${uitkomst.geweigerd}`);
    onthoudVerstrekt(inwoner, uitkomst);
  });

export const ProbeerDeCorrectieTeVerwerkenZoalsGeopend = (inwoner: string) =>
  Interaction.where(`#actor probeert de correctie van ${inwoner} te verwerken zoals geopend`, async (actor) => {
    const uitkomst: UitkomstVerwerkenZoalsGeopend = await WerkMetHetPlatform.as(actor).verwerkCorrectieZoalsGeopend(
      meldingVan(inwoner),
      correctieVan(inwoner),
    );
    if (uitkomst !== 'afgehandeld') redenen.set(inwoner, uitkomst);
    legPogingVast(actor, uitkomst === 'afgehandeld' ? 'getoond' : 'geweigerd');
  });

/** Telt hoe vaak een ander dan de cliënt het verslag al raadpleegde, vóór de handeling die erbij moet komen. */
export const TelDeRaadplegingenVanHetVerslag = (gemeente: string, inwoner: string) =>
  Interaction.where(`#actor telt de raadplegingen van het verslag van ${inwoner}`, async (actor) => {
    raadplegingenVooraf = await raadplegingen(actor, gemeente, inwoner);
  });

// Vragen

const verschillenDieZeZag = (actor: { readonly name: string }) => {
  const verschillen = gezien.get(actor.name);
  if (!verschillen) throw new Error(`${actor.name} heeft geen verschillen bekeken`);
  return verschillen;
};

/** De onderwerpen die veranderden, met of beide versies er staan en verschillen. */
export const VeranderdeOnderwerpen = () =>
  Question.about('de onderwerpen die veranderden', (actor) =>
    verschillenDieZeZag(actor)
      .filter((v) => v.veranderd)
      .map((v) => ({ letter: v.letter, beideVersies: !!v.vorige && !!v.nieuwe && v.vorige !== v.nieuwe })),
  );

export const OngewijzigdeOnderwerpen = () =>
  Question.about('de onderwerpen die gelijk bleven', (actor) =>
    verschillenDieZeZag(actor)
      .filter((v) => !v.veranderd)
      .map((v) => v.letter),
  );

/** Waarom de laatste poging bij de melding van de inwoner werd geweigerd, zoals de API het noemt. */
export const RedenVanDeLaatsteWeigering = (inwoner: string) =>
  Question.about(`de reden van de laatste weigering bij de melding van ${inwoner}`, () => {
    const reden = redenen.get(inwoner);
    if (!reden) throw new Error(`Er is bij de melding van ${inwoner} niets geweigerd`);
    return reden;
  });

async function raadplegingen(actor: Parameters<typeof BeheerTestgegevens.as>[0], gemeente: string, inwoner: string) {
  return (await BeheerTestgegevens.as(actor).auditOverHetVerslag(gemeente, meldingVan(inwoner))).filter(
    (r) => r.handeling === 'raadplegen' && r.door === 'een ander',
  ).length;
}

/** Hoeveel raadplegingen van het verslag er sinds de telling bij kwamen, met dit doel en een tijdstip. */
export const RaadplegingenVanHetVerslagErbij = (gemeente: string, inwoner: string, doel: string) =>
  Question.about(`de raadplegingen van het verslag van ${inwoner} sinds de telling`, async (actor) => {
    if (raadplegingenVooraf === undefined) throw new Error('De raadplegingen van het verslag zijn niet geteld');
    const regels = (await BeheerTestgegevens.as(actor).auditOverHetVerslag(gemeente, meldingVan(inwoner))).filter(
      (r) => r.handeling === 'raadplegen' && r.door === 'een ander',
    );
    const elkMetDoelEnTijdstip = regels.every(
      (r) => r.doel === doel && r.tijdstip instanceof Date && !Number.isNaN(r.tijdstip.getTime()),
    );
    return elkMetDoelEnTijdstip ? regels.length - raadplegingenVooraf : -1;
  });
