# Authentication and recovery security

The learner-password Edge Function wraps Supabase Auth. A signed-in owner authorizes initial setup. A restricted service-role RPC resolves the public ID to that owner's Auth user. Passwords are submitted to Auth over the server connection and Auth manages password storage. A learner without a personal email uses an internal nondeliverable Auth alias. The client receives its normal Auth session after successful sign-in. Deploy the public endpoint over HTTPS and retain the service-role key in the function environment.

The private lookup accepts only service-role calls. Setup verifies the current access token with Auth and requires the learner role. Existing passwords are verified before a change. A short enrollment lease serializes initial password updates across concurrent requests. Failed sign-in returns a generic credential error. Bounded database buckets throttle attempts per learner code or setup actor. Learners who share a rate-limit bucket may occasionally need to retry later.

Reset requires the learner ID and private recovery proof. The server consumes the verifier and records the reset-authorization time before calling Auth. If that later call fails, the proof has already been consumed. Another authorized recovery path or an existing session is required. After resetting, issue a fresh optional recovery card in Settings. Mentor assistance requires prior designation and ownership verification. Workspace membership alone grants no recovery authority.

Local QA used generated secrets in process memory and disposable origin storage. Saved reports contain assertion descriptions and an empty form. The normal exposed credential is the public learner ID. The app never displays an existing password.

Supabase documents the [password grant](https://supabase.com/docs/reference/javascript/auth-signinwithpassword) and the [server-side user update](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid).
