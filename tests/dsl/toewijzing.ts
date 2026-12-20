import { Interaction, Question } from '@serenity-js/core';
import { MOTIVERING, aanvraagVan } from './aanvraag.ts';
import { meldingVan } from './portaal.ts';
import {
  type AuditregelOverDeToewijzing,
  BeheerTestgegevens,
  type BerichtVoorDeAanbieder,
  type Ketengedrag,
  type RetourtaakInMijnTaken,
  type ToewijzingInDeWachtrij,
  type UitkomstBesluit,
  type UitkomstOpnieuwVersturen,
  type Verzendmoment,
  WerkMetHetPlatform,
} from './poorten.ts';

// Taken en vragen voor de toewijzing naar de aanbieder (R-031 tot en met R-033; ADR-0038), in domeintaal (screenplay).
// De toewijzing hoort bij de beschikking op de aanvraag van een inwoner; de taken noemen die inwoner. De wachtrij en de
// nagebootste keten hebben geen scherm: Testbeheer leest ze en stuurt de keten, als testgegeven. Geen HTTP-, browser-
// of databasedetails (.claude/rules/testen.md).

/**
 * Hoe lang een stap hoogstens op de ketenverzender wacht; past binnen de time-out van een stap (LES-0016). De verzender
 * draait naast de specificaties elke seconde een ronde, in het cluster elke vijf seconden, en biedt een bericht na een
 * transportfout na evenveel seconden opnieuw aan.
 */
export const WACHT_OP_DE_VERZENDER_MS = 25_000;

/** De reden bij "niet via het berichtenverkeer": synthetisch, zonder iets van een persoon (testen.md). */
export const REDEN_NIET_VIA_BERICHTENVERKEER = 'Synthetisch: de aanbieder is voor deze opdracht niet aangesloten.';

/** Wat de drivers bij een toekenning invullen (de conceptbeschikking van aanvragen-en-beschikken.feature). */
export const TOEGEKEND = { ingangsdatum: '2027-01-04', einddatum: '2027-12-31', volume: 3 } as const;

// Per scenario: de toewijzing zoals ze was toen een stap haar onthield, en de laatste poging per actor.
const onthouden = new Map<string, ToewijzingInDeWachtrij>();
const voorbereidingen = new Map<string, UitkomstBesluit>();
const pogingenOpnieuw = new Map<string, UitkomstOpnieuwVersturen>();
export function nieuwScenario(): void {
  onthouden.clear();
  voorbereidingen.clear();
  pogingenOpnieuw.clear();
}

async function toewijzing(beheer: BeheerTestgegevens, gemeente: string, inwoner: string) {
  const gevonden = await beheer.toewijzingBij(gemeente, aanvraagVan(inwoner));
  if (gevonden === null) throw new Error(`Geen toewijzing bij de beschikking voor ${inwoner}`);
  return gevonden;
}

// Taken met Testbeheer: de nagebootste keten en de verzender

export const LaatDeAanbieder = (gemeente: string, inwoner: string, gedrag: Ketengedrag) =>
  Interaction.where(`#actor laat de nagebootste keten bij de aanvraag van ${inwoner}: ${gedrag}`, (actor) =>
    BeheerTestgegevens.as(actor).stuurDeNagebootsteKeten(gemeente, aanvraagVan(inwoner), gedrag),
  );

export const WachtOpDeVerzender = (gemeente: string, inwoner: string, tot: Verzendmoment) =>
  Interaction.where(`#actor wacht bij de toewijzing voor ${inwoner} op: ${tot}`, async (actor) => {
    const zover = await BeheerTestgegevens.as(actor).wachtOpDeVerzender(
      gemeente,
      aanvraagVan(inwoner),
      tot,
      WACHT_OP_DE_VERZENDER_MS,
    );
    if (!zover) throw new Error(`De ketenverzender kwam bij de toewijzing voor ${inwoner} niet tot: ${tot}`);
  });

/** Testgegeven: het bericht is twee weken geleden verzonden, zodat de retourtermijn van drie werkdagen voorbij is. */
export const ZetDeVerzendingTweeWekenTerug = (gemeente: string, inwoner: string) =>
  Interaction.where(`#actor zet de verzending van het bericht voor ${inwoner} twee weken terug`, (actor) =>
    BeheerTestgegevens.as(actor).zetDeVerzendingTerug(gemeente, aanvraagVan(inwoner), 14),
  );

