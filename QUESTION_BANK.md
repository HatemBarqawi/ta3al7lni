# Question bank guide

The content hierarchy is subject → chapter → category → question. Each subject and chapter has a stable lowercase ID made of letters, digits and hyphens. Category IDs are scoped to a chapter. Question IDs must be unique across the bank.

1. Add a subject or chapter to `data/catalog.json`. Each subject has `id`, bilingual `name` and `chapters`. A chapter has `id`, bilingual `name` and `categories`. Each category has `id` and bilingual `name`.
2. Create `data/<subject-id>/<chapter-id>.json` as an array of questions. Reference a category already declared for that chapter.
3. Put question images under `assets/`, use a path relative to `index.html`, and provide equivalent descriptions in both languages. Supported extensions are PNG, JPEG and WebP. Use original lecture diagrams with a chapter and slide reference.
4. Run `node --test` and preview the chapter in both languages.

Each question has these fields.

| Field | Value |
| --- | --- |
| `id` | Globally unique stable ID |
| `subjectId`, `chapterId`, `category` | Matching catalog IDs |
| `difficulty` | `easy`, `medium` or `hard` |
| `text`, `explanation` | Nonempty `{ "en": "...", "ar": "..." }` objects |
| `options` | Two entries for `tf` (true first), four for `mcq`, with stable `id` and bilingual `text` |
| `correctOptionId` | ID of the correct option |
| `demo` | Optional boolean. Use `true` for temporary questions |
| `code`, `language` | Optional plain-text code and language ID such as `python`. Encode line breaks with JSON escapes |
| `image`, `imageAlt` | Optional local image path and required bilingual description when an image is present |
| `sourceReferences` | Optional array of references to supplied course materials |

## Source references

Validate the optional field against [the source references schema](data/source-references.schema.json). A question can reference several materials. Use the names and numbering from the supplied files.

| `kind` | Required field | Optional field |
| --- | --- | --- |
| `chapter` | `chapterName`, the chapter title | `slideNumbers`, an array of positive slide numbers |
| `code` | `filename`, the source filename or path within the supplied project | `lineNumbers`, an array of positive line numbers |
| `wireshark` | `screenshot`, the supplied filename or screenshot label | |

The website validates these references as metadata. Use `image` and `imageAlt` separately to show a screenshot in the quiz. In the catalog, use the official English subject name for `name.en`. Categories can optionally provide a bilingual `shortName` for the setup wizard.

Use academic English and natural Jordanian Arabic. Keep familiar terms such as Client, Server and Handshake in English within Arabic sentences. Question text is rendered as plain text. Keep IDs when refining wording. Use new IDs when a question or option changes meaning so saved sessions and mistakes do not silently point to different content. Deleted questions become unavailable for retries, and a saved quiz involving them cannot resume.

## OSI and TCP/IP source index

The bank cites the printed slide numbers in `Ch 2- OSI and TCP-IP.pdf`, titled “OSI Model and TCP/IP Model” inside the file.

## TLS / SSL source index

| Supplied attachment | Reference in the bank |
| --- | --- |
| `CH 3 - SSL.pdf` | Numbered lecture slides |
| `image(3).png` | `plain_tcp/client.py` |
| `image(4).png` | `plain_tcp/server.py` |
| `image(5).png` | `secure_tls/server.py` |
| `image(6).png` | `secure_tls/client.py` |
| `image(7).png` | TLS 1.3 loopback capture on port 5443 |
| `image(8).png` | Plain TCP loopback capture on port 5000 |

Python line references count from the first import, including blank lines and excluding the terminal prompts. The two capture screenshots show packet metadata. Their bytes panes show the selected SYN frames.
