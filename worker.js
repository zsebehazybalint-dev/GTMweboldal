import { handleApi } from "./booking.js";
export { BookingStore } from "./booking.js";

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) return handleApi(request, env, url);
    if (url.pathname === "/index.html") {
      url.pathname = "/";
      return Response.redirect(url.href, 301);
    }
    if (url.pathname === "/") url.pathname = "/index.html";
    return env.ASSETS.fetch(new Request(url, request));
  },
};
