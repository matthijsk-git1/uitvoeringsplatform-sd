import { Ability } from '@serenity-js/core';

// Wat de inwoners en het testbeheer in de specificaties van Inkomen kunnen (bijzondere-bijstand-aanvragen.feature; ADR-0047 en ADR-0050). Eigen
// poorten naast die van de Wmo en Jeugd, zoals Inkomen ook in de API een eigen context is. De drivers voeren ze uit.

/** De bevestiging na het aanvragen (R-060). Datums JJJJ-MM-DD. */
export interface BijstandBevestigd {
  readonly aanvraag: string;
  readonly ontvangenOp: string;
  readonly beslissingUiterlijk: string;
  /** Wat er nu gebeurt, zoals de inwoner het leest. */
  readonly vervolg: string;
}

export interface Bijstandskeuzes {
  readonly metPartner: boolean;
  readonly berichtenViaHetPortaal: boolean;
}

/** Wat een inwoner in het portaal met Inkomen doet. */
export abstract class VraagBijstandInHetPortaal extends Ability {
  abstract vraagAan(keuzes: Bijstandskeuzes): Promise<BijstandBevestigd>;
  abstract staatBijDeZaken(aanvraag: string): Promise<boolean>;
  /** Alles wat er op dit nummer terugkomt, als tekst: zo is het antwoord te vergelijken met dat op een ander nummer. */
  abstract antwoordOpAanvraag(aanvraag: string): Promise<string>;
  /** Een klein synthetisch bestand als het besluit van de Raad. */
  abstract voegBesluitVanDeRaadToe(aanvraag: string): Promise<void>;
  abstract aantalBesluitenVanDeRaad(aanvraag: string): Promise<number>;
  /** De datums in de ontvangstbevestiging bij de berichten, of null zonder bericht. */
  abstract ontvangstbevestigingBij(
    aanvraag: string,
  ): Promise<Pick<BijstandBevestigd, 'ontvangenOp' | 'beslissingUiterlijk'> | null>;
}

/** Testgegevens klaarzetten en vastleggingen lezen waar geen scherm voor is; het testbeheer, geen gebruiker. */
export abstract class BeheerInkomenstestgegevens extends Ability {
  /** Het team waar aanvragen terechtkomen, en een vermogensgrens voor vandaag. */
  abstract laatAanvragenToe(gemeente: string): Promise<void>;
  /** De handelingen in de audittrail van deze gebruiker op deze aanvraag, met het doel. */
  abstract auditOver(
    gemeente: string,
    aanvraag: string,
    wie: string,
  ): Promise<readonly { readonly handeling: string; readonly doel: string }[]>;
}
