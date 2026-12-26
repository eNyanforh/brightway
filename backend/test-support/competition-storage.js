// Optional, loopback-only integration with a disposable S3rver process.
// No ambient provider credentials, buckets or endpoints are used.
import { S3Client } from "@aws-sdk/client-s3";
import { createPostMediaStorage } from "../src/modules/posts/post-media.storage.js";
import { createApplicationStorage } from "../src/modules/opportunities/opportunity.storage.js";

export function isolatedStorage() {
  const client = new S3Client({
    endpoint: "http://127.0.0.1:45679",
    region: "us-east-1",
    credentials: { accessKeyId: "S3RVER", secretAccessKey: "S3RVER" },
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    maxAttempts: 1,
  });
  const config = {
    R2_BUCKET: "bw-profiles",
    R2_POST_BUCKET: "bw-media",
    R2_APPLICATION_BUCKET: "bw-files",
  };
  return {
    storage: createApplicationStorage({ config, client }),
    imageStorage: createPostMediaStorage({ config, client }),
  };
}
