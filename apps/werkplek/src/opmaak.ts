import type { Werkvoorraadregel } from './bff/werkvoorraad';

// Kalenderdatums (JJJJ-MM-DD) zonder tijdzone tonen: in UTC opmaken, anders verschuift een
// datum in een andere tijdzone een dag.
const datumOpmaak = new Intl.DateTimeFormat('nl-NL', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export function datum(kalenderdatum: string): string {
  return datumOpmaak.format(new Date(`${kalenderdatum}T00:00:00Z`));
}

/** De termijnstatus in woorden (R-002), met de resterende dagen erbij. */
export function termijn(melding: Werkvoorraadregel): string {
  const { termijnstatus, resterendeDagen } = melding;
  if (termijnstatus === null || resterendeDagen === null) return 'onbekend';
  if (termijnstatus === 'vandaag') return 'vandaag';
  if (termijnstatus === 'verstreken')
    return `verstreken, ${-resterendeDagen} ${-resterendeDagen === 1 ? 'dag' : 'dagen'} geleden`;
  return `${termijnstatus}, nog ${resterendeDagen} ${resterendeDagen === 1 ? 'dag' : 'dagen'}`;
}
