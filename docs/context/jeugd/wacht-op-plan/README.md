# Concept-cases: jeugd

Voorstellen van Claude Code (2026-12-22) bij de regels R-037 tot en met R-047, en later
aangevuld bij ADR-0055. V-J27, V-J28 en V-J29 zijn nu GC-310, GC-311 en GC-312, V-J30 is GC-317, en V-J31 en V-J32 zijn GC-322 en GC-323. De regels zijn gebouwd (J3 tot en met J9) en
de specificatie staat in `tests/specificaties/jeugdhulp-aanvragen.feature`, goedgekeurd door Matthijs op 2026-12-22. Deze
cases zijn nog geen golden cases. Claude Code zet ze over naar `golden-cases/`, met het eerstvolgende GC-nummer; de merge door
Matthijs is de goedkeuring (ADR-0006, aanvulling 2026-12-22).

V-J33 tot en met V-J43 (2027-01-02) horen bij R-110 tot en met R-124: de verwijzing door een arts, spoed en het pgb (ADR-0058, ADR-0059 en ADR-0060). Die regels zijn
nog niet gebouwd. Elke bouwstap zet de eigen cases over naar `golden-cases/`.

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
| V-J33 | Een verzoek van een aanbieder wordt een zaak | R-110, R-111, R-112 |
| V-J34 | Hetzelfde verzoek nog een keer, en een verzoek dat niet klopt | R-110 |
| V-J35 | Toekennen na een verwijzing, met een brief aan beide ouders | R-113, R-114 |
| V-J36 | Het kind hoort bij een andere gemeente | R-112, R-115 |
| V-J37 | Een verzoek in onderzoek zetten | R-112 |
| V-J38 | Een verwijzing voor een kind van twaalf | R-111, R-116 |
| V-J39 | Spoedhulp starten terwijl de gezagsbron zwijgt | R-117, R-118 |
| V-J40 | Het besluit na spoedhulp | R-119 |
| V-J41 | Een pgb over de jaarwisseling | R-120, R-122, R-123 |
| V-J42 | Een pgb weigeren en hulp in natura toekennen | R-121, R-123 |
| V-J43 | Een pgb melden bij de SVB | R-124 |
