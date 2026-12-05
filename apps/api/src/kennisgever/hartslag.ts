import { readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';

// De hartslag van de kennisgever (plan-vervolg-in-sporen.md, spoor 2 stap 2; ADR-0031, aanvulling 2026-12-05). De
// kennisgever heeft geen poort en niemand verbindt met hem (netwerkbeleid). Daarom geen HTTP-probe, maar een bestand:
// na de start, na elk bericht en na elke ronde per gemeente schrijft hij het tijdstip, ook als het mislukte. De probe in het
// cluster (`probe.ts`, een exec-probe) kijkt of dat tijdstip recent is. Zo ziet Kubernetes een kennisgever die
// hangt, niet een database of mailserver die weg is: daar helpt opnieuw starten niet, en de volgende ronde probeert
// het toch opnieuw. Het bestand bevat alleen een getal.

type Omgeving = Readonly<Record<string, string | undefined>>;

const schema = z.object({
  // Zonder pad geen hartslag: lokaal (`pnpm lokaal`, de omgevingstest) is er geen probe.
  KENNISGEVER_HARTSLAG: z.string().trim().min(1).optional(),
  KENNISGEVER_INTERVAL_SECONDEN: z.coerce.number().int().min(1).max(3600).default(60),
});

export interface HartslagInstellingen {
  readonly pad: string | undefined;
  readonly intervalSeconden: number;
}

export function leesHartslagInstellingen(omgeving: Omgeving): HartslagInstellingen {
  const uitkomst = schema.safeParse(omgeving);
  if (!uitkomst.success) {
    const variabelen = [...new Set(uitkomst.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Ongeldige of ontbrekende configuratie: ${variabelen.join(', ')}`);
  }
  return { pad: uitkomst.data.KENNISGEVER_HARTSLAG, intervalSeconden: uitkomst.data.KENNISGEVER_INTERVAL_SECONDEN };
}

/**
 * Hoe oud de hartslag hoogstens mag zijn: drie keer het interval plus twee minuten. Een ronde die op een trage
 * database of mailserver wacht, telt zo nog als levend; een kennisgever die blijft hangen niet. [A] Geen meting;
 * de ruimte is een schatting.
 */
export function maximaleLeeftijdMs(intervalSeconden: number): number {
  return (3 * intervalSeconden + 120) * 1000;
}

/** Is de hartslag recent genoeg? Zonder hartslag of met een tijdstip dat geen getal is: nee. */
export function isLevend(inhoud: string | undefined, nuMs: number, intervalSeconden: number): boolean {
  if (inhoud === undefined || !/^\d+$/.test(inhoud.trim())) return false;
  const leeftijd = nuMs - Number(inhoud.trim());
  return leeftijd <= maximaleLeeftijdMs(intervalSeconden);
}

export async function schrijfHartslag(pad: string, nuMs: number): Promise<void> {
  await writeFile(pad, String(nuMs));
}

export async function leesHartslag(pad: string): Promise<string | undefined> {
  try {
    return await readFile(pad, 'utf8');
  } catch {
    return undefined;
  }
}
