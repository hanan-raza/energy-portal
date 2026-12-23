# ADR 002: Sign in through the BFF, tokens stay on the server

**Status:** accepted

## Context

The portal shows personal data: a customer's contracts, invoices and 15-minute consumption, which reveals when somebody is at home. It needs a real sign-in with two kinds of user. Staff of the supplier see every customer and the EDIFACT inbox; a customer sees only their own account.

The usual single-page set-up has the React app run the OpenID Connect flow itself and keep the access token in the browser (memory or storage), sending it as a bearer token. Any script on the page (an injected one, or a compromised npm package) can then read the token and use it elsewhere until it expires.

## Decision

- **Keycloak** is the identity provider (in compose, with a realm file that is imported on start: roles `staff` and `customer`, a `customer_id` user attribute linking a login to a billing customer, three demo users).
- **The BFF is the OpenID Connect client** (confidential, authorization code + PKCE). The browser only ever gets an encrypted, `HttpOnly`, `SameSite=Lax` session cookie. The access and refresh tokens are dropped after sign-in because the BFF calls no API with them; only the ID token is kept, for a sign-out without a confirmation page.
- **API calls are never redirected.** Without a session they get 401, without the role 403, both as problem JSON. Only `GET /bff/auth/login` starts the redirect to Keycloak; the React app shows a sign-in page when `/bff/auth/me` answers 401.
- **Authorization is in the BFF, not the UI.** A fallback policy requires a signed-in user with a known role on every endpoint. Customer data endpoints carry `[OwnDataOnly]`: a customer may only read their own customer key, the market locations of their own contracts, and invoices of their own contracts. Anything else answers the same 404 as a key that does not exist, so a customer cannot even find out which keys exist. The UI's role menus are only convenience.
- **Sign-out is a POST** (a link could be triggered by another site), and ends the Keycloak session too.

## Consequences

- No token is reachable from JavaScript; a stolen cookie works only through this BFF, and `SameSite=Lax` keeps other sites from sending it with a POST.
- The BFF needs a client secret and keeps session state in the cookie, encrypted with ASP.NET Core Data Protection keys; compose keeps those keys in a volume, so a rebuild does not sign everyone out. With more than one BFF instance the keys must be shared.
- Checking a market location or invoice against the customer's contracts costs a billing-engine call; it is cached for a minute per customer.
- The demo runs over plain HTTP with `RequireHttpsMetadata=false` and Keycloak in dev mode. A production set-up needs HTTPS (the cookie would then be `Secure` automatically), a real Keycloak database and secrets outside the compose file.
