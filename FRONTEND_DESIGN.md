# KAMPUSRATH frontend design

KAMPUSRATH helps KIIT students and staff find a shared cab from campus to Bhubaneswar Railway Station or Biju Patnaik Airport. The first decision is whether an existing ride fits. Departure time, destination, pickup, available seats and estimated cost are visible together. Riders can open the booking form when they are ready to choose a seat.

[Desktop board](#departure-board) · [Mobile layout](#responsive-layout) · [Find Group](#find-group-and-create-ride) · [Design tokens](#design-tokens) · [Implementation](#implementation-guide)

## Departure Board

![Desktop departure board at 1366 pixels with an illuminated globe, destination tabs and sample departures](docs/design/board-desktop.png)

The screenshots in this guide show local demo data. The hosted application requires a verified campus account before displaying rides.

### Page hierarchy

1. **Header** — The cyan cab mark and KampusRath wordmark link to the board. The main navigation contains Departure Board, Find Group and My Trips. The right side holds the account menu and, in the local demo, a Demo mode badge.
2. **Departure overview** — The KIIT location sits above the heading. Find Group is the white primary action. Create Ride uses a translucent outline. The next departure and open seat count update with filters.
3. **Search controls** — All rides, Railway Station and Airport switch destinations. All dates opens the Bhubaneswar date picker. Filters opens women-only, same-hostel and luggage options. The button displays the active filter count.
4. **Results** — Term-break rides shows the visible ride count. The time zone is explicitly labeled IST. Sample rides are labeled separately. An empty result offers Clear filters and suggests starting a group.
5. **Booking** — Join ride opens a dialog for the selected departure. The rider can review the pickup, luggage and estimate before pressing Confirm seat.

### Anatomy of a ride

| Region | Example from the demo | Design decision |
| --- | --- | --- |
| Time | 06:30 AM · Mon 14 Dec | Use tabular numbers and keep the date directly beneath the time. |
| Route | Bhubaneswar Railway Station · KIIT Campus 6 | Pair the destination name with a train or plane icon. Keep the campus pickup visible on the next line. |
| Availability | 2 seats left | Pair seat silhouettes with a written count. Use a labeled purple badge for women-only rides. |
| Estimate | ₹175 · Est. fare split | Show a per-person estimate. The app has no payment, wallet or UPI controls. |
| Action | Join ride → | Keep one clear action at the end of each row. Passenger names and contact details stay off the board. |

For the demo station ride, a ₹350 estimate split between two riders gives ₹175 each. The booking view rounds the estimate up to a whole rupee. The airport estimate starts at ₹450.

## Responsive layout

<img src="docs/design/board-mobile.png" width="390" alt="Mobile departure board with a globe beside the heading and compact ride cards">

| Viewport | Layout behavior |
| --- | --- |
| Above 1090 px | Center the page in a container up to 1160 px wide. Use an 80 px header and a five-column ride grid of `16% 41% 15% 1fr auto`. |
| 1090 px and below | Widen the container to 93% and tighten typography and route spacing. |
| 890 px and below | Put seats and Join ride on the second row. Let the toolbar wrap. Stack the booking form and map vertically. |
| 680 px and below | Leave 16 px on each side. Put time and price first, route across the full second row, then seats and Join ride. Stack authentication artwork above the form. |
| 375 px and below | Hide selected decorative icons and reduce tab padding to preserve readable labels. |

The globe uses Natural Earth land data via world-atlas. It is decorative. The plane drifts gently unless reduced motion is enabled. At 890 px and below the summary disappears and the globe moves right, leaving space for the heading.

## Find Group and Create Ride

![Find Group planner in the local demo](docs/design/find-group.png)

Both actions use the same planner. The desktop grid gives the form 40% of the available column space and the map 60%, with a 36 px gap. At tablet widths the stacked map keeps a minimum height of 320 px.

| Entry point | What the rider chooses | What happens on submission |
| --- | --- | --- |
| Find Group | Destination, departure, KIIT pickup, bags and applicable preferences | Looks for a nearby compatible group within 30 minutes before or after the requested time. If none fits, it creates an open ride. |
| Create Ride | Destination, departure, pickup, bags, total seats and applicable restrictions | Publishes a new ride to the board. |
| Join ride | Pickup and bags for a selected departure | Requests a seat on that ride. The estimate reflects the additional rider. |

First-time riders complete a profile before booking. Women-only controls depend on the rider profile. Match with my hostel is available in automatic matching. Keep the message about creating a ride visible before a rider submits Find Group.

### Pickup map

- Use MapLibre GL JS with OpenStreetMap raster tiles and visible attribution. Leaflet loads on demand if WebGL initialization fails.
- Frame KIIT Campuses 1, 3, 6, 7, 9, 12, 15 and 16. Show a 200 m pickup area around each campus point.
- Select a marker, tap nearby, drag the pin or press Use my location. Invalid drops restore the last valid pickup. The readout shows the campus, distance from its marker and coordinates to five decimal places.
- All campuses fits the eight pickup zones. Center on pickup returns to the pin. Reset returns to the campus marker. Joining from the board loads the map only when Adjust pickup on map is expanded.
- My Trips opens the saved pickup coordinates in Google Maps only when the rider selects that link.
- Keep the location selector usable if map tiles fail. Show map errors beside the map.

## My Trips and reporting

Trip panels are up to 830 px wide. Show the route, departure, rider pickup and passenger list before the expandable Trip record. The record preserves the confirmation time, pickup and passenger snapshot for each saved version.

Show Coordinate on WhatsApp only when a contact link is available. Demo passengers have no phone links. Show Report user when there is a co-passenger to report.

The report dialog excludes the current rider from the passenger selector and accepts up to 1,500 characters of incident detail. After submission, show the report reference when available and distinguish three outcomes.

| State | What the rider should understand |
| --- | --- |
| Demo | The browser saved a sample report. No email was sent. |
| Sent | The incident was recorded and the moderator alert was sent. |
| Pending | The incident was recorded. Email delivery is still pending. |

## Authentication and demo states

| Surface | Expected experience |
| --- | --- |
| [Local board](http://127.0.0.1:3000/board) | Eight sample rides, a visible demo label and browser-local changes. Reset from the account menu. |
| [Hosted site](https://d7norlo8pf.execute-api.eu-north-1.amazonaws.com/board) | At the last deployment check, signed-out visitors saw email and password sign-in, registration and code verification. |
| Google sign-in build | With a Google client ID configured, all three authentication routes show Continue with Google. Riders select their university-managed `@kiit.ac.in` account. This build was tested locally with simulated credentials and awaits live deployment. |

The authentication panel uses two equal columns up to 940 px wide. A campus entrance photo fills one side. The form uses a 32 px heading and 40 px padding. On phones the image becomes a 140 px banner and form padding drops to 20 px.

The [entrance](https://ksom.ac.in/wp-content/uploads/2015/11/infracture-front-view-ksom.jpg) and [lawn](https://ksom.ac.in/wp-content/uploads/2015/11/infracture-ksom-anx-building.jpg) photos come from the [KIIT School of Management campus gallery](https://ksom.ac.in/the-institute/infrastructure/world-class-campus/). The lawn appears in the empty My Trips view. Confirm image usage rights before public distribution.

## Design tokens

### Color

| Token or use | Hex | Application |
| --- | --- | --- |
| `--green` | `#92F6FF` | Links, fares and brand accents |
| Primary hover | `#B0F3FF` | Find Group and Join ride hover |
| `--ink` | `#F7FCFF` | Main text |
| `--muted` | `#C4DBEF` | Supporting copy and secondary labels |
| `--line` | `#CCF4FF38` | Card borders and dividers |
| `--mint` | `#183E65` | Secondary surfaces |
| Canvas / surfaces | `#07142E` / `#04163491` | Page background and cards |
| Tab track | #0B244B50 | Translucent destination selector |
| Rail / air / women only | #B6FBFF / #E0DEFF / #FFDEFE | Badge foregrounds |
| Keyboard focus | `#AAFAFF` | 3 px visible outline with 4 px offset |

### Typography and spacing

| Element | Desktop specification |
| --- | --- |
| Brand and headings | Manrope Variable, weight 800, line height 1.2. Wordmark 25 px. |
| Hero heading | 40–68 px desktop, 32–48 px on phones |
| Page / board section / route | 37 px / 23 px / 18 px |
| Body and controls | Inter Variable, 15 px body with 1.5 line height, 14 px controls, 13 px supporting text |
| Departure time / fare | Manrope 530 with tabular numerals, 24 px / 22 px. Both become 21 px on mobile. |
| Hero | 340 px minimum height on wide screens, compact layout on phones |
| Ride cards | 22 px corners, 1 px border, 22 × 27 px padding, 108 px minimum height and 13 px between cards |
| Primary and secondary actions | 46 px height, 20 px horizontal padding and pill corners |
| Forms | 18 px vertical gap, 9 px input corners and 16 px mobile input text |

### Interaction and accessibility

- Use visible text alongside transport, availability and restriction icons. Preserve selected states with `aria-pressed` on destination buttons.
- Use native dialogs with a named close button and Escape handling. Keep errors visible in the dialog and announce submission results with a status region.
- Animate the hero once on entry. Stagger the first ride rows by 42 ms and cap the delay at 210 ms. Respect reduced motion for both the UI and map camera.
- Verify keyboard navigation, small-screen wrapping, unavailable maps, expired sessions and a seat becoming unavailable during confirmation before a demo.

## Implementation guide

The frontend uses Next.js App Router, React, Tailwind CSS utilities and shared CSS. Lucide React supplies interface icons. The cab logo is inline SVG.

| Design area | Source |
| --- | --- |
| Theme, component styles and breakpoints | [globals.css](frontend/src/app/globals.css) and [orbit.css](frontend/src/app/orbit.css) |
| Font loading and page metadata | [layout.jsx](frontend/src/app/layout.jsx) |
| Header, navigation, dialogs, profile and session state | [Campus.jsx](frontend/src/components/Campus.jsx) |
| Board, hero, filters and ride rows | [Board page](frontend/src/app/%28campus%29/board/page.jsx) |
| Booking and matching forms | [Booking.jsx](frontend/src/components/rides/Booking.jsx) |
| Pickup map | [PickupMap.jsx](frontend/src/components/maps/PickupMap.jsx) |
| Trip history and reports | [My Trips](frontend/src/app/%28campus%29/my-trips/page.jsx) · [Report.jsx](frontend/src/components/safety/Report.jsx) |
| Sign-in and verification | [Auth.jsx](frontend/src/components/Auth.jsx) · [Auth client](frontend/src/lib/auth/client.js) |
| Sample data and local behavior | [demo.mjs](frontend/src/lib/api/demo.mjs) |
| Globe artwork | [Optimized board image](frontend/public/orbit.webp) |

For a portable copy, keep this file and the [screenshot folder](docs/design/) together. The source links resolve from the project root.
