# Plan Maker

Design a house on your own computer: the rooms, the furniture, the colors, the frame, the pipes and the wires. You see it in 3D the whole time, and the drawings are made for you.

![The house in a realistic photo made by the app](preview/street.jpg)

There is no AI in it, no account and no internet connection needed. The app only answers on this computer.

> These are concept drawings, **not building plans**. A licensed architect and engineers must check, change and sign them before anyone builds.

[Watch it in 54 seconds](https://youtu.be/P90A2qeINvI) · [Full video guide](https://youtu.be/YcAd6ACE5Xo) · [How it was built](https://tycj.dev/blog/design-a-house-plan-maker/)

## Set it up

You need Windows, Python 3.11 or newer, and a browser.

    py server.py

Open http://127.0.0.1:8170

**For the realistic photos** you also need [Blender](https://www.blender.org/download/) 5 and a graphics card. Download the free models and textures once (about 1.5 GB, all CC0, listed in `render/ASSETS.md`):

    py render/fetch.py

Everything except the photos works without this step. If Blender is not in the usual folder, set `BLENDER` to the path of `blender.exe`.

| Draw the rooms | Get the drawings |
| --- | --- |
| ![Drawing rooms on the lot, with the 3D house beside it](preview/draw.jpg) | ![A floor plan with sizes](preview/drawing.jpg) |

## Three ways to start

- **Ready houses.** Pick one of 40 and change it.
- **Design it for me.** Set the lot, choose the rooms or describe them in your own words, and get up to three plans.
- **Build it yourself.** Start with an empty lot. Draw the rooms, then add doors, windows, furniture and colors. **Check my design** says what does not work yet and shows you where.

**Edit it freely** turns any ready house into one you can take apart room by room.

## What you can do

- **Lots of any shape**, 1 to 4 floors, a carport or a garage for up to 3 cars.
- **173 pieces of furniture** in 10 groups, from sofas to garden trees. Change the size and color of each one.
- **12 house styles**, with separate choices for the roof, walls, doors, windows, kitchen, bathroom and floors, and your own paint for 14 parts.
- **Structure, plumbing and electricity** drawn on the same plan. Click a column, pipe or outlet to see its numbers.
- **Sections and cameras.** Draw a line through the plan to cut the house there. Drop a camera to choose a photo.
- **Walk** through the house, with your place shown on a small map.
- **Realistic photos** of any view, and a **photo tour** where you look around in every room.
- **Drawings**: a full set on A3 pages to print, and an AutoCAD (DXF) file. They follow every change.
- **Quantities and cost**, with your own prices.

## Commands for scripts, or an AI later

Everything about a design can also be done with 25 commands, such as `new_design`, `add_room`, `add_opening`, `add_furniture`, `paint` and `check_design`. Each one has a description and an input schema, checks what it is given, and says why when it cannot do something. In the browser console:

    planMaker.api.commands()
    planMaker.api.run({ do: 'new_design', width: 16, depth: 22 })
    planMaker.api.run({ do: 'add_room', kind: 'living', x: 3, y: 5 })

The same list works in Node, without a browser: see `js/api.js` and `tests/api.mjs`. No AI is connected.

## What it does not check

- The frame is checked for weight only. **Wind, earthquakes and the real soil are not checked.** This matters most for 3 and 4 floors.
- Plumbing and electricity follow common rules of thumb, not your local code.
- The free space around the house is 3 m at the street, 2 m at the back and 1.5 m at the sides. Your local rules may differ.

## How it works

- `js/plan.js`, `openings.js`, `furniture.js` make the ready layouts. `js/build.js` and `outline.js` handle houses drawn by hand. `js/model.js` keeps the changes.
- `js/inspect.js` checks the finished house without knowing how it was made.
- `js/structure.js`, `services.js`, `quantities.js` do the sums. `js/sheets.js`, `side.js`, `ents.js` draw the pages and the AutoCAD file.
- `js/house3d.js`, `pieces.js`, `scene.js` show the house with three.js (MIT, in `vendor`).
- `render/car.py` models the car. It writes `render/car.blend` for the photos and `js/carshape.js` for the 3D view.
- `server.py` serves the app and passes one photo at a time to `render/house.py`, which runs Blender in the background.

## Tests

    node tests/build.mjs 0-25       # random houses drawn by hand
    node tests/engineer.mjs         # structure, pipes and wires (also: garage, tall, sizes)
    node tests/sheets.mjs <dir>     # every drawing page and the AutoCAD file
    node tests/api.mjs              # the commands
    node tests/pieces.mjs           # every piece of furniture
    node tests/plots.mjs            # many lots and wishes
    python tests/build_ui.py <dir>  # builds a house in Chrome with the mouse (needs Playwright)
    python tests/browser.py <dir>   # uses the rest of the app in Chrome
    python tests/photo.py <dir>     # takes real photos (needs Blender)

## License

MIT. The Poppins font is under the SIL Open Font License (`fonts/OFL.txt`), and the models and textures for the photos are CC0.
