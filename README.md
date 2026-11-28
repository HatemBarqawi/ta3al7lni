# ta3al7lni.

تعال حلني · دارس منيح؟ خلينا نشوف.

A free bilingual practice bank for university students with 60 questions from two chapters. Each question includes an explanation and references to the course material. Version 1.1 clarifies the Arabic and English wording and adds varied encouragement after each answer.

| Coverage | Questions | Source |
| --- | ---: | --- |
| Legacy SSL theory | 30 | `CH 3 - SSL.pdf`, 47 slides |
| OSI and TCP/IP | 20 | `Ch 2- OSI and TCP-IP.pdf`, 55 slides |
| Python | 6 | Four supplied screenshots of the plain TCP and TLS client and server scripts |
| Wireshark | 4 | Two supplied screenshots of the plain TCP and TLS exchanges |

The questions focus on protocol roles, layering, certificate verification, the handshake, and the supplied project examples. The original lecture PDFs and Python screenshots are kept outside the published project.

## Run locally

Use Node.js 20 or newer. From this directory, run:

```sh
node serve.mjs
```

Open [the local site](http://127.0.0.1:8080). To use another port, pass it as an argument, for example `node serve.mjs 8081`. Serve the files over HTTP so the browser can load the ES modules and JSON. No package installation or build is required.

## Study flow

Choose both chapters or one chapter. Use the category selector to focus on a topic within one chapter. Start with the full selection or pick a shorter set when available. Questions and answer choices are shuffled.

- Check each answer for immediate feedback, an explanation, and course references.
- Results include a breakdown by category and difficulty, answer review, and a retry for incorrect answers. Correct retries clear active mistakes while preserving past scores.
- Use Exit quiz to save your place, return to the question, or discard the unfinished attempt. Language, theme, and progress are stored in this browser. Reset progress keeps language and theme.

### Saved sessions from the previous release

A saved practice session resumes with its original order, position and answers when all question and option IDs are compatible. A saved exam or incompatible practice session gets an explanatory message and stays in local storage until a new session replaces it or progress is reset. These unfinished attempts are never graded by the update. Completed scores are kept as originally recorded. The mistake review shows questions in the current bank.

## Project layout

- `index.html`, `styles.css` and `js/app.mjs` comprise the interface.
- `js/engine.mjs` handles question order, grading and mistake updates.
- `js/i18n.mjs`, `js/bank.mjs` and `js/storage.mjs` handle UI translations, content loading and persistence.
- `data/catalog.json` lists subjects and chapters. `data/<subject>/<chapter>.json` holds the question pool for each chapter.
- `assets/` holds question media. See [Question bank guide](QUESTION_BANK.md) for the schema and expansion steps.

## Tests

```sh
node --test
```

The automated suite covers the 60-question bank, references, filters, question and option IDs, grading, saved-session compatibility, and mistake tracking. In a browser, check practice feedback and references, save and resume, switch to Arabic, and open a Wireshark capture at a narrow viewport.

## GitHub Pages

The site is published from `main` at the repository root. Run `node --test` before pushing. After deployment, verify that both chapters offer 60 questions in total and that practice feedback works at the [live site](https://hatembarqawi.github.io/ta3al7lni/).

## Limits

Progress is stored on the current browser and does not sync across devices. Syntax coloring covers Python. Wireshark captures are displayed as images with bilingual descriptions.
