import { Interaction, Question } from '@serenity-js/core';
import { meldingVan } from './portaal.ts';
import {
  type AuditregelOverMelding,
  BeheerTestgegevens,
  GebruikHetPortaal,
  type Reactieantwoorden,
  type ReactieOpHetVerslag,
  WerkMetHetPlatform,
  type ZaakVoorDeInwoner,
} from './poorten.ts';
import { legPogingVast } from './werkvoorraad.ts';

// Taken en vragen voor de reactie op het verslag en "mijn zaak" (R-014, R-015, R-016; ADR-0028, ADR-0029), in
// domeintaal (screenplay). Een verslag hoort bij de melding van een inwoner; de taken en vragen noemen die inwoner.
// Geen HTTP- of browserdetails (.claude/rules/testen.md).

/** Alleen "klopt" of "klopt niet"; de andere vragen blijven open (R-015, GC-057). */
export const alleenOverHetVerslag = (verslag: ReactieOpHetVerslag['verslag'] | null): Reactieantwoorden => ({
  verslag,
  oplossing: null,
  aanvraag: null,
});

/** De cliënt reageert op de laatste verstrekte versie van het verslag bij de eigen melding. */
export const ReageerOpHetVerslag = (antwoorden: Reactieantwoorden) =>
  Interaction.where(`#actor reageert op het verslag`, async (actor) => {
    const uitkomst = await GebruikHetPortaal.as(actor).reageer(meldingVan(actor.name), antwoorden);
    if (uitkomst !== 'gereageerd') throw new Error(`${actor.name} kon niet reageren op het verslag`);
  });

/** Een poging die kan worden geweigerd: niet de cliënt, niets verstrekt, of geen antwoord over het verslag. */
export const ProbeerOpHetVerslagTeReageren = (inwoner: string, antwoorden: Reactieantwoorden) =>
  Interaction.where(`#actor probeert te reageren op het verslag bij de melding van ${inwoner}`, async (actor) => {
    const uitkomst = await GebruikHetPortaal.as(actor).reageer(meldingVan(inwoner), antwoorden);
    legPogingVast(actor, uitkomst === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

export const BekijkDeEigenZaak = () =>
  Interaction.where(`#actor bekijkt de eigen zaak`, async (actor) => {
    await GebruikHetPortaal.as(actor).eigenZaak(meldingVan(actor.name));
  });

/** De laatste reactie op de versie die de cliënt in het portaal leest, of null; met de cliënt als actor. */
export const ReactieInHetPortaal = (inwoner: string) =>
  Question.about(`de reactie bij het verslag van ${inwoner} in het portaal`, async (actor) => {
    const verslag = await GebruikHetPortaal.as(actor).leesVerslag(meldingVan(inwoner));
    if (verslag === 'geweigerd') throw new Error(`${inwoner} kan het verslag in het portaal niet lezen`);
    return verslag.reactie;
  });

/** Wat de inwoner volgens de consulent over het verslag zei, of null zonder reactie op de nieuwste versie. */
export const OordeelOverHetVerslagBijDeConsulent = (inwoner: string) =>
  Question.about(
    `wat ${inwoner} volgens de werkplek over het verslag zei`,
    async (actor) =>
      (await WerkMetHetPlatform.as(actor).reactieOpDeNieuwsteVersie(meldingVan(inwoner)))?.verslag ?? null,
  );

const zaak = (actor: Parameters<typeof GebruikHetPortaal.as>[0], inwoner: string): Promise<ZaakVoorDeInwoner> =>
  GebruikHetPortaal.as(actor).eigenZaak(meldingVan(inwoner));

/** Of mijn zaak naar het verslag verwijst (R-014); met de inwoner als actor. */
export const ZaakVerwijstNaarHetVerslag = (inwoner: string) =>
  Question.about(
    `of de zaak van ${inwoner} naar het verslag verwijst`,
    async (actor) => (await zaak(actor, inwoner)).verwijstNaarHetVerslag,
  );

/** Of mijn zaak zegt dat de inwoner nu een aanvraag kan doen (R-016); met de inwoner als actor. */
export const AanvragenIsMogelijk = (inwoner: string) =>
  Question.about(
    `of ${inwoner} volgens de zaak een aanvraag kan doen`,
    async (actor) => (await zaak(actor, inwoner)).aanvragenMogelijk,
  );

type ZonderTijdstip = Omit<AuditregelOverMelding, 'tijdstip'>;

/** De auditregels over het verslag bij de melding van de inwoner, met wie het deed gezien vanuit de melding. */
export const AuditOverHetVerslag = (gemeente: string, inwoner: string) =>
  Question.about(
    `de auditregels in ${gemeente} over het verslag bij de melding van ${inwoner}`,
    async (actor): Promise<readonly ZonderTijdstip[]> =>
      (await BeheerTestgegevens.as(actor).auditOverHetVerslag(gemeente, meldingVan(inwoner))).map(
        ({ handeling, doel, door }) => ({ handeling, doel, door }),
      ),
  );

/** Of elke auditregel met deze handeling over het verslag een geldig tijdstip heeft (en er minstens één is). */
export const HeeftElkeRegelOverHetVerslagEenTijdstip = (gemeente: string, inwoner: string, handeling: string) =>
  Question.about(`of de regels ${handeling} over het verslag van ${inwoner} een tijdstip hebben`, async (actor) => {
    const regels = (await BeheerTestgegevens.as(actor).auditOverHetVerslag(gemeente, meldingVan(inwoner))).filter(
      (r) => r.handeling === handeling,
    );
    return regels.length > 0 && regels.every((r) => r.tijdstip instanceof Date && !Number.isNaN(r.tijdstip.getTime()));
  });
