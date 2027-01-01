// The daily email as a built file: /email/daily/<date>-uk.html and
// /email/daily/<date>-intl.html, for today and tomorrow (UK dates at build
// time). scripts/sendfox-daily.mjs reads one of these and creates the SendFox
// campaign. Not linked anywhere, noindex in the page head and in robots.txt.
// The <title> is the subject line; meta tags carry the preview text and
// whether there is anything worth sending that day.
import type { APIRoute, GetStaticPaths } from "astro";
import { dailyEmail } from "@/lib/dailyEmail";

const ukDay = (offset: number) => {
  const d = new Date(Date.now() + offset * 86400000);
  return d.toLocaleDateString("en-CA", { timeZone: "Europe/London" });
};

export const getStaticPaths: GetStaticPaths = () =>
  [ukDay(0), ukDay(1)].flatMap((day) =>
    (["uk", "intl"] as const).map((edition) => ({ params: { edition: `${day}-${edition}` }, props: { day, edition } })));

export const GET: APIRoute = async ({ props }) => {
  const { day, edition } = props as { day: string; edition: "uk" | "intl" };
  const email = await dailyEmail(day, edition);
  const meta = `<meta name="ot-preview" content="${email.preview.replace(/"/g, "&quot;")}"><meta name="ot-sendable" content="${email.sendable}"><meta name="ot-small" content="${email.small}"><meta name="ot-unsure" content="${email.unsure}">`;
  return new Response(email.html.replace("</head>", `${meta}</head>`), {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
};
