# SecurityGate

The mandatory enrolment checklist that stands between a new account and the product; nothing else is reachable until all three steps are verified (AAL2).

- Steps are fixed and ordered: Passkey (WebAuthn), Authenticator app (TOTP), Recovery codes. No skip, no "later".
- Done steps: `ok` mark and "Verified". The current step: `vault` border on `vault-soft`. Pending: neutral.
- The level badge reads AAL1 (`warn`) until complete, then AAL2 (`vault`) and the gate dissolves.
- Say what unlocks, never why security matters.

Consumer provides: each step's state (done / current / pending), the device or method used, and one primary action for the current step.
