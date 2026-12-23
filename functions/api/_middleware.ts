// Every /api answer is JSON. Without this, an uncaught error or an unknown
// route returns an HTML page and the client shows "Unexpected token '<'".
import type { Handler } from "../_lib/env";
import { errMessage, json } from "../_lib/http";

export const onRequest: Handler = async ({ next }) => {
  try {
    const res = await next();
    if (res.status >= 400 && (res.headers.get("content-type") ?? "").includes("text/html")) {
      return json({ error: `API route unavailable (${res.status})` }, { status: res.status });
    }
    return res;
  } catch (err) {
    console.error("[api]", errMessage(err, "failed"));
    return json({ error: errMessage(err, "Server error") }, { status: 500 });
  }
};
