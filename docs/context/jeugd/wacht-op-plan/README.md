# Concept-cases: jeugd

Voorstellen van Claude Code (2026-12-22) bij de regels R-037 tot en met R-047, aangevuld op 2026-12-31 met V-J27 tot en met
V-J32 bij R-093 tot en met R-096 (ADR-0055), die nog niet zijn gebouwd. De andere regels zijn gebouwd (J3 tot en met J9) en
de specificatie staat in `tests/specificaties/jeugdhulp-aanvragen.feature`, goedgekeurd door Matthijs op 2026-12-22. Deze
cases zijn nog geen golden cases. Claude Code zet ze over naar `golden-cases/`, met het eerstvolgende GC-nummer; de merge door
Matthijs is de goedkeuring (ADR-0006, aanvulling 2026-12-22).

De personen zijn verzonnen: Olga, Pim en Zeger (ouders), Kai (het kind), Jasmijn en Jelle (jeugdconsulenten), Joost
(jeugdteamleider), Jamila (jeugdbesluitvormer) en Jorien (jeugdconsulent in Heuvelstad). De testpersonen met een
test-BSN komen uit de testset van RvIG (B-030); welke, staat in de kop van de specificatie.

| Case | Wat ze toont | Regels |
| --- | --- | --- |
| V-J1 | Een ouder met eenhoofdig gezag vraagt jeugdhulp aan | R-037, R-038, R-039 |
| V-J2 | De uiterste beslisdatum valt op Tweede Paasdag | R-038 |
| V-J3 | Wat elk antwoord van de gezagsbron betekent | R-039 |
| V-J4 | De gezagsbron antwoordt niet | R-039 |
| V-J5 | Een ouder zonder gezag probeert het op elke manier | R-037, R-039 |
| V-J6 | Een blokkade gaat boven het antwoord van de bron | R-039 |
| V-J7 | Het gezag eindigt terwijl de ouder is ingelogd | R-039 |
| V-J8 | Het kind wordt twaalf terwijl de zaak loopt | R-039 |
| V-J9 | Vaststellen kan niet zonder uitkomst over de andere ouder | R-040 |
| V-J10 | Eerst geen bezwaar, daarna toch bezwaar | R-040, R-043 |
| V-J11 | Herverdelen terwijl de consulent aan het werk is | R-041 |
| V-J12 | Een beoordeling zonder betrokkenheid van het kind kan niet worden aangeboden | R-042 |
| V-J13 | Wie het concept voorbereidde, stelt het niet vast | R-043 |
| V-J14 | Vaststellen en bekendmaken sluit het dossier niet | R-043, R-044, R-046 |
| V-J15 | Het gezag eindigt nadat de kennisgeving klaarstaat | R-039, R-043 |
| V-J16 | Het toewijzingsbericht noemt het kind en de gezagsdrager | R-044 |
| V-J17 | Het gezag eindigt terwijl een toewijzing opnieuw verzonden moet worden | R-039, R-044 |
| V-J18 | Een afgekeurde toewijzing herstellen zonder dubbel te verzenden | R-045 |
| V-J19 | Een retourbericht komt dubbel, te laat of na het sluiten | R-045 |
| V-J20 | Een dossier sluiten en de bewaartermijn van Jeugd | R-046 |
| V-J21 | Wmo en Jeugd zien elkaars zaken niet | R-041 |
| V-J22 | Een Wmo-zaak vernietigen terwijl de persoon ook bij Jeugd staat | R-046, R-036 |
| V-J23 | Een Jeugdzaak bestaat niet in een andere gemeente | R-037, R-041 |
| V-J24 | Het gezag eindigt tussen de lijst en de download | R-039, R-042 |
| V-J25 | Het gezag is in onderzoek | R-039, R-043 |
| V-J26 | Een ouder ziet wie de aanvraag voor zijn kind zag | R-037, R-039, R-041; R-024 van wmo-melding |
| V-J27 | Afwijzen omdat het gezin het zelf kan, in twee gemeenten | R-093 |
| V-J28 | De woonplaats en de grond moeten bij elkaar passen | R-093, R-047 |
| V-J29 | Een afwijzing bij gezamenlijk gezag, na niet meewerken | R-093, R-039, R-040 |
| V-J30 | Een verslag van school blijft uit | R-094, R-038, R-039 |
| V-J31 | Een aanvraag jeugdhulp doorsturen | R-095, R-047, R-039 |
| V-J32 | Een Jeugdzaak sluiten als dubbel of na overlijden | R-096, R-040, R-046 |
