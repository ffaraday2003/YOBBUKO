# YOBBUKO mobile starter

This Expo app is the first code scaffold for the customer/rider mobile experience.

## Requirements
- Node.js LTS
- npm
- Expo Go for a quick device preview, or native build tooling for device builds

## Setup
1. Copy `.env.example` to `.env`.
2. Set the Supabase project URL and public anon key for a dedicated development/staging project.
3. Install dependencies with `npm install`.
4. Run `npm start` and scan the QR code with Expo Go.

## Current state
- French-first YOBBUKO branding and initial home screens.
- Customer/rider experience switch for UI development only.
- Basic tab navigation placeholders.
- Optional Supabase client initialization from public environment variables.

## Not yet implemented
Phone OTP screens and session restoration, server-backed profile/role authorization, delivery creation and fare quotes, live dispatch, GPS, push notifications, payments, production navigation and full accessibility/error states.

The role switch is a prototype control, not a security boundary. Production roles must be loaded from trusted backend profile data and enforced server-side. Do not put service-role keys or provider secrets in this app.
