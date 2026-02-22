# VillámEdző: Törtek (5. osztály) — GitHub Pages

Mobilra optimalizált, játékos webapp törtek **összeadására és kivonására**, részletes magyarázatokkal.

## Újdonságok ebben a verzióban

- Feladatbank: **200 előre generált, egyedi feladat**.
- **Gyakorlás** módban a szintek automatikusan haladnak: **1 → 2 → 3**.
  - Ha egy gyakorló kört befejezel, a **Folytatás** gomb már a következő szinttel indul.
  - A gyakorlás aktuális szintje el van mentve (localStorage).

## GitHub Pages telepítés

1. Új repo GitHubon (pl. `tortek-trainer`)
2. ZIP tartalmát feltöltöd a repo gyökerébe
3. Settings → Pages → Deploy from branch → `main` / root

## Lokális futtatás

A `fetch` miatt kell egy statikus szerver (ne `file://`):
- VS Code → Live Server
- Python: `python -m http.server 8000`

## Fájlok
- `index.html` — UI
- `styles.css` — dizájn
- `app.js` — logika (szint-automata itt van)
- `data/problems.json` — feladatbank (200 db)


## Fix
- A magyarázatok most már HTML-ként jelennek meg (nincs `**` jelzés a szövegben).
