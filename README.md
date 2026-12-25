# Lucknow: Nawabi Streets

A fan-made open-world browser game on the real map of Lucknow. Drive an auto rickshaw, pick up chai orders at famous places, deliver them before the timer runs out, and find the city's landmarks.

A fan project inspired by the idea of *Kanpur: Bhaukaal City*. All code, models and text here are new and original.

**Play online:** https://patelabhay550.github.io/lucknow-game/

The site is rebuilt and published by the GitHub Actions workflow `.github/workflows/static.yml` on every push to `main`.

## Play locally

```bash
npm install
npm run dev      # open the printed local URL
npm run build    # production build in dist/
```

You need Node.js 20 or newer. The game runs on a laptop or desktop with a keyboard. On a phone or tablet, touch buttons appear on screen: steer left and right, GO, BRAKE and RESET.

## Controls

| Key | Action |
| --- | --- |
| W / S or arrow up / down | accelerate, brake and reverse |
| A / D or arrow left / right | steer |
| Space | handbrake |
| R | back on the road |
| Esc / P | pause |
| On-screen buttons (phone) | ◀ ▶ steer, GO accelerate, BRAKE slow down and reverse, RESET back on the road |

## What is in the game

- Real Lucknow roads, Gomti river, parks, rail lines and some building footprints, all from OpenStreetMap for the central city (about 11 km x 7 km around Hazratganj, the old city, Charbagh, Gomti Nagar and the Cantonment).
- 12 landmarks with 3D models: Rumi Darwaza, Bara Imambara, Chhota Imambara, Husainabad Clock Tower, Charbagh Railway Station, Hazratganj, Ambedkar Memorial Park, The Residency, La Martiniere College, Lucknow Zoo, Dilkusha Kothi, Shah Najaf Imambara.
- The city is filled with 3D models: buildings with window fronts and flat roofs, trees and palms, street lamps, parked cars, auto rickshaws and buses, cows, people, and lane markings on main roads. All models are built in code, so the game loads no model files.
- Chai order missions with a timer, rewards and tips, a round minimap, and landmark discovery facts.
- Extra buildings along smaller roads are generated filler to fill gaps in the map data. They are not survey data.

## Project layout

```
index.html            page shell and HUD markup
src/main.js           game loop, driving, missions, HUD, camera, touch buttons
src/world.js          builds the 3D world (roads, river, parks, rails, buildings, lane markings) and collision
src/landmarks.js      procedural 3D landmark models and labels
src/props.js          procedural 3D models for trees, lamps, vehicles, cows and people
src/minimap.js        prerendered minimap and live markers
src/style.css         UI styles
public/data/lucknow.json   generated game map data (see below)
scripts/fetch-data.sh      downloads OpenStreetMap extracts into scripts/raw
scripts/fetch-buildings.sh downloads building footprints in tiles
scripts/build-data.mjs     converts raw extracts into public/data/lucknow.json
.github/workflows/build-lucknow-data.yml  runs the pipeline and commits the map data
.github/workflows/static.yml               builds the game and deploys it to GitHub Pages
```

## Map data pipeline

`public/data/lucknow.json` is generated, not edited by hand. On a push that changes `scripts/`, the workflow fetches the raw OpenStreetMap data for central Lucknow from the Overpass API, runs `node scripts/build-data.mjs` (no npm packages needed), and commits the result back with the message "Update generated map data [skip data]".

To rebuild by hand:

```bash
bash scripts/fetch-data.sh
node scripts/build-data.mjs
```

## Credits and licence

- Roads, buildings, water, landuse and rail: (c) OpenStreetMap contributors, Open Database Licence (ODbL) 1.0, https://www.openstreetmap.org/copyright
- Generated filler buildings, landmark models, game code and writing: original work for this project.
- 3D rendering: three.js, MIT licence, https://threejs.org

The project code is provided as is for personal and educational use. The map data keeps the ODbL terms above.
