import { describe, expect, it } from 'vitest';
import { Log } from './log.js';
import { NestLog } from './nest-log.js';

describe('wat NestJS zelf logt (AUD-009)', () => {
  it('in dezelfde JSON als de rest, met "-" als gemeente en de melding van een fout bij het opstarten', () => {
    const regels: Record<string, unknown>[] = [];
    const schrijf = (regel: string) => void regels.push(JSON.parse(regel) as Record<string, unknown>);
    const nest = new NestLog(new Log({ info: schrijf, waarschuwing: schrijf, fout: schrijf }));

    nest.log('Nest application successfully started');
    nest.warn('let op');
    nest.error(new Error('Ongeldige of ontbrekende configuratie: DB_HOST'));
    nest.fatal('gestopt');

    expect(regels).toMatchObject([
      { niveau: 'info', gemeente: '-', tekst: 'Nest application successfully started' },
      { niveau: 'waarschuwing', gemeente: '-', tekst: 'let op' },
      { niveau: 'fout', gemeente: '-', tekst: 'Ongeldige of ontbrekende configuratie: DB_HOST', soort: 'Error' },
      { niveau: 'fout', gemeente: '-', tekst: 'gestopt' },
    ]);
  });
});
