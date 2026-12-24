/** De tekst van een tabelcel zoals een schermlezer die leest: zonder de herhaalde kolomkop van een smal overzicht. */
export function celtekst(cel: HTMLElement): string {
  const kopie = cel.cloneNode(true) as HTMLElement;
  for (const label of kopie.querySelectorAll('[aria-hidden="true"]')) label.remove();
  return kopie.textContent ?? '';
}
