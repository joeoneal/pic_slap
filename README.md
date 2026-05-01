# PhotoSlap

PhotoSlap is a small web app for turning uploaded images into a playful desktop of draggable, rotatable Polaroid-style photos. Select one or more photos, slap them onto the desk, drag them into place, and hold Shift while dragging to rotate them.

The project uses a Flask server with a SQLite database to store uploaded photo metadata, including position, rotation, and stacking order. The frontend is a simple HTML, CSS, and JavaScript interface that talks to the server through JSON API endpoints for loading photos, uploading new images, saving layout changes, and clearing the desk.

## Screenshot

<img src="assets/Screenshot%202026-04-30%20at%2023.29.45.png" alt="PhotoSlap app showing a wooden desk with Polaroid-style photos" width="720">

## Project Structure

- `client/` contains the browser UI.
- `server/` contains the Flask app, SQLite database, and uploaded photos.
- `assets/` contains project media used in this README.

## Running Locally

From the project root, run:

```bash
python server/app.py
```

Then open `http://localhost:5000` in your browser.
