# Think in Boxes

System design from first principles: high-level design, low-level design and AI system design,
told by an invented lunch-box company in Mumbai that grows from one kitchen to ten cities.
There are 186 lessons in 17 parts, about a thousand drawings of 16 kinds, 20 small simulators,
a ten-day game, quizzes, spaced review, a glossary and a list of every source. It is a plain
static site: no server, no tracking, and nothing to install to build it except Node.

## Look at it

```sh
node tools/build.mjs
```

Then open `dist/index.html` in a browser. Node 20 or newer is enough.
`node tools/build.mjs --single` also writes `dist-single/index.html`, the whole course in one file.

## Put it on GitHub Pages

1. Make a repository on GitHub. On a free plan it has to be public.
2. In the repository, open **Settings**, then **Pages**, and set **Source** to **GitHub Actions**.
3. Push this folder to the `main` branch.

The workflow in `.github/workflows/deploy.yml` builds the site and publishes it. Every later push
updates it. All links are relative, so it works under any repository name and any domain.
**Anyone on the internet can open a GitHub Pages site**, also when its repository is private.
The small `index.html` in this folder is only shown while GitHub publishes.

## Change a lesson

| Folder | What is in it |
| --- | --- |
| `content/` | The lessons, in Markdown. `AUTHORING.md` says how one is written |
| `tools/course.mjs` | The order: books, parts, lessons |
| `tools/draw.mjs` | The 16 kinds of diagram: every drawing is a few lines of text in a lesson |
| `tools/cast.mjs` | The characters and their scenes |
| `assets/` | The look, the script, the simulators, the game and the fonts |
| `verified/` | What every example really printed |

After you change an example, run the checker, then the build:

```sh
node tools/verify.mjs            # runs what changed
node tools/verify.mjs --all      # runs everything again
node tools/build.mjs
```

The checker needs Linux, Python 3.13 with `mypy` and `ruff`, and a PostgreSQL 16 with a role
`course`; `COURSE_PG` is the folder of its socket. The build stops if an example was not run,
or if a link inside the site is broken.

## What was run, and how

The recorded results come from Python 3.13 and PostgreSQL 16 on Linux. Blocks marked "not run here"
on the pages were not run.

See `LICENSES.md` for the fonts and libraries.
