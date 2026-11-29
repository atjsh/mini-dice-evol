// V1's stop illustrations, imported from the repo's reference folder (© Miyobi and the Mini Dice team).
const files = import.meta.glob<string>("../../../reference/v1-stop-art/*.png", {
  eager: true,
  query: "?url",
  import: "default",
});

export function art(name: string): string | undefined {
  return files[`../../../reference/v1-stop-art/${name}.png`];
}
