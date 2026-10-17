// Cookies lezen en zetten zonder extra pakket (ADR-0018). Alleen wat de BFF nodig heeft.

export interface CookieOpties {
  readonly sameSite: 'Strict' | 'Lax';
  readonly pad: string;
  readonly secure: boolean;
}

export function leesCookies(header: string | undefined): Map<string, string> {
  const cookies = new Map<string, string>();
  for (const deel of (header ?? '').split(';')) {
    const is = deel.indexOf('=');
    if (is <= 0) continue;
    cookies.set(deel.slice(0, is).trim(), deel.slice(is + 1).trim());
  }
  return cookies;
}

// Alleen tekens die zonder codering in een cookiewaarde mogen (RFC 6265, cookie-octet), en
// zeker geen ; of spatie.
const veilig = /^[\w!#$%&'()*+\-./:<=>?@[\]^`{|}~]*$/;

export function maakCookie(
  naam: string,
  waarde: string,
  opties: CookieOpties & { readonly maxAgeSeconden: number },
): string {
  if (!veilig.test(naam) || !veilig.test(waarde)) throw new Error('Ongeldige cookie');
  const delen = [
    `${naam}=${waarde}`,
    `Path=${opties.pad}`,
    `Max-Age=${opties.maxAgeSeconden}`,
    'HttpOnly',
    `SameSite=${opties.sameSite}`,
  ];
  if (opties.secure) delen.push('Secure');
  return delen.join('; ');
}

export function verwijderCookie(naam: string, opties: CookieOpties): string {
  return maakCookie(naam, '', { ...opties, maxAgeSeconden: 0 });
}
