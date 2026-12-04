// @docs-example source=docs/data.md fence=4 part=main
// @docs-example-body-start
import { IndexedDatabase, Schema, t } from "yvee";

interface Note {
  id: number;
  title: string;
  category: string;
  done: boolean;
  createdAt: Date;
}

const schema = new Schema<Note>("notes", {
  id: t.serial().primary,
  title: t.text().notNull,
  category: t.text().index,
  done: t.boolean().default(false),
  createdAt: t.timestamp().defaultNow,
});

const db = await IndexedDatabase.open("client-app", 1, [schema], {
  onBlocked: () => console.info("Close older tabs to finish updating local storage."),
});
const notes = db.repository(schema);

const id = await notes.insert({ title: "First note", category: "work" });
const note = await notes.find(id); // Note | undefined; includes the generated id
await notes.update(id, { done: true });
// @docs-example-body-end

export {};
