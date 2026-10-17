// Welke scenario's uit tests/specificaties/ Cucumber uitvoert, en welke bewust zijn uitgesteld
// (ADR-0016). Een uitgesteld scenario heeft altijd een reden. controleer-scenarios.ts bewaakt
// dat elk scenario in precies een van beide lijsten staat.

export const UITGEVOERD: readonly string[] = [
  'Een consulent ziet alleen de meldingen die aan haar zijn toegewezen',
  'Meldingen staan op volgorde van de onderzoekstermijn',
  'Een melding dicht bij het einde van de termijn krijgt een signaal',
  'Een consulent pakt een taak op',
  'Een consulent van een andere gemeente ziet niets',
];

const TEAMS_NIET_GEBOUWD = 'teams en de rol teamleider zijn nog niet gebouwd';
const VERTREK_UIT_TEAM_NIET_GEBOUWD =
  'teams en vertrek uit een team zijn nog niet gebouwd (besloten in besluiten-teamleider T3)';

export const UITGESTELD: Readonly<Record<string, string>> = {
  'Een teamleider ziet de meldingen van het eigen team, ook als ze nog niet zijn toegewezen': TEAMS_NIET_GEBOUWD,
  'Een teamleider ziet geen meldingen van een ander team': TEAMS_NIET_GEBOUWD,
  'Lid zijn van een ander team maakt een teamleider niet de teamleider van dat team': TEAMS_NIET_GEBOUWD,
  'De teamwerkvoorraad staat op volgorde van de onderzoekstermijn': TEAMS_NIET_GEBOUWD,
  'Ook in de teamwerkvoorraad krijgt een melding dicht bij het einde van de termijn een signaal': TEAMS_NIET_GEBOUWD,
  'Elke melding die een teamleider te zien krijgt, staat in de audittrail met doel en tijdstip': TEAMS_NIET_GEBOUWD,
  'Een teamleider zonder team heeft een lege teamwerkvoorraad en er wordt niets geraadpleegd': TEAMS_NIET_GEBOUWD,
  'Een teamleider ziet in de teamwerkvoorraad niets van een andere gemeente': TEAMS_NIET_GEBOUWD,
  'Een teamleider van een andere gemeente kan een melding niet bekijken': TEAMS_NIET_GEBOUWD,
  'Een teamleider kan een melding van het eigen team niet inzien': TEAMS_NIET_GEBOUWD,
  'Een teamleider kan een melding niet oppakken': TEAMS_NIET_GEBOUWD,
  'Een teamleider die ook consulent is, kan een melding van het team niet inzien zonder toewijzing': TEAMS_NIET_GEBOUWD,
  'Een teamleider die ook consulent is, ziet in haar eigen werkvoorraad alleen haar eigen toewijzingen':
    TEAMS_NIET_GEBOUWD,
  'Een consulent ziet ook met teams niet de meldingen van een teamgenoot': TEAMS_NIET_GEBOUWD,
  'Een consulent ziet geen melding van het eigen team die aan niemand is toegewezen': TEAMS_NIET_GEBOUWD,
  'Een consulent kan een melding van een teamgenoot niet inzien': TEAMS_NIET_GEBOUWD,
  'Een teamleider blijft een melding zien nadat de toegewezen consulent het team heeft verlaten':
    VERTREK_UIT_TEAM_NIET_GEBOUWD,
  'Een consulent die het team heeft verlaten, houdt de melding die aan hem is toegewezen':
    VERTREK_UIT_TEAM_NIET_GEBOUWD,
};
