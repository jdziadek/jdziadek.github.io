# Loboo Games

[Loboo Games](https://loboogames.com/) serves the studio website and the English and Polish Dead Fuse pages from the repository root. GitHub Pages uses the `codex/dead-fuse-pages` branch and `.nojekyll` serves the files directly.

## Local preview

From the repository root, run `python -m http.server 8000 --bind 127.0.0.1`. Open `http://127.0.0.1:8000/dead-fuse/` or `http://127.0.0.1:8000/pl/dead-fuse/`.

The game pages share styles, motion code, and media in `assets/dead-fuse/`. The HTML and optimized media are ready to serve directly. The font licenses are in `assets/dead-fuse/fonty/`.

Each language has a single HTML file for its page copy and sharing metadata in `dead-fuse/index.html` or `pl/dead-fuse/index.html`.
