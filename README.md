# CodeMade

My personal website, visit [https://codemade.net/](https://codemade.net/)


## Running in preview
This is a 11ty powered website.

All the necessary dependencies can be installed by running

```
npm install
```

The website can then be served locally by running

```
npm run start
```

## Build and test

- `npm run build` bundles the site and vibelet JavaScript with esbuild and writes the static site to `_site2/`.
- `npm test` runs the vibelet logic tests directly in Node.js. `npm run test:webjq` runs just the webjq suite, whose engine fixtures use expected results verified against jq 1.7.

Each vibelet’s source lives in `assets/js/<slug>/`, with `ui.js` as the browser entry point. Eleventy rebuilds `assets/js/<slug>.js`. Tests in `tests/<slug>/*.unit.js` import the logic modules directly.
