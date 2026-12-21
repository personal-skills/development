# Desk Booking — Product Requirement Document

A small web app for a 25-person office with fewer desks than people. Employees book a desk for a day; the office manager controls which desks exist. This is a deliberately small product, used to test the full autopilot pipeline end to end.

## Roles
- **Employee**: signs in, sees which desks are free on a chosen date, books or cancels their own desk, sees their upcoming bookings.
- **Office Manager (Admin)**: manages the desk list, sees all bookings for a day, cancels any booking, sees how full the office is.

## Requirements
- **R1**: Authentication with email and password (sign up, sign in, sign out) and two roles, `employee` and `manager`. Employees cannot open any manager screen or call any manager API.
- **R2**: Desk map for a chosen date (default today, date picker for the next 14 days): a grid of desks, each showing name, zone (`Window`, `Quiet`, `Team`) and state `free`, `booked` or `mine`. Zone filter (`All`, `Window`, `Quiet`, `Team`).
- **R3**: Booking: an employee taps a free desk and confirms to book it for that date. One desk per employee per date, and one booking per desk per date, enforced on the server. Booking a desk that was just taken shows a clear error and refreshes the map.
- **R4**: Cancel: an employee can cancel their own booking up to the start of that day. Cancelling frees the desk immediately.
- **R5**: "My bookings" screen listing upcoming bookings (date, desk, zone) with a cancel action, and an empty state with a button to book a desk.
- **R6**: Manager desk management: add a desk (name, zone), rename it, move it to another zone, and disable or re-enable it. A disabled desk cannot be booked, and existing future bookings on it are listed for the manager to cancel.
- **R7**: Manager day view: for a chosen date, a table of all desks with who booked each one, an occupancy figure (booked / enabled desks, as a percentage), and a cancel action for any booking.
- **R8**: Optional booking confirmation email (via an email API in test mode). When no email key is configured, booking still works and the app shows that email is off. This requirement exists to test the keys step of the pipeline.
- **R9**: Local health check `GET /api/health` and a clean database seed: 12 desks across the three zones, one manager account, three employee accounts, and a few bookings for today and tomorrow.

## Screens (the designer should cover at least)
Sign in, Sign up, Desk map, Booking confirmation, My bookings, Manager: day view, Manager: desks. Every screen needs loading, empty, error and success states.

## Out of scope
Payments, calendar sync, multi-office support, recurring bookings, mobile apps (web only, but it must work well on a phone-width browser).

## Test notes
- Demo accounts come from the seed; no real emails are sent.
- The only third-party key is the optional email API key (test key only).
