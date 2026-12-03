# Manual two-account checks (preview, two browsers)
1. A signs up, finishes onboarding (consent), creates a space, invites B's email. Creates one private and one shared memory.
2. C (third account) opens A's invite link -> "Pozvánka není platná".
3. B signs up, consents, opens the link -> joins. B sees only the shared memory. Opening the link again fails.
4. A: Settings -> turn off "Ukládání osobních dat". B refreshes -> the shared memory disappears. A cannot add entries. Settings shows the change under "Historie souhlasů"; Audit shows the revocation and sign-in/out events without any text content.
5. B: Settings -> delete data. A's own memories and audit stay unchanged; B's audit (also the deletion's own events) and consent history are gone; no statistics anywhere. Running delete again shows no error.