export const OnthoudDeToewijzingVan = (gemeente: string, inwoner: string) =>
  Interaction.where(`#actor onthoudt de toewijzing voor ${inwoner}`, async (actor) => {
    onthouden.set(inwoner, await toewijzing(BeheerTestgegevens.as(actor), gemeente, inwoner));
  });

/** De toewijzing zoals een eerdere stap haar onthield. */
export const onthoudenToewijzingVan = (inwoner: string): ToewijzingInDeWachtrij => {
  const eerder = onthouden.get(inwoner);
  if (!eerder) throw new Error(`De toewijzing voor ${inwoner} is in dit scenario niet onthouden`);
  return eerder;
};

// Taken van de consulent

export const BereidEenToekenningVoorBuitenHetBerichtenverkeer = (inwoner: string) =>
  Interaction.where(
    `#actor bereidt een toekenning voor ${inwoner} voor, niet via het berichtenverkeer, met een reden`,
    async (actor) => {
      const uitkomst = await WerkMetHetPlatform.as(actor).bereidToekenningVoorBuitenHetBerichtenverkeer(
        meldingVan(inwoner),
        MOTIVERING,
        REDEN_NIET_VIA_BERICHTENVERKEER,
      );
      if ('geweigerd' in uitkomst) throw new Error(`Het concept opslaan is geweigerd: ${uitkomst.geweigerd}`);
    },
  );

export const ProbeerNietViaHetBerichtenverkeerZonderReden = (inwoner: string) =>
  Interaction.where(
    `#actor probeert een toekenning voor ${inwoner} voor te bereiden, niet via het berichtenverkeer, zonder reden`,
    async (actor) => {
      voorbereidingen.set(
        actor.name,
        await WerkMetHetPlatform.as(actor).bereidToekenningVoorBuitenHetBerichtenverkeer(
          meldingVan(inwoner),
          MOTIVERING,
          null,
        ),
      );
    },
  );

/** Waarom het voorbereiden van deze actor werd geweigerd, of `(niet geweigerd)`. */
export const RedenVanDeGeweigerdeVoorbereiding = () =>
  Question.about('waarom het voorbereiden werd geweigerd', (actor) => {
    const poging = voorbereidingen.get(actor.name);
    if (!poging) throw new Error(`${actor.name} heeft geen voorbereiding geprobeerd`);
    return 'geweigerd' in poging ? poging.geweigerd : '(niet geweigerd)';
  });

/** De taak-ID komt van Testbeheer: wie de melding niet heeft, ziet de taak niet, maar kan het adres wel raden. */
export const VerstuurDeToewijzingOpnieuw = (inwoner: string, taak: string) =>
  Interaction.where(`#actor verstuurt de toewijzing voor ${inwoner} opnieuw`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).verstuurToewijzingOpnieuw(meldingVan(inwoner), taak);
    if (uitkomst !== 'opnieuw verstuurd') throw new Error(`Opnieuw versturen voor ${inwoner} is geweigerd`);
  });

export const ProbeerDeToewijzingOpnieuwTeVersturen = (inwoner: string, taak: string) =>
  Interaction.where(`#actor probeert de toewijzing voor ${inwoner} opnieuw te versturen`, async (actor) => {
    pogingenOpnieuw.set(
      actor.name,
      await WerkMetHetPlatform.as(actor).verstuurToewijzingOpnieuw(meldingVan(inwoner), taak),
    );
  });

export const UitkomstVanOpnieuwVersturen = () =>
  Question.about('de uitkomst van opnieuw versturen', (actor) => {
    const poging = pogingenOpnieuw.get(actor.name);
    if (!poging) throw new Error(`${actor.name} heeft niet geprobeerd opnieuw te versturen`);
    return poging;
  });

// Vragen met Testbeheer: de wachtrij

/** De toewijzing bij de beschikking voor de inwoner, of null. */
export const DeToewijzingVan = (gemeente: string, inwoner: string) =>
  Question.about(`de toewijzing bij de beschikking voor ${inwoner}`, (actor) =>
    BeheerTestgegevens.as(actor).toewijzingBij(gemeente, aanvraagVan(inwoner)),
  );

