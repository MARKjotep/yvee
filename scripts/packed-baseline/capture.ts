// Diagnostic child only. The main check compares output digests with an untouched build.
import { writeFile } from "node:fs/promises";

const destination = process.env.YVEE_GRAPH_RECEIPT;
if (!destination) throw Error("Missing graph destination");
const build = Bun.build;
Bun.build = async options => {
  const result = await build({ ...options, metafile: true });
  if (result.success && result.metafile) {
    await writeFile(destination + "." + options.target + ".json", JSON.stringify(result.metafile), { flag: "wx" });
  }
  return result;
};
