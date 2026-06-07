# Treasure Map Prototype

Static HTML/CSS/JS prototype for the `SA 1.26.0` treasure-map event flow.

## Local preview

Run a simple static server from the repo root:

```powershell
python -m http.server 8000
```

Then open:

`http://localhost:8000/`

## GitHub Pages

This repo is prepared for GitHub Pages via GitHub Actions.

After pushing to GitHub:

1. Open the repository on GitHub.
2. Go to `Settings -> Pages`.
3. Under `Build and deployment`, choose `GitHub Actions`.
4. Push to the default branch again if GitHub does not start the workflow automatically.

The site will publish from the workflow in `.github/workflows/deploy-pages.yml`.

## Files

- `index.html`: entry page
- `styles.css`: shared styles
- `treasure-map.js`: game logic and interactions
