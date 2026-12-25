# eric

A garden planner: lay out beds and plants, start seeds in trays, and plan a season's sowing dates from your frost dates.

```sh
npm install
npm run dev
```

## Season plan

The 📅 button opens the Plan screen. Give it your frost dates (from your location, your USDA zone, or typed in) and add crops, and it dates when to order, sow, harden off, and plant each one, as a list or a calendar. Plans are saved in the browser, and can be downloaded as `.plan` files.

## `packages/planner`

The dating rules, crop timing, and frost station data behind the Plan screen. The station file is built from NOAA and USDA downloads (cached in `.cache/`), and rebuilt with:

```sh
node packages/planner/scripts/build-frost-stations.mjs
```

[`docs/behavior.md`](docs/behavior.md) describes how the app behaves, and [`docs/TODO.md`](docs/TODO.md) lists what's left.
