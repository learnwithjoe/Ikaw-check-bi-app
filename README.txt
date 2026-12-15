IKAW CHECK BI — By Teacher. For Teachers.
Phone app package (installable web app, works offline)

WHAT'S IN THIS FOLDER
  index.html            the app
  sw.js                 lets the app work offline after the first visit
  manifest.webmanifest  app name, icon and colors for "Install app"
  jspdf.umd.min.js      makes the answer-sheet PDF (included so it works offline)
  icons/                app icons

STEP 1 — PUT IT ONLINE FOR FREE (GitHub Pages, about 5 minutes)
  1. Sign in at github.com (create a free account if you don't have one).
  2. Click "+" > "New repository". Name it ikaw-check-bi, set it to Public, then click Create.
  3. Click "uploading an existing file". Drag in EVERYTHING inside this folder,
     including the icons folder. Click "Commit changes".
  4. Open Settings > Pages. Under "Build and deployment", choose
     Source: Deploy from a branch, Branch: main, Folder: / (root). Click Save.
  5. Wait 1–2 minutes. Your app is live at:
        https://YOUR-USERNAME.github.io/ikaw-check-bi/

STEP 2 — INSTALL IT ON A PHONE
  Android (Chrome): open the link, tap the ⋮ menu, then "Install app" or "Add to Home screen".
  iPhone (Safari):  open the link, tap Share, then "Add to Home Screen".
  It opens full screen with its own icon and keeps working without internet.
  Share the same link with co-teachers so they can install it too.

STEP 3 (OPTIONAL) — MAKE AN ANDROID APK FILE
  1. Go to pwabuilder.com and paste your GitHub Pages link.
  2. Choose "Package for stores", then Android, then download the package.
  3. The download has an .apk file you can install on Android phones.
     Publishing on Google Play needs a Google Play developer account (one-time fee).

UPDATING THE APP LATER
  Upload the new index.html to the same repository. In sw.js, change
  'ikaw-check-bi-v1' to 'ikaw-check-bi-v2' so phones pick up the new version.

PRIVACY
  Photos of answer sheets are read on the phone itself. Nothing is uploaded.
  Results stay until the app is closed, so download the CSV first.
