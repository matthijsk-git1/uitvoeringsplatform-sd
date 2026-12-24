import { Interaction, Question } from '@serenity-js/core';
import { meldingVan } from './portaal.ts';
import {
  type AuditregelOverMelding,
  BeheerTestgegevens,
  type Bestand,
  type DocumentBijDeMelding,
  type Documentsoort,
  GebruikHetPortaal,
  type Herkomst,
  type UitkomstToevoegen,
  WerkMetHetPlatform,
} from './poorten.ts';
import { legPogingVast } from './werkvoorraad.ts';

// Taken en vragen voor de documenten bij een melding en het persoonlijk plan (R-018, R-020; ADR-0030), in domeintaal
// (screenplay). Een document hoort bij de melding van een inwoner; de taken noemen die inwoner en de soort ("de offerte
// bij de melding van Kees"). Geen HTTP- of browserdetails (.claude/rules/testen.md).

/** Een synthetisch bestand dat met de eerste bytes een PDF is (R-018); de tekst maakt elk document anders. */
const pdf = (tekst: string): Uint8Array => new TextEncoder().encode(`%PDF-1.4\n% Synthetisch: ${tekst}\n%%EOF\n`);

/**
 * Een tekstbestand met een naam die op PDF eindigt: de API herkent het type aan de inhoud, niet aan de naam (R-018). Het
 * scherm toetst vooraf alleen het type dat de browser meldt; zo komt de weigering van de API zelf in beeld.
 */
const TEKSTBESTAND: Bestand = {
  naam: 'notitie.pdf',
  inhoud: new TextEncoder().encode('Synthetisch: een notitie, geen PDF.\n'),
};

export const OMSCHRIJVING: Readonly<Record<Documentsoort, string>> = {
  offerte: 'Synthetisch: offerte traplift',
  'medisch advies': 'Synthetisch: medisch advies',
  'persoonlijk plan': 'Synthetisch: persoonlijk plan',
  overig: 'Synthetisch: overig document',
};

interface Toegevoegd {
  readonly document: string;
  readonly inhoud: Uint8Array;
  /** Wie het toevoegde. */
  readonly door: string;
}

// Per scenario: de documenten per inwoner en soort, wat de inwoner ophaalde, en de laatste poging om een document toe te
// voegen met het aantal documenten daarvoor.
const toegevoegd = new Map<string, Toegevoegd>();
const opgehaald = new Map<string, Uint8Array>();
/** Wat een consulent zag bij het bekijken van de documenten, per inwoner en consulent. */
const bekeken = new Map<string, readonly DocumentBijDeMelding[]>();
let laatsteToevoeging: { readonly uitkomst: UitkomstToevoegen; readonly eerder: number } | undefined;
export function nieuwScenario(): void {
  toegevoegd.clear();
  opgehaald.clear();
  bekeken.clear();
  laatsteToevoeging = undefined;
}

const sleutel = (inwoner: string, wat: string) => `${inwoner}/${wat}`;

const documentVan = (inwoner: string, soort: Documentsoort): Toegevoegd => {
  const gevonden = toegevoegd.get(sleutel(inwoner, soort));
  if (!gevonden) throw new Error(`Er is in dit scenario geen ${soort} toegevoegd bij de melding van ${inwoner}`);
  return gevonden;
};

/** Het ID van het document, voor de audittrail. */
export const documentId = (inwoner: string, soort: Documentsoort): string => documentVan(inwoner, soort).document;

const lijstVan = async (werk: WerkMetHetPlatform, inwoner: string): Promise<readonly DocumentBijDeMelding[]> => {
  const lijst = await werk.documentenBij(meldingVan(inwoner));
  if (lijst === 'geweigerd') throw new Error(`De documenten bij de melding van ${inwoner} zijn niet te zien`);
  return lijst;
};

// Taken

export const VoegEenDocumentToe = (inwoner: string, soort: Documentsoort, herkomst: Herkomst) =>
  Interaction.where(`#actor voegt een ${soort} toe aan de melding van ${inwoner}`, async (actor) => {
    const inhoud = pdf(`${soort} bij de melding van ${inwoner}`);
    const uitkomst = await WerkMetHetPlatform.as(actor).voegDocumentToe(meldingVan(inwoner), {
      soort,
      herkomst,
      omschrijving: OMSCHRIJVING[soort],
      bestand: { naam: `${soort.replace(' ', '-')}.pdf`, inhoud },
    });
    if ('geweigerd' in uitkomst) throw new Error(`De ${soort} kon niet worden toegevoegd: ${uitkomst.geweigerd}`);
    toegevoegd.set(sleutel(inwoner, soort), { document: uitkomst.document, inhoud, door: actor.name });
  });

