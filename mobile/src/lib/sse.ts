/** Incremental parser for the API's "event: x\ndata: {json}\n\n" stream. */
export function sseParser(on: (event: string, data: any) => void) {
  let buffer = "";
  return (chunk: string) => {
    buffer += chunk;
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      const [event, data] = block.split("\n");
      if (event?.startsWith("event: ") && data?.startsWith("data: ")) on(event.slice(7), JSON.parse(data.slice(6)));
    }
  };
}
