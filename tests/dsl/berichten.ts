import { Interaction, Question } from '@serenity-js/core';
import { meldingVan } from './portaal.ts';
import { BeheerTestgegevens, type GeopendBericht, GebruikHetPortaal, type KeuzeVoorDeKennisgeving } from './poorten.ts';
import { legPogingVast } from './werkvoorraad.ts';

// Taken en vragen voor de berichten in het portaal en de kennisgeving per e-mail (R-021, ADR-0031), in domeintaal
// (screenplay). "Een eigen adres" is het verzonnen adres van de inwoner in dit scenario; dat kennen alleen de drivers
// (LES-0011). Geen HTTP-, browser- of maildetails (.claude/rules/testen.md).

/** Hoe lang een stap hoogstens wacht op een ronde van de kennisgever; past binnen de time-out van een stap (LES-0016). */
export const WACHT_OP_DE_KENNISGEVER_MS = 20_000;

export const OP_EIGEN_ADRES: KeuzeVoorDeKennisgeving = { opEigenAdres: true, wilKennisgeving: true };
export const AFGEMELD_MET_EIGEN_ADRES: KeuzeVoorDeKennisgeving = { opEigenAdres: true, wilKennisgeving: false };
export const ZONDER_ADRES: KeuzeVoorDeKennisgeving = { opEigenAdres: false, wilKennisgeving: true };

// Per scenario: het bericht dat elke inwoner opende, en het merkteken in de audittrail vóór de keuze.
const geopend = new Map<string, GeopendBericht>();
let merkteken: { readonly gemeente: string; readonly waarde: string } | undefined;
export function nieuwScenario(): void {
  geopend.clear();
  merkteken = undefined;
}

const hetGeopendeBericht = (actor: { readonly name: string }): GeopendBericht => {
  const bericht = geopend.get(actor.name);
  if (!bericht) throw new Error(`${actor.name} heeft geen bericht geopend`);
  return bericht;
};

// Taken

export const OpenDeOntvangstbevestiging = () =>
  Interaction.where('#actor opent de ontvangstbevestiging bij de berichten', async (actor) => {
    geopend.set(actor.name, await GebruikHetPortaal.as(actor).openOntvangstbevestiging(meldingVan(actor.name)));
  });

export const ProbeerHetBerichtTeOpenen = (bericht: string) =>
  Interaction.where('#actor probeert een bericht te openen', async (actor) => {
    legPogingVast(actor, await GebruikHetPortaal.as(actor).probeerBerichtTeOpenen(bericht));
  });

export const KiesVoorDeKennisgeving = (keuze: KeuzeVoorDeKennisgeving) =>
  Interaction.where('#actor kiest voor de e-mail als er een bericht klaarstaat', async (actor) => {
    if ((await GebruikHetPortaal.as(actor).stelKennisgevingIn(keuze)) !== 'ingesteld')
      throw new Error(`${actor.name} kon de keuze voor de e-mail niet opslaan`);
  });

export const ProbeerVoorDeKennisgevingTeKiezen = (keuze: KeuzeVoorDeKennisgeving) =>
  Interaction.where('#actor probeert te kiezen voor de e-mail', async (actor) => {
    const uitkomst = await GebruikHetPortaal.as(actor).stelKennisgevingIn(keuze);
    legPogingVast(actor, uitkomst === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

/** Een merkteken in de audittrail: wat er daarna bij komt, lezen de vragen over de keuze. */
export const MerkDeAudittrailVoorDeKeuze = (gemeente: string) =>
  Interaction.where(`#actor merkt de audittrail van ${gemeente}`, async (actor) => {
    merkteken = { gemeente, waarde: await BeheerTestgegevens.as(actor).merkAudittrail(gemeente) };
  });

// Vragen

export const UitersteDatumInHetBericht = () =>
  Question.about(
    'de uiterste datum van het onderzoek in het bericht',
    (actor) => hetGeopendeBericht(actor).onderzoekUiterlijk,
  );

export const TekstVanHetBericht = () =>
  Question.about('de tekst van het bericht', (actor) => hetGeopendeBericht(actor).tekst);

export const HetGeopendeBericht = () =>
  Question.about('het geopende bericht', (actor) => hetGeopendeBericht(actor).bericht);

export const KeuzeVoorDeKennisgevingInHetPortaal = () =>
  Question.about('de keuze voor de e-mail in het portaal', (actor) => GebruikHetPortaal.as(actor).kennisgeving());

export const HulpvraagVanDeMelding = (gemeente: string, inwoner: string) =>
  Question.about(`de hulpvraag van de melding van ${inwoner}`, (actor) =>
    BeheerTestgegevens.as(actor).hulpvraagBij(gemeente, meldingVan(inwoner)),
  );

export const OntvangstbevestigingVan = (gemeente: string, inwoner: string) =>
  Question.about(`de ontvangstbevestiging van ${inwoner}`, (actor) =>
    BeheerTestgegevens.as(actor).ontvangstbevestigingBij(gemeente, meldingVan(inwoner)),
  );

const sindsHetMerkteken = () => {
  if (!merkteken) throw new Error('De audittrail is niet gemerkt');
  return merkteken;
};

/** De auditregels over de keuze van de inwoner sinds het merkteken: handeling en doel, en of er een tijdstip is. */
export const AuditOverDeKeuze = (inwoner: string) =>
  Question.about(`de auditregels over de keuze van ${inwoner}`, async (actor) => {
    const { gemeente, waarde } = sindsHetMerkteken();
    return (await BeheerTestgegevens.as(actor).auditOverDeKennisgevingSinds(gemeente, waarde, inwoner)).map((r) => ({
      handeling: r.handeling,
      doel: r.doel,
      metTijdstip: r.tijdstip instanceof Date && !Number.isNaN(r.tijdstip.getTime()),
    }));
  });

/** Of een auditregel van de gemeente na het merkteken het adres noemt; het merkteken moet van die gemeente zijn. */
export const AuditNoemtHetAdres = (gemeente: string, inwoner: string) =>
  Question.about(`of de audittrail van ${gemeente} het adres van ${inwoner} noemt`, (actor) => {
    const { gemeente: gemerkt, waarde } = sindsHetMerkteken();
    if (gemerkt !== gemeente) throw new Error(`De audittrail van ${gemeente} is niet gemerkt, wel die van ${gemerkt}`);
    return BeheerTestgegevens.as(actor).auditNoemtHetAdresSinds(gemeente, waarde, inwoner);
  });

/** Wat de kennisgever schreef op de ontvangstbevestiging van de laatste melding van de inwoner; wacht begrensd. */
export const KennisgeverOverDeOntvangstbevestiging = (gemeente: string, inwoner: string) =>
  Question.about(`wat de kennisgever schreef over de ontvangstbevestiging van ${inwoner}`, async (actor) => {
    const beheer = BeheerTestgegevens.as(actor);
    const bericht = await beheer.ontvangstbevestigingBij(gemeente, meldingVan(inwoner));
    return beheer.kennisgeverOverHetBericht(gemeente, bericht, WACHT_OP_DE_KENNISGEVER_MS);
  });

export const MailsAanHetEigenAdres = (inwoner: string) =>
  Question.about(`de mails aan het eigen adres van ${inwoner}`, (actor) =>
    BeheerTestgegevens.as(actor).mailsAanHetEigenAdres(inwoner),
  );
