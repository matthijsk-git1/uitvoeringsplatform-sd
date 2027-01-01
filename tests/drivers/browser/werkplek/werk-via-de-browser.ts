import type { BrowserContext, Page } from 'playwright';
import {
  type Beheerweigering,
  type AfgerondeZaak,
  type Afwijzingsconcept,
  type AanvulvraagVoorDeInwoner,
  type Doorsturing,
  type Sluitwijze,
  type BesluitInDeLijst,
  type BesluitVoorDeToets,
  type Conceptstand,
  type UitkomstAanvragen,
  type UitkomstBesluit,
  type UitkomstOordeel,
  type UitzonderingVanDeZaak,
  type ZaakOpDeVernietigingslijst,
  type DocumentBijDeMelding,
  type EigenTeam,
  type Teamrol,
  type InrichtingVanDeGemeente,
  type Teamwijziging,
  type TeamVoorDeBeheerder,
  type Controlewoord,
  type Formuliergebruik,
  type OpenVoorstel,
  type Voorstelonderwerp,
  type VoorstelVoorDeBeheerder,
  type UitkomstBeheer,
  type Verdeelwoord,
  type NieuwContactmoment,
  type NieuwDocument,
  type ReactieOpHetVerslag,
  type ReactievraagVoorDeInwoner,
  type RedenGeenDubbele,
  type RetourtaakInMijnTaken,
  type VergelekenPersonen,
  type UitkomstOpnieuwVersturen,
  type ZaakVoorDeConsulent,
  type UitkomstVerwerkenZoalsGeopend,
  type VerschilInEenOnderwerp,
  type Taak,
  type UitkomstAfhandelen,
  type UitkomstHerverdelen,
  type UitkomstNaarAnderTeam,
  type UitkomstAfwezigheid,
  type UitkomstOverdragen,
  type UitkomstInzien,
  type UitkomstOppakken,
  type UitkomstRegistreren,
  type UitkomstToevoegen,
  type UitkomstVastleggen,
  type UitkomstVerstrekken,
  type UitkomstVrijgeven,
  WerkMetHetPlatform,
  type StapVanHetTeam,
  type Werkvoorraadregel,
  type ZaakInDeStap,
} from '../../../dsl/poorten.ts';
import {
  dagInNederland,
  gedaneVoorstellen,
  gemeenteVan,
  gewijzigdeControles,
  gewijzigdeSignaalgrenzen,
  maandInNederland,
} from '../../context.ts';
import * as afgerondscherm from './afgerond.ts';
import * as afwezigheidscherm from './afwezigheid.ts';
import * as beheerscherm from './beheer.ts';
import * as aanbodscherm from './aanbod.ts';
import * as inrichtingscherm from './inrichting.ts';
import * as besluitscherm from './besluit.ts';
import * as zaakeinde from './zaakeinde.ts';
import { logIn, nieuweContext } from './browser.ts';
import * as contactmomentscherm from './contactmoment.ts';
import * as documentenscherm from './documenten.ts';
import * as goedkeurscherm from './goedkeuren.ts';
import * as herverdelenscherm from './herverdelen.ts';
import * as meldingscherm from './melding.ts';
import * as overdragenscherm from './overdragen.ts';
import * as takenscherm from './taken.ts';
import * as teamwerkvoorraadscherm from './teamwerkvoorraad.ts';
import * as stappenscherm from './waar-ligt-het-werk.ts';
import * as vernietigingslijstscherm from './vernietigingslijst.ts';
import * as verslagscherm from './verslag.ts';
import * as werkvoorraadscherm from './werkvoorraad.ts';

// Browserdriver (ADR-0006): dezelfde handelingen als de API-driver, maar via de werkplek in
// Chromium, door de BFF heen (ADR-0018). Elke handeling staat in de module van haar scherm; de
// klasse houdt alleen de ingelogde pagina per actor bij en geeft die door, één regel per handeling.

const NIET_IN_DE_BROWSER = 'Het verslag "zoals geopend" naast een tweede scherm: alleen via de API';

