# Learner ID and password

Choose **Create profile**, enter a display name and choose a password. BAYA displays a permanent ID that can be copied immediately or later in Settings. **Sign in** asks for the ID and password. A learner who starts offline can choose **Learn on this device only** and later use **Set password** from that same profile. First-time registration and restoration require a connection to Supabase.

The public ID reuses the unique private recovery table column. It starts with BAYA- and has twelve hexadecimal digits from a random UUID. A uniqueness constraint and allocation retry handle collisions. The original profile UUID continues to own every attempt and membership. Repeated registration by the same authenticated owner returns the same ID. A learner can change their display name or password independently of this ID.

After sign-in, enter the mentor's workspace code once. The server attaches the authenticated learner and returns the existing request or membership on a retry. Regular signup and joining require no email, private recovery card, phone, roster or student number.
