# CampusLoop frontend

React + Vite frontend for the Campus Connect event API.

The app intentionally has no authentication or authorization. It uses the selected
database identity only as the `user_id` sent to the public API.

## Local development

```bash
npm install
npm run dev
```

## Deploy on Render

Create a Static Site with `frontend` as the root directory:

- Build command: `npm install && npm run build`
- Publish directory: `dist`

The app connects only to:

`https://campus-connect-stqg.onrender.com`
