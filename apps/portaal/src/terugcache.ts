/**
 * Komt de pagina uit de back/forward-cache (bfcache) van de browser, bijvoorbeeld met de knop Terug na
 * uitloggen, dan staat alles wat de app in het geheugen had er nog. Dan herladen: de app vraagt de sessie
 * opnieuw op en toont zonder sessie het startscherm (dreigingsmodel I5, VS8). De eerste laag is
 * `Cache-Control: no-store` op de HTML (nginx-template); dit is voor een browser die de pagina toch bewaart.
 */
export function herlaadUitDeTerugcache(
  venster: Pick<Window, 'addEventListener'> & { location: Pick<Location, 'reload'> },
): void {
  venster.addEventListener('pageshow', (gebeurtenis) => {
    if (gebeurtenis.persisted) venster.location.reload();
  });
}
