# A3CFCN

A public Roblox art portfolio and an account-based subscription for the A3CFCN ChatGPT connector. The portfolio is available at `/` and `/app`. The ordered gallery is in `storefront/portfolio.json`. Public sign-in and the membership screen work with sales closed. The server never grants access from the checkout return URL or a legacy preview plan.

## Development

Use Node.js 22.13 or later. Run `npm ci`, `npm test` and `npm start`. Open http://127.0.0.1:3000/ or use `start.bat` on Windows. The tests use temporary databases, signed local webhook fixtures and a simulated Stripe account. No external payment is made.

## Hosting

Build from this directory using the Dockerfile and route the HTTPS host to port 8080. Use a single application instance. Accounts use usernames and passwords. Email recovery is unavailable.

On hosts with temporary disk storage, set `A3CFCN_DATABASE_URL` to a private PostgreSQL connection URL in the hosting dashboard before accepting payments. Use a dedicated database with a valid TLS certificate. The server creates its tables there and stops if it cannot connect. Without that setting, development uses SQLite at `DATA_DIR`. For persistent SQLite hosting, mount a durable volume at `/app/data` writable by the node user. A Docker volume declaration alone does not guarantee persistence on a managed host.

Changing the storage setting does not copy an existing database. Back up the existing database and migrate accounts before switching a populated installation. Verify that a test login and membership survive a redeployment before allowing new sales.

Leave `A3CFCN_SALES` off on the public site during testing. Use a private HTTPS test deployment with separate storage and test credentials. The public domain rejects sandbox credentials. Store private values in the host's secret manager. Keep them out of GitHub, images and client code.

| Host setting | Value |
| --- | --- |
| `PUBLIC_ORIGIN` | Canonical HTTPS site origin, by default https://devexxing.xyz |
| `STRIPE_SECRET_KEY` | Restricted server key with access to create customers, create and read Checkout Sessions, create billing portal sessions and read products, prices, subscriptions, invoices, tax settings and registrations |
| `STRIPE_PRICE_ID` | Active recurring EUR price, 1000 cents per month with inclusive tax behavior |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for the event destination on the same Stripe account and mode |
| `A3CFCN_PRESETS` | Contents of the private one-line presets JSON from the site owner |
| `A3CFCN_SALES` | Set to `on` last, in the intended environment. Turning it off pauses new checkout requests while preserving existing access. |

## Verify in test mode

1. Confirm the product tax category, head office, applicable registrations and inclusive price in Stripe Tax. The checkout requires active tax settings and at least one active registration. Configure the customer portal for payment method updates, invoices and cancellation at period end. Keep price and quantity changes disabled.
2. Point a Stripe webhook to the deployment’s `/stripe/webhook`. Select `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `invoice.payment_failed` and `customer.subscription.created`, `.updated` and `.deleted`. Set its signing secret on the host. The server rechecks current subscription and invoice state on each relevant event.
3. Set the private host values, enable sales there and test a subscription through Stripe Checkout. Verify a paid account can download the connector and open the billing portal. Verify an unpaid account cannot. Do not mix test and production accounts or databases.
4. The connector targets `https://devexxing.xyz/mcp`. For staging use a separate copy of the connector with all endpoint origins in `.mcp.json` set to the staging origin. Import on a ChatGPT account with plugin support. Authorize the connection, request a thumbnail, replace the connection, disconnect it and test cancellation. The allowed OAuth redirect is `https://chatgpt.com/connector_platform_oauth_redirect`.
5. Before any separately approved live rollout, verify production storage, live tax settings, the live price, credentials and webhook separately. Test end to end before advertising availability.

## Access model

The ZIP is a thin client. Its source is public. Art direction comes from the authenticated server and image creation takes place in ChatGPT where available. Never distribute earlier standalone builds or private presets. A copied client still needs an active membership. Only one linked OAuth session is stored per account. Signing out of the website leaves the connection intact until disconnected, replaced or revoked. Paid status is cached for up to one minute between requests and refreshed on billing events. Treat shared passwords, copied results, refunds and disputes as separate account support issues. The service has no automated refund or dispute policy.