export class WerkMetHetPlatformViaDeBrowser extends WerkMetHetPlatform {
  readonly #consulent: string;
  #pagina: Promise<Page> | undefined;
  #context: BrowserContext | undefined;

  constructor(consulent: string) {
    super();
    this.#consulent = consulent;
  }

  /** Een eigen browsercontext per actor, ingelogd via het startscherm en Keycloak. */
  readonly #ingelogd = (): Promise<Page> => {
    this.#pagina ??= (async () => {
      this.#context = await nieuweContext();
      return logIn(this.#context, this.#consulent);
    })();
    return this.#pagina;
  };

  async meldAan(): Promise<void> {
    await this.#ingelogd();
  }

  werkvoorraad(peildatum: string | undefined): Promise<readonly Werkvoorraadregel[]> {
    return werkvoorraadscherm.werkvoorraad(this.#ingelogd, peildatum);
  }

  afgerondeZaken(): Promise<readonly AfgerondeZaak[]> {
    return afgerondscherm.afgerondeZaken(this.#ingelogd);
  }

  teamwerkvoorraad(peildatum: string | undefined): Promise<readonly Werkvoorraadregel[]> {
    return teamwerkvoorraadscherm.teamwerkvoorraad(this.#ingelogd, peildatum);
  }

  stappenVanHetTeam(team: string, peildatum: string | undefined): Promise<readonly StapVanHetTeam[]> {
    return stappenscherm.stappenVanHetTeam(this.#ingelogd, team, peildatum);
  }

  zakenInDeStap(
    team: string,
    stap: string,
    peildatum: string | undefined,
  ): Promise<readonly ZaakInDeStap[] | 'geweigerd'> {
    return stappenscherm.zakenInDeStap(this.#ingelogd, team, stap, peildatum);
  }

  bekijkMelding(melding: string): Promise<UitkomstInzien> {
    return meldingscherm.bekijkMelding(this.#ingelogd, melding);
  }

  zaak(melding: string, peildatum: string | undefined): Promise<ZaakVoorDeConsulent | 'geweigerd'> {
    return meldingscherm.zaak(this.#ingelogd, melding, peildatum);
  }

  pakOp(melding: string): Promise<UitkomstOppakken> {
    return meldingscherm.pakOp(this.#ingelogd, melding);
  }

  statusVan(melding: string): Promise<string> {
    return meldingscherm.statusVan(this.#ingelogd, melding);
  }

  vulVerslagIn(melding: string, letters: readonly string[]): Promise<void> {
    return verslagscherm.vulVerslagIn(this.#ingelogd, melding, letters);
  }

  verstrekVerslag(melding: string): Promise<UitkomstVerstrekken> {
    return verslagscherm.verstrekVerslag(this.#ingelogd, melding);
  }

  verwerkCorrectie(melding: string, correctie: string): Promise<UitkomstAfhandelen> {
    return verslagscherm.verwerkCorrectie(this.#ingelogd, melding, correctie);
  }

  neemCorrectieNietOver(melding: string, correctie: string, uitleg: string): Promise<UitkomstAfhandelen> {
    return verslagscherm.neemCorrectieNietOver(this.#ingelogd, melding, correctie, uitleg);
  }

  takenBij(melding: string): Promise<readonly Taak[]> {
    return meldingscherm.takenBij(this.#ingelogd, melding);
  }

  verschillenIn(melding: string, versie: number): Promise<readonly VerschilInEenOnderwerp[] | 'geweigerd'> {
    return verslagscherm.verschillenIn(this.#ingelogd, melding, versie);
  }

  // Het concept elders opgeslagen vraagt een tweede scherm naast het eerste; dat heeft deze driver niet. Die scenario's
  // draaien alleen via de API (ALLEEN_VIA_DE_API in tests/scenarios.ts, de kop van verslag-versies.feature).
  openVerslag(): Promise<void> {
    return Promise.reject(new Error(NIET_IN_DE_BROWSER));
  }

  verstrekZoalsGeopend(): Promise<UitkomstVerstrekken> {
    return Promise.reject(new Error(NIET_IN_DE_BROWSER));
  }

  verwerkCorrectieZoalsGeopend(): Promise<UitkomstVerwerkenZoalsGeopend> {
    return Promise.reject(new Error(NIET_IN_DE_BROWSER));
  }

  reactieOpDeNieuwsteVersie(melding: string): Promise<ReactieOpHetVerslag | null> {
    return verslagscherm.reactieOpDeNieuwsteVersie(this.#ingelogd, melding);
  }

  openOverdrachtenInMijnTaken(melding: string): Promise<number> {
    return takenscherm.openOverdrachtenInMijnTaken(this.#ingelogd, melding);
  }

  vorigeConsulentenInMijnTaken(melding: string): Promise<readonly (string | null)[]> {
    return takenscherm.vorigeConsulentenInMijnTaken(this.#ingelogd, melding);
  }

  mogelijkeDubbelen(melding: string): Promise<number> {
    return takenscherm.mogelijkeDubbelen(this.#ingelogd, melding);
  }

  legGeenDubbeleVast(melding: string, reden: RedenGeenDubbele): Promise<VergelekenPersonen> {
    return takenscherm.legGeenDubbeleVast(this.#ingelogd, melding, reden);
  }

  retourtakenInMijnTaken(melding: string): Promise<readonly RetourtaakInMijnTaken[]> {
    return takenscherm.retourtakenInMijnTaken(this.#ingelogd, melding);
  }

  // De taak-ID kent het scherm zelf: de knop staat bij de melding.
  verstuurToewijzingOpnieuw(melding: string, taak: string): Promise<UitkomstOpnieuwVersturen> {
    return takenscherm.verstuurToewijzingOpnieuw(this.#ingelogd, melding, taak);
  }

  // Het scherm kent "niet via het berichtenverkeer" alleen met een reden: een leeg veld is "via het berichtenverkeer".
  // De scenario's hierover draaien alleen via de API (ALLEEN_VIA_DE_API in tests/scenarios.ts).
  bereidToekenningVoorBuitenHetBerichtenverkeer(): Promise<UitkomstBesluit> {
    return Promise.reject(new Error('"Niet via het berichtenverkeer" zonder het scherm: alleen via de API'));
  }

  herverdeel(
    melding: string,
    naar: string,
    reden: string | null,
    toelichting: string | null,
  ): Promise<UitkomstHerverdelen> {
    return herverdelenscherm.herverdeel(this.#ingelogd, melding, naar, reden, toelichting);
  }

  draagAanAnderTeamOver(melding: string, team: string, reden: string | null): Promise<UitkomstNaarAnderTeam> {
    return herverdelenscherm.draagAanAnderTeamOver(this.#ingelogd, melding, team, reden);
  }

  draagWerkOver(
    team: string,
    van: string,
    naar: string,
    reden: string | null,
    toelichting: string | null,
  ): Promise<UitkomstOverdragen> {
    return overdragenscherm.draagWerkOver(this.#ingelogd, team, van, naar, reden, toelichting);
  }

  legAfwezigheidVast(
    team: string | null,
    medewerker: string,
    vanaf: 'vandaag' | 'gisteren',
  ): Promise<UitkomstAfwezigheid> {
    return afwezigheidscherm.legAfwezigheidVast(this.#ingelogd, team, medewerker, vanaf);
  }

  legLaatsteDagVast(team: string | null, medewerker: string, dag: 'vandaag' | 'gisteren'): Promise<void> {
    return afwezigheidscherm.legLaatsteDagVast(this.#ingelogd, team, medewerker, dag);
  }

  voegDocumentToe(melding: string, document: NieuwDocument): Promise<UitkomstToevoegen> {
    return documentenscherm.voegDocumentToe(this.#ingelogd, melding, document);
  }

  documentenBij(melding: string): Promise<readonly DocumentBijDeMelding[] | 'geweigerd'> {
    return documentenscherm.documentenBij(this.#ingelogd, melding);
  }

  geefDocumentVrij(melding: string, document: string): Promise<UitkomstVrijgeven> {
    return documentenscherm.geefDocumentVrij(this.#ingelogd, melding, document);
  }

  legContactmomentVast(contactmoment: NieuwContactmoment): Promise<UitkomstVastleggen> {
    return contactmomentscherm.legContactmomentVast(this.#ingelogd, contactmoment);
  }

  registreerAlsMelding(contactmoment: string): Promise<UitkomstRegistreren> {
    return contactmomentscherm.registreerAlsMelding(this.#ingelogd, contactmoment);
  }

  mijnTeams(): Promise<readonly EigenTeam[] | 'geweigerd'> {
    return beheerscherm.mijnTeams(this.#ingelogd, this.#consulent);
  }

  teamsVanDeGemeente(): Promise<readonly TeamVoorDeBeheerder[]> {
    return beheerscherm.teamsVanDeGemeente(this.#ingelogd);
  }

  laatsteWijzigingen(team: string): Promise<readonly Teamwijziging[]> {
    return beheerscherm.laatsteWijzigingen(this.#ingelogd, team);
  }

  inrichting(): Promise<InrichtingVanDeGemeente> {
    return inrichtingscherm.inrichting(this.#ingelogd);
  }

  ondertekenaarVanDeWmo(overDagen: number): Promise<string | null> {
    return inrichtingscherm.ondertekenaarVanDeWmo(this.#ingelogd, overDagen);
  }

  wijzigOndertekeningVanDeWmo(functie: string, overDagen: number): Promise<UitkomstBeheer> {
    const gemeente = gemeenteVan(this.#consulent);
    return inrichtingscherm.wijzigOndertekeningVanDeWmo(this.#ingelogd, functie, overDagen, gemeente);
  }

  trekOndertekeningVanDeWmoIn(overDagen: number): Promise<UitkomstBeheer> {
    return inrichtingscherm.trekOndertekeningVanDeWmoIn(this.#ingelogd, overDagen);
  }

  aanbiedersInHetAanbod(): Promise<readonly string[]> {
    return aanbodscherm.aanbiedersInHetAanbod(this.#ingelogd);
  }

  voegAanbiederToe(naam: string, agbCode: string): Promise<UitkomstBeheer> {
    return aanbodscherm.voegAanbiederToe(this.#ingelogd, naam, agbCode, gemeenteVan(this.#consulent));
  }

  productcodeVan(voorziening: string, overDagen: number): Promise<string | null> {
    return aanbodscherm.productcodeVan(this.#ingelogd, voorziening, overDagen);
  }

  wijzigProductcode(voorziening: string, code: string, overDagen: number): Promise<UitkomstBeheer> {
    const gemeente = gemeenteVan(this.#consulent);
    return aanbodscherm.wijzigProductcode(this.#ingelogd, voorziening, code, overDagen, gemeente);
  }

  trekProductwijzigingIn(voorziening: string, overDagen: number): Promise<UitkomstBeheer> {
    return aanbodscherm.trekProductwijzigingIn(this.#ingelogd, voorziening, overDagen);
  }

  verdelingVan(team: string, overDagen: number): Promise<Verdeelwoord | null> {
    return inrichtingscherm.verdelingVan(this.#ingelogd, team, overDagen);
  }

  verdeelOpAantalZaken(team: string | null, overDagen: number): Promise<UitkomstBeheer> {
    return inrichtingscherm.verdeelOpAantalZaken(this.#ingelogd, team, overDagen);
  }

  trekVerdelingIn(team: string, overDagen: number): Promise<UitkomstBeheer> {
    return inrichtingscherm.trekVerdelingIn(this.#ingelogd, team, overDagen);
  }

  koppelWijkAanTeam(team: string, overDagen: number): Promise<UitkomstBeheer> {
    return inrichtingscherm.koppelWijkAanTeam(this.#ingelogd, team, overDagen);
  }

  zetTellenVanGebruik(aan: boolean): Promise<UitkomstBeheer> {
    return inrichtingscherm.zetTellenVanGebruik(this.#ingelogd, aan);
  }

  gebruikVanHetContactmoment(klaar: (gebruik: Formuliergebruik | null) => boolean): Promise<Formuliergebruik | null> {
    return inrichtingscherm.gebruikVanHetContactmoment(this.#ingelogd, klaar);
  }

  beginAanEenContactmoment(): Promise<void> {
    return contactmomentscherm.beginAanEenContactmoment(this.#ingelogd);
  }

  ligtDoorDeWijkBijHetTeam(melding: string): Promise<boolean> {
    return herverdelenscherm.ligtDoorDeWijkBijHetTeam(this.#ingelogd, melding);
  }

  signaalgrensVanHetOnderzoek(overDagen: number): Promise<number | null> {
    return inrichtingscherm.signaalgrensVanHetOnderzoek(this.#ingelogd, overDagen);
  }

  wijzigSignaalgrensVanHetOnderzoek(dagen: number, overDagen: number): Promise<UitkomstBeheer> {
    gewijzigdeSignaalgrenzen.add(gemeenteVan(this.#consulent));
    return inrichtingscherm.wijzigSignaalgrensVanHetOnderzoek(this.#ingelogd, dagen, overDagen);
  }

  trekSignaalgrensVanHetOnderzoekIn(overDagen: number): Promise<UitkomstBeheer> {
    return inrichtingscherm.trekSignaalgrensVanHetOnderzoekIn(this.#ingelogd, overDagen);
  }

  controleStaatAan(controle: Controlewoord, overDagen: number): Promise<boolean | null> {
    return inrichtingscherm.controleStaatAan(this.#ingelogd, controle, overDagen);
  }

  async zetControleAan(controle: Controlewoord, overDagen: number): Promise<UitkomstBeheer> {
    const uitkomst = await inrichtingscherm.zetControleAan(this.#ingelogd, controle, overDagen);
    if (uitkomst === 'gelukt')
      gewijzigdeControles.push({ gemeente: gemeenteVan(this.#consulent), controle, dag: dagInNederland(overDagen) });
    return uitkomst;
  }

  async stelUitzettenVoor(controle: Controlewoord, overDagen: number, waarom: string): Promise<UitkomstBeheer> {
    const uitkomst = await goedkeurscherm.stelUitzettenVoor(this.#ingelogd, controle, overDagen, waarom);
    if (uitkomst === 'gelukt')
      gedaneVoorstellen.push({ gemeente: gemeenteVan(this.#consulent), controle, dag: dagInNederland(overDagen) });
    return uitkomst;
  }

  async stelBeleidVoor(draagkracht: number, overMaanden: number, waarom: string): Promise<UitkomstBeheer> {
    const uitkomst = await goedkeurscherm.stelBeleidVoor(this.#ingelogd, draagkracht, overMaanden, waarom);
    if (uitkomst === 'gelukt')
      gedaneVoorstellen.push({
        gemeente: gemeenteVan(this.#consulent),
        controle: null,
        dag: maandInNederland(overMaanden).eerste,
      });
    return uitkomst;
  }

  draagkrachtInHetBeleid(overMaanden: number): Promise<number | null> {
    return goedkeurscherm.draagkrachtInHetBeleid(this.#ingelogd, overMaanden);
  }

  laatsteVoorstel(onderwerp: Voorstelonderwerp): Promise<VoorstelVoorDeBeheerder | null> {
    return goedkeurscherm.laatsteVoorstel(this.#ingelogd, onderwerp);
  }

  trekVoorstelIn(onderwerp: Voorstelonderwerp): Promise<UitkomstBeheer> {
    return goedkeurscherm.trekVoorstelIn(this.#ingelogd, onderwerp);
  }

  openVoorstel(onderwerp: Voorstelonderwerp): Promise<OpenVoorstel | null> {
    return goedkeurscherm.openVoorstel(this.#ingelogd, onderwerp);
  }

  keurVoorstelGoed(onderwerp: Voorstelonderwerp): Promise<UitkomstBeheer> {
    return goedkeurscherm.keurVoorstelGoed(this.#ingelogd, onderwerp);
  }

  wijsVoorstelAf(onderwerp: Voorstelonderwerp, reden: string): Promise<UitkomstBeheer> {
    return goedkeurscherm.wijsVoorstelAf(this.#ingelogd, onderwerp, reden);
  }

  verdelingVanEigenTeam(team: string): Promise<Verdeelwoord> {
    return teamwerkvoorraadscherm.verdelingVanEigenTeam(this.#ingelogd, team);
  }

  maakTeam(team: string): Promise<UitkomstBeheer> {
    return beheerscherm.maakTeam(this.#ingelogd, team, gemeenteVan(this.#consulent));
  }

  hernoemTeam(team: string, nieuweNaam: string): Promise<UitkomstBeheer> {
    return beheerscherm.hernoemTeam(this.#ingelogd, team, nieuweNaam);
  }

  laatNieuweMeldingenBinnenkomen(team: string): Promise<UitkomstBeheer> {
    return beheerscherm.laatNieuweMeldingenBinnenkomen(this.#ingelogd, team);
  }

  voegLidToe(team: string, medewerker: string, rol: Teamrol): Promise<UitkomstBeheer> {
    return beheerscherm.voegLidToe(this.#ingelogd, team, medewerker, rol);
  }

  beeindigLidmaatschap(team: string, medewerker: string, rol: Teamrol): Promise<UitkomstBeheer> {
    return beheerscherm.beeindigLidmaatschap(this.#ingelogd, team, medewerker, rol);
  }

  voegMedewerkerToe(naam: string): Promise<{ readonly medewerker: string } | { readonly geweigerd: Beheerweigering }> {
    return beheerscherm.voegMedewerkerToe(this.#ingelogd, naam);
  }

  wijzigNaamVanMedewerker(medewerker: string, naam: string): Promise<UitkomstBeheer> {
    return beheerscherm.wijzigNaamVanMedewerker(this.#ingelogd, medewerker, naam);
  }

  registreerAanvraag(
    melding: string,
    voorziening: string,
    ontvangen: 'vandaag' | 'morgen',
  ): Promise<UitkomstAanvragen> {
    return besluitscherm.registreerAanvraag(this.#ingelogd, melding, voorziening, ontvangen);
  }

  bereidToekenningVoor(melding: string, motivering: string | null): Promise<void> {
    return besluitscherm.bereidToekenningVoor(this.#ingelogd, melding, motivering);
  }

  bereidAfwijzingVoor(melding: string, afwijzing: Afwijzingsconcept): Promise<void> {
    return besluitscherm.bereidAfwijzingVoor(this.#ingelogd, melding, afwijzing);
  }

  vraagReactie(melding: string, vraag: ReactievraagVoorDeInwoner): Promise<void> {
    return besluitscherm.vraagReactie(this.#ingelogd, melding, vraag);
  }

  legReactieVast(melding: string, dag: string, inhoud: string): Promise<void> {
    return besluitscherm.legReactieVast(this.#ingelogd, melding, dag, inhoud);
  }

  legUitstelVast(melding: string, eersteDag: string, laatsteDag: string): Promise<string> {
    return besluitscherm.legUitstelVast(this.#ingelogd, melding, eersteDag, laatsteDag);
  }

  vraagAanvulling(melding: string, vraag: AanvulvraagVoorDeInwoner): Promise<void> {
    return besluitscherm.vraagAanvulling(this.#ingelogd, melding, vraag);
  }

  legAanvullingVast(melding: string, dag: string): Promise<void> {
    return besluitscherm.legAanvullingVast(this.#ingelogd, melding, dag);
  }

  bereidNietBehandelenVoor(melding: string, motivering: string): Promise<UitkomstBesluit> {
    return besluitscherm.bereidNietBehandelenVoor(this.#ingelogd, melding, motivering);
  }

  biedConceptAan(melding: string): Promise<UitkomstBesluit> {
    return besluitscherm.biedConceptAan(this.#ingelogd, melding);
  }

  conceptbeschikking(melding: string): Promise<Conceptstand> {
    return besluitscherm.conceptbeschikking(this.#ingelogd, melding);
  }

  besluiten(): Promise<readonly BesluitInDeLijst[]> {
    return besluitscherm.besluiten(this.#ingelogd);
  }

  bekijkBesluit(aanvraag: string): Promise<BesluitVoorDeToets | 'geweigerd'> {
    return besluitscherm.bekijkBesluit(this.#ingelogd, aanvraag);
  }

  keurGoed(aanvraag: string): Promise<UitkomstBesluit> {
    return besluitscherm.keurGoed(this.#ingelogd, aanvraag);
  }

  stuurTerug(aanvraag: string, reden: string | null): Promise<UitkomstBesluit> {
    return besluitscherm.stuurTerug(this.#ingelogd, aanvraag, reden);
  }

  stelVast(aanvraag: string): Promise<UitkomstBesluit> {
    return besluitscherm.stelVast(this.#ingelogd, aanvraag);
  }

  verstuurBeschikkingPerPost(melding: string, dag: string): Promise<string> {
    return besluitscherm.verstuurBeschikkingPerPost(this.#ingelogd, melding, dag);
  }

  trekAanvraagIn(melding: string, dag: string): Promise<void> {
    return besluitscherm.trekAanvraagIn(this.#ingelogd, melding, dag);
  }

  stuurDoor(melding: string, doorsturing: Doorsturing): Promise<UitkomstBesluit> {
    return zaakeinde.stuurDoor(this.#ingelogd, melding, doorsturing);
  }

  sluitZaak(melding: string, waarom: Sluitwijze): Promise<void> {
    return zaakeinde.sluitZaak(this.#ingelogd, melding, waarom);
  }

  heropenZaak(melding: string): Promise<void> {
    return zaakeinde.heropenZaak(this.#ingelogd, melding);
  }

  openOmVastTeStellen(aanvraag: string): Promise<void> {
    return besluitscherm.openOmVastTeStellen(this.#ingelogd, aanvraag);
  }

  stelVastVanafHetOpenScherm(aanvraag: string): Promise<UitkomstBesluit> {
    return besluitscherm.stelVastVanafHetOpenScherm(this.#ingelogd, aanvraag);
  }

  vernietigingslijst(): Promise<readonly ZaakOpDeVernietigingslijst[] | 'geweigerd'> {
    return vernietigingslijstscherm.vernietigingslijst(this.#ingelogd);
  }

  geefAkkoordOpVernietigen(zaak: string): Promise<UitkomstOordeel> {
    return vernietigingslijstscherm.geefAkkoordOpVernietigen(this.#ingelogd, zaak);
  }

  // Het scherm houdt een uitzondering zonder reden zelf tegen, zodat de weigering van de API niet in beeld komt. Dat
  // scenario draait alleen via de API (ALLEEN_VIA_DE_API in tests/scenarios.ts).
  zonderUitVanVernietigen(zaak: string, reden: string | null, einddatum: string): Promise<UitkomstOordeel> {
    if (reden === null) return Promise.reject(new Error('Uitzonderen zonder reden: alleen via de API'));
    return vernietigingslijstscherm.zonderUitVanVernietigen(this.#ingelogd, zaak, reden, einddatum);
  }

  kiesAndereEinddatum(zaak: string, uitzondering: UitzonderingVanDeZaak): Promise<UitkomstOordeel> {
    return vernietigingslijstscherm.kiesAndereEinddatum(this.#ingelogd, zaak, uitzondering);
  }

  uitzonderingVan(zaak: string): Promise<UitzonderingVanDeZaak | null> {
    return vernietigingslijstscherm.uitzonderingVan(this.#ingelogd, zaak);
  }
}
