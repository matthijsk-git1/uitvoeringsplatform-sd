import { z } from 'zod';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import {
  type AanTeBiedenBetaling,
  type FinancieelSysteem,
  GeenAntwoordVanFinancieelSysteem,
  type OntvangenBetaling,
  type Systeemantwoord,
} from '../../application/financieel-systeem.js';
import { SYSTEEMSTANDEN, WEIGERREDENEN } from '../../domain/betaling.js';
import { centen } from '../../domain/centen.js';
import { leesRekeningnummer } from '../../domain/rekeningnummer.js';

// De verbinding met het nagebootste financiële systeem (ADR-0049, optie 5A). Een fout noemt nooit het verzoek of het antwoord: daar staan een naam en een
// rekeningnummer in.

/** [A] Zo lang wacht het betaalproces op één antwoord, zoals de ketenverzender op de keten. */
export const FINANCIEEL_TIMEOUT_MS = 10_000;

const standenSchema = z.array(z.object({ stand: z.enum(SYSTEEMSTANDEN), reden: z.enum(WEIGERREDENEN).nullable() }));
const antwoordSchema = z.object({ standen: standenSchema });
const lijstSchema = z.object({
  opdrachten: z.array(
    z.object({
      kenmerk: z.string().min(1),
      naam: z.string().min(1),
      rekeningnummer: z.string().transform((waarde, ctx) => {
        const nummer = leesRekeningnummer(waarde);
        if (nummer !== null) return nummer;
        ctx.addIssue({ code: 'custom' });
        return z.NEVER;
      }),
      bedrag: z.int().min(1).transform(centen),
      ontvangenOp: z.iso.datetime({ offset: true }),
      standen: standenSchema.min(1),
    }),
  ),
});

export class NagebootstFinancieelSysteem implements FinancieelSysteem {
  constructor(
    private readonly url: string,
    private readonly timeoutMs: number = FINANCIEEL_TIMEOUT_MS,
  ) {}

  async vraagNa(gemeente: GemeenteId, kenmerk: string): Promise<readonly Systeemantwoord[]> {
    return (await this.#vraag(gemeente, `/${encodeURIComponent(kenmerk)}`, { method: 'GET' }, antwoordSchema)).standen;
  }

  async ontvangenSinds(gemeente: GemeenteId, sinds: string | null): Promise<readonly OntvangenBetaling[]> {
    const vanaf = sinds === null ? '' : `?sinds=${encodeURIComponent(sinds)}`;
    return (await this.#vraag(gemeente, vanaf, { method: 'GET' }, lijstSchema)).opdrachten;
  }

  async biedAan(gemeente: GemeenteId, betaling: AanTeBiedenBetaling): Promise<readonly Systeemantwoord[]> {
    const { kenmerk, rekeningnummer, naam, bedrag } = betaling;
    const verzoek = {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rekeningnummer, naam, bedrag }),
    };
    return (await this.#vraag(gemeente, `/${encodeURIComponent(kenmerk)}`, verzoek, antwoordSchema)).standen;
  }

  async #vraag<T>(gemeente: GemeenteId, pad: string, verzoek: RequestInit, schema: z.ZodType<T>): Promise<T> {
    const url = `${this.url}/gemeenten/${encodeURIComponent(gemeente)}/opdrachten${pad}`;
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
    const gelezen = schema.safeParse(inhoud);
    if (!gelezen.success) throw new GeenAntwoordVanFinancieelSysteem('een onbekende vorm');
    return gelezen.data;
  }
}
