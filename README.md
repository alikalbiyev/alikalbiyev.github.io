# alikalbiyev.github.io
My Personal Portfolio Website

## Local development

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. In Windows PowerShell, use `npm.cmd` if script execution blocks `npm`.

## Production build

Run `npm run build` to generate the static files in `dist/`. Use `npm run preview` to check the build locally. Publish the contents of `dist/` to GitHub Pages.

Register each new page in `src/layout.js` to include it in the navigation and build. Use relative links between pages.

## World movement

Decorative scenery is passable by default. Set `decorativeCollisions: true` in the `createNavigation` call in `src/planet/view.js` to enable scenery collisions. Buildings and water keep their boundaries with either setting.
