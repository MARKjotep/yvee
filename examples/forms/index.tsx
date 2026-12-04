import { requestForm } from "yvee";

export const form = (
  <form
    on={{
      async submit(event) {
        event.preventDefault();
        const element = event.currentTarget as HTMLFormElement;
        const result = await requestForm<{ id: number }>("/api/items", {
          data: { title: String(new FormData(element).get("title") ?? "") },
          csrf: true,
        });
        if (result.ok) console.log(result.data?.id);
      },
    }}
  >
    <label>Title<input name="title" required /></label>
    <button type="submit">Save</button>
    <button type="reset">Reset</button>
  </form>
);
