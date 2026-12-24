# LES-0031: Een mislukte controle wiste wat al vaststond

- Context: `Beschikbaarheid.schemaPast` in de API (ADR-0014, aanvulling 2026-12-23; AUD-048)
- Categorie: aanname-zonder-bron
- Herhaling van: nee.
- Status: voorstel

## Wat ging er mis

Een gemeente met een te oud schema kreeg 503, zoals bedoeld. Mislukte de volgende controle, door een time-out, een lock of een geweigerde
verbinding, dan liet de API haar verzoeken weer door op een schema waarvan al vaststond dat het niet paste.

## Hoe ontdekt

Bij de onafhankelijke tegenproef van Codex op #556. Herhaald op main (9dbd8d5e), ook tegen postgres met een exclusieve lock op de tabel met
migraties. Zo'n lock hoort bij een migratie, dus juist bij een uitrol.

## Oorzaak

"De database antwoordt niet" gold als "dan mag het verzoek door", ook als er al iets bekend was. De tests keken naar een achterstand en naar
een storing, elk vanaf een schone start, en niet naar de storing ná de achterstand.

## Oplossing

De API onthoudt per gemeente de laatste stand die ze echt gelezen heeft. Een controle die niets leest, verandert die niet. Alleen een passend
schema heft een achterstand op.

## Les

Een controle heeft drie uitkomsten: goed, fout en niet te zeggen. "Niet te zeggen" is geen nieuws en vervangt een eerdere uitkomst niet. Toets
bij alles wat een stand onthoudt ook de volgorde fout, dan niet te zeggen.

## Borging

- Gekozen borging: test of invariant.
- Waar: `apps/api/src/gemeente/beschikbaarheid.test.ts`.
