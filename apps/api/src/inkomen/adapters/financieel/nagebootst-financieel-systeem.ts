import { z } from 'zod';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import {
  type AanTeBiedenBetaling,
  type FinancieelSysteem,
  GeenAntwoordVanFinancieelSysteem,
  type Systeemantwoord,
} from '../../application/financieel-systeem.js';
import { SYSTEEMSTANDEN, WEIGERREDENEN } from '../../domain/betaling.js';

// De verbinding met het nagebootste financiële systeem (ADR-0049, optie 5A). Een fout noemt nooit het verzoek of het antwoord: daar staan een naam en een
// rekeningnummer in.

/** [A] Zo lang wacht het betaalproces op één antwoord, zoals de ketenverzender op de keten. */
export const FINANCIEEL_TIMEOUT_MS = 10_000;

const antwoordSchema = z.object({
  standen: z.array(z.object({ stand: z.enum(SYSTEEMSTANDEN), reden: z.enum(WEIGERREDENEN).nullable() })),
});

export class NagebootstFinancieelSysteem implements FinancieelSysteem {
  constructor(
    private readonly url: string,
    private readonly timeoutMs: number = FINANCIEEL_TIMEOUT_MS,
  ) {}

  vraagNa(gemeente: GemeenteId, kenmerk: string): Promise<readonly Systeemantwoord[]> {
    return this.#vraag(gemeente, kenmerk, { method: 'GET' });
  }

  biedAan(gemeente: GemeenteId, betaling: AanTeBiedenBetaling): Promise<readonly Systeemantwoord[]> {
    const { kenmerk, rekeningnummer, naam, bedrag } = betaling;
    return this.#vraag(gemeente, kenmerk, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rekeningnummer, naam, bedrag }),
    });
  }

  async #vraag(gemeente: GemeenteId, kenmerk: string, verzoek: RequestInit): Promise<readonly Systeemantwoord[]> {
    const url = `${this.url}/gemeenten/${encodeURIComponent(gemeente)}/opdrachten/${encodeURIComponent(kenmerk)}`;
    let status: number;
    let inhoud: unknown;
    try {
      const antwoord = await fetch(url, { ...verzoek, redirect: 'error', signal: AbortSignal.timeout(this.timeoutMs) });
      status = antwoord.status;
      inhoud = await antwoord.json();
    } catch {
      throw new GeenAntwoordVanFinancieelSysteem('geen verbinding, te laat of geen JSON');
    }
    if (status !== 200) throw new GeenAntwoordVanFinancieelSysteem(`status ${status}`);
    const gelezen = antwoordSchema.safeParse(inhoud);
    if (!gelezen.success) throw new GeenAntwoordVanFinancieelSysteem('een onbekende vorm');
    return gelezen.data.standen;
  }
}
