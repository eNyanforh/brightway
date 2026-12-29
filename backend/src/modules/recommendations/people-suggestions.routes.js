import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { createRequireAuth, createSessionCookieConfig, requireTrustedOrigin } from "../auth/session.http.js";
import { fail } from "../network/network.schema.js";

export function createPeopleSuggestionRoutes({ suggest, sessions, clientUrl, nodeEnv }) {
  const router = Router();
  const auth = createRequireAuth({ sessions, cookieName: createSessionCookieConfig(nodeEnv).name });
  const limit = rateLimit({
    windowMs: 60000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false,
    keyGenerator: req => req.auth.account.id,
    message: { success: false, message: "Too many requests. Try again shortly." },
  });
  const path = "/explore/suggestions/people";
  const privateResponse = (_req, res, next) => {
    res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    next();
  };
  const handle = operation => async (req, res, next) => {
    try {
      if (Object.keys(req.query).length) throw fail(400, "This endpoint does not accept search parameters.");
      const actor = { accountId: req.auth.account.id, sessionId: req.auth.sessionId };
      res.json({ success: true, data: await operation(actor, req.params.username) });
    } catch (error) {
      next(error.status ? error : fail(503, "Suggestions are temporarily unavailable."));
    }
  };
  router.get(path, privateResponse, auth, limit, handle(suggest));
  router.post(path + "/:username/dismiss", privateResponse, auth, requireTrustedOrigin(clientUrl), limit, handle(suggest.dismiss));
  return router;
}
