# LanschoolsucksOS

A LanschoolsucksOS-themed version of [BrowOS](https://github.com/picoskids/browos) v1.0.5.

The BrowOS build is unchanged. The theme is in `theme/`:

- `theme.css`: colors, dock, menu bar, windows, start screen
- `theme.js`: start screen, snow, edge glow, on-screen name
- `apps.js`: the extra apps (the list is at the top) and their windows
- `apps/`: Weather, Art Studio and Arcade
- `icons/`, `logo.png`, `wallpaper.jpg`: pictures

`index.html`, `index.svg`, the manifest and the icons were edited to match.

It has to be served from a website (https, or localhost). Opening `index.html` as a file will not work.

    python3 -m http.server 8000

Then open http://localhost:8000.
