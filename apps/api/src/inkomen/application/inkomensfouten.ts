import type { Inhoudfout } from '../../documentinhoud/domain/inhoud.js';
import type { Uitzonderingsfout } from '../../archief/domain/vernietigingslijst.js';
import type { Verzenddagfout } from '../../kalender/domain/verzenddag.js';
import type { Partnerfout } from '../domain/aanvraagformulier.js';
import type { Aanvulfout } from '../domain/aanvulling.js';
import type { Beoordelingsfout } from '../domain/beoordeling.js';
import type { Verbeterfout } from '../domain/bekendmaking.js';
import type { Berekeningsfout } from '../domain/bijstandsberekening.js';
import type { Centen } from '../domain/centen.js';
import type { Besluitfout, Voorstelreden } from '../domain/inkomensbesluit.js';
import type { Feitfout } from '../domain/inkomensfeit.js';
import type { Papierfout } from '../domain/papieren-aanvraag.js';
import type { Raadsbesluitfout } from '../domain/raadsbesluit.js';
import type { Vervolgbelet, Vervolgbesluitfout } from '../domain/vervolgbesluit.js';
import type { NietTeBerekenen } from './rekeninvoer.js';

// Waarom een handeling op een aanvraag voor bijzondere bijstand niet doorgaat (docs/context/inkomen/regels.md). Er is dan niets opgeslagen; de werkplek heeft bij
// elke reden een eigen tekst.

export type Invoerreden =
  | Feitfout
  | Raadsbesluitfout
  | Beoordelingsfout
  | Berekeningsfout
  | 'grens gewijzigd'
  | 'geen vermogensgrens bekend'
  | 'vermogen niet boven de grens'
  | 'melding niet vóór de aanvraag'
  | 'feit hoort bij het besluit'
  | 'geen toelichting'
  | Papierfout
  | 'bsn klopt niet'
  | 'bsn onbekend'
  | Partnerfout
  | 'bsn partner klopt niet'
  | 'bsn partner onbekend'
  | 'geen partner bij de aanvraag'
  | Verbeterfout
  | Aanvulfout
  | Besluitfout
  | Vervolgbesluitfout
  | Verzenddagfout
  | 'onvolledig'
  | 'gemeente niet ingesteld'
  | 'eigen zaak'
  | 'stuk niet gevraagd'
  | 'stuk is er al'
  | 'ontvangen vóór de vraag'
  | 'betaald vóór het besluit'
  | 'rekeningnummer klopt niet'
  | 'rekeningnummer niet veranderd'
  | 'rekeningnummer al geweigerd'
  | 'bezwaar niet nagegaan'
  | Inhoudfout
  | Uitzonderingsfout;

/** Een invoerfout van de consulent; er is niets opgeslagen. */
export class InkomensinvoerGeweigerd extends Error {
  constructor(readonly reden: Invoerreden) {
    super(`Ongeldige invoer: ${reden}`);
    this.name = 'InkomensinvoerGeweigerd';
  }
}

export type Standreden =
  | 'nog niet opgepakt'
  | 'buiten de route'
  | 'beoordeling veranderd'
  | 'feiten veranderd'
  | 'beoordeling niet klaar'
  | 'berekening veranderd'
  | 'uitkomst veranderd'
  | 'aanvulling al gevraagd'
  | 'besluit veranderd'
  | 'onderbouwing veranderd'
  | Voorstelreden
  | 'inrichting veranderd'
  | 'draagkracht veranderd'
  | 'teruggestuurd'
  | 'besluit vastgesteld'
  | 'nog niet vastgesteld'
  | 'al bekendgemaakt'
  | 'nog niet bekendgemaakt'
  | 'via het portaal bekendgemaakt'
  | 'besluit ontbreekt'
  | 'niets af te handelen'
  | 'eerst een besluit'
  | 'stuk al beoordeeld'
  | Vervolgbelet
  | 'rekeningnummer veranderd'
  | 'al vrijgegeven'
  | 'betaling loopt al'
  | 'niets te vervangen'
  | 'niet opnieuw aan te bieden'
  | 'nog te vroeg om opnieuw aan te bieden'
  | 'betaling niet af te handelen'
  | 'betalen staat niet stil'
  | 'betalingen niet bekend'
  | 'betalingen nog koppelen'
  | 'nog niet vergeleken'
  | 'betalingen nog nagaan'
  | 'niets na te gaan'
  | 'zaaknummer onbekend'
  | 'andere inwoner'
  | 'eerst de oudere betaling'
  | 'heeft al een betaling'
  | 'er staat nog iets open'
  | 'dossier al gesloten'
  | 'niet op de lijst'
  | 'al akkoord'
  | 'uitzondering geldt niet meer'
  | NietTeBerekenen['soort'];

/** De aanvraag is niet, of niet meer, zoals het verzoek aanneemt; er is niets opgeslagen. */
export class InkomensstandPastNiet extends Error {
  constructor(readonly reden: Standreden) {
    super(`Past niet bij de stand van de aanvraag: ${reden}`);
    this.name = 'InkomensstandPastNiet';
  }
}

/** Een ander besluit verbruikte intussen draagkracht van deze inwoner. Alleen hoeveel er over is, nooit door welke aanvraag (R-072, V-I22). */
export class DraagkrachtVeranderd extends InkomensstandPastNiet {
  constructor(readonly draagkrachtNogOver: Centen) {
    super('draagkracht veranderd');
    this.name = 'DraagkrachtVeranderd';
  }
}
