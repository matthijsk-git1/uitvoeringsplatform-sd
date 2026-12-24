/**
 * De aanbieder kan zijn toewijzing niet krijgen: waarom, bij de vaste reden van de API (R-031). Bij het aanbieden, het vaststellen en
 * het vastleggen van de verzending is er dan niets veranderd (AUD-024).
 */
export const TOEWIJZINGFOUTEN: Readonly<Record<string, string>> = {
  'cliënt zonder BSN': 'Van de inwoner is geen BSN bekend. Zonder BSN kan er geen toewijzing naar de aanbieder.',
  'cliënt niet in de BRP':
    'De inwoner is niet gevonden in de BRP. Zonder die gegevens kan er geen toewijzing naar de aanbieder.',
  'bericht niet geldig':
    'De gegevens van de inwoner in de BRP passen niet in het bericht aan de aanbieder, bijvoorbeeld door een straatnaam ' +
    'van meer dan 24 tekens. Neem contact op met beheer.',
  'gemeente niet ingesteld':
    'Voor deze gemeente is het besluit of het berichtenverkeer nog niet ingesteld. Neem contact op met beheer.',
};
