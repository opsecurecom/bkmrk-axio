# Security

The owner key grants access to all invitation records and reporting. In local development protect .pulse-owner.txt with your OS account permissions. Never include it in a source distribution, support ticket or public folder. In production use PULSE_ADMIN_KEY with at least 32 random characters. Restart the API to rotate it. The panel requests this key on each page load and keeps it in memory only. Use a private HTTPS proxy or an SSH tunnel for remote access.

Use independent keys for the legacy operator API, owner panel, and PostgreSQL. Revoke compromised invites. Replace exposed Telegram tokens in BotFather. The encrypted token depends on the owner key and must be configured again after key rotation. Telegram receives only disclosed Pulse event information. Saved items are retained separately from the activity log. No personal Discord authentication is accepted.

Report issues privately with credentials, post contents and identifiers redacted.


The owner can retrieve newly issued invitation credentials with Copy code. Their encrypted copies depend on the same owner key as the bot token. Changing that key disables retrieval of existing encrypted codes, while their verification digests remain valid until revoked. Older digest-only invitations cannot be retrieved unless the matching original local first-invite file exists. Protect that file as a credential. Revocation removes the database copy and blocks further logins. The short invite reference is for reporting only. Treat Telegram pairing links as private and open them only in your own account.
