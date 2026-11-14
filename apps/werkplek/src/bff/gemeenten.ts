import { z } from 'zod';
import { json } from './basis';

// Het startscherm: de gemeenten om bij in te loggen (ADR-0018).

export const gemeentenSchema = z.array(z.object({ id: z.string(), naam: z.string() }));

export type Gemeente = z.infer<typeof gemeentenSchema>[number];

export async function haalGemeenten(): Promise<Gemeente[]> {
  return json(await fetch('/auth/gemeenten'), gemeentenSchema);
}
