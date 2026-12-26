# Plan Maker

Give it a plot and a few wishes. It draws up to three house plans, checks them, works out the frame, pipes and wires, and shows the house in 3D. Every part can be changed by hand.

It runs on this computer only. There is no AI and there are no accounts.

## Use it

    py -3.12 server.py

Open http://127.0.0.1:8170

1. **Plot and wishes.** Fill in the sentence, or write a note such as "4 bedrooms, my parents live with us". Pick one of the plans.
2. **Rooms and furniture.** Drag walls, doors, windows and furniture. Click anything to change its size, height, color or floor. Click a door to change its swing.
3. **Structure, Plumbing, Electricity.** The same plan with columns and beams, pipes, or outlets and breakers. Click a part to see its numbers.
4. **Drop a section.** Drag a line across the plan. The 3D house opens there, and the section becomes a drawing.
5. **Drop a camera.** Place it, drag to aim, then press "Take a realistic photo". Blender makes the picture in about a minute.
6. **Quantities and cost.** Type your own prices to get a total.
7. **Print all pages, AutoCAD file, Save.** The drawing pages, a DXF file, and a project file you can open again.

## How it works

- `js/plan.js`, `openings.js`, `furniture.js` make the layout. `js/model.js` keeps every change made by hand.
- `js/inspect.js` checks the finished plan without knowing how it was made.
- `js/structure.js`, `services.js`, `quantities.js` do the sums. `js/sheets.js`, `side.js`, `ents.js` draw the pages and the AutoCAD file.
- `js/house3d.js`, `systems3d.js`, `scene.js` show the house with three.js (MIT, in `vendor`).
- `server.py` serves the app on 127.0.0.1 and passes one photo at a time to `render/house.py`, which runs Blender in the background.

Photos need Blender and the Poly Haven models and textures listed in `render/ASSETS.md`. Everything else works without them.

## Limits

These are concept drawings, **not building plans**. A licensed architect and engineers must check, change and sign them before anyone builds.

- The frame is checked for weight only. Wind, earthquakes and the real soil are not checked.
- Plumbing and electrical follow common rules of thumb, not your local code.
- One or two floors, 2 to 4 bedrooms, rectangular plots and houses. It assumes 3 m free at the street, 2 m at the back and 1.5 m at the sides.

## Tests

    node tests/engineer.mjs        # structure, pipes and wires on many houses
    node tests/sheets.mjs <dir>    # every drawing page and the AutoCAD file
    node tests/plots.mjs           # 192 combinations of plots and wishes
    python tests/browser.py <dir>  # uses the app in Chrome (needs Playwright)
    python tests/photo.py <dir>    # takes two real photos (needs Blender)
