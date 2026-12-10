# Blind labelling guide (held-out evaluation)

The labeller receives `heldout_evidence.json` only: for each item the school's name and domain, the look-alike name, and what one
plain HTTP(S) fetch returned (status code, final URL after redirects, page title, first 350 characters of visible text, whether a
password field was present). The labeller never sees Lookalike Lens's verdicts, tiers, DNS records or registration dates.

Give every item exactly one label:

| Label | Use when |
|---|---|
| OWN | The fetch ends on the school's real domain (or a page clearly run by the school, e.g. its alumni association redirecting to it). |
| SUSPECT | The page is aimed at the school or its students without being the school: uses the school's name, logo words, campus services (login, portal, financial aid, payroll, housing, tickets), sells or pitches something to its students, or shows a login/password form. Also: a page that copies the school's look or text. |
| UNRELATED | A real page about something clearly unrelated to this school (a business, person, town, product, another college, another organisation), even if spammy. |
| PARKED | Registrar placeholder, "domain for sale", parking/ads page, "coming soon", default web-server page, empty page, or an error page from a hosting provider. |
| NOWEB | No HTTP answer at all (code 0) or nothing to judge. |

Rules: decide from the evidence only; do not guess intent from the name alone; when torn between SUSPECT and UNRELATED, pick
UNRELATED unless the page refers to the school, its city's campus, students, or education services.

Output: `heldout_labels.json` = `{"labeller": "...", "labels": [{"id": 1, "label": "PARKED", "why": "..."}]}`.
