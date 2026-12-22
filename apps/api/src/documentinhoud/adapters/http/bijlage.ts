import { StreamableFile } from '@nestjs/common';
import { z } from 'zod';
import type { Documentinhoud } from '../../application/inhoudsopslag.js';
import type { Mediatype } from '../../domain/inhoud.js';

// Een document over HTTP, voor elk domein hetzelfde (ADR-0030): naar binnen als base64 in JSON, naar buiten altijd als bijlage.

/** Alleen de vorm. De grens is ruimer dan die van het domein: te groot geeft daar 422 met een auditregel, hier 400 zonder. */
export const inhoudInBase64 = z
  .string()
  .max(7_000_000)
  .regex(/^[A-Za-z0-9+/]*={0,2}$/);

export const uitBase64 = (inhoud: string): Uint8Array => new Uint8Array(Buffer.from(inhoud, 'base64'));

const EXTENSIE: Record<Mediatype, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };

export interface DownloadAntwoord {
  setHeader(naam: string, waarde: string): unknown;
}

/** De inhoud altijd als bijlage: nooit getoond in de pagina, niet geraden als ander type, niet bewaard. */
export function alsBijlage(antwoord: DownloadAntwoord, gevonden: Documentinhoud): StreamableFile {
  antwoord.setHeader('X-Content-Type-Options', 'nosniff');
  antwoord.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
  antwoord.setHeader('Cache-Control', 'no-store');
  return new StreamableFile(gevonden.inhoud, {
    type: gevonden.mediatype,
    disposition: `attachment; filename="document-${gevonden.id}.${EXTENSIE[gevonden.mediatype]}"`,
    length: gevonden.inhoud.byteLength,
  });
}
