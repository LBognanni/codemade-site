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

- `npm run build` bundles the site and webjq JavaScript with esbuild and writes the static site to `_site2/`.
- `npm test` runs the webjq engine and JSON input tests directly in Node.js. The engine fixtures use expected results verified against jq 1.7.

webjq’s JavaScript source is in `assets/js/webjq/`; the generated `assets/js/webjq.js` is rebuilt by Eleventy.
