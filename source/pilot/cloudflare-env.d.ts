declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    INTAKE_LIMIT?: RateLimit;
    BUYER_LIMIT?: RateLimit;
    PILOT_OWNER_EMAIL?: string;
    TEAM_DOMAIN?: string;
    ACCESS_AUD?: string;
    RESEARCH_TOKEN?: string;
    AZURE_SPEECH_KEY?: string;
    AZURE_SPEECH_REGION?: string;
  }
}
