import { leesPad } from './adres';

// Terug naar dezelfde zaak na het inloggen (ADR-0018, aanvulling 2026-12-25; AUD-064). De werkplek geeft de BFF alleen de naam
// van het scherm en het nummer, nooit een adres; de BFF bouwt het adres zelf (`apps/bff/src/auth/doel-na-inloggen.ts`, waar
// een test beide tabellen vergelijkt).

/** De schermen over één zaak. Een lijst of een startscherm hoort er niet bij. */
export const ZAAKSCHERMEN = {
  melding: '/meldingen/:nummer',
  verslag: '/meldingen/:nummer/verslag',
  documenten: '/meldingen/:nummer/documenten',
  besluit: '/meldingen/:nummer/besluit',
  zaakeinde: '/meldingen/:nummer/einde',
  'besluit-nemen': '/besluiten/:nummer',
  jeugdaanvraag: '/jeugd/aanvragen/:nummer',
  jeugdbeoordeling: '/jeugd/aanvragen/:nummer/beoordeling',
  jeugdverwijzing: '/jeugd/aanvragen/:nummer/verwijzing',
  jeugddocumenten: '/jeugd/aanvragen/:nummer/documenten',
  jeugdbesluit: '/jeugd/aanvragen/:nummer/besluit',
  jeugdzaakeinde: '/jeugd/aanvragen/:nummer/einde',
  'jeugdbesluit-nemen': '/jeugd/besluiten/:nummer',
  bijstandsaanvraag: '/bijstand/aanvragen/:nummer',
  bijstandsbeoordeling: '/bijstand/aanvragen/:nummer/beoordeling',
  bijstandsberekening: '/bijstand/aanvragen/:nummer/berekening',
  bijstandsbesluit: '/bijstand/aanvragen/:nummer/besluit',
  bijstandsbetaling: '/bijstand/aanvragen/:nummer/betaling',
  bijstandsvervolg: '/bijstand/aanvragen/:nummer/vervolg',
  'bijstandsbesluit-na-toekenning': '/bijstand/aanvragen/:nummer/vervolgbesluit',
  bijstandsdossier: '/bijstand/aanvragen/:nummer/dossier',
  'bijstandsbesluit-nemen': '/bijstand/besluiten/:nummer',
} as const;

export interface Zaakdoel {
  readonly scherm: keyof typeof ZAAKSCHERMEN;
  readonly zaak: string;
}

/** Wat de BFF als nummer aanneemt; past het adres daar niet op, dan is er geen doel. */
const NUMMER = /^[A-Za-z0-9-]{1,100}$/;

/** Het scherm en het nummer bij dit pad, of undefined als het geen scherm over één zaak is. */
export function leesZaakdoel(pad: string): Zaakdoel | undefined {
  for (const [scherm, patroon] of Object.entries(ZAAKSCHERMEN)) {
    const zaak = leesPad(patroon, pad)?.nummer;
    if (zaak !== undefined && NUMMER.test(zaak)) return { scherm: scherm as Zaakdoel['scherm'], zaak };
  }
  return undefined;
}

/** Het adres om in te loggen bij een gemeente, met de zaak om daarna bij terug te komen. */
export function inloggenBij(gemeente: string, doel?: Zaakdoel): string {
  const zoek = doel === undefined ? '' : `?${new URLSearchParams({ scherm: doel.scherm, zaak: doel.zaak }).toString()}`;
  return `/auth/inloggen/${encodeURIComponent(gemeente)}${zoek}`;
}
