import { llmsText } from "@/lib/llms";
import { countGestures, readGestures } from "@/lib/packs";
import { readProduct } from "@/lib/product";

export const dynamic = "force-static";

export function GET() {
  return new Response(llmsText(readProduct(), countGestures(readGestures())), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
