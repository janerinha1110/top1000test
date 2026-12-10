// Returns the name, thumbnail, pages and top-level frame names of a Figma file the user can open.
const API = "https://api.figma.com/v1";

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  const cookie = /(?:^|;\s*)figma_token=([^;]+)/.exec(req.headers.cookie || "");
  if (!cookie) return res.status(401).json({ error: "Your session ended. Refresh and log in again." });

  const link = /^https:\/\/(?:www\.)?figma\.com\/(?:file|design|proto)\/([A-Za-z0-9]+)/.exec(req.query.url || "");
  if (!link) return res.status(400).json({ error: "That does not look like a Figma design file link." });
  const key = link[1];

  const headers = { Authorization: `Bearer ${decodeURIComponent(cookie[1])}` };

  try {
    const fileResponse = await fetch(`${API}/files/${key}?depth=2`, { headers });
    if (!fileResponse.ok) {
      console.error("Figma file error", fileResponse.status);
      const messages = {
        403: "You do not have access to that file, or your session ended.",
        404: "File not found.",
        429: "Figma's request limit was reached. Try again later.",
      };
      return res.status(fileResponse.status).json({ error: messages[fileResponse.status] || "Could not open that file." });
    }
    const file = await fileResponse.json();
    const pages = file.document.children;

    // Frame names come from the same response. No image call, so each file uses
    // only one of the user's limited monthly Figma file requests.
    const frames = pages
      .flatMap((page) => page.children || [])
      .filter((node) => ["FRAME", "COMPONENT", "COMPONENT_SET", "SECTION"].includes(node.type))
      .map((node) => ({ name: node.name }));

    return res.status(200).json({ key, thumbnail: file.thumbnailUrl, name: file.name, components: Object.keys(file.components || {}).length, pages: pages.map((page) => page.name), frames });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
