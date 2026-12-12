# StepUpDialog

Fresh proof of presence before a high-risk action, even in an AAL2 session.

- Opens for: revealing or copying `.env` values, triggering a restore, creating an MCP token, pairing a device. Nothing else.
- Head on `vault-soft` with the lock. Body restates the exact action and object. Passkey first; TOTP code as fallback; recovery code behind a link.
- The confirm button names the action ("Restore database") and stays disabled until verification succeeds; it is `dt-btn-danger` only for destructive actions, `dt-btn-primary` otherwise.
- A successful step-up is valid for 5 minutes for the same action class.

Consumer provides: the action sentence, the confirm label and variant, and the verify handlers.
