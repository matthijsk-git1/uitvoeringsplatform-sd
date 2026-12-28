import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { PUBLIEK, ROLLEN, TOEGANG_IN_USE_CASE } from './decorators.js';

// Elke route in de app noemt expliciet wie erbij mag: @Publiek, @Rollen of @ToegangInUseCase
// (ADR-0020). Zo komt geen route ongemerkt open te staan; de rollenguard weigert een route zonder
// een van de drie al, deze test maakt het zichtbaar in de code. Leest alleen de metadata van de
// modules, zonder de app te starten.

type Klasse = abstract new (...args: never[]) => unknown;

function controllers(module: unknown, gezien = new Set<unknown>()): Klasse[] {
  // Een dynamische module is een object met een eigenschap module.
  const klasse = typeof module === 'object' && module !== null && 'module' in module ? module.module : module;
  if (typeof klasse !== 'function' || gezien.has(klasse)) return [];
  gezien.add(klasse);
  const eigen = (Reflect.getMetadata('controllers', klasse) ?? []) as Klasse[];
  const imports = (Reflect.getMetadata('imports', klasse) ?? []) as unknown[];
  return [...eigen, ...imports.flatMap((i) => controllers(i, gezien))];
}

function routes(controller: Klasse): { naam: string; handler: object }[] {
  const prototype = controller.prototype as Record<string, unknown>;
  return Object.getOwnPropertyNames(prototype)
    .filter((naam) => naam !== 'constructor')
    .map((naam) => ({ naam: `${controller.name}.${naam}`, handler: prototype[naam] }))
    .filter((r): r is { naam: string; handler: object } => typeof r.handler === 'function')
    .filter((r) => Reflect.getMetadata('path', r.handler) !== undefined);
}

const heeft = (sleutel: string, handler: object, controller: Klasse) =>
  Reflect.getMetadata(sleutel, handler) !== undefined || Reflect.getMetadata(sleutel, controller) !== undefined;

