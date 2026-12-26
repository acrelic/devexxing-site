# A3CFCN

Roblox Thumbnail Studio runs at `/` and `/app`. Pick a scene or upload an image, customize the design and export a PNG. Guests keep work in the current browser. Registered artists get a private gallery of up to 100 projects.

The editor remixes local artwork. It does not call an AI service. Plans, credit packs and receipts are previews. No card details are collected and no money changes hands.

## Local development

Use Node.js 22.13 or later. Run `npm ci`, then `npm start` and open http://127.0.0.1:3000/. On Windows, `start.bat` handles startup. Run `npm test` to exercise the server using a temporary database.

## Docker deployment

Build from the repository root with the included Dockerfile. The default container port is 8080. Forward the public HTTPS host to the container, preserving the Host header. If your proxy changes that header, set `PUBLIC_ORIGIN` to the canonical HTTPS origin.

Mount a persistent, writable volume at `/app/data` for the node user. The app stores accounts, sessions, saved artwork and preview billing history together in SQLite. Use one running instance per database, monitor disk usage and back up the volume. Replacing an unmounted container can lose account data. Never commit the database or expose the data directory as static files.

```sh
docker build -t a3cfcn .
docker run --rm -p 127.0.0.1:8080:8080 -v a3cfcn-data:/app/data a3cfcn
```

The account system uses usernames and passwords. It has no email recovery. New accounts start on Free and can try the Studio plan through the preview checkout.
