/** Wat een schermlezer bij dit element voorleest als beschrijving: de tekst van elk ID in `aria-describedby`. */
export const beschrijvingVan = (element: HTMLElement): string =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ');
