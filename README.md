# Drape — try it before it ships

A try-on commerce prototype for **HackTheFashion Global'26** (Try-On Commerce track), built solo by Vidhan Gupta.

A virtual try-on answers "do I like it on me". It does not answer "which size", and that second question is where returns come from. Drape puts both on one screen: a Clothsy AI try-on in the mirror, and a measurement-based fit verdict — recommended size, confidence, wearing ease at each point, returns-risk score with reasons, and alteration notes — on a fitting ticket beside it.

## Run it

Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

No build step, no dependencies. The fit engine and the demo simulation work fully offline.

## Demo mode vs live Clothsy API

Drape is honest about which mode it is in:

- **Demo mode (no key):** the mirror composites the garment silhouette over a dress form, or over a photo you add locally, scaled to the recommended size. The frame is stamped "Demo simulation — not a Clothsy render". Nothing is uploaded. The fit verdict is computed for real in both modes.
- **Live mode (key saved):** Run try-on calls the real Clothsy AI API and the stamp reads "Clothsy AI render". Any API failure falls back to the labeled simulation and shows the error; a demo result is never presented as an API render.

### Add your key

1. Get a key from the hackathon API-access form, or create one in the Clothsy AI platform under Developer API.
2. Paste it into the "Clothsy API" section of the page and save. It is stored only in your browser's local storage.
3. Add a photo of an adult who has consented, tick the consent box, and run the try-on. One finished try-on costs one credit; the hackathon allocation is 100 per team.

HackTheFashion rules say never to put a key in browser code or a public repo. Drape never commits one (see `.gitignore`), and the key field exists so judges can test with their own key. For a production store, the same adapter calls belong on a server that holds the key — the adapter takes a configurable base URL precisely so that move is a configuration change, not a rewrite.

## How the Clothsy integration works

Public documentation: https://clothsyai.fabricvton.com/docs/api/

- Base URL `https://api.clothsyai.fabricvton.com/api/v1`, auth `Authorization: Bearer <key>` on every request.
- `POST /images` (multipart `file`, JPEG/PNG up to 4 MB) uploads the shopper photo and returns an `img_…` id. The selected garment is rendered to a PNG in the browser and uploaded the same way.
- `POST /tryons` with `{personImageId, garmentImageId, title, consent: true}` and an `Idempotency-Key` header starts the try-on and returns `202 {id}`.
- `GET /tryons/{id}` is polled every 2.5 seconds until `status` is `success` (with `resultUrl`, valid 24 hours) or `failed` (credit refunded automatically).

The adapter lives in `app.js` as `clothsyTryOn()` and is unit-tested against a stubbed fetch that asserts the documented request shape, including consent and idempotency.

## How the fit engine works

Each garment carries a size chart (body-measurement ranges per size), an intended wearing ease per measurement point, and weights for which point decides the garment. For every size, Drape computes ease — garment dimension minus body dimension — and scores the size by weighted distance from the intended ease, penalising too-tight more than too-loose because returns skew tight. The best size is the recommendation; confidence comes from the margin over the second-best size. Between-sizes placement, snug or excess ease, hem length against height, and missing measurements each add returns risk, listed with reasons. Alteration notes say what a tailor can fix and what they cannot.

Three garments are included (bias-cut midi dress, tailored jacket, pleated trousers), each with fabric colours, plus three one-click sample shoppers. Garment artwork is drawn SVG/canvas, not photography.

## Tests

```sh
node tests/test.js
```

13 tests: size recommendations per garment and profile, ease arithmetic, between-sizes detection, missing-measurement behaviour, chart boundaries, hem-length risk, idempotency keys, and the Clothsy adapter flow against a stub.

## Responsible use

Only run try-ons on photos of adults who have given consent; the consent checkbox is required before any live call, matching the API's `consent: true` requirement. No images of minors, nothing deceptive or explicit. In live mode the photo is sent to Clothsy AI, which deletes uploads within 35 days; the result image carries a machine-readable AI label.

## Design

Atelier direction — pattern paper, fitting ticket, measuring-tape rule — following the unslop skill by Damir Sokolovsky (@heydamir), CC BY 4.0. See `UNSLOP-AUDIT.md`.
