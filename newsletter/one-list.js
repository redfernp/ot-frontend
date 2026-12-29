// Keeps a subscriber on one side only: UK and Ireland, or international.
// SendFox adds a new list to a contact without removing the old one, so someone
// who signed up twice could end up on both and get every newsletter twice
// (seen 29 Dec 2026). The latest signup wins. Never blocks a signup.
import LISTS from "./sendfox-lists.js";
import TAG_IDS from "./sendfox-tags.js";

export async function keepOneList(id, home, env) {
  if (!Number.isInteger(id)) return;
  const paths = home
    ? [`/lists/${LISTS.international}/contacts/${id}`, `/contacts/${id}/tags/${TAG_IDS["non-uk"]}`]
    : [`/lists/${Number(env.SENDFOX_LIST_ID)}/contacts/${id}`, `/lists/${LISTS.aweber}/contacts/${id}`];
  await Promise.all(paths.map(async (path) => {
    try {
      const res = await fetch("https://api.sendfox.com" + path, {
        method: "DELETE",
        headers: { Authorization: "Bearer " + env.SENDFOX_API_TOKEN, Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      // 403 and 404 are the normal answers for someone who was never on it.
      if (!res.ok && res.status !== 403 && res.status !== 404) console.error("[one-list]", path, res.status);
    } catch (err) {
      console.error("[one-list] failed:", path, err);
    }
  }));
}
