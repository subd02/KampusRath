#!/usr/bin/env bash
# Run from the extracted release directory with AWS CLI v2 and Bash.
set -euo pipefail
cd "$(dirname "$0")"
export AWS_PAGER="" AWS_REGION="${DEPLOY_REGION:-eu-north-1}"
export AWS_DEFAULT_REGION="$AWS_REGION"
# Keep Git Bash from converting CloudFront paths into Windows file names.
export MSYS2_ARG_CONV_EXCL='/*'
aws_text() { aws "$@" --output text | tr -d '\r'; }
stack=kampusrath-kiit
sha256sum -c manifest.sha256
account=$(aws_text sts get-caller-identity --query Account)
echo "Target AWS account $account in $AWS_REGION"
: "${EXPECTED_ACCOUNT:?Set EXPECTED_ACCOUNT to the target AWS account number}"
[[ "$account" == "$EXPECTED_ACCOUNT" ]] || { echo 'Account mismatch.' >&2; exit 1; }
[[ -n "${SENDER_EMAIL:-}" ]] || read -rp 'SES sender email: ' SENDER_EMAIL
MODERATOR_EMAIL=${MODERATOR_EMAIL:-$SENDER_EMAIL}
for email in "$SENDER_EMAIL" "$MODERATOR_EMAIL"; do
  [[ "$email" =~ ^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || exit 2
done
production=$(aws_text sesv2 get-account --query ProductionAccessEnabled)
verify() {
  local status
  status=$(aws_text ses get-identity-verification-attributes --identities "$1" --query 'VerificationAttributes.*.VerificationStatus | [0]')
  if [[ "$status" == Success ]]; then return; fi
  if [[ "$status" != Pending && "${REQUEST_VERIFICATION:-no}" == yes ]]; then
    aws ses verify-email-identity --email-address "$1"
    echo "Requested SES verification. Follow the email link and rerun."
  else
    echo "SES identity requires verification in $AWS_REGION ($status)."
  fi
  if [[ "$status" == Pending && "${ALLOW_PENDING_SES:-no}" == yes ]]; then
    echo 'Continuing private deployment. Email delivery is unavailable until verification.' >&2
    return
  fi
  exit 3
}
verify "$SENDER_EMAIL"
if [[ "$production" != True ]]; then
  echo 'SES sandbox: reminder recipients also need verification.'
  if [[ "$MODERATOR_EMAIL" != "$SENDER_EMAIL" ]]; then verify "$MODERATOR_EMAIL"; fi
fi
output() {
  aws_text cloudformation describe-stacks --stack-name "$1" --query "Stacks[0].Outputs[?OutputKey=='$2'].OutputValue | [0]"
}
if [[ -n "${REGIONAL_BUCKET:-}" ]]; then
  [[ "$REGIONAL_BUCKET" =~ ^kampusrath-kiit-web-assets-[a-z0-9]+$ ]]
  aws s3api head-bucket --bucket "$REGIONAL_BUCKET" --expected-bucket-owner "$account" >/dev/null
  aws cloudformation deploy --stack-name "$stack-regional" --template-file regional-hosting.yaml \
    --capabilities CAPABILITY_IAM --no-fail-on-empty-changeset --parameter-overrides "AssetsBucket=$REGIONAL_BUCKET"
  bucket=$(output "$stack-regional" Bucket)
  origin=$(output "$stack-regional" Origin)
  distribution=''
  [[ "$bucket" == "$REGIONAL_BUCKET" && "$origin" == https://*.execute-api."$AWS_REGION".amazonaws.com ]]
else
  aws cloudformation validate-template --template-body file://hosting.yaml >/dev/null
  aws cloudformation deploy --stack-name "$stack-web" --template-file hosting.yaml --no-fail-on-empty-changeset
  bucket=$(output "$stack-web" Bucket)
  origin=$(output "$stack-web" Origin)
  distribution=$(output "$stack-web" DistributionId)
  [[ -n "$bucket" && "$origin" == https://*.cloudfront.net && "$distribution" != None ]]
fi
key="lambda/$(sha256sum backend.zip | cut -d' ' -f1).zip"
aws s3 cp backend.zip "s3://$bucket/$key" --only-show-errors
sed "s|^    CodeUri: backend/$|    CodeUri: s3://$bucket/$key|" template.yaml > packaged.yaml
grep -q '^    CodeUri: s3://' packaged.yaml
aws cloudformation deploy --stack-name "$stack" --template-file packaged.yaml \
  --capabilities CAPABILITY_IAM --no-fail-on-empty-changeset \
  --parameter-overrides "WebOrigin=$origin" "SenderEmail=$SENDER_EMAIL" "ModeratorEmail=$MODERATOR_EMAIL"
api=$(output "$stack" ApiUrl)
pool=$(output "$stack" UserPoolId)
client=$(output "$stack" UserPoolClientId)
[[ "$api" == https://*.execute-api."$AWS_REGION".amazonaws.com/v1 && "$pool" == "${AWS_REGION}_"* && "$client" =~ ^[a-z0-9]+$ ]]
google=$(output "$stack" GoogleClientId)
[[ "$google" =~ ^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$ ]]
printf '{"ApiUrl":"%s","Region":"%s","UserPoolId":"%s","UserPoolClientId":"%s","GoogleClientId":"%s"}\n' "$api" "$AWS_REGION" "$pool" "$client" "$google" > campus.json
code=$(curl -sS -o /dev/null -w '%{http_code}' "$api/rides")
[[ "$code" == 401 ]] || { echo "Expected anonymous request rejection, received $code"; exit 4; }
curl -fsS -D cors.txt -o /dev/null -X OPTIONS -H "Origin: $origin" -H 'Access-Control-Request-Method: POST' "$api/rides"
grep -i '^access-control-allow-origin:' cors.txt | grep -F "$origin" >/dev/null
aws s3 cp campus.json "s3://$bucket/web/campus.json" --content-type application/json --cache-control no-store --only-show-errors
# Windows registry entries can supply incorrect JS or CSS types.
upload_web() {
  aws s3 cp web/ "s3://$bucket/web/" --recursive --cache-control 'public,max-age=60' --only-show-errors "$@"
}
upload_web --exclude '*.js' --exclude '*.css' --exclude '*.html' --exclude 'campus.json'
upload_web --exclude '*' --include '*.js' --content-type application/javascript
upload_web --exclude '*' --include '*.css' --content-type text/css
upload_web --exclude '*' --include '*.html' --content-type 'text/html; charset=utf-8'
if [[ -n "$distribution" ]]; then
  id=$(aws_text cloudfront create-invalidation --distribution-id "$distribution" --paths '/*' --query Invalidation.Id)
  aws cloudfront wait invalidation-completed --distribution-id "$distribution" --id "$id"
fi
curl -fsS --retry 4 --retry-all-errors "$origin/campus.json" | cmp - campus.json
for route in board find-group my-trips sign-in sign-up verify; do
  curl -fsS --retry 3 -o /dev/null "$origin/$route"
done
for chunk in web/_next/static/chunks/app/*/*/page-*.js; do
  curl -fsS --retry 3 "$origin/${chunk#web/}" | cmp - "$chunk"
done
echo "Site and anonymous API checks passed. Open $origin/board"
