# KAMPUSRATH · KIIT Bhubaneswar

Next.js App Router, Tailwind and MapLibre frontend with a Node.js 20 Lambda
backend for verified KIIT students and staff. There is no payment processing.

## Web app

Use Node 24 for the frontend. From the repository root run
`npm --prefix frontend ci` and `npm --prefix frontend run dev`.
Open [the departure board](http://localhost:3000/board). Without AWS settings,
loopback addresses show an isolated sample board. Demo matching approximates
distance locally. Demo reports, trips and seat changes are saved to local
storage. Open the avatar menu to reset. No sample email or WhatsApp link is sent.
The interactive map uses OpenStreetMap tiles and requires network access.

For live mode copy frontend/.env.example to frontend/.env.local, populate
the public stack outputs and restart or rebuild. The API URL includes /v1.
Set WebOrigin to the exact origin in the browser. The Cognito pool ID supplies
the region. For Google sign-in set NEXT_PUBLIC_GOOGLE_CLIENT_ID to the
GoogleClientId stack output. Register the exact browser origin in Google
Auth Platform. The hosted release reads the public ID from campus.json.
All three authentication routes present the Google button when configured.
Open /sign-in in a standard browser and choose your KIIT Workspace account.
Complete the rider profile before booking.
Sessions use sessionStorage. Incomplete settings or non-loopback hosts with no
AWS configuration cannot fall back to demo mode.

The REST API uses a Lambda token authorizer. It verifies Google's signature,
issuer, audience, expiry, verified email and Workspace domain (kiit.ac.in).
Google sessions use the stable Google subject prefixed with google-. Existing
Cognito sessions remain a separate identity and are verified against the
pool issuer and client. Accounts are never linked by matching email alone.
An unconfirmed Cognito registration does not block Google login. Google
sessions end on sign-out, tab closure or token expiry. No Google client secret
or Gmail permissions are needed. If campus administrators restrict OAuth
clients, request approval of the GoogleClientId through KIIT IT.

Run `npm --prefix frontend test` for the local data tests. With the sample
server running on port 3000 and Playwright Chromium installed, run
`npm --prefix frontend run test:browser`. For a production build run
`npm --prefix frontend run build` followed by `npm --prefix frontend start`.

## Local checks

From the repository root with Node.js 20 and npm:

```powershell
npm --prefix backend ci
npm --prefix backend test
node scripts/seed.js
```

The tests mock AWS clients and need no credentials. Seed preview writes nothing.
The requested Node.js 20 runtime is deprecated and emits W2531. See the
[AWS runtime policy](https://docs.aws.amazon.com/lambda/latest/dg/runtime-support-policy.html)
before deployment. Move to a supported runtime for production.

## Full-stack release for Stockholm

From the project root on Windows, install both package locks with npm ci and run
`./scripts/package.ps1`. This builds the static website separately from the local
demo and packages the backend dependencies in release/kampusrath.zip.
The release contains no account credentials. Hosted mode requires the public
Cognito and API identifiers in campus.json and never enables sample mode.

Use the release only in the intended development account. AWS service usage
and storage may incur costs. The script deploys two CloudFormation stacks
(kampusrath-kiit-web and kampusrath-kiit), including IAM roles for the Lambda
functions, a private S3 bucket, a CloudFront distribution and the SAM resources.
Only objects under web/ are accessible to the distribution. Review the retained
bucket, tables and user pool separately when removing the stacks.

### Regional HTTPS deployment

The Stockholm hackathon deployment uses API Gateway HTTP API and Lambda for
static files because AWS requires additional account verification for CloudFront.
For updates, set `REGIONAL_BUCKET` to the Bucket output of
`kampusrath-kiit-regional` when running deploy.sh. This reuses the private
S3 bucket retained by the rolled-back web stack. Leave that bucket in place
while the app is active. The regional stack grants the static handler read
access only under `web/`. Each file request can incur API Gateway, Lambda and
S3 charges. The default CloudFront deployment remains available for accounts
with CloudFront access and an unused or healthy web stack.

### Running the release

Use AWS CloudShell or Git Bash with AWS CLI v2 and an authenticated profile.
Extract the ZIP in a new directory and run
`EXPECTED_ACCOUNT=your_account_number bash deploy.sh` there. The script targets
Stockholm (`eu-north-1`) by default and checks the caller's account before
writing any AWS resources. The script requests
the sender address interactively. By default the same mailbox receives incident
reports for private testing. Set MODERATOR_EMAIL separately before any real pilot.
If the sender is unverified, setting REQUEST_VERIFICATION=yes explicitly requests
an SES verification email. Open the link in the intended inbox, then rerun.
For a private infrastructure test, `ALLOW_PENDING_SES=yes` lets the stack
deploy while SES verification is pending. Moderator emails and reminders
will fail until the relevant addresses are verified.
SES sandbox recipients also need verification. No mock riders are inserted.

The deployment checks that anonymous ride requests return 401, the CORS origin
matches the site origin, campus.json matches the stack and the six public
paths load. Complete the live workflow with two consenting KIIT test accounts
and a test moderator inbox before opening access to real riders.

For local transaction checks use a disposable Moto server on 127.0.0.1:51823
and run `node --test tests/integration/transactions.test.js`. This test uses
synthetic identities, a loopback-only database and fake scheduler and mail
delivery. With the static export available, set EXPORT_DIR to its absolute path
and run `node frontend/tests/hosted.mjs` to check signed-out routing in Chromium.

## Backend-only deployment

Use AWS SAM CLI with an authenticated development account. Confirm the target
region supports the required operations and verify the SES sender address there.
The example region matches the supplied AWS console.

```powershell
$env:AWS_REGION = "eu-north-1"
sam validate --region $env:AWS_REGION
sam build
sam deploy --guided --region $env:AWS_REGION
```

Use a dedicated stack and allow IAM role creation. Set SenderEmail to an individually
verified SES identity and ModeratorEmail to a monitored campus moderation inbox.
In the SES sandbox, verify recipient identities too. Cognito uses its own verification
messages. CampusDomain is fixed to kiit.ac.in. WebOrigin defaults to
http://localhost:3000 and should match the HTTPS origin in production.

Deployment and retained data can incur charges. The three DynamoDB tables
and Cognito pool survive stack deletion. Review these separately on teardown.
Map ApiUrl, Region, UserPoolId, UserPoolClientId and CampusEmailDomain outputs
to frontend/.env.example. Never expose server credentials to the browser.

## Seed eight demo departures

Use a development table only. Supply the SharedRidesTableName output as
RIDES_TABLE in your shell and set AWS_REGION. Run `node scripts/seed.js --write`.
SEED_DATE optionally selects a future YYYY-MM-DD in India. Otherwise the script
uses the day after tomorrow. A transaction creates all eight departures and
eight snapshots. Repeating the same date fails without overwriting any ride.
Synthetic riders have no Cognito credentials or contact information. Demo rides
are marked demo, are matchable for testing and do not send reminders.

## API

Use the Cognito ID token in Authorization. Sign up using an exact @kiit.ac.in
address and confirm the Cognito email code. The API rechecks verified email,
token type and domain. Personal addresses and lookalike domains fail.

| Endpoint | Input or result |
| --- | --- |
| POST /profile | name, phone with country code, hostel, gender (woman, man, other or undisclosed). Identity comes from Cognito. |
| GET /rides?view=locations | KIIT pickup catalog and BBS/BBI destination metadata |
| GET /rides | Current profile and upcoming OPEN rides grouped by destination, sorted by departure. Optional destination, from, to, womenOnly, sameHostel and luggageCount. Default 30 days, maximum 31. |
| POST /rides | Request below. Use mode create to skip matching. Optional maxSeats (2–6), maxLuggage (0–8), sameHostel and womenOnly. |
| POST /rides/join | destination, departureTime, rideId, pickupPoint and luggageCount |
| GET /rides?view=mine | Versioned trip records, estimated split and available WhatsApp links for upcoming co-passengers |
| POST /reports | destination, departureTime, rideId, reportedUserId and reason. Only fellow riders may report. |

```json
{
  "mode": "match",
  "destination": "BBS",
  "departureTime": "2030-05-14T06:30:00+05:30",
  "pickupPoint": { "id": "C6" },
  "luggageCount": 1,
  "womenOnly": false
}
```

Profile gender and hostel are self-declared. The API locks gender on initial profile
creation. Exact contact and pickup details are excluded from the public board.
Ride summaries show illustrative vehicle estimates of ₹350 to BBS and ₹450 to BBI
divided by confirmed passengers. These are demo assumptions.

## Operations and limits

- Pickup IDs refer to KIIT campuses. Optional lat and lng must be within 200 m
  of the chosen point. Verify actual vehicle access before a live pilot.
  See [campus coordinates](https://github.com/sneha-315/Kampus-Navigator),
  [KIIT hostel directory](https://digital.kiit.ac.in/map/index.php?org=Hostels&search=),
  [BBS](https://en.wikipedia.org/wiki/Bhubaneswar_railway_station) and
  [BBI Terminal 1](https://mapcarta.com/W315123467).
- Find Group queries a ±30-minute window. Compatible rides within 2.5 km
  by road are ranked by distance, then departure difference. Routes V2
  compares shortest-route plans starting at each distinct pickup.
- SharedRides stores UTC departureTime#rideId keys. Each version-checked ride
  write includes conditional insert-only snapshots under USER#sub for all
  passengers. The app never rewrites a past snapshot. This is application-level
  immutability. Administrators with unrestricted table access can change data.
- New rides require 90 seconds of notice. Scheduler targets departure minus
  30 minutes, or one minute after creation for late bookings. The function
  reads the roster at invocation. Later joiners can miss the email.
- Reports are stored before SES delivery. A PENDING response means the incident
  was saved but notification was not confirmed. Check the Reports table and
  CloudWatch logs for pending alerts. There is no automatic redelivery worker.
