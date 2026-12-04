### Deployed auction API

The production Amplify rewrite sends `/api/auction/<*>` to the production API Gateway endpoint. API Gateway invokes `victor-moving-auction-main`. The preview API uses `victor-moving-auction-preview` and separate DynamoDB data and credentials. Amplify rewrites apply to the entire app, so use the preview API endpoint for rehearsals.

To deploy changes to lots or auction server code, publish the photos and React site through Amplify and update the corresponding Lambda bundle. Run the following from the repo in AWS CloudShell. Substitute `preview` for `main` when updating the preview function.

```bash
npm ci --prefix hosting --omit=dev
package_dir=$(node hosting/package-lambda.cjs main)
(cd "$package_dir" && zip -qr "${package_dir}.zip" .)
aws lambda update-function-code --region us-east-2 \
  --function-name victor-moving-auction-main \
  --zip-file "fileb://${package_dir}.zip"
```

The Lambda bundle includes filenames and starting prices. Amplify serves the actual image files. The auctioneer retrieves the production password from the `victor-moving-auction/auctioneer` secret in us-east-2.
