import type { Migration, MigrationProvider } from 'kysely/migration';
import * as m0001 from './0001-melding-en-audit.js';
import * as m0002 from './0002-index-toewijzing.js';
import * as m0003 from './0003-status-melding.js';
import * as m0004 from './0004-team.js';
import * as m0005 from './0005-persoon-en-betrokkenheid.js';
import * as m0006 from './0006-actortype-in-audit.js';
import * as m0007 from './0007-ontvangsttijdstip.js';
import * as m0008 from './0008-verdelen.js';
import * as m0009 from './0009-taak-overdracht.js';
import * as m0010 from './0010-verslag.js';
import * as m0011 from './0011-instemming-portaal.js';
import * as m0012 from './0012-reactie.js';
import * as m0013 from './0013-correctie.js';
import * as m0014 from './0014-document.js';
import * as m0015 from './0015-contactmoment.js';
import * as m0016 from './0016-bericht.js';
import * as m0017 from './0017-kennisgevingverzending.js';
import * as m0018 from './0018-taak-zonder-eigenaar.js';
import * as m0019 from './0019-actortype-inlog.js';
import * as m0020 from './0020-medewerker.js';
import * as m0021 from './0021-voorkeur-opnieuw-instellen.js';
import * as m0022 from './0022-bsn-elfproef.js';
import * as m0023 from './0023-team-id-vorm.js';
import * as m0024 from './0024-kennisgeving-soort-en-datums.js';
import * as m0025 from './0025-bericht-bij-het-verslag.js';
import * as m0026 from './0026-geschiedenis-teams.js';
import * as m0027 from './0027-rol-teambeheer.js';
import * as m0028 from './0028-index-audit-object.js';
import * as m0029 from './0029-aanvraag-en-beschikking.js';
import * as m0030 from './0030-bericht-bij-de-aanvraag.js';
import * as m0031 from './0031-bericht-beschikking.js';
import * as m0032 from './0032-toewijzing-en-uitgaande-wachtrij.js';
import * as m0033 from './0033-nagebootste-keten.js';
import * as m0034 from './0034-taak-retourbericht.js';
import * as m0035 from './0035-reden-bij-taakafhandeling.js';
import * as m0036 from './0036-teambeheer-ziet-open-taken.js';
import * as m0037 from './0037-bewaarcategorie.js';
import * as m0038 from './0038-vernietigen.js';
import * as m0039 from './0039-vernietiger-verwijdert.js';
import * as m0040 from './0040-instemming-bij-het-aanvragen.js';
import * as m0041 from './0041-correctieafhandeling-zonder-null-gat.js';
import * as m0042 from './0042-taak-niet-verzonden.js';
import * as m0043 from './0043-namens-in-audit.js';
import * as m0044 from './0044-domein-bij-team.js';
import * as m0045 from './0045-jeugdaanvraag.js';
import * as m0046 from './0046-jeugd-toewijzen.js';
import * as m0047 from './0047-jeugd-andere-ouder.js';
import * as m0048 from './0048-jeugd-beoordeling.js';
import * as m0049 from './0049-jeugdbesluit.js';
import * as m0050 from './0050-jeugdkennisgeving.js';
import * as m0051 from './0051-gezag-in-onderzoek.js';
import * as m0052 from './0052-jeugdtoewijzing-aan-aanbieder.js';
import * as m0053 from './0053-jeugddossier-sluiten.js';
import * as m0054 from './0054-aanbieding-op-verslagversie.js';
import * as m0055 from './0055-ketenverzender-leest-tot-aangenomen.js';
import * as m0056 from './0056-app-leest-de-stand.js';
import * as m0057 from './0057-verslagconceptversie.js';
import * as m0058 from './0058-jeugdbesluit-per-post.js';
import * as m0059 from './0059-beschikking-per-post.js';
import * as m0060 from './0060-alsnog-instemmen.js';
import * as m0061 from './0061-aanvraag-intrekken.js';
import * as m0062 from './0062-jeugdaanvraag-intrekken.js';
import * as m0063 from './0063-inzending.js';
import * as m0064 from './0064-taak-per-aanleiding.js';
import * as m0065 from './0065-geschiedenis-inrichting.js';
import * as m0066 from './0066-aanbieding-op-inrichting.js';
import * as m0067 from './0067-instellingen-besluit-en-melden.js';
import * as m0068 from './0068-ondertekening-per-domein.js';
import * as m0069 from './0069-vernietiger-leest-einddatum.js';
import * as m0070 from './0070-ooit-ingelogd.js';
import * as m0071 from './0071-jeugdtoewijzing-zelf-afronden.js';
import * as m0072 from './0072-verzendpoging-zonder-uitkomst.js';
import * as m0073 from './0073-jeugdbesluit-terugsturen.js';
import * as m0074 from './0074-app-leest-uitkomst-kennisgeving.js';
import * as m0075 from './0075-ander-team.js';
import * as m0076 from './0076-afwezigheid-vastleggen.js';
import * as m0077 from './0077-geschiedenis-van-een-team.js';
import * as m0078 from './0078-inrichting-bekijken.js';
import * as m0079 from './0079-rol-hoort-bij-een-domein.js';
import * as m0080 from './0080-zaaknummer.js';
import * as m0081 from './0081-eerste-toewijzing-zonder-reden.js';
import * as m0082 from './0082-geen-dubbele-persoon.js';
import * as m0083 from './0083-laatste-dag-product.js';
import * as m0084 from './0084-versie-en-rol-bij-besluit.js';
import * as m0085 from './0085-gebruikte-verdeelregel-ligt-vast.js';
import * as m0086 from './0086-audit-per-domein.js';
import * as m0087 from './0087-inkomen-rollen-in-een-team.js';
import * as m0088 from './0088-parameter.js';
import * as m0089 from './0089-inkomensaanvraag.js';
import * as m0090 from './0090-inkomensdocument.js';
import * as m0091 from './0091-inkomensbericht.js';
import * as m0092 from './0092-inkomen-behandelen.js';
import * as m0093 from './0093-inkomen-beoordelen.js';
import * as m0094 from './0094-inkomen-berekenen.js';
import * as m0095 from './0095-inkomen-aanvullen.js';
import * as m0096 from './0096-inkomensbesluit-voorbereiden.js';
import * as m0097 from './0097-inkomensbesluit-vaststellen.js';
import * as m0098 from './0098-inkomen-draagkracht.js';
import * as m0099 from './0099-inkomensbesluit-bekendmaken.js';
import * as m0100 from './0100-betaalopdracht.js';
import * as m0101 from './0101-inkomensbesluit-niet-behandelen.js';
import * as m0102 from './0102-betaalpoging.js';
import * as m0103 from './0103-betaler.js';
import * as m0104 from './0104-vervangende-betaalopdracht.js';
import * as m0105 from './0105-betaalstop.js';
import * as m0106 from './0106-gevonden-betaling.js';
import * as m0107 from './0107-inkomen-na-het-besluit.js';
import * as m0108 from './0108-tweede-besluit-inkomen.js';
import * as m0109 from './0109-inkomensdossier-sluiten.js';
import * as m0110 from './0110-bewaartermijn-inkomen.js';
import * as m0111 from './0111-inkomensbedragen-bekijken.js';
import * as m0112 from './0112-betaling-buiten-het-systeem.js';
import * as m0113 from './0113-vernietigingslijst-inkomen.js';
import * as m0114 from './0114-dossier-inkomen-vernietigen.js';
import * as m0115 from './0115-verzenddag-verbeteren.js';
import * as m0116 from './0116-stuk-na-het-besluit.js';
import * as m0117 from './0117-ondertekening-met-ingangsdag.js';
import * as m0118 from './0118-aanbieding-op-aanbod.js';
import * as m0119 from './0119-aanbod-met-ingangsdag.js';
import * as m0120 from './0120-verdeelregel-met-ingangsdag.js';
import * as m0121 from './0121-signaalgrens.js';
import * as m0122 from './0122-controle.js';
import * as m0123 from './0123-voorstel.js';
import * as m0124 from './0124-beleid-voorstellen.js';
import * as m0125 from './0125-wijk-bij-adres.js';
import * as m0126 from './0126-wijk-bij-team.js';
import * as m0127 from './0127-naam-van-de-beheerder.js';
import * as m0128 from './0128-gebruik-tellen.js';
import * as m0129 from './0129-aanvraag-afwijzen.js';
import * as m0130 from './0130-reactie-en-uitstel.js';
import * as m0131 from './0131-jeugdaanvraag-afwijzen.js';
import * as m0132 from './0132-jeugd-reactie-en-uitstel.js';
import * as m0133 from './0133-aanvulling-en-niet-behandelen.js';
import * as m0134 from './0134-jeugd-aanvulling-en-niet-behandelen.js';
import * as m0135 from './0135-doorsturen-en-sluiten.js';
import * as m0136 from './0136-jeugd-doorsturen-en-sluiten.js';
import * as m0137 from './0137-bijstand-op-papier.js';
import * as m0138 from './0138-jeugd-verzoek-van-een-aanbieder.js';

