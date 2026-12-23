#!/usr/bin/env bash
# Makes an S3 bucket for the site (first run) and uploads the site to it (every run).
# Run it in AWS CloudShell. The bucket is public to read, so it should hold nothing but this site.
set -euo pipefail
export AWS_PAGER=""
REGION=us-east-1
export AWS_REGION=$REGION AWS_DEFAULT_REGION=$REGION
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
BUCKET="lanschoolsucksos-$ACCOUNT"
SITE="https://$BUCKET.s3.amazonaws.com/index.html"

if aws s3api head-bucket --bucket "$BUCKET" >/dev/null 2>&1; then
  echo "Using your bucket $BUCKET"
else
  echo "Creating the bucket $BUCKET"
  aws s3api create-bucket --bucket "$BUCKET" --region "$REGION" >/dev/null
fi

# Visitors may read files. Nobody but you can add, change, delete or list them.
aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=false,RestrictPublicBuckets=false
POLICY='{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":"*","Action":"s3:GetObject","Resource":"arn:aws:s3:::'$BUCKET'/*"}]}'
for try in 1 2 3 4 5; do
  aws s3api put-bucket-policy --bucket "$BUCKET" --policy "$POLICY" && break
  [ "$try" = 5 ] && { echo "AWS would not make the bucket public. Your account may block that for every bucket."; exit 1; }
  sleep 4
done

DIR=$(mktemp -d)
trap 'rm -rf "$DIR"' EXIT
git clone -q --depth 1 https://github.com/speedgame333-maker/lanschoolsucksos "$DIR/site"
cd "$DIR/site"
rm -rf .git .gitignore .assetsignore .nojekyll README.md wrangler.jsonc cloudflare deploy
echo "Uploading the site"
aws s3 cp . "s3://$BUCKET" --recursive --only-show-errors --cache-control "max-age=300" --exclude "*.wasm" --exclude "*.webmanifest"
aws s3 cp . "s3://$BUCKET" --recursive --only-show-errors --cache-control "max-age=300" --exclude "*" --include "*.wasm" --content-type application/wasm
aws s3 cp . "s3://$BUCKET" --recursive --only-show-errors --cache-control "max-age=300" --exclude "*" --include "*.webmanifest" --content-type application/manifest+json

echo
echo "Done. Your site: $SITE"
