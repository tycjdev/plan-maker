# Plan Maker

Give it a plot and a few wishes. It draws up to three floor plans, checks them, and builds the house in 3D so you can walk through it.

Everything runs in the browser. Nothing is uploaded, there is no AI and there are no accounts.

## Use it

    py -m http.server 8170 --bind 127.0.0.1

Open http://127.0.0.1:8170

1. Fill in the sentence, or write a note such as "4 bedrooms, my parents live with us, we need a carport". It tells you what it understood and what it could not use.
2. Pick one of the plans and drag any inside wall. The 3D house changes with it, and the inspector tells you when a room stops working.
3. Choose Modern, Farmhouse or Mediterranean, take the roof off, change the time of day, or walk inside.

## How it works

- `js/plan.js` tries thousands of layouts and keeps the best ones that differ from each other.
- `js/openings.js` adds doors, windows and beds.
- `js/inspect.js` checks the finished plan without knowing how it was made: every room can be reached, nobody walks through a bedroom, bedrooms have windows, a bed fits, the stairs line up. A plan that fails is never offered.
- `js/house3d.js` and `js/scene.js` build and show the house with three.js (MIT, in `vendor`).

## Limits

One or two floors, 2 to 4 bedrooms, rectangular plots and houses. It assumes 3 m free at the street, 2 m at the back and 1.5 m at the sides. It does not know local building rules and does not check whether the structure is safe. Show it to an architect before you build.

## Tests

    node tests/plots.mjs           # 192 combinations of plots and wishes
    python tests/browser.py <dir>  # uses the app in Chrome (needs Playwright)
