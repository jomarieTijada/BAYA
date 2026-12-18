# learner recovery security

A public Learner ID is shareable. The separate private recovery string contains two random UUIDs stripped of punctuation. The database stores a SHA-256 verifier. Card rotation replaces the verifier. Treat a downloaded card as a password. Rotation affects future recovery and does not itself sign out previously recovered devices.

The recovery RPC accepts a fresh anonymous learner subject. It verifies the credential before adding a binding and refuses to repurpose a subject with its own established membership or card. The database limits attempts per caller and per target in 15-minute windows. The UI masks the secret and permits intentional display or download when issuing a card.

Mentor assistance requires learner designation, an active membership and workspace ownership. The temporary credential expires after 15 minutes, is single-use and can be revoked. Removing the member invalidates outstanding assistance. Individual enrollment tickets are separate from recovery and still require mentor approval. Neither grant gives a mentor direct access to a learner's private backup.

Supabase anonymous sign-in still issues an authenticated session, so account isolation depends on the resolved owner and RPC checks. The browser receives the publishable key. Local QA admin credentials are used only by the Node harness. [Supabase anonymous sign-ins](https://supabase.com/docs/guides/auth/auth-anonymous)

