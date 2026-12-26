import { type Kalenderdatum, plusMaanden } from '../../kalender/domain/kalenderdatum.js';

// R-064 Op tijd aangevraagd (docs/context/inkomen/regels.md).
// - B-084 r.o. 4.1 en B-085 [F]: in beginsel geen bijstand voor kosten van vóór de aanvraag. B-073 art. 44 lid 5 [F]: toekennen tot drie maanden vóór
//   de melding kan, als individuele omstandigheden daartoe noodzaken.
// - Tot en met een aantal maanden na de dag waarop de kosten ontstonden telt een aanvraag als op tijd. Dat is beleid van de gemeente in het voordeel van
//   de inwoner, geen uitleg van de wet [P] (J1, J4). Later aanvragen beoordeelt een mens.
// - Van de melding en de aanvraag telt de vroegste dag (R-060).

export interface OpTijd {
  readonly uitkomst: 'op tijd' | 'te laat' | 'geen termijn ingesteld';
  /** De laatste dag waarop aanvragen of melden op tijd was; null zonder termijn. */
  readonly uiterlijk: Kalenderdatum | null;
}

export function isOpTijd(gegevens: {
  readonly kostenOntstaanOp: Kalenderdatum;
  readonly aangevraagdOp: Kalenderdatum;
  readonly gemeldOp: Kalenderdatum | null;
  readonly termijnInMaanden: number | null;
}): OpTijd {
  const { kostenOntstaanOp, aangevraagdOp, gemeldOp, termijnInMaanden } = gegevens;
  if (termijnInMaanden === null) return { uitkomst: 'geen termijn ingesteld', uiterlijk: null };
  const uiterlijk = plusMaanden(kostenOntstaanOp, termijnInMaanden);
  const eerste = gemeldOp !== null && gemeldOp < aangevraagdOp ? gemeldOp : aangevraagdOp;
  return { uitkomst: eerste <= uiterlijk ? 'op tijd' : 'te laat', uiterlijk };
}
