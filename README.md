# Priya Dream Kitchen

Admin site for recipes, plus one 3D page that shows each guest the dishes they cooked.

## Start it on this computer
Double-click `start.bat` (needs Node.js 18 or newer), or run `node server.js`.
Then open http://localhost:4173. The first time, choose an admin password.

## How guest links work
`Make link` saves the guest name and the chosen recipes. The same `guest.html` page reads that and shows the right dishes, so no new page file is made. If you correct a recipe, every link that uses it is corrected too.

## Putting it online (Cloudflare Workers + D1)
This repo is ready to deploy on Cloudflare using **Workers with Static Assets** and a **D1** database (free tier supported).

1. **Install/sign in to Wrangler:**
   ```bash
   npx wrangler login
   ```
2. **Create the D1 database:**
   ```bash
   npx wrangler d1 create priya-dream-kitchen
   ```
   Copy the `database_id` printed in the terminal and replace `REPLACE_WITH_YOUR_D1_DATABASE_ID` in `wrangler.jsonc`.
3. **Create the tables in D1:**
   ```bash
   npm run cf:db:init:remote
   ```
4. **(Optional) Import your existing `data/db.json` recipes & guest links:**
   ```bash
   npm run cf:export
   npx wrangler d1 execute priya-dream-kitchen --remote --file=./seed-data.sql
   ```
   If you skip this, the Worker automatically seeds the default recipes on the first request.
5. **Set your admin password:**
   ```bash
   npx wrangler secret put ADMIN_PASSWORD
   ```
6. **Deploy:**
   ```bash
   npm run cf:deploy
   ```

For local Cloudflare testing before deploying:
1. Create a `.dev.vars` file with `ADMIN_PASSWORD=your-password-here`.
2. Run `npm run cf:db:init:local`.
3. Run `npm run cf:dev`.

## Putting it online (Node.js host)
You can still use any Node.js host that keeps files on disk (a small VPS, or a service with a volume):
- `ADMIN_PASSWORD`: set this. The admin site stays locked online without it.
- `DATA_DIR`: the folder that is kept between restarts. It holds `db.json`, which has all recipes and links. Back it up.
- `PORT`: set by most hosts. The default is 4173.

## Files
- `server.js`: the site and its data. `seed.js`: the demo recipes for a first run.
- `public/items.js`: ingredients, measures and colours. `public/models.js`: the 3D shapes. `public/surface.js`: the realistic surface textures. `public/cook.js`: timers, sounds and reading aloud. `public/lib`: the 3D engine and room lighting (needed, do not delete).
- `public/scene.js`: the cooking animation. `public/guest.*` and `public/admin.*`: the two pages.
- `data/db.json`: your real recipes and guest links.

Forgot the password? Stop the site, set `"password": null` in `data/db.json`, and start it again.
