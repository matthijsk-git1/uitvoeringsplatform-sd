import { describe, expect, it } from 'vitest';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { type AuditRegel, auditrij } from './audittrail.js';

const gemeente: GemeenteId = parseGemeente('vlietdorp', ['vlietdorp']);
const regel: AuditRegel = {
  actor: 'P-21',
  actortype: 'persoon',
  handeling: 'raadplegen',
  objecttype: 'melding',
  objectId: 'M-1',
  doel: 'eigen zaak volgen',
};

describe('de rij voor de audittabel (ADR-0012, ADR-0043)', () => {
  it('zonder namens staat de kolom niet in de rij: de database zet null', () => {
    expect(auditrij(gemeente, regel)).toEqual({
      gemeente: 'vlietdorp',
      actor: 'P-21',
      actortype: 'persoon',
      handeling: 'raadplegen',
      objecttype: 'melding',
      object_id: 'M-1',
      doel: 'eigen zaak volgen',
    });
  });

  it('met namens staat het interne ID van het kind erin', () => {
    expect(auditrij(gemeente, { ...regel, namens: 'P-22' })).toMatchObject({ actor: 'P-21', namens: 'P-22' });
  });
});
