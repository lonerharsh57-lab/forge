# Forge for iPhone
Static, installable web app using the Forge 4.0 workout engine and interface. The web build is local-first. It does not connect to the older Forge website's account or cloud journal. Export your prior journal as JSON and import it from Settings → Journal & backups. Exports do not include progress photos.
 
## Deploy
In Vercel, import the Forge GitHub repository, set the root directory to `forge-ios`, choose the Other framework preset, and deploy. No build or environment variables are required. The public directory contains the full app. Do not commit personal backup files or photos.
 
## Use on iPhone
Visit the production URL in Safari, sign in only if your Vercel deployment requires access, and choose Share → Add to Home Screen. When available, enable Open as Web App. Launch once online to cache the assets. Go to Settings to configure your training plan and import/restore backups.
 
## Storage
LocalStorage holds the validated current snapshot and IndexedDB records the latest 80 versions and private photos. Keep separate JSON backups in Files or iCloud Drive. Data is stored per browser/app origin. Clearing website data, uninstalling the app, storage pressure, and device loss can remove records. A stale window is stopped from silently replacing a newer local snapshot. The static deployment does not transmit workout data and has no automatic account sync. Export/merge JSON between devices. 
