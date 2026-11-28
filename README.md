# ta3al7lni.

تعال حلني · دارس منيح؟ خلينا نشوف.

A free bilingual quiz bank for university students. TLS / SSL covers legacy SSL theory, the plain TCP and TLS Python examples, and two supplied Wireshark screenshots. OSI and TCP/IP covers layers, encapsulation, and protocol roles from the lecture. Each question includes an explanation and references to the course material.

## Run locally

Use Node.js 20 or newer. From this directory, run:

```sh
node serve.mjs
```

Open [the local site](http://127.0.0.1:8080). To use another port, pass it as an argument, for example `node serve.mjs 8081`. Serve the files over HTTP so the browser can load the ES modules and JSON. No package installation or build is required.

## Study flow

Pick a subject and chapter, then follow the three setup steps for category, mode, and question count. Back navigation preserves your choices. Advanced settings include difficulty, custom category selection, and a timer for exam mode. The question counts include 10, 20, or 30 when the filtered pool supports that size, alongside an All option.

Choose Combined Exam in the chapter menu to take an untimed exam with every question from both chapters.

- Practice shows explanations and course references as you check each answer.
- Exam lets you navigate, flag and change answers. An optional timer uses a saved deadline. If the deadline passes while the browser is closed, the exam is graded when the site is reopened.
- Results include a breakdown by category and difficulty, elapsed time, explanations, course references, and a retry for incorrect answers. Exam references first appear in the submitted answer review.
- The mistakes list spans sessions. A correct retry clears the active mistake while preserving past quiz results.
- In either mode, Exit quiz opens a choice to save and resume later, continue the quiz, or discard the attempt. Discarding removes the unfinished quiz and its draft mistake changes. Timed exams keep counting during a saved exit.

English and Jordanian Arabic, light and dark themes, and progress are stored on this browser and device. Reset progress clears quiz data and keeps language and theme preferences. A timed exam keeps counting while you visit the homepage. Private browsing, browser storage limits and clearing site data can affect persistence.

## Project layout

- `index.html`, `styles.css` and `js/app.mjs` comprise the interface.
- `js/engine.mjs` handles question order, timing, grading and mistake updates.
- `js/i18n.mjs`, `js/bank.mjs` and `js/storage.mjs` handle UI translations, content loading and persistence.
- `data/catalog.json` lists subjects and chapters. `data/<subject>/<chapter>.json` holds the question pool for each chapter.
- `assets/` holds question media. See [Question bank guide](QUESTION_BANK.md) for the schema and expansion steps.

## Tests

```sh
node --test
```

The automated suite covers bank validation, count filtering, randomized ordering with stable IDs, scoring, deadline handling, restoration and mistake tracking. To exercise the browser UI, switch to Arabic and dark mode mid-quiz, reload and resume, finish a practice run, retry a mistake, then try a timed exam with skipped and flagged questions. At a narrow viewport, check code scrolling, image enlargement, and keyboard focus.

## GitHub Pages

Confirm the GitHub owner and repository URL, the intended release branch, and permission to configure Pages before release. If the repository already exists, use a checkout of that repository and apply the verified files there so the release preserves its history.

1. After approval, place `index.html`, `styles.css`, and the `js/`, `data/` and `assets/` directories at the publishing root. Add an empty `.nojekyll` file there for direct static publishing. Run `node --test` from the project root before committing and pushing the approved branch.
2. In the repository’s **Settings → Pages**, choose **Deploy from a branch**, select the approved branch and **/(root)**, then save. Check the deployment status in **Actions**. [GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
3. Open the URL shown in Pages settings and test a practice answer and an exam submission. In the browser network panel, verify that the stylesheet, JavaScript modules, catalog, chapter JSON and capture images load under the repository subpath. Confirm that `.mjs` responses have a JavaScript content type. The site uses relative URLs and requires no build.

## Limits

Quiz data is browser-local and does not sync between devices. Because the static JSON contains answers, exam mode is for self-assessment. Syntax coloring currently covers Python. Packet captures are images with bilingual descriptions. The site does not parse capture files.
