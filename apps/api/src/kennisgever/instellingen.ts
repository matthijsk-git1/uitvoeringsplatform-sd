import { z } from 'zod';
import type { SmtpConfiguratie } from '../kennisgeving/adapters/smtp/smtp-mailer.js';

// Instellingen van de kennisgever (ADR-0031), naast de databaseverbindingen met de eigen rol
// (leesKennisgeverConfiguratie). Geen geheimen: Mailpit vraagt geen wachtwoord.

export interface KennisgeverInstellingen {
  readonly smtp: SmtpConfiguratie;
  /** Het portaal (PORTAAL_URL, zonder / aan het eind); de link in de mail gaat naar een bericht daarin. */
  readonly portaalUrl: string;
  readonly intervalSeconden: number;
}

type Omgeving = Readonly<Record<string, string | undefined>>;

const schema = z.object({
  SMTP_HOST: z.string().trim().min(1),
  SMTP_PORT: z.coerce.number().int().min(1).max(65_535),
  SMTP_TLS: z.enum(['ja', 'nee']).default('ja'),
  // [P] Een adres in het gereserveerde domein .example; een echte gemeente zet hier het eigen adres.
  MAIL_AFZENDER: z.email().default('geen-antwoord@uitvoeringsplatform.example'),
  PORTAAL_URL: z.url({ protocol: /^https?$/ }),
  KENNISGEVER_INTERVAL_SECONDEN: z.coerce.number().int().min(1).max(3600).default(60),
});

export function leesKennisgeverInstellingen(omgeving: Omgeving): KennisgeverInstellingen {
  const uitkomst = schema.safeParse(omgeving);
  if (!uitkomst.success) {
    // Alleen de namen van variabelen, nooit de waarden.
    const variabelen = [...new Set(uitkomst.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Ongeldige of ontbrekende configuratie: ${variabelen.join(', ')}`);
  }
  const w = uitkomst.data;
  return {
    smtp: { host: w.SMTP_HOST, poort: w.SMTP_PORT, tls: w.SMTP_TLS === 'ja', afzender: w.MAIL_AFZENDER },
    portaalUrl: w.PORTAAL_URL.replace(/\/+$/, ''),
    intervalSeconden: w.KENNISGEVER_INTERVAL_SECONDEN,
  };
}

/** Zoals de BFF de gemeente noemt: vlietdorp wordt Vlietdorp. */
export function weergavenaam(gemeente: string): string {
  return gemeente.charAt(0).toUpperCase() + gemeente.slice(1).replace(/_/g, ' ');
}
