# Trace

React and Vite workspace with React Router, a collapsible sidebar, and Firebase initialization.

## Run locally

1. Fill in the Firebase values in .env. The same variable names are listed in .env.example.
2. Run npm install.
3. Run npm run dev.

Routes include /today, /weekly-tracker, /activity, /templates, /history, and /settings. Pages currently contain placeholder content.

Firebase Auth and Firestore are exported from src/firebase.js. They are null until the required configuration is provided. Vite exposes VITE_ variables to the browser, so do not put private credentials in them.
