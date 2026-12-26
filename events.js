export async function* events(body) {
  let buf = "";
  const decoder = new TextDecoder();
  for await (const bytes of body) {
    buf += decoder.decode(bytes, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop();
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return;
      const text = JSON.parse(data).choices?.[0]?.delta?.content;
      if (text) yield text;
    }
  }
}
