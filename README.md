# A3CFCN

The Roblox art portfolio at `/` links to A3CFCN Studio at `/app`. The ordered gallery is in `storefront/portfolio.json`. Portfolio sign-in and the membership screen for the ChatGPT plugin work with sales closed. The server never grants access from the checkout return URL or a legacy preview plan.

## Browser Studio

`/app` and `/plans` use the same Studio login. The customer sends the full account code to the owner, who checks the payment separately and issues a signed, account-specific key. Only the owner can approve free access. Web plans have no automatic renewal or payment processor. The Free plan includes three credits in its first month, then one per month. Pro allows 100 per month for $15.99 monthly or $155.88 yearly. Enterprise allows 500 per month for $74.99 monthly or $779.88 yearly. The term starts at issuance. Unused credits expire at each monthly anniversary in UTC.

The Docker deployment serves the portfolio and relays Studio requests to the owner's connected PC. The PC stores accounts, activation data and credit history. The gallery lives in the user's browser. A generated image stays available in PC memory briefly while the app retrieves it. Users should export important work.

With `A3CFCN_PC_MODE=relay` set in the Docker image, only signed requests from the paired PC can collect Studio work and deliver replies. Run one web instance. The relay holds pending requests in memory, and never needs the OpenAI key or the private collection. Keep the gallery online when the PC disconnects and pause sign-ins and generation. The public verification key is in `storefront/pc-public.json`. The corresponding private key must stay on the owner PC. Do not copy secrets, databases or licensed artwork into Git or container images.

The standalone backend needs the collection at `DATA_DIR/private/collection.bin`, the server secret `OPENAI_API_KEY` and a monthly usage allowance. Back up the private data directory before moving the backend. Do not enable the separate legacy Stripe workflow on the relay deployment.

The app reserves $0.06 per request against both the key's credit window and the server's UTC calendar month. It estimates final usage from reported tokens. Failed requests restore the credit and retain the cost reserve. This estimate cannot enforce a provider billing cap or guarantee a margin. Review provider usage and actual costs, including free trials. The separate legacy plugin billing configuration below has no effect on web plans.

## Legacy Studio on Windows

Open https://devexxing.xyz/app/windows in Chrome or Edge on Windows 10 or 11 x64. Download and extract the unsigned connector preview. Run it on the same PC and enter its eight-digit code on the site. Check the origin on the Windows prompt before approving. Activate with a device-specific A3R key and sign in to the local Codex CLI with your own eligible account. Keep the connector open while using Studio.

Studio uses local plan keys independently of plugin billing. The browser sends jobs directly to the Windows connector on 127.0.0.1 port 49352. Prompts and reference images are processed through the customer's Codex account. The gallery stays on that PC. The production connector accepts only the HTTPS origins devexxing.xyz and www.devexxing.xyz. Local development serves the UI without production pairing.

## Development

Use Node.js 22.13 or later. Run `npm ci`, `npm test` and `npm start`. Open http://127.0.0.1:3000/ or use `start.bat` on Windows. The tests use temporary databases, signed local webhook fixtures and a simulated Stripe account. No external payment is made.

## Hosting

Build from this directory using the Dockerfile and route the HTTPS host to port 8080. Keep one instance and mount a persistent volume at `/app/data` writable by the node user. Back up the SQLite database before replacing a container. Verify that a test login survives redeployment. Accounts use usernames and passwords. Email recovery is unavailable.

Leave `A3CFCN_SALES` off on the public site during testing. Use a private HTTPS test deployment with separate storage and test credentials. Store private values in the host's secret manager. Keep them out of GitHub, images and client code.

| Host setting | Value |
| --- | --- |
| `PUBLIC_ORIGIN` | Canonical HTTPS site origin, by default https://devexxing.xyz |
| `STRIPE_SECRET_KEY` | Restricted server key with access to create customers, create and read Checkout Sessions, create billing portal sessions and read prices, subscriptions, invoices, tax settings and registrations |
| `STRIPE_PRICE_ID` | Active recurring EUR price, 1000 cents per month with inclusive tax behavior |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for the event destination on the same Stripe account and mode |
| `A3CFCN_PRESETS` | Contents of the private one-line presets JSON from the site owner |
| `A3CFCN_SALES` | Set to `on` last, in the intended environment |

## Verify in test mode

1. Confirm the product tax category, head office, applicable registrations and inclusive price in Stripe Tax. The checkout requires active tax settings and at least one active registration. Configure the customer portal for payment method updates, invoices and cancellation at period end. Keep price and quantity changes disabled.
2. Point a Stripe webhook to the deployment’s `/stripe/webhook`. Select `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `invoice.payment_failed` and `customer.subscription.created`, `.updated` and `.deleted`. Set its signing secret on the host. The server rechecks current subscription and invoice state on each relevant event.
3. Set the private host values, enable sales there and test a subscription through Stripe Checkout. Verify a paid account can download the connector and open the billing portal. Verify an unpaid account cannot. Do not mix test and production accounts or databases.
4. The connector targets `https://devexxing.xyz/mcp`. For staging use a separate copy of the connector with all endpoint origins in `.mcp.json` set to the staging origin. Import on a ChatGPT account with plugin support. Authorize the connection, request a thumbnail, replace the connection, disconnect it and test cancellation. The allowed OAuth redirect is `https://chatgpt.com/connector_platform_oauth_redirect`.
5. Before any separately approved live rollout, verify production storage, live tax settings, the live price, credentials and webhook separately. Test end to end before advertising availability.

## Access model

The ZIP is a thin client. Its source is public. Art direction comes from the authenticated server and image creation takes place in ChatGPT where available. Never distribute earlier standalone builds or private presets. A copied client still needs an active membership. Only one linked OAuth session is stored per account. Signing out of the website leaves the connection intact until disconnected, replaced or revoked. Paid status is cached for up to one minute between requests and refreshed on billing events. Treat shared passwords, copied results, refunds and disputes as separate account support issues. The service has no automated refund or dispute policy.
