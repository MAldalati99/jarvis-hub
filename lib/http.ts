import { NextResponse } from "next/server";

// Wrap a route so any failure reaches the phone as a readable message.
export function withErrors<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await handler(...args);
    } catch (err) {
      console.error(err);
      const message = err instanceof Error ? err.message : "Server error.";
      return NextResponse.json({ error: message }, { status: 500 });
    }
  };
}
