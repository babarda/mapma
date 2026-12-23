// Minimal Cloudflare Pages Functions types used by functions/**. Kept local so
// the port needs no new devDependency in package.json.

interface R2ObjectLike {
  key: string;
  uploaded: Date;
  size: number;
  body: ReadableStream;
  text(): Promise<string>;
  json<T>(): Promise<T>;
}

interface R2BucketLike {
  get(key: string): Promise<R2ObjectLike | null>;
  head(key: string): Promise<Omit<R2ObjectLike, "body" | "text" | "json"> | null>;
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | string | ReadableStream | Blob,
    options?: { httpMetadata?: { contentType?: string; cacheControl?: string } },
  ): Promise<unknown>;
  delete(key: string | string[]): Promise<void>;
}

interface PagesContext<E, P extends string = string> {
  request: Request;
  env: E;
  params: Record<P, string | string[]>;
  waitUntil(promise: Promise<unknown>): void;
  next(): Promise<Response>;
  data: Record<string, unknown>;
}

type PagesHandler<E, P extends string = string> = (
  ctx: PagesContext<E, P>,
) => Response | Promise<Response>;

interface Request {
  /** Cloudflare request metadata (country, colo, ...). Absent in some tests. */
  readonly cf?: { country?: string } & Record<string, unknown>;
}
