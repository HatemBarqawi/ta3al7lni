# ta3al7lni.

تعال حلني · دارس منيح؟ خلينا نشوف.

Exam review for Communication Secure Protocols. The 160 bilingual questions include 96 multiple-choice and 64 true/false items. Thirty-five use one of 27 original figures. Slide numbers refer to the four PowerPoint files in filename order.

| Chapter | Slides | Questions | With figures |
| --- | ---: | ---: | ---: |
| Introduction | 14 | 20 | 0 |
| OSI and TCP/IP | 55 | 55 | 9 |
| SSL | 47 | 40 | 10 |
| Network Security Protocols | 40 | 45 | 16 |

## Run locally

Use Node.js 20 or newer. From this directory, run:

```sh
node serve.mjs
```

Open [the local site](http://127.0.0.1:8080). To use another port, pass it as an argument, for example `node serve.mjs 8081`. Serve the files over HTTP so the browser can load the ES modules and JSON. No package installation or build is required.

## Study offline

Open the site with an internet connection and wait for “Ready to use offline” at the bottom of the page. You can then close it and reopen the same link in the same browser without internet. All four chapters, explanations, images, and saved progress are available. Clearing this site's browser data requires another online visit.

For a first visit without internet, build and share the standalone HTML file.

```sh
node build-offline.mjs
```

Copy `dist/ta3al7lni-offline.html` to the student's device and open it in a browser that can run local HTML files. The file includes the interface, all four chapters, and the images. Progress is stored where the browser allows storage for local files. Rebuild the file when the bank or interface changes.

## Study flow

Choose all four chapters or one chapter. Choose a question type or focus on diagrams. Start with the full selection or pick a shorter set when available. Questions and multiple-choice answers are shuffled. True always precedes False.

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

The automated suite covers the 160-question bank, references, filters, question and option IDs, grading, saved-session compatibility, and mistake tracking. In a browser, check practice feedback and references, save and resume, switch to Arabic, and open a slide diagram at a narrow viewport.

## GitHub Pages

The site is published from `main` at the repository root. If a file in the offline cache changes, bump the cache version in `sw.js` before deploying. Add new public modules, chapter files, and question images to the precache when introducing them. A downloaded update takes effect once all tabs running the previous version are closed.

Run `node --test` before pushing. After deployment, verify that all four chapters offer 160 questions in total and that practice feedback works at the [live site](https://hatembarqawi.github.io/ta3al7lni/). Wait for the offline message, disconnect, and reopen the link in the same browser.

## Limits

Progress is stored on the current browser and does not sync across devices. Slide diagrams retain their original language.
