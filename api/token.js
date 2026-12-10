// Vercel serverless function: swaps the Figma code for a token and returns the user.
// The client secret stays on the server. Set FIGMA_CLIENT_SECRET in Vercel.
const CLIENT_ID = "6cu0AkIkyCaMM48oGwYEQc";
const REDIRECT_URI = "https://top1000test.vercel.app/";

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const code = req.body && req.body.code;
  if (!code) return res.status(400).json({ error: "Missing code" });

  const secret = process.env.FIGMA_CLIENT_SECRET;
  if (!secret) return res.status(500).json({ error: "FIGMA_CLIENT_SECRET is not set" });

  try {
    const tokenResponse = await fetch("https://api.figma.com/v1/oauth/token", {
      method: "POST",
      headers: {
        Authorization: "Basic " + Buffer.from(`${CLIENT_ID}:${secret}`).toString("base64"),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        redirect_uri: REDIRECT_URI,
        code,
        grant_type: "authorization_code",
      }),
    });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok) {
      console.error("Figma token error", tokenResponse.status, token.message || token.error);
      return res.status(401).json({ error: "Figma sign in failed. Please try again." });
    }

    const meResponse = await fetch("https://api.figma.com/v1/me", {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    const me = await meResponse.json();
    if (!meResponse.ok) {
      console.error("Figma /me error", meResponse.status);
      return res.status(502).json({ error: "Could not read your Figma profile." });
    }

    // Kept in an HttpOnly cookie so /api/file can use it; page scripts cannot read it.
    const maxAge = Math.min(Number(token.expires_in) || 3600, 3600);
    res.setHeader(
      "Set-Cookie",
      `figma_token=${encodeURIComponent(token.access_token)}; HttpOnly; Secure; SameSite=Lax; Path=/api; Max-Age=${maxAge}`
    );

    // To save signups, store `me` (id, email, handle) here.
    return res.status(200).json({
      user: { handle: me.handle, email: me.email, img_url: me.img_url },
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
