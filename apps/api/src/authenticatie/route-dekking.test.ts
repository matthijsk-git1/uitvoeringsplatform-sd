import { describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { routesVan } from '../testhulp/routes.testhulp.js';

// Elke route in de app noemt expliciet wie erbij mag: @Publiek, @Rollen of @ToegangInUseCase
// (ADR-0020). Zo komt geen route ongemerkt open te staan; de rollenguard weigert een route zonder
// een van de drie al, deze test maakt het zichtbaar in de code. Leest alleen de metadata van de
// modules, zonder de app te starten.

describe('dekking van de routes', () => {
  const alle = routesVan(AppModule);

  it('vindt de routes van de app', () => {
    expect(alle.map((r) => r.naam)).toEqual(
      expect.arrayContaining(['WerkvoorraadController.inzien', 'WerkvoorraadController.pakOp', 'IkController.ik']),
    );
  });

  it('elke route heeft @Publiek, @Rollen of @ToegangInUseCase', () => {
    const open = alle.filter((r) => !r.publiek && r.rollen === undefined && !r.toegangInUseCase).map((r) => r.naam);

    expect(open).toEqual([]);
  });

  it('@Publiek alleen op /health en /gereed: zonder token, zonder gemeente en zonder gegevens (ADR-0014)', () => {
    const publiek = alle.filter((r) => r.publiek).map((r) => r.naam);

    expect(publiek.sort()).toEqual(['GereedheidController.gereed', 'GezondheidController.status']);
  });

  it('@ToegangInUseCase alleen op routes voor één melding, het verslag een taak, de aanvraag of de beschikking ervan, of voor één aanvraag jeugdhulp of bijstand (ADR-0020, ADR-0028, ADR-0029, ADR-0030, ADR-0037, ADR-0042, ADR-0050)', () => {
    const metToegangInUseCase = alle.filter((r) => r.toegangInUseCase).map((r) => r.naam);

    expect(metToegangInUseCase.sort()).toEqual([
      'AanvraagController.openIntrekkingsbrief',
      'AanvraagController.registreer',
      'AanvraagController.trekIn',
      'BeschikkingController.aanbieden',
      'BeschikkingController.inzien',
      'BeschikkingController.legReactieVast',
      'BeschikkingController.legStukVast',
      'BeschikkingController.legUitstelVast',
      'BeschikkingController.legVerzendingVast',
      'BeschikkingController.momenten',
      'BeschikkingController.openAanvulbrief',
      'BeschikkingController.openBrief',
      'BeschikkingController.openReactiebrief',
      'BeschikkingController.opslaan',
      'BeschikkingController.vraagAanvulling',
      'BeschikkingController.vraagReactie',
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
      'JeugdbesluitController.legReactieVast',
      'JeugdbesluitController.legStukVast',
      'JeugdbesluitController.legUitstelVast',
      'JeugdbesluitController.legVerzendingVast',
      'JeugdbesluitController.openAanvulbrief',
      'JeugdbesluitController.openBrief',
      'JeugdbesluitController.openReactiebrief',
      'JeugdbesluitController.rondZelfAf',
      'JeugdbesluitController.slaConceptOp',
      'JeugdbesluitController.sluitTaakAf',
      'JeugdbesluitController.stelVast',
      'JeugdbesluitController.stuurTerug',
      'JeugdbesluitController.verstuurOpnieuw',
      'JeugdbesluitController.vraagAanvulling',
      'JeugdbesluitController.vraagReactie',
      'JeugddocumentenController.geefVrij',
      'JeugddocumentenController.haal',
      'JeugddocumentenController.lijst',
      'JeugddocumentenController.voegToe',
      'JeugdverwijzingController.openBrief',
      'JeugdverwijzingController.slaToetsOp',
      'JeugdverwijzingController.toets',
      'JeugdverwijzingController.vraagGezagOp',
      'JeugdzaakeindeController.heropen',
      'JeugdzaakeindeController.openBrief',
      'JeugdzaakeindeController.sluit',
      'JeugdzaakeindeController.stuurDoor',
      'JeugdzaakeindeController.zaakeinde',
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
      'ZaakeindeController.heropen',
      'ZaakeindeController.openBrief',
      'ZaakeindeController.sluit',
      'ZaakeindeController.stuurDoor',
      'ZaakeindeController.zaakeinde',
    ]);
  });
});
