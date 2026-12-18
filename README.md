# SK Screenshot Editor

React + TypeScript + Vite frontend with an Express backend.

## Run locally

1. Install Node.js (LTS).
2. In this folder run `npm install`.
3. Copy `.env.example` to `.env`.
4. Set a strong, unique `ADMIN_PASSWORD` and a long random `ADMIN_SESSION_SECRET` in `.env`.
5. Run `npm run dev` and open `http://localhost:5173`.

For production, run `npm run build` then `npm start`. Deploy the Node.js server; a static-only host will not run the admin/backend APIs.

## Important

The optional AI inpainting feature requires a compatible API URL and API key configured as server environment variables. OCR and local canvas editing are separate client-side features. Do not deploy with the example/default admin credentials.