// Statisch geïmporteerd, zodat de migraties ook na tsc werken (geen bestanden lezen van schijf).
const alle: Record<string, Migration> = {
  '0001-melding-en-audit': m0001,
  '0002-index-toewijzing': m0002,
  '0003-status-melding': m0003,
  '0004-team': m0004,
  '0005-persoon-en-betrokkenheid': m0005,
  '0006-actortype-in-audit': m0006,
  '0007-ontvangsttijdstip': m0007,
  '0008-verdelen': m0008,
  '0009-taak-overdracht': m0009,
  '0010-verslag': m0010,
  '0011-instemming-portaal': m0011,
  '0012-reactie': m0012,
  '0013-correctie': m0013,
  '0014-document': m0014,
  '0015-contactmoment': m0015,
  '0016-bericht': m0016,
  '0017-kennisgevingverzending': m0017,
  '0018-taak-zonder-eigenaar': m0018,
  '0019-actortype-inlog': m0019,
  '0020-medewerker': m0020,
  '0021-voorkeur-opnieuw-instellen': m0021,
  '0022-bsn-elfproef': m0022,
  '0023-team-id-vorm': m0023,
  '0024-kennisgeving-soort-en-datums': m0024,
  '0025-bericht-bij-het-verslag': m0025,
  '0026-geschiedenis-teams': m0026,
  '0027-rol-teambeheer': m0027,
  '0028-index-audit-object': m0028,
  '0029-aanvraag-en-beschikking': m0029,
  '0030-bericht-bij-de-aanvraag': m0030,
  '0031-bericht-beschikking': m0031,
  '0032-toewijzing-en-uitgaande-wachtrij': m0032,
  '0033-nagebootste-keten': m0033,
  '0034-taak-retourbericht': m0034,
  '0035-reden-bij-taakafhandeling': m0035,
  '0036-teambeheer-ziet-open-taken': m0036,
  '0037-bewaarcategorie': m0037,
  '0038-vernietigen': m0038,
  '0039-vernietiger-verwijdert': m0039,
  '0040-instemming-bij-het-aanvragen': m0040,
  '0041-correctieafhandeling-zonder-null-gat': m0041,
  '0042-taak-niet-verzonden': m0042,
  '0043-namens-in-audit': m0043,
  '0044-domein-bij-team': m0044,
  '0045-jeugdaanvraag': m0045,
  '0046-jeugd-toewijzen': m0046,
  '0047-jeugd-andere-ouder': m0047,
  '0048-jeugd-beoordeling': m0048,
  '0049-jeugdbesluit': m0049,
  '0050-jeugdkennisgeving': m0050,
  '0051-gezag-in-onderzoek': m0051,
  '0052-jeugdtoewijzing-aan-aanbieder': m0052,
  '0053-jeugddossier-sluiten': m0053,
  '0054-aanbieding-op-verslagversie': m0054,
  '0055-ketenverzender-leest-tot-aangenomen': m0055,
  '0056-app-leest-de-stand': m0056,
  '0057-verslagconceptversie': m0057,
  '0058-jeugdbesluit-per-post': m0058,
  '0059-beschikking-per-post': m0059,
  '0060-alsnog-instemmen': m0060,
  '0061-aanvraag-intrekken': m0061,
  '0062-jeugdaanvraag-intrekken': m0062,
  '0063-inzending': m0063,
  '0064-taak-per-aanleiding': m0064,
  '0065-geschiedenis-inrichting': m0065,
  '0066-aanbieding-op-inrichting': m0066,
  '0067-instellingen-besluit-en-melden': m0067,
  '0068-ondertekening-per-domein': m0068,
  '0069-vernietiger-leest-einddatum': m0069,
  '0070-ooit-ingelogd': m0070,
  '0071-jeugdtoewijzing-zelf-afronden': m0071,
  '0072-verzendpoging-zonder-uitkomst': m0072,
  '0073-jeugdbesluit-terugsturen': m0073,
  '0074-app-leest-uitkomst-kennisgeving': m0074,
  '0075-ander-team': m0075,
  '0076-afwezigheid-vastleggen': m0076,
  '0077-geschiedenis-van-een-team': m0077,
  '0078-inrichting-bekijken': m0078,
  '0079-rol-hoort-bij-een-domein': m0079,
  '0080-zaaknummer': m0080,
  '0081-eerste-toewijzing-zonder-reden': m0081,
  '0082-geen-dubbele-persoon': m0082,
  '0083-laatste-dag-product': m0083,
  '0084-versie-en-rol-bij-besluit': m0084,
  '0085-gebruikte-verdeelregel-ligt-vast': m0085,
  '0086-audit-per-domein': m0086,
  '0087-inkomen-rollen-in-een-team': m0087,
  '0088-parameter': m0088,
  '0089-inkomensaanvraag': m0089,
  '0090-inkomensdocument': m0090,
  '0091-inkomensbericht': m0091,
  '0092-inkomen-behandelen': m0092,
  '0093-inkomen-beoordelen': m0093,
  '0094-inkomen-berekenen': m0094,
  '0095-inkomen-aanvullen': m0095,
  '0096-inkomensbesluit-voorbereiden': m0096,
  '0097-inkomensbesluit-vaststellen': m0097,
  '0098-inkomen-draagkracht': m0098,
  '0099-inkomensbesluit-bekendmaken': m0099,
  '0100-betaalopdracht': m0100,
  '0101-inkomensbesluit-niet-behandelen': m0101,
  '0102-betaalpoging': m0102,
  '0103-betaler': m0103,
  '0104-vervangende-betaalopdracht': m0104,
  '0105-betaalstop': m0105,
  '0106-gevonden-betaling': m0106,
  '0107-inkomen-na-het-besluit': m0107,
  '0108-tweede-besluit-inkomen': m0108,
  '0109-inkomensdossier-sluiten': m0109,
  '0110-bewaartermijn-inkomen': m0110,
  '0111-inkomensbedragen-bekijken': m0111,
  '0112-betaling-buiten-het-systeem': m0112,
  '0113-vernietigingslijst-inkomen': m0113,
  '0114-dossier-inkomen-vernietigen': m0114,
  '0115-verzenddag-verbeteren': m0115,
  '0116-stuk-na-het-besluit': m0116,
  '0117-ondertekening-met-ingangsdag': m0117,
  '0118-aanbieding-op-aanbod': m0118,
  '0119-aanbod-met-ingangsdag': m0119,
  '0120-verdeelregel-met-ingangsdag': m0120,
  '0121-signaalgrens': m0121,
  '0122-controle': m0122,
  '0123-voorstel': m0123,
  '0124-beleid-voorstellen': m0124,
  '0125-wijk-bij-adres': m0125,
  '0126-wijk-bij-team': m0126,
  '0127-naam-van-de-beheerder': m0127,
  '0128-gebruik-tellen': m0128,
  '0129-aanvraag-afwijzen': m0129,
  '0130-reactie-en-uitstel': m0130,
  '0131-jeugdaanvraag-afwijzen': m0131,
  '0132-jeugd-reactie-en-uitstel': m0132,
  '0133-aanvulling-en-niet-behandelen': m0133,
  '0134-jeugd-aanvulling-en-niet-behandelen': m0134,
  '0135-doorsturen-en-sluiten': m0135,
  '0136-jeugd-doorsturen-en-sluiten': m0136,
  '0137-bijstand-op-papier': m0137,
  '0138-jeugd-verzoek-van-een-aanbieder': m0138,
};

export const migraties: MigrationProvider = {
  getMigrations: async () => alle,
};

/** De naam van de laatste migratie die deze code kent: zo hoort het schema van een gemeente minstens te zijn (ADR-0014). */
export function laatsteMigratie(): string {
  return Object.keys(alle).sort().at(-1) ?? '';
}
