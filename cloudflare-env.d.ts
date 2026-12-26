declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    PHOTOS_DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
