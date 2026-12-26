# Priya Dream Kitchen

Admin site for recipes, plus one 3D page that shows each guest the dishes they cooked.

## Start it on this computer
Double-click `start.bat` (needs Node.js 18 or newer), or run `node server.js`.
Then open http://localhost:4173. The first time, choose an admin password.

## How guest links work
`Make link` saves the guest name and the chosen recipes. The same `guest.html` page reads that and shows the right dishes, so no new page file is made. If you correct a recipe, every link that uses it is corrected too.

## Putting it online
Use a Node.js host that keeps files on disk (a small VPS, or a service with a volume).
- `ADMIN_PASSWORD`: set this. The admin site stays locked online without it.
- `DATA_DIR`: the folder that is kept between restarts. It holds `db.json`, which has all recipes and links. Back it up.
- `PORT`: set by most hosts. The default is 4173.

## Files
- `server.js`: the site and its data. `seed.js`: the demo recipes for a first run.
- `public/items.js`: ingredients, measures and colours. `public/models.js`: the 3D shapes. `public/surface.js`: the realistic surface textures. `public/lib`: the 3D engine and room lighting (needed, do not delete).
- `public/scene.js`: the cooking animation. `public/guest.*` and `public/admin.*`: the two pages.
- `data/db.json`: your real recipes and guest links.

Forgot the password? Stop the site, set `"password": null` in `data/db.json`, and start it again.
