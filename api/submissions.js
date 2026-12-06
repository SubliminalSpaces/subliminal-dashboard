export default function submissions(_request, response) {
  response.statusCode = 503;
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.end(JSON.stringify({ error: "Submissions are disabled." }));
}
