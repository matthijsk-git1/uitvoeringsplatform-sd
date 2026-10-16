// Welke scenario's uit tests/specificaties/ Cucumber uitvoert, en welke bewust zijn uitgesteld
// (ADR-0016). Een uitgesteld scenario heeft altijd een reden. controleer-scenarios.ts bewaakt
// dat elk scenario in precies een van beide lijsten staat.

export const UITGEVOERD: readonly string[] = [
  'Een consulent ziet alleen de meldingen die aan haar zijn toegewezen',
  'Meldingen staan op volgorde van de onderzoekstermijn',
  'Een melding dicht bij het einde van de termijn krijgt een signaal',
  'Een consulent van een andere gemeente ziet niets',
];

export const UITGESTELD: Readonly<Record<string, string>> = {
  'Een consulent pakt een taak op':
    '[Q] statusmodel (begintoestand en overgangen naar "in behandeling") nog niet besloten in regels.md',
};
