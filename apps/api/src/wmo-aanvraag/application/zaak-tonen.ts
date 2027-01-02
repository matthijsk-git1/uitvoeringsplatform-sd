import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type CliëntVanDeZaak, cliëntOmTeTonen } from '../../wmo-melding/application/client-van-de-zaak.js';
import type { MeldingGegevens } from '../../wmo-melding/application/poorten.js';
import { type Zaakkop, zaakkopVan } from '../../wmo-melding/application/zaakkop.js';
import type { OpgeslagenAanvraag } from './aanvraagopslag.js';
import type { Beschikkingopslag } from './beschikkingopslag.js';

// De cliënt en de kop van de zaak, zoals elk scherm van deze context ze toont.

export async function cliëntVanDeZaak(opslag: Beschikkingopslag, melding: string): Promise<CliëntVanDeZaak> {
  const persoon = await opslag.cliëntVan(melding);
  return cliëntOmTeTonen(persoon === undefined ? null : await opslag.wieIs(persoon));
}

/** De status en de termijn van de zaak op de peildatum (R-004 en R-002 van wmo-melding). */
export const zaakkopBij = async (
  opslag: Beschikkingopslag,
  melding: MeldingGegevens & { readonly eersteVerstrekking: string | null },
  aanvraag: OpgeslagenAanvraag | undefined,
  peildatum: Kalenderdatum,
): Promise<Zaakkop> =>
  zaakkopVan(
    melding,
    {
      eersteVerstrekking: melding.eersteVerstrekking,
      aanvraagdatum: aanvraag?.aanvraagdatum ?? null,
      uitstel: aanvraag === undefined ? [] : await opslag.uitstel(aanvraag.id),
      aanvulling: aanvraag && (await opslag.aanvulling(aanvraag.id)),
      signaalgrenzen: await opslag.signaalgrenzen(),
    },
    peildatum,
  );
