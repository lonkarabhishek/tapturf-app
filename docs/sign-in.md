# Sign-in in the app: what works, what needs Abhishek

## Google (fix needed: 2 minutes in Supabase, by you)
Why it fails: after Google, Supabase sends the phone back only to addresses on its allowed list. The app's addresses are not on it, so Supabase sends the browser to tapturf.in instead and the app never hears back ("Sign-in did not come back"). The app's code is fine; I can't change Supabase's sign-in settings (your rule), so this one is yours:

1. supabase.com, open the TapTurf project.
2. Authentication, then URL Configuration.
3. Under Redirect URLs, Add URL: `exp://**` (Expo Go, every address it uses). Save.
4. Add URL: `tapturf://**` (the TestFlight and store app). Save.
5. Leave the Site URL as it is.
Then in the app: Me tab, sign in, pick your Google account. It should come straight back signed in.
[Unverified] `**` is Supabase's "anything" pattern; if it refuses it, send me a screenshot and I'll give the exact addresses instead.

## Sign in with Apple (built in the app, switched off until two things are done)
Apple requires it in any app that offers Google sign-in. The app part is built: on an iPhone the sign-in prompt offers "Continue with Apple" or "Continue with Google", and the first screen shows Apple's own button. Android stays Google only. It stays hidden (`APPLE_SIGN_IN_READY` in src/lib/auth.ts) until:

A. Supabase accepts Apple (by you, 2 minutes):
1. Supabase, TapTurf project, Authentication, Sign In / Providers, Apple.
2. Turn it on.
3. Client IDs: `in.tapturf.app,host.exp.Exponent` (the first is the real app, the second lets it work inside Expo Go for testing).
4. Secret key: leave empty. [Unverified] Supabase needs it only for Apple sign-in on a website, not for the phone's own Apple sheet; if Save refuses without it, tell me and I'll walk you through making one in the Apple Developer site.
5. Save.

B. TapTurf's website and database accept Apple sign-ins (needs your yes, by name): today every account route accepts Google sign-ins only (website `lib/account/identity.ts`: the account must have Google among its providers; database `private._caller_key`: the same rule). An Apple sign-in would be refused everywhere. The change:
- Website: a third kind of sign-in, Apple, next to phone and Google: a Supabase session whose providers include apple counts, with the name Apple gave (first sign-in only) and the email Apple gives (often a private relay address).
- Database: the same rule in `private._caller_key` (one function made again, guarded by its md5, as the site's other replacements are).
- A new Apple account gets a TapTurf account the same way a new Google one does. No emails go to an Apple address until that is decided separately (the email setup sends only to Google-confirmed addresses today).
- Privacy page: one line that you can sign in with Apple, and that Apple may give us a relay email.
- Deployed with the next website deploy, the database file applied after it is READY.
Once A and B are done I switch the button on and publish.
