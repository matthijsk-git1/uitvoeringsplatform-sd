import { z } from 'zod';
import { volgStoring } from '../storing';
import { CSRF, json } from './basis';

// De sessie: wie is ingelogd (daarop kiest App.tsx het scherm) en uitloggen.

export const ikSchema = z.object({ gemeente: z.string(), rollen: z.array(z.string()) });

export type Ik = z.infer<typeof ikSchema>;

/** Wie is ingelogd; undefined als er geen sessie is. */
export async function haalIk(): Promise<Ik | undefined> {
  const antwoord = await fetch('/auth/ik');
  volgStoring('GET', '/auth/ik', antwoord);
  if (antwoord.status === 401) return undefined;
  return json(antwoord, ikSchema);
}

export async function logUit(): Promise<string> {
  const antwoord = await fetch('/auth/uitloggen', { method: 'POST', headers: CSRF });
  return (await json(antwoord, z.object({ uitlogUrl: z.string() }))).uitlogUrl;
}
