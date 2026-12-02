// Returns the name, pages and up to 4 frame previews of a Figma file the user can open.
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

    const nodes = pages
      .flatMap((page) => page.children || [])
      .filter((node) => ["FRAME", "COMPONENT", "COMPONENT_SET", "SECTION"].includes(node.type))
      .slice(0, 4);

    let frames = [];
    if (nodes.length) {
      const ids = encodeURIComponent(nodes.map((node) => node.id).join(","));
      const imageResponse = await fetch(`${API}/images/${key}?ids=${ids}&format=png&scale=0.5`, { headers });
      if (imageResponse.ok) {
        const { images } = await imageResponse.json();
        frames = nodes
          .filter((node) => images[node.id])
          .map((node) => ({ name: node.name, image: images[node.id] }));
      } else {
        console.error("Figma images error", imageResponse.status);
      }
    }

    return res.status(200).json({ key, thumbnail: file.thumbnailUrl, name: file.name, pages: pages.map((page) => page.name), frames });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
