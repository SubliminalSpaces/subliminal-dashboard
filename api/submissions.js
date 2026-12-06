export default function submissions(_request, response) {
  response.setHeader("Cache-Control", "no-store");
  response.status(503).json({ error: "Submissions are disabled." });
}
