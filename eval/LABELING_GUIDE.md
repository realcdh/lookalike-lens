# Blind labelling guide (held-out evaluation, v2)

The labeller receives `heldout_evidence.json` only: for each item the school's name and domain, the look-alike name, and what one
plain HTTP(S) fetch returned (status code, final URL after redirects, page title, first 500 characters of visible text, whether a
password field was present). The labeller sees the school and the look-alike name, but never Lookalike Lens's verdicts, tiers,
DNS records or registration dates.

Give every item exactly one label:

| Label | Use when |
|---|---|
| OWN | The fetch ends on the school's real domain, or the page is clearly run by the school (e.g. its alumni association). |
| IMPERSONATES | The page presents itself as the school or one of its services, copies the school's pages or look, or asks for a login/password while using the school's name — and does not say it is independent of the school. |
| TARGETS_STUDENTS | An openly independent site aimed at this school's students, applicants or staff (admissions advice, housing, reviews, tutoring, merchandise) that names the school or its campus, or says it is not affiliated. |
| UNRELATED | A real page about something unrelated to this school (a business, person, town, product, another college or organisation), even if spammy. |
| PARKED | Registrar placeholder, "domain for sale", parking/ads page, "coming soon", default web-server page, an error page from a hosting provider, or an empty page (also an empty page reached by a redirect to another site). |
| NOWEB | No HTTP answer at all (code 0). |
| UNREADABLE | There is a page but the evidence is too garbled or too short to tell which of the above it is. |

Rules: decide from the evidence only; the look-alike name alone never decides a label. A login form on a page that never mentions
the school is UNRELATED (or PARKED if it is a hosting panel). When torn between TARGETS_STUDENTS and UNRELATED, pick UNRELATED unless
the page refers to the school, its campus, its students or its applicants.

Output: `heldout_labels_<labeller>.json` = `{"labeller": "...", "labels": [{"id": 1, "label": "PARKED", "why": "<= 12 words, quote the page"}]}`.

History: v1 (2026-12-10) had one positive label, SUSPECT, and evidence decoded as Latin-1, which garbled non-Latin pages. v2 splits
SUSPECT into IMPERSONATES and TARGETS_STUDENTS, adds UNREADABLE, and re-fetched the same 300 names with pages decoded by their
declared charset. The v1 labels are kept in `heldout_labels_v1.json`.
