# Devpost submission copy — Drape

**Project name:** Drape — try it before it ships

**Tagline:** A Clothsy AI try-on next to a measurement-based fit verdict, so shoppers order the size they keep.

**Track:** Try-On Commerce (registered under Virtual Try-On Innovation on the API form; closest track per the rules page is Try-On Commerce — product-page try-on plus fit and size guidance that cuts returns).

## Inspiration

Fashion e-commerce returns are mostly not about taste. They are about size: the shopper liked the garment and ordered it blind. Virtual try-on fixes the first half of that problem — seeing the piece on your own body — and leaves the second half untouched. Drape was built to close the loop: the image sells the garment, the fitting ticket picks the size.

## What it does

Pick a garment from the rail (bias-cut midi dress, tailored jacket, pleated trousers, each in four fabric colours), add height/chest/waist/hip measurements or tap a sample shopper, and Drape issues a fitting ticket: recommended size, confidence, wearing ease at each measurement point against the garment's intended ease, a returns-risk score with plain-language reasons, between-sizes trade-offs, hem-length checks against height, and alteration notes a tailor would actually give. Add a photo and a Clothsy key and the mirror runs a live virtual try-on; without a key it shows a clearly stamped simulation so the experience is testable end to end either way.

## How we built it

Static HTML/CSS/JS, no build step, works offline. The fit engine scores every size on the chart by weighted distance between actual and intended wearing ease, penalising too-tight more than too-loose, and derives confidence from the margin between the best and second-best size. The Clothsy adapter follows the public API docs: `POST /images` for the shopper photo and a browser-rendered garment PNG, `POST /tryons` with consent and an idempotency key, then polling `GET /tryons/{id}` for the result. Garment artwork is drawn SVG/canvas. The interface follows an atelier direction (pattern paper, fitting ticket, measuring-tape rule) using the unslop design skill by Damir Sokolovsky, CC BY 4.0. 13 Node unit tests cover the fit engine and the adapter's request shape.

## Challenges

The hackathon API key had not arrived when the build started, so the project was architected to not be hostage to it: a complete, honest demo mode with the real fit engine, and a live adapter written against the public documentation, tested with a stubbed fetch, that plugs in the moment a key is pasted. The harder design problem was honesty — a simulation that never impersonates an API render, and a confidence score that admits when a shopper sits between sizes instead of faking certainty.

## Accomplishments

A complete try-on commerce loop on one screen; a fit verdict whose every number can be checked against the size chart printed next to it; returns-risk reasons a retailer could act on before shipping; and a demo any judge can run offline with zero setup, then upgrade to live renders with their own key.

## What we learned

Ease is the right unit for fit guidance — shoppers do not think in size labels, but "5 cm of room at the waist, as intended" is immediately legible. And confidence is a feature: naming the between-sizes trade-off is more useful than a false-precision recommendation.

## What's next

Server-side key handling for production stores, retailer size-chart import, photo-based measurement estimation to remove the tape measure, and returns-risk feedback from real order outcomes to calibrate the risk weights.

## Built with

JavaScript, HTML, CSS, Canvas, SVG, Clothsy AI try-on API, Node (tests)

## Testing access

Open the demo link. Everything works without a key in labeled demo mode; paste a Clothsy key in the Clothsy API section for live renders. Sample shoppers are one click. No login.
