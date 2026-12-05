# Campus Connect API

## Deploy on Render

Create a **Web Service** on Render and use the `backend` folder as the service root.

- **Runtime:** Python 3
- **Build command:** `pip install -r requirements.txt`
- **Start command:** `gunicorn --bind 0.0.0.0:$PORT app:app`

Add these environment variables in Render's dashboard:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

Do not upload `.env`; it is ignored by `.gitignore`. Render supplies `PORT` automatically.

The health check URL can be `/`.