export const ProbeerEenTekstbestandToeTeVoegen = (inwoner: string) =>
  Interaction.where(`#actor probeert een tekstbestand toe te voegen aan de melding van ${inwoner}`, async (actor) => {
    const werk = WerkMetHetPlatform.as(actor);
    const eerder = (await lijstVan(werk, inwoner)).length;
    const uitkomst = await werk.voegDocumentToe(meldingVan(inwoner), {
      soort: 'overig',
      herkomst: 'consulent',
      omschrijving: OMSCHRIJVING.overig,
      bestand: TEKSTBESTAND,
    });
    laatsteToevoeging = { uitkomst, eerder };
    legPogingVast(actor, 'geweigerd' in uitkomst ? 'geweigerd' : 'getoond');
  });

export const GeefHetDocumentVrij = (inwoner: string, soort: Documentsoort) =>
  Interaction.where(`#actor geeft de ${soort} bij de melding van ${inwoner} vrij`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).geefDocumentVrij(
      meldingVan(inwoner),
      documentId(inwoner, soort),
    );
    if (uitkomst !== 'vrijgegeven') throw new Error(`De ${soort} kon niet worden vrijgegeven`);
  });

export const ProbeerHetDocumentVrijTeGeven = (inwoner: string, soort: Documentsoort) =>
  Interaction.where(`#actor probeert de ${soort} bij de melding van ${inwoner} vrij te geven`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).geefDocumentVrij(
      meldingVan(inwoner),
      documentId(inwoner, soort),
    );
    legPogingVast(actor, uitkomst === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

export const BekijkDeDocumenten = (inwoner: string) =>
  Interaction.where(`#actor bekijkt de documenten bij de melding van ${inwoner}`, async (actor) => {
    bekeken.set(sleutel(inwoner, actor.name), await lijstVan(WerkMetHetPlatform.as(actor), inwoner));
  });

export const ProbeerDeDocumentenTeBekijken = (inwoner: string) =>
  Interaction.where(`#actor probeert de documenten bij de melding van ${inwoner} te bekijken`, async (actor) => {
    const lijst = await WerkMetHetPlatform.as(actor).documentenBij(meldingVan(inwoner));
    legPogingVast(actor, lijst === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

/** Met de inwoner als actor; de inhoud bewaart de taak voor de vraag erna. */
export const HaalHetDocumentOp = (inwoner: string, soort: Documentsoort) =>
  Interaction.where(`#actor haalt de ${soort} bij de melding van ${inwoner} op`, async (actor) => {
    const inhoud = await GebruikHetPortaal.as(actor).haalDocumentOp(meldingVan(inwoner), documentId(inwoner, soort));
    if (inhoud === 'geweigerd') throw new Error(`${actor.name} kan de ${soort} niet ophalen`);
    opgehaald.set(sleutel(inwoner, soort), inhoud);
  });

export const ProbeerHetDocumentOpTeHalen = (inwoner: string, soort: Documentsoort) =>
  Interaction.where(`#actor probeert de ${soort} bij de melding van ${inwoner} op te halen`, async (actor) => {
    const inhoud = await GebruikHetPortaal.as(actor).haalDocumentOp(meldingVan(inwoner), documentId(inwoner, soort));
    legPogingVast(actor, inhoud === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

export const DienEenPersoonlijkPlanIn = () =>
  Interaction.where(`#actor dient een persoonlijk plan in bij de eigen melding`, (actor) =>
    GebruikHetPortaal.as(actor).dienPersoonlijkPlanIn(meldingVan(actor.name), {
      naam: 'persoonlijk-plan.pdf',
      inhoud: pdf(`persoonlijk plan van ${actor.name}`),
    }),
  );

// Vragen

/** Het document in de lijst van de consulent: de soort en of de inwoner het ziet. */
export const HetDocumentInDeLijst = (inwoner: string, soort: Documentsoort) =>
  Question.about(`de ${soort} in de lijst bij de melding van ${inwoner}`, async (actor) => {
    const document = documentId(inwoner, soort);
    const gevonden = (await lijstVan(WerkMetHetPlatform.as(actor), inwoner)).find((d) => d.document === document);
    if (!gevonden) throw new Error(`De ${soort} staat niet bij de documenten van de melding van ${inwoner}`);
    return { soort: gevonden.soort, zichtbaarVoorDeInwoner: gevonden.zichtbaarVoorDeInwoner };
  });

/**
 * De documenten die de consulent bij de melding ziet, als soort en herkomst: wat zij zag bij BekijkDeDocumenten, anders
 * vers opgehaald.
 */
export const DocumentenInDeLijst = (inwoner: string) =>
  Question.about(`de documenten bij de melding van ${inwoner}`, async (actor) =>
    (bekeken.get(sleutel(inwoner, actor.name)) ?? (await lijstVan(WerkMetHetPlatform.as(actor), inwoner))).map(
      ({ soort, herkomst }) => ({ soort, herkomst }),
    ),
  );

/** De bewaring bij een document in de lijst die de consulent bekeek (R-034): de categorie en de vroegste dag. */
export const BewaringVanHetDocument = (inwoner: string, soort: Documentsoort) =>
  Question.about(`de bewaring van de ${soort} bij de melding van ${inwoner}`, async (actor) => {
    const document = documentId(inwoner, soort);
    const lijst = bekeken.get(sleutel(inwoner, actor.name)) ?? (await lijstVan(WerkMetHetPlatform.as(actor), inwoner));
    const gevonden = lijst.find((d) => d.document === document);
    if (!gevonden) throw new Error(`De ${soort} staat niet bij de documenten van de melding van ${inwoner}`);
    if (gevonden.bewaring === undefined) throw new Error('De bewaring bij een document: alleen via de API');
    return gevonden.bewaring;
  });

export const AantalDocumentenBij = (inwoner: string) =>
  Question.about(
    `het aantal documenten bij de melding van ${inwoner}`,
    async (actor) => (await lijstVan(WerkMetHetPlatform.as(actor), inwoner)).length,
  );

/** Hoeveel documenten er waren vóór de laatste poging om er een toe te voegen. */
export const AantalVoorDePoging = () =>
  Question.about('het aantal documenten vóór de poging', () => {
    if (!laatsteToevoeging) throw new Error('Er is in dit scenario niet geprobeerd een document toe te voegen');
    return laatsteToevoeging.eerder;
  });

/** Waarom toevoegen werd geweigerd: "geen PDF, JPEG of PNG" of "geen toegang". */
export const RedenVanDeWeigeringBijToevoegen = () =>
  Question.about('de reden van de weigering bij toevoegen', () => {
    const uitkomst = laatsteToevoeging?.uitkomst;
    if (!uitkomst || !('geweigerd' in uitkomst)) throw new Error('Toevoegen werd niet geweigerd');
    return uitkomst.geweigerd;
  });

/** Of het document bij de eigen melding in het portaal staat; met de inwoner als actor. */
export const StaatInHetPortaal = (inwoner: string, soort: Documentsoort) =>
  Question.about(`of de ${soort} bij de melding van ${inwoner} in het portaal staat`, async (actor) =>
    (await GebruikHetPortaal.as(actor).gedeeldeDocumenten(meldingVan(inwoner))).includes(documentId(inwoner, soort)),
  );

/** Of de inwoner kreeg wat de consulent toevoegde, byte voor byte. */
export const OpgehaaldIsWatToegevoegdWerd = (inwoner: string, soort: Documentsoort, door: string) =>
  Question.about(`of de opgehaalde ${soort} de inhoud heeft die ${door} toevoegde`, () => {
    const gekregen = opgehaald.get(sleutel(inwoner, soort));
    if (!gekregen) throw new Error(`De ${soort} is in dit scenario niet opgehaald`);
    const document = documentVan(inwoner, soort);
    if (document.door !== door) throw new Error(`De ${soort} is in dit scenario toegevoegd door ${document.door}`);
    return Buffer.from(gekregen).equals(Buffer.from(document.inhoud));
  });

export const OntvangenPersoonlijkePlannen = () =>
  Question.about('het aantal ontvangen persoonlijke plannen bij de eigen melding', (actor) =>
    GebruikHetPortaal.as(actor).ontvangenPersoonlijkePlannen(meldingVan(actor.name)),
  );

type ZonderTijdstip = Omit<AuditregelOverMelding, 'tijdstip'>;

/** Wie, wat en waarom over een document bij de melding van de inwoner. */
export const AuditOverHetDocument = (gemeente: string, inwoner: string, document: string) =>
  Question.about(
    `de auditregels in ${gemeente} over een document bij de melding van ${inwoner}`,
    async (actor): Promise<readonly ZonderTijdstip[]> =>
      (await BeheerTestgegevens.as(actor).auditOverDocument(gemeente, meldingVan(inwoner), document)).map(
        ({ handeling, doel, door }) => ({ handeling, doel, door }),
      ),
  );