/** De berichten voor de aanbieder bij de beschikking voor de inwoner, de oudste eerst; leeg zonder toewijzing. */
export const BerichtenVoorDeAanbieder = (gemeente: string, inwoner: string) =>
  Question.about(
    `de berichten voor de aanbieder bij de beschikking voor ${inwoner}`,
    async (actor): Promise<readonly BerichtVoorDeAanbieder[]> =>
      (await BeheerTestgegevens.as(actor).toewijzingBij(gemeente, aanvraagVan(inwoner)))?.berichten ?? [],
  );

/** Het laatste bericht voor de aanbieder, zonder de XML: soort, kenmerk, aanleiding, de pogingen en het retour. */
export const HetLaatsteBericht = (gemeente: string, inwoner: string) =>
  Question.about(`het laatste bericht voor de aanbieder voor ${inwoner}`, async (actor) => {
    const laatste = (await toewijzing(BeheerTestgegevens.as(actor), gemeente, inwoner)).berichten.at(-1);
    if (!laatste) throw new Error(`Geen bericht voor de aanbieder bij de toewijzing voor ${inwoner}`);
    return {
      soort: laatste.soort,
      kenmerk: laatste.kenmerk,
      aanleiding: laatste.aanleiding,
      pogingen: laatste.pogingen,
      retour: laatste.retour,
    };
  });

/** De XML van het laatste bericht, zoals ze in de wachtrij staat. */
export const InhoudVanHetBericht = (gemeente: string, inwoner: string) =>
  Question.about(`de inhoud van het bericht voor de aanbieder voor ${inwoner}`, async (actor) => {
    const laatste = (await toewijzing(BeheerTestgegevens.as(actor), gemeente, inwoner)).berichten.at(-1);
    if (!laatste) throw new Error(`Geen bericht voor de aanbieder bij de toewijzing voor ${inwoner}`);
    return laatste.inhoud;
  });

export const ToewijzingsnummerVan = (gemeente: string, inwoner: string) =>
  Question.about(
    `het toewijzingsnummer bij de beschikking voor ${inwoner}`,
    async (actor) => (await toewijzing(BeheerTestgegevens.as(actor), gemeente, inwoner)).toewijzingsnummer,
  );

export const AuditOverDeToewijzingVan = (gemeente: string, inwoner: string) =>
  Question.about(
    `de auditregels in ${gemeente} over de toewijzing voor ${inwoner}`,
    (actor): Promise<readonly AuditregelOverDeToewijzing[]> =>
      BeheerTestgegevens.as(actor).auditOverDeToewijzing(gemeente, aanvraagVan(inwoner)),
  );

/** Hoe vaak de verzender gegevens van de inwoner aan de aanbieder verstrekte, volgens de audittrail (R-031, GC-167). */
export const VerstrekkingenAanDeAanbieder = (gemeente: string, inwoner: string) =>
  Question.about(
    `het aantal verstrekkingen aan de aanbieder voor ${inwoner}`,
    async (actor) =>
      (await BeheerTestgegevens.as(actor).auditOverDeToewijzing(gemeente, aanvraagVan(inwoner))).filter(
        (r) => r.handeling === 'verstrekken aan aanbieder',
      ).length,
  );

/** De taak `retourbericht` bij de melding van de inwoner die het laatst ontstond, of null. */
export const RetourtaakBijDeMeldingVan = (gemeente: string, inwoner: string) =>
  Question.about(`de taak retourbericht bij de melding van ${inwoner}`, (actor) =>
    BeheerTestgegevens.as(actor).retourtaakBij(gemeente, meldingVan(inwoner)),
  );

/** Het BSN van de inwoner, om te toetsen wat er in het bericht staat en wat er níet in een taak staat. */
export const BsnVan = (inwoner: string) =>
  Question.about(`het BSN van ${inwoner}`, (actor) => BeheerTestgegevens.as(actor).bsnVan(inwoner));

// Vragen van de consulent: Mijn taken

/** De open taken `retourbericht` bij de melding van de inwoner, zoals de consulent ze in Mijn taken ziet. */
export const RetourtakenBijDeMeldingVan = (inwoner: string) =>
  Question.about(
    `de open taken retourbericht bij de melding van ${inwoner}`,
    (actor): Promise<readonly RetourtaakInMijnTaken[]> =>
      WerkMetHetPlatform.as(actor).retourtakenInMijnTaken(meldingVan(inwoner)),
  );
