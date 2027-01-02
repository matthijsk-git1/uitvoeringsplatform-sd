import type { Doorsturing } from '../../zaakeinde/domain/doorsturen.js';
import type { Bekendmakingskanaal } from '../domain/besluit.js';
import type { Jeugdsluitreden } from '../domain/zaakeinde.js';

// Het deel van de poort over hoe een Jeugdzaak zonder besluit eindigt (R-095 en R-096 in docs/context/jeugd/regels.md; ADR-0055). Lezen en toevoegen.

export interface VastgelegdeJeugddoorsturing extends Doorsturing {
  /** Hoe de ouder het hoort; null als hij niet bevoegd was: dan ging er niets uit. */
  readonly kanaal: Bekendmakingskanaal | null;
  /** Het interne ID van de consulent. */
  readonly door: string;
  /** ISO-tijdstip van het vastleggen. */
  readonly op: string;
}

interface Vastgelegd {
  /** Vanaf 1; sluiten en heropenen wisselen elkaar af. */
  readonly volgnummer: number;
  readonly door: string;
  /** ISO-tijdstip. */
  readonly op: string;
}

export interface JeugdzaakGesloten extends Vastgelegd {
  readonly handeling: 'gesloten';
  readonly reden: Jeugdsluitreden;
  /** Bij `dubbel`: de zaak die doorloopt, en of dezelfde ouder die aanvroeg (R-040). Anders null. */
  readonly andereZaak: { readonly zaaknummer: string; readonly zelfdeOuder: boolean } | null;
  /** Null als er niets uitging: na een overlijden, of omdat de ouder niet bevoegd was. */
  readonly kanaal: Bekendmakingskanaal | null;
}

export type Jeugdsluithandeling = JeugdzaakGesloten | (Vastgelegd & { readonly handeling: 'heropend' });

export interface Jeugdzaakeindeopslag {
  doorsturing(aanvraag: string): Promise<VastgelegdeJeugddoorsturing | undefined>;
  /** Hoogstens één per aanvraag. Het dossier sluiten is een eigen rij (`voegSluitingToe`). */
  voegDoorsturingToe(aanvraag: string, doorsturing: VastgelegdeJeugddoorsturing): Promise<void>;
  /** Elke keer sluiten en heropenen, de oudste eerst; de laatste telt. */
  sluithandelingen(aanvraag: string): Promise<readonly Jeugdsluithandeling[]>;
  voegSluithandelingToe(aanvraag: string, handeling: Jeugdsluithandeling): Promise<void>;
  /** Het ID van de aanvraag met dit zaaknummer, of undefined. */
  aanvraagMetZaaknummer(zaaknummer: string): Promise<string | undefined>;
  /** De lock op een tweede aanvraag. Is ze bezet, dan meteen `MeldingBezet`: wachten zou een deadlock kunnen geven. */
  vergrendelOokAanvraag(aanvraag: string): Promise<void>;
  /** De weergavenaam, of null als de gemeente haar niet kent (ADR-0034). */
  naamVanMedewerker(id: string): Promise<string | null>;
}
