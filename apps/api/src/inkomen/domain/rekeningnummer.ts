// R-060 Het rekeningnummer waarop de inwoner de bijstand wil ontvangen (docs/context/inkomen/regels.md).
// - B-103 art. 2 onder 15 en bijlage punt 1a [F]: een overmaking in euro gaat naar een IBAN.
// - B-103 art. 9 [F]: wie betaalt, mag niet voorschrijven in welke lidstaat de rekening loopt. Een IBAN van een ander land is dus goed.
// - B-104 [F]: landcode, twee controlecijfers volgens MOD 97-10, en een nationaal deel. Een Nederlands nummer is NL, twee cijfers, vier letters
//   en tien cijfers.
// - Van een ander land toetst het systeem alleen de algemene vorm en de controlecijfers [P]. Of de rekening bestaat en van wie ze is, weet het niet.

declare const merk: unique symbol;

/** Een IBAN zonder spaties, in hoofdletters, met kloppende controlecijfers. */
export type Rekeningnummer = string & { readonly [merk]: 'Rekeningnummer' };

const ALGEMEEN = /^[A-Z]{2}[0-9]{2}[A-Z0-9]{1,30}$/;
const NEDERLANDS = /^NL[0-9]{2}[A-Z]{4}[0-9]{10}$/;

/** Het nummer zoals iemand het intypt, of null als het niet kan kloppen. Spaties en kleine letters zijn goed. */
export function leesRekeningnummer(invoer: string): Rekeningnummer | null {
  const nummer = invoer.replace(/\s/g, '').toUpperCase();
  const vorm = nummer.startsWith('NL') ? NEDERLANDS : ALGEMEEN;
  return vorm.test(nummer) && restNa97(nummer) === 1 ? (nummer as Rekeningnummer) : null;
}

/** De eerste vier tekens achteraan, een letter als getal (A is 10), en dan de rest na delen door 97. */
function restNa97(nummer: string): number {
  return [...(nummer.slice(4) + nummer.slice(0, 4))].reduce((rest, teken) => {
    const waarde = Number.parseInt(teken, 36);
    return (rest * (waarde > 9 ? 100 : 10) + waarde) % 97;
  }, 0);
}
