# Plateful privacy

Plateful is a sample app. This describes what the app in this repository does with data.

- **On this phone.** Your profile, meals, weigh-ins, water and coach chat are stored on the device. Demo mode never leaves the phone.
- **Meal photos and descriptions.** When you scan a meal, the photo is resized to 1024 px and sent to the `analyze-meal` Edge Function. That function passes it to the AI provider the project owner configured, to estimate nutrition. The provider key lives only in the function's secrets. The photo is not kept by the function.
- **Coach.** Each message to the coach is sent with today's totals, your targets and the names of today's meals, so the answer can use your numbers. Nothing else from your log is sent.
- **Sync (optional).** If you sign in with Apple or Google, meals, weigh-ins, water and your profile are copied to the app's Supabase project. Photos go to a private storage bucket. Row Level Security limits every row and photo to your account.
- **Deleting your data.** Settings has a "Delete account" action. It removes the account and, by cascade, every row and photo stored with it.
- **Purchases.** Subscriptions are handled by the App Store or Google Play through RevenueCat. Plateful never sees payment details.
- **Barcode lookups.** Barcodes are looked up in Open Food Facts. Only the barcode number is sent.
- **No tracking.** No analytics or advertising SDKs.
- **Not medical advice.** Estimates and suggestions are general nutrition guidance, not medical advice. Plateful is meant for adults and will not set calorie targets below a safe minimum.
