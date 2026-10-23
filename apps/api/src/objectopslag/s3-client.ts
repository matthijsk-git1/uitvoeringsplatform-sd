import { S3Client } from '@aws-sdk/client-s3';

/**
 * Een S3-client voor SeaweedFS (ADR-0030): paden in plaats van subdomeinen per bucket, één vaste regio
 * (SeaweedFS controleert die niet), en een checksum alleen als de opslag erom vraagt. TLS controleert
 * Node met de CA uit NODE_EXTRA_CA_CERTS, zoals bij postgres.
 */
export function maakS3Client(url: string, sleutel: string, geheim: string): S3Client {
  return new S3Client({
    endpoint: url,
    region: 'us-east-1',
    forcePathStyle: true,
    credentials: { accessKeyId: sleutel, secretAccessKey: geheim },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    maxAttempts: 2,
  });
}
