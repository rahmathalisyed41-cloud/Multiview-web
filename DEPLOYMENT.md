# Deployment Guide — MultiView Video Browser

This application is a static React + Vite SPA powered by the official YouTube IFrame Player API. It requires no backend server or secret keys to deploy.

## Local Build Verification

```bash
npm install
npm run lint
npm run build
```

The production bundle is generated in `dist/`.

## Option 1: Vercel

`vercel.json` is included in the project root.

1. Install Vercel CLI or import the repository in the Vercel dashboard.
2. Deploy with:
   ```bash
   npx vercel --prod
   ```

## Option 2: Netlify

`netlify.toml` is included in the project root.

1. Connect your Git repository in Netlify, or deploy via CLI:
   ```bash
   npm run build
   npx netlify-cli deploy --prod --dir=dist
   ```

## Option 3: Firebase Hosting

`firebase.json` is included in the project root.

1. Install Firebase CLI and sign in:
   ```bash
   npm install -g firebase-tools
   firebase login
   ```
2. Associate your Firebase project (`firebase use --add`) and deploy:
   ```bash
   npm run build
   firebase deploy --only hosting
   ```
