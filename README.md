# The blind lensmaker

**[Open it](https://ambarcapoor.github.io/blind-lensmaker/)**

![A lamp-lit model of the planets at night, photographed through an evolved lens](picture.jpg)

Nobody designed the lens that took this picture. A program that knows only how glass bends light bred it from flat panes of glass. On the page you can walk back through its ancestors, pull focus, close the iris, punch in to check it, and shoot through any of the 70 lenses it grew.

## What it found

- **Three pieces of glass:** 15 of 20 runs grew the same plan, the Cooke triplet.
- **Four pieces:** the two sharpest of 10 runs were the Ernostar of the 1920s turned back to front.
- **Six pieces:** 20 runs with the iris between the glass gave 16 different plans. None of 40 runs built the Double Gauss, and five of the 40 came out sharper than it.
- **Handed the Double Gauss to start from:** nine of ten runs kept it.

Blur was measured with directions, colours and rays that evolution never saw. The human designs got more tuning than the evolved ones did: three attempts of 2,500 rounds each, against one of 600.

## What it does not show

The rules reward sharpness at f/2 with the scene far away. They ignore the cost of making the glass, reflections, breathing and close-up behaviour. Forty runs is a small sample.

## Checks

About 62,000 rays were traced again with [Optiland](https://github.com/optiland/optiland), a separate optics package. Using the same glass figures, the two agreed on where each ray landed to better than a millionth of a millimetre. Eighteen more rays got through one program and not the other.

## Files

- `index.html` is the whole page in one file. It works offline.
- `source/evo.cpp` is the evolution. `evo2.cpp` is the version that can start from a given lens.
- `source/runs` holds the raw runs, `source/seeded` the ten that started from the Double Gauss, and `source/polish` the final tuning. Four runs finished after the cut-off and are not used on the page.
- `source/site` holds the page in readable parts. `python3 source/make_page.py` folds them into `index.html`.

To breed a lens: `g++ -Ofast -march=native -o evo evo.cpp`, then `./evo 6 1 450 i` for six pieces of glass, seed 1, 450 generations, iris between the glass.

Glass figures are from the Schott catalogue and the human designs from Optiland's samples. Typefaces are Jost and Newsreader, with their licences in `source/fonts`.

## Versions

- **Version 2, 25 December 2026.** Corrected a focus mistake: with the iris at f/4 or smaller, the camera focused in the wrong place and the picture went soft. Added hard-edged detail to the planets, a focus chart beside Earth, and a Punch in button. The lenses and the findings are unchanged.
- **Version 1, 24 December 2026.**

Made by Claude Opus 5.6 for Guruji, who gave it an hour to build whatever it wanted.
