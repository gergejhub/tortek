# VillámEdző: Törtek (5. osztály) — GitHub Pages

Mobilra optimalizált, játékos webapp törtek **összeadására és kivonására**, részletes magyarázatokkal.

## Mi van benne?

- **120 előre generált, egyedi feladat** (egy körön belül nincs ismétlés)
- Nehézségi szintek:
  - **Szint 1:** azonos nevező
  - **Szint 2:** “könnyű” közös nevező (egyik a másik többszöröse)
  - **Szint 3:** vegyes, egyszerűsítéssel és (néha) vegyes törttel
- Módok:
  - **Gyakorlás** (szintenként)
  - **Kihívás** (60 mp)
  - **Mini-dolgozat** (10 feladat, vegyes)
  - **Tanár-mód** (mindenre magyarázat)
- Elfogadja a választ így is: `7/4` és így is: `1 3/4`
- **PWA/offline**: telepíthető, működik internet nélkül is (a feladatok statikusak).

## GitHub Pages telepítés

1. Hozz létre egy új repo-t GitHubon (pl. `tortek-trainer`).
2. Töltsd fel a zip tartalmát a repo gyökerébe.
3. Repo Settings → **Pages**
   - Source: **Deploy from a branch**
   - Branch: `main` / root
4. Pár másodperc / perc múlva kapsz egy linket.

## Lokális futtatás

A `fetch` miatt kell egy statikus szerver (ne `file://`):

- VS Code → Live Server
- Python: `python -m http.server 8000`

## Fájlok

- `index.html` — UI
- `styles.css` — dizájn
- `app.js` — logika
- `data/problems.json` — feladatbank (120 db)