describe('dekking van de routes', () => {
  const alle = controllers(AppModule).flatMap((c) => routes(c).map((r) => ({ ...r, controller: c })));

  it('vindt de routes van de app', () => {
    expect(alle.map((r) => r.naam)).toEqual(
      expect.arrayContaining(['WerkvoorraadController.inzien', 'WerkvoorraadController.pakOp', 'IkController.ik']),
    );
  });

  it('elke route heeft @Publiek, @Rollen of @ToegangInUseCase', () => {
    const open = alle
      .filter((r) => ![PUBLIEK, ROLLEN, TOEGANG_IN_USE_CASE].some((s) => heeft(s, r.handler, r.controller)))
      .map((r) => r.naam);

    expect(open).toEqual([]);
  });

  it('@Publiek alleen op /health en /gereed: zonder token, zonder gemeente en zonder gegevens (ADR-0014)', () => {
    const publiek = alle.filter((r) => heeft(PUBLIEK, r.handler, r.controller)).map((r) => r.naam);

    expect(publiek.sort()).toEqual(['GereedheidController.gereed', 'GezondheidController.status']);
  });

  it('@ToegangInUseCase alleen op routes voor één melding, het verslag een taak, de aanvraag of de beschikking ervan, of voor één aanvraag jeugdhulp of bijstand (ADR-0020, ADR-0028, ADR-0029, ADR-0030, ADR-0037, ADR-0042, ADR-0050)', () => {
    const metToegangInUseCase = alle
      .filter((r) => heeft(TOEGANG_IN_USE_CASE, r.handler, r.controller))
      .map((r) => r.naam);

    expect(metToegangInUseCase.sort()).toEqual([
      'AanvraagController.openIntrekkingsbrief',
      'AanvraagController.registreer',
      'AanvraagController.trekIn',
      'BeschikkingController.aanbieden',
      'BeschikkingController.inzien',
      'BeschikkingController.legVerzendingVast',
      'BeschikkingController.momenten',
      'BeschikkingController.openBrief',
      'BeschikkingController.opslaan',
      'BesluitenController.inzien',
      'BesluitenController.keurGoed',
      'BesluitenController.stelVast',
      'BesluitenController.stuurTerug',
      'DocumentenController.geefVrij',
      'DocumentenController.lijst',
      'DocumentenController.ophalen',
      'DocumentenController.voegToe',
      // R-041 van jeugd: één aanvraag jeugdhulp, alleen voor de rollen van Jeugd (ADR-0042).
      'InkomenBetaalstopController.gaNa',
      'InkomenBetaalstopController.hervat',
      'InkomenBetaalstopController.koppel',
      'InkomenBetalingenController.biedOpnieuwAan',
      'InkomenBetalingenController.geefVrij',
      'InkomenBetalingenController.legBuitenHetSysteemBetaaldVast',
      'InkomenVernietigingController.geefAkkoord',
      'InkomenVernietigingController.zonderUit',
      'InkomenWerkplekController.aanvraag',
      'InkomenWerkplekController.beoordeling',
      'InkomenWerkplekController.berekening',
      'InkomenWerkplekController.besluit',
      'InkomenWerkplekController.betaling',
      'InkomenWerkplekController.document',
      'InkomenWerkplekController.documentBijBesluit',
      'InkomenWerkplekController.dossier',
      'InkomenWerkplekController.geslotenDossier',
      'InkomenWerkplekController.handelStukAf',
      'InkomenWerkplekController.handelVervolgAf',
      'InkomenWerkplekController.legBerekeningVast',
      'InkomenWerkplekController.legFeitVast',
      'InkomenWerkplekController.legMeldingVast',
      'InkomenWerkplekController.legOntvangstVast',
      'InkomenWerkplekController.legRaadsbesluitVast',
      'InkomenWerkplekController.legVervolgVast',
      'InkomenWerkplekController.legVervolgverzendingVast',
      'InkomenWerkplekController.legVerzendingVast',
      'InkomenWerkplekController.pakOp',
      'InkomenWerkplekController.proefberekening',
      'InkomenWerkplekController.slaBeoordelingOp',
      'InkomenWerkplekController.slaBesluitOp',
      'InkomenWerkplekController.slaVervolgbesluitOp',
      'InkomenWerkplekController.sluit',
      'InkomenWerkplekController.stelVast',
      'InkomenWerkplekController.stuurTerug',
      'InkomenWerkplekController.terVaststellingInzien',
      'InkomenWerkplekController.verbeterVervolgverzending',
      'InkomenWerkplekController.verbeterVerzending',
      'InkomenWerkplekController.vervangBetaling',
      'InkomenWerkplekController.vervolg',
      'InkomenWerkplekController.vervolgbesluit',
      'InkomenWerkplekController.voegStukToe',
      'InkomenWerkplekController.vraagAanvulling',
      'InkomenWerkplekController.wijsToe',
      'InkomenWerkplekController.wijzigRekeningnummer',
      'JeugdWerkplekController.aanvraag',
      'JeugdWerkplekController.beoordeling',
      'JeugdWerkplekController.blokkeer',
      'JeugdWerkplekController.hefBlokkadeOp',
      'JeugdWerkplekController.legAndereOuderVast',
      'JeugdWerkplekController.legWoonplaatsVast',
      'JeugdWerkplekController.naarAnderTeam',
      'JeugdWerkplekController.openIntrekkingsbrief',
      'JeugdWerkplekController.pakOp',
      'JeugdWerkplekController.slaBeoordelingOp',
      'JeugdWerkplekController.sluit',
      'JeugdWerkplekController.trekIn',
      'JeugdWerkplekController.wijsToe',
      'JeugdbesluitController.besluit',
      'JeugdbesluitController.biedAan',
      'JeugdbesluitController.concept',
      'JeugdbesluitController.legVerzendingVast',
      'JeugdbesluitController.openBrief',
      'JeugdbesluitController.rondZelfAf',
      'JeugdbesluitController.slaConceptOp',
      'JeugdbesluitController.sluitTaakAf',
      'JeugdbesluitController.stelVast',
      'JeugdbesluitController.stuurTerug',
      'JeugdbesluitController.verstuurOpnieuw',
      'JeugddocumentenController.geefVrij',
      'JeugddocumentenController.haal',
      'JeugddocumentenController.lijst',
      'JeugddocumentenController.voegToe',
      // R-006 (AUD-076): een taak bij één melding, zoals het afhandelen.
      'TakenController.geenDubbele',
      'TakenController.handelAf',
      'TakenController.vergelijk',
      // R-033: opnieuw versturen vanuit een taak bij één melding (ADR-0038, optie 7A).
      'ToewijzingController.handelAfZonderVersturen',
      'ToewijzingController.verstuurOpnieuw',
      'VersieVerschillenController.inzien',
      'VerslagController.bijwerken',
      'VerslagController.concept',
      'VerslagController.neemNietOver',
      'VerslagController.verstrek',
      'VerslagController.verwerk',
      'WerkvoorraadController.herverdeel',
      'WerkvoorraadController.inzien',
      'WerkvoorraadController.naarAnderTeam',
      'WerkvoorraadController.pakOp',
    ]);
  });
});